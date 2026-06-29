"""The Interpreter Module — query rewriting via Groq Llama-3-8B.

Transforms a chaotic, noisy firewall/system log line into a clean retrieval
contract: a natural-language ``semantic_query`` (for dense search) plus a list
of ``exact_keywords`` (for sparse BM25 search). Dynamic noise such as
timestamps, PIDs, memory addresses, and local IPs is stripped.

When the Auditor's self-correction loop fails, the validator's reasoning is fed
back in via ``correction_feedback`` so the rewriter can broaden or refocus the
search terms on the next iteration.
"""

from __future__ import annotations

import json
from typing import List, Optional

from groq import AsyncGroq

from app.config import Settings, get_settings
from app.models import RewriteResult

_SYSTEM_PROMPT = (
    "You are a senior cyber-threat-intelligence log triage engine. You convert "
    "raw, noisy system/firewall logs into precise search queries for a threat "
    "intelligence vector database. You strip all dynamic, non-diagnostic noise: "
    "timestamps, hostnames, process IDs, memory addresses, instruction pointers, "
    "and ephemeral local IP addresses. You isolate the durable technical error "
    "signature (the software, the fault class, the affected operation).\n\n"
    "You ALWAYS respond with a single minified JSON object and nothing else, "
    "matching exactly this schema:\n"
    '{"semantic_query": "<natural language threat description>", '
    '"exact_keywords": ["<token>", "<token>"]}\n\n'
    "Rules:\n"
    "- semantic_query: a concise natural-language description of the underlying "
    "vulnerability or attack technique implied by the log (no raw log noise).\n"
    "- exact_keywords: 2-8 lowercased, high-signal technical tokens "
    "(component names, fault types, protocols). No timestamps, no addresses.\n"
    "- Never invent CVE numbers or facts not implied by the log."
)


def _build_user_prompt(raw_log: str, correction_feedback: Optional[str]) -> str:
    """Compose the user-turn prompt, optionally injecting validator feedback."""
    parts: List[str] = [
        "Raw log to interpret:",
        f'"""{raw_log.strip()}"""',
    ]
    if correction_feedback:
        parts.append(
            "\nThe previous retrieval+synthesis attempt FAILED validation for "
            "this reason:\n"
            f'"""{correction_feedback.strip()}"""\n'
            "Adjust the search terms to fix this: broaden, add synonyms, or "
            "refocus on the missing technical concept. Return improved JSON."
        )
    return "\n".join(parts)


class Rewriter:
    """Interpreter service backed by the low-latency Groq model."""

    def __init__(
        self,
        client: AsyncGroq,
        settings: Optional[Settings] = None,
    ) -> None:
        self._client = client
        self._settings = settings or get_settings()

    async def rewrite(
        self,
        raw_log: str,
        correction_feedback: Optional[str] = None,
    ) -> RewriteResult:
        """Clean a raw log into a structured ``RewriteResult``.

        Falls back to a deterministic heuristic extraction if the model returns
        malformed JSON, guaranteeing the pipeline always receives a usable query.
        """
        response = await self._client.chat.completions.create(
            model=self._settings.llm_fast_model,
            temperature=0.1,
            max_tokens=512,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": _SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": _build_user_prompt(raw_log, correction_feedback),
                },
            ],
        )

        content = response.choices[0].message.content or ""
        return self._parse(content, raw_log)

    @staticmethod
    def _parse(content: str, raw_log: str) -> RewriteResult:
        """Parse model JSON into a validated ``RewriteResult`` with fallback."""
        try:
            payload = json.loads(content)
            semantic_query = str(payload.get("semantic_query", "")).strip()
            raw_keywords = payload.get("exact_keywords", [])
            keywords: List[str] = []
            if isinstance(raw_keywords, list):
                for item in raw_keywords:
                    token = str(item).strip().lower()
                    if token and token not in keywords:
                        keywords.append(token)
            if not semantic_query:
                semantic_query = _heuristic_semantic_query(raw_log)
            if not keywords:
                keywords = _heuristic_keywords(raw_log)
            return RewriteResult(
                semantic_query=semantic_query, exact_keywords=keywords
            )
        except (json.JSONDecodeError, TypeError, ValueError):
            return RewriteResult(
                semantic_query=_heuristic_semantic_query(raw_log),
                exact_keywords=_heuristic_keywords(raw_log),
            )


def _heuristic_semantic_query(raw_log: str) -> str:
    """Deterministic fallback semantic query when the LLM output is unusable."""
    cleaned = raw_log.strip()
    # Collapse whitespace; keep it as a best-effort natural query.
    return " ".join(cleaned.split())[:512] or "unknown security log signature"


def _heuristic_keywords(raw_log: str) -> List[str]:
    """Deterministic fallback keyword extraction (alphabetic high-signal tokens)."""
    tokens: List[str] = []
    current: List[str] = []
    for char in raw_log.lower():
        if char.isalpha():
            current.append(char)
        else:
            if current:
                word = "".join(current)
                current = []
                if len(word) >= 4 and word not in tokens:
                    tokens.append(word)
    if current:
        word = "".join(current)
        if len(word) >= 4 and word not in tokens:
            tokens.append(word)
    return tokens[:8] or ["security", "log", "error"]
