"""The Auditor Module — agentic self-correction synthesis machine.

Drives the full closed-loop pipeline:

    raw_log
      └─> Rewriter (Interpreter)      → semantic_query + exact_keywords
            └─> Retriever (Detective) → hybrid RRF top-20
                  └─> Reranker (Filter) → cross-encoder top-5
                        └─> synthesize (Llama-3-70B) → mitigation guide
                              └─> validate (Llama-3-8B) → PASS / FAIL

On FAIL, the validator's reasoning is fed back into the Rewriter and the loop
re-runs. The loop is capped at exactly ``max_retries`` (default 3) iterations;
if it still has not passed, the best-available output is returned with a
structural ``warning`` flag.
"""

from __future__ import annotations

import json
from typing import List, Optional

from groq import AsyncGroq

from app.config import Settings, get_settings
from app.models import (
    AnalyzeResponse,
    RetrievedDocument,
    RewriteResult,
    SourceCitation,
    ValidationResult,
)
from app.services.reranker import Reranker
from app.services.retriever import Retriever
from app.services.rewriter import Rewriter

# ──────────────────────────────────────────────────────────────────────────
# Prompts
# ──────────────────────────────────────────────────────────────────────────
_SYNTH_SYSTEM_PROMPT = (
    "You are AegisMind, an elite incident-response analyst. Given a raw security "
    "log and a set of vetted threat-intelligence source documents, you produce a "
    "comprehensive, actionable incident-response mitigation guide.\n\n"
    "STRICT GROUNDING RULE: Every fact, version number, remediation step, and "
    "terminal command you output MUST be explicitly stated in or directly implied "
    "by the provided SOURCE DOCUMENTS. Never invent CVE numbers, patch scripts, "
    "package versions, or shell commands that are not supported by the sources. "
    "If the sources name a remediation script or version, use it verbatim.\n\n"
    "Structure your guide with these sections:\n"
    "1. Threat Summary (what the log indicates)\n"
    "2. Correlated Intelligence (cite source ids, e.g. CVE-2026-1142, T1203)\n"
    "3. Severity & Impact\n"
    "4. Remediation Steps (numbered, concrete)\n"
    "5. Terminal Commands (only those grounded in the sources, in code blocks)\n"
    "Be precise and operational. Do not pad with generic advice."
)

_VALIDATOR_SYSTEM_PROMPT = (
    "You are a strict QA evaluator for incident-response guides. You are given "
    "the original raw log, the SOURCE DOCUMENTS, and a GENERATED GUIDE. You run "
    "two binary checks:\n\n"
    "1. GROUNDING: Does the guide contain ANY external fact, version, package, "
    "or terminal command that is NOT explicitly mentioned or directly implied by "
    "the source documents? If it introduces unsupported commands/facts → grounding "
    "fails.\n"
    "2. UTILITY: Does the guide provide an actionable patch or concrete resolution "
    "path for the specific error in the raw log? If it is vague, generic, or fails "
    "to address the isolated error → utility fails.\n\n"
    "Respond with a SINGLE minified JSON object and nothing else:\n"
    '{"grounding_ok": <true|false>, "utility_ok": <true|false>, '
    '"verdict": "PASS"|"FAIL", "reasoning": "<short explanation>"}\n'
    'verdict is "PASS" only if BOTH grounding_ok and utility_ok are true.'
)


def _format_sources(documents: List[RetrievedDocument]) -> str:
    """Render the reranked documents into a deterministic prompt block."""
    blocks: List[str] = []
    for i, doc in enumerate(documents, start=1):
        meta_json = json.dumps(doc.metadata, sort_keys=True, ensure_ascii=False)
        blocks.append(
            f"[SOURCE {i}] id={doc.id}\n"
            f"text: {doc.text}\n"
            f"metadata: {meta_json}"
        )
    return "\n\n".join(blocks) if blocks else "(no source documents retrieved)"


