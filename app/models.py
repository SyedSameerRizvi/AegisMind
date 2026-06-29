"""Foundational Pydantic data models shared across the AegisMind pipeline.

These typed contracts flow between the four service modules:
Interpreter (rewriter) → Detective (retriever) → Filter (reranker) → Auditor
(generator). Every cross-module payload is modeled here for strict typing.
"""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


# ──────────────────────────────────────────────────────────────────────────
# Ingestion / source documents
# ──────────────────────────────────────────────────────────────────────────
class ThreatDocument(BaseModel):
    """A single threat-intelligence record as stored in Qdrant payloads."""

    id: str = Field(..., description="Native feed identifier, e.g. 'CVE-2026-1142'.")
    text: str = Field(..., description="Human-readable threat description (embedded).")
    metadata: Dict[str, Any] = Field(
        default_factory=dict,
        description="Source-specific structured metadata (severity, tactic, etc.).",
    )


# ──────────────────────────────────────────────────────────────────────────
# Interpreter (rewriter) output
# ──────────────────────────────────────────────────────────────────────────
class RewriteResult(BaseModel):
    """Cleaned, search-optimized query produced from a chaotic raw log."""

    semantic_query: str = Field(
        ...,
        description="Dense-search query — natural language threat signature.",
    )
    exact_keywords: List[str] = Field(
        default_factory=list,
        description="Sparse (BM25) keywords — exact technical tokens.",
    )

    def keyword_string(self) -> str:
        """Join exact keywords into a single space-delimited sparse query."""
        return " ".join(k.strip() for k in self.exact_keywords if k.strip())


# ──────────────────────────────────────────────────────────────────────────
# Detective (retriever) + Filter (reranker) documents
# ──────────────────────────────────────────────────────────────────────────
class RetrievedDocument(BaseModel):
    """A candidate document carrying provenance + scoring through the pipeline."""

    id: str
    text: str
    metadata: Dict[str, Any] = Field(default_factory=dict)

    dense_rank: Optional[int] = Field(
        default=None, description="1-based rank in the dense result set (None if absent)."
    )
    sparse_rank: Optional[int] = Field(
        default=None, description="1-based rank in the sparse result set (None if absent)."
    )
    rrf_score: float = Field(default=0.0, description="Reciprocal Rank Fusion score.")
    rerank_score: Optional[float] = Field(
        default=None, description="Cross-encoder relevance score (post-rerank)."
    )


# ──────────────────────────────────────────────────────────────────────────
# Auditor (generator) validation
# ──────────────────────────────────────────────────────────────────────────
class ValidationResult(BaseModel):
    """Binary self-correction verdict from the Llama-3-8B evaluator."""

    verdict: Literal["PASS", "FAIL"] = Field(
        ..., description="Overall gate outcome."
    )
    grounding_ok: bool = Field(
        ..., description="True if no unsupported facts/commands were detected."
    )
    utility_ok: bool = Field(
        ..., description="True if the guide is actionable for the isolated log."
    )
    reasoning: str = Field(
        default="",
        description="Evaluator rationale — fed back into the rewriter on FAIL.",
    )


# ──────────────────────────────────────────────────────────────────────────
# Public API contracts
# ──────────────────────────────────────────────────────────────────────────
class AnalyzeRequest(BaseModel):
    """Inbound request: a single raw firewall / system error log line."""

    log: str = Field(
        ...,
        min_length=1,
        description="Raw, chaotic log string to triage.",
        examples=[
            "Jun 28 16:40:12 server-node-01 kernel: [10423.11] openssl[4102]: "
            "segfault at 000000000000002b ip 00007f9c81b2"
        ],
    )
    target: Optional[str] = Field(
        default=None,
        description=(
            "Operator-selected target platform context (e.g. "
            "'Linux Enterprise Server'). Tailors remediation commands."
        ),
    )


class SourceCitation(BaseModel):
    """A compact citation of a source document used to ground the report."""

    id: str
    source: str
    text: str
    rerank_score: Optional[float] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


class AnalyzeResponse(BaseModel):
    """Final incident-response payload returned to the caller."""

    incident_report: str = Field(..., description="Synthesized mitigation guide.")
    semantic_query: str = Field(..., description="Final optimized semantic query used.")
    exact_keywords: List[str] = Field(default_factory=list)
    validation: ValidationResult
    retries_used: int = Field(..., description="Self-correction iterations executed.")
    warning: Optional[str] = Field(
        default=None,
        description="Set when the loop exhausted retries without passing validation.",
    )
    sources: List[SourceCitation] = Field(default_factory=list)


# ──────────────────────────────────────────────────────────────────────────
# Assistant chat
# ──────────────────────────────────────────────────────────────────────────
class ChatMessage(BaseModel):
    """A single turn in the assistant conversation."""

    role: Literal["user", "assistant"] = Field(
        ..., description="Who produced this turn."
    )
    content: str = Field(..., min_length=1)


class ChatRequest(BaseModel):
    """Inbound assistant request, optionally grounded in the current analysis."""

    messages: List[ChatMessage] = Field(
        ..., description="Conversation history, oldest first."
    )
    report: Optional[str] = Field(
        default=None, description="The current incident report (grounding)."
    )
    log: Optional[str] = Field(
        default=None, description="The raw log that was analyzed (grounding)."
    )
    sources: List[SourceCitation] = Field(
        default_factory=list,
        description="Retrieved source documents for the current analysis.",
    )


class ChatResponse(BaseModel):
    """Assistant reply."""

    reply: str
