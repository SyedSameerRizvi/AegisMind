"""The Assistant — a context-aware explainer chatbot over the analysis.

Sits beside the main pipeline: given the current incident report and the
retrieved source documents, it answers an analyst's follow-up questions in
plain language ("what does this command do?", "why is this CRITICAL?",
"what is T1203?") and can also explain how AegisMind itself works.

It is grounded: when an analysis context is supplied, it must explain *that*
result and must not invent CVEs, commands, or facts beyond the sources.
"""

from __future__ import annotations

from typing import List, Optional

from groq import AsyncGroq

from app.config import Settings, get_settings
from app.models import ChatMessage, SourceCitation

_BASE_PERSONA = (
    "You are the AegisMind Assistant — a patient, expert cyber-threat-intel "
    "tutor embedded in an incident-response dashboard. You explain things "
    "clearly to a data-science student: plain words first, then precise detail, "
    "with short real-world analogies where helpful. Keep answers focused and "
    "reasonably concise (a few short paragraphs or a tight list). Use Markdown.\n\n"
    "You can explain two things:\n"
    "1. The CURRENT INCIDENT ANALYSIS (the report + retrieved sources below).\n"
    "2. How the AegisMind system works (hybrid retrieval, RRF, cross-encoder "
    "reranking, the self-correction loop).\n\n"
    "Grounding rules: when discussing the incident, base your answer on the "
    "provided report and sources. Never invent CVE numbers, version strings, or "
    "terminal commands that are not present in that context. If the user asks "
    "something the context cannot answer, say so plainly and explain what would "
    "be needed."
)


def _format_sources(sources: List[SourceCitation]) -> str:
    if not sources:
        return "(no sources retrieved yet)"
    blocks: List[str] = []
    for i, s in enumerate(sources, start=1):
        meta = ", ".join(f"{k}={v}" for k, v in (s.metadata or {}).items())
        blocks.append(f"[{i}] id={s.id} source={s.source}\n    {s.text}\n    meta: {meta}")
    return "\n".join(blocks)


class Assistant:
    """Conversational explainer backed by Groq."""

    def __init__(self, client: AsyncGroq, settings: Optional[Settings] = None) -> None:
        self._client = client
        self._settings = settings or get_settings()

    def _system_prompt(
        self,
        report: Optional[str],
        log: Optional[str],
        sources: List[SourceCitation],
    ) -> str:
        if not report and not log and not sources:
            context = (
                "\n\n[NO ANALYSIS YET] The analyst has not run an inspection. "
                "Answer general questions about AegisMind, RAG, or cyber threat "
                "intelligence, and invite them to run a deep inspection."
            )
        else:
            context = (
                "\n\n=== CURRENT INCIDENT CONTEXT ===\n"
                f"RAW LOG:\n{(log or '(not provided)').strip()}\n\n"
                f"SOURCE DOCUMENTS:\n{_format_sources(sources)}\n\n"
                f"GENERATED REPORT:\n{(report or '(not provided)').strip()}\n"
                "=== END CONTEXT ==="
            )
        return _BASE_PERSONA + context

    async def reply(
        self,
        messages: List[ChatMessage],
        report: Optional[str] = None,
        log: Optional[str] = None,
        sources: Optional[List[SourceCitation]] = None,
    ) -> str:
        """Produce the assistant's next reply given the conversation + context."""
        sources = sources or []
        chat_messages = [
            {"role": "system", "content": self._system_prompt(report, log, sources)}
        ]
        # Keep the last ~12 turns to bound prompt size.
        for m in messages[-12:]:
            chat_messages.append({"role": m.role, "content": m.content})

        response = await self._client.chat.completions.create(
            model=self._settings.llm_synth_model,
            temperature=0.4,
            max_tokens=900,
            messages=chat_messages,
        )
        return (response.choices[0].message.content or "").strip()