class Auditor:
    """Agentic self-correction synthesis orchestrator."""

    def __init__(
        self,
        client: AsyncGroq,
        rewriter: Rewriter,
        retriever: Retriever,
        reranker: Reranker,
        settings: Optional[Settings] = None,
    ) -> None:
        self._client = client
        self._rewriter = rewriter
        self._retriever = retriever
        self._reranker = reranker
        self._settings = settings or get_settings()

    # ─── Synthesis (Llama-3-70B) ───────────────────────────────────────────
    async def _synthesize(
        self,
        raw_log: str,
        documents: List[RetrievedDocument],
        target: Optional[str] = None,
    ) -> str:
        """Generate the mitigation guide grounded in the reranked documents."""
        target_block = (
            f"TARGET PLATFORM: {target.strip()}\n"
            "Tailor every remediation step and terminal command to this "
            "platform's tooling and conventions.\n\n"
            if target and target.strip()
            else ""
        )
        user_prompt = (
            f"RAW LOG:\n\"\"\"{raw_log.strip()}\"\"\"\n\n"
            f"{target_block}"
            f"SOURCE DOCUMENTS:\n{_format_sources(documents)}\n\n"
            "Produce the incident-response mitigation guide now."
        )
        response = await self._client.chat.completions.create(
            model=self._settings.llm_synth_model,
            temperature=0.2,
            max_tokens=1536,
            messages=[
                {"role": "system", "content": _SYNTH_SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
        )
        return (response.choices[0].message.content or "").strip()

    # ─── Validation (Llama-3-8B) ───────────────────────────────────────────
    async def _validate(
        self,
        raw_log: str,
        guide: str,
        documents: List[RetrievedDocument],
    ) -> ValidationResult:
        """Binary PASS/FAIL grounding + utility evaluation of the guide."""
        user_prompt = (
            f"RAW LOG:\n\"\"\"{raw_log.strip()}\"\"\"\n\n"
            f"SOURCE DOCUMENTS:\n{_format_sources(documents)}\n\n"
            f"GENERATED GUIDE:\n\"\"\"{guide.strip()}\"\"\"\n\n"
            "Evaluate now. Return only the JSON verdict."
        )
        response = await self._client.chat.completions.create(
            model=self._settings.llm_fast_model,
            temperature=0.0,
            max_tokens=512,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": _VALIDATOR_SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
        )
        content = response.choices[0].message.content or ""
        return self._parse_validation(content)

    @staticmethod
    def _parse_validation(content: str) -> ValidationResult:
        """Parse validator JSON with a conservative (FAIL) fallback."""
        try:
            payload = json.loads(content)
            grounding_ok = bool(payload.get("grounding_ok", False))
            utility_ok = bool(payload.get("utility_ok", False))
            reasoning = str(payload.get("reasoning", "")).strip()
            # Trust both flags; derive verdict defensively to stay consistent.
            verdict = "PASS" if (grounding_ok and utility_ok) else "FAIL"
            # Honor an explicit FAIL verdict even if flags disagree.
            if str(payload.get("verdict", "")).upper() == "FAIL":
                verdict = "FAIL"
            return ValidationResult(
                verdict=verdict,  # type: ignore[arg-type]
                grounding_ok=grounding_ok,
                utility_ok=utility_ok,
                reasoning=reasoning or "No reasoning provided by evaluator.",
            )
        except (json.JSONDecodeError, TypeError, ValueError):
            return ValidationResult(
                verdict="FAIL",
                grounding_ok=False,
                utility_ok=False,
                reasoning=(
                    "Validator returned unparseable output; treating as FAIL "
                    "to trigger a self-correction retry."
                ),
            )

    # ─── Closed-loop public entrypoint ─────────────────────────────────────
    async def run(
        self, raw_log: str, target: Optional[str] = None
    ) -> AnalyzeResponse:
        """Execute the full agentic pipeline with self-correction.

        Runs up to ``max_retries`` iterations. Returns immediately on the first
        PASS; otherwise returns the final attempt's output flagged with a
        structural warning. ``target`` is an optional operator-selected platform
        hint that tailors the synthesized remediation commands.
        """
        max_retries = self._settings.max_retries
        feedback: Optional[str] = None

        # State of the most recent (best-available) attempt.
        last_rewrite: Optional[RewriteResult] = None
        last_guide: str = ""
        last_validation: Optional[ValidationResult] = None
        last_documents: List[RetrievedDocument] = []

        for attempt in range(1, max_retries + 1):
            rewrite = await self._rewriter.rewrite(raw_log, feedback)
            fused_documents = await self._retriever.search(rewrite)
            top_documents = await self._reranker.rerank(
                rewrite.semantic_query, fused_documents
            )
            guide = await self._synthesize(raw_log, top_documents, target)
            validation = await self._validate(raw_log, guide, top_documents)

            # Record this attempt as best-available.
            last_rewrite = rewrite
            last_guide = guide
            last_validation = validation
            last_documents = top_documents

            if validation.verdict == "PASS":
                return self._build_response(
                    rewrite=rewrite,
                    guide=guide,
                    validation=validation,
                    documents=top_documents,
                    retries_used=attempt,
                    warning=None,
                )

            # FAIL → feed reasoning back into the rewriter for the next loop.
            feedback = validation.reasoning

        # Retries exhausted without a PASS — return best-available + warning.
        assert last_rewrite is not None and last_validation is not None
        warning = (
            f"Self-correction loop exhausted {max_retries} retries without "
            f"passing validation. Returning best-available output. Last "
            f"validator reasoning: {last_validation.reasoning}"
        )
        return self._build_response(
            rewrite=last_rewrite,
            guide=last_guide,
            validation=last_validation,
            documents=last_documents,
            retries_used=max_retries,
            warning=warning,
        )

    @staticmethod
    def _build_response(
        *,
        rewrite: RewriteResult,
        guide: str,
        validation: ValidationResult,
        documents: List[RetrievedDocument],
        retries_used: int,
        warning: Optional[str],
    ) -> AnalyzeResponse:
        """Assemble the public ``AnalyzeResponse`` with source citations."""
        sources: List[SourceCitation] = [
            SourceCitation(
                id=doc.id,
                source=str(doc.metadata.get("source", "UNKNOWN")),
                text=doc.text,
                rerank_score=doc.rerank_score,
                metadata=doc.metadata,
            )
            for doc in documents
        ]
        return AnalyzeResponse(
            incident_report=guide,
            semantic_query=rewrite.semantic_query,
            exact_keywords=rewrite.exact_keywords,
            validation=validation,
            retries_used=retries_used,
            warning=warning,
            sources=sources,
        )
