"""Strict environment configuration for AegisMind RAG.

Uses Pydantic Settings to validate every environment variable at import time.
A missing required secret (e.g. ``GROQ_API_KEY``) raises a ``ValidationError``
and aborts process boot — failing fast rather than failing mid-pipeline.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Annotated, List

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Fully validated runtime configuration sourced from the environment / .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
        # Defensively strip stray whitespace/tabs from env values (e.g. a model
        # id pasted with a leading tab) so they don't break API calls.
        str_strip_whitespace=True,
    )

    # ─── Groq LLM inference ────────────────────────────────────────────────
    groq_api_key: str = Field(
        ...,
        min_length=8,
        description="Groq API key. Required — process refuses to boot without it.",
    )
    llm_fast_model: str = Field(
        default="llama-3.1-8b-instant",
        description="Low-latency model for rewriter + validator loops (Llama-3 8B).",
    )
    llm_synth_model: str = Field(
        default="llama-3.3-70b-versatile",
        description="High-capability model for final synthesis (Llama-3 70B).",
    )
    groq_timeout_seconds: float = Field(default=60.0, gt=0)

    # ─── Qdrant vector database ────────────────────────────────────────────
    qdrant_url: str = Field(default="http://localhost:6333")
    qdrant_api_key: str = Field(default="")
    qdrant_collection: str = Field(default="threat_intel", min_length=1)
    # When set, run Qdrant in embedded local mode at this on-disk path instead
    # of connecting to a server (used when no Docker/server is available).
    qdrant_local_path: str = Field(default="")
    # IDF modifier on the sparse vector requires a Qdrant server; embedded
    # local mode does not support it, so it is disabled when running locally.
    qdrant_sparse_idf: bool = Field(default=True)

    # ─── Embedding models (FastEmbed) ──────────────────────────────────────
    dense_model: str = Field(default="BAAI/bge-small-en-v1.5")
    sparse_model: str = Field(default="Qdrant/bm25")
    dense_vector_size: int = Field(default=384, gt=0)

    # ─── Named vector identifiers inside the Qdrant collection ─────────────
    dense_vector_name: str = Field(default="dense")
    sparse_vector_name: str = Field(default="bm25")

    # ─── Reranker (HuggingFace cross-encoder) ──────────────────────────────
    # Canonical HuggingFace repo for the MS-MARCO MiniLM cross-encoder lives
    # under the ``cross-encoder/`` namespace (the ``sentence-transformers/``
    # variant does not exist on the Hub and returns 401).
    reranker_model: str = Field(
        default="cross-encoder/ms-marco-MiniLM-L-6-v2"
    )

    # ─── Hybrid retrieval / RRF tuning ─────────────────────────────────────
    rrf_k: int = Field(default=60, gt=0, description="RRF damping constant k.")
    dense_search_limit: int = Field(default=50, gt=0)
    sparse_search_limit: int = Field(default=50, gt=0)
    fused_limit: int = Field(default=20, gt=0, description="Top-N after RRF fusion.")
    rerank_top_k: int = Field(default=5, gt=0, description="Survivors after rerank.")

    # ─── Agentic self-correction loop ──────────────────────────────────────
    max_retries: int = Field(
        default=3,
        ge=1,
        description="Hard cap on Auditor self-correction iterations.",
    )

    # ─── API / CORS ────────────────────────────────────────────────────────
    # ``NoDecode`` disables pydantic-settings' eager JSON parsing so the
    # ``_split_cors`` validator can accept a plain comma-separated env string.
    cors_origins: Annotated[List[str], NoDecode] = Field(
        default_factory=lambda: ["*"]
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_cors(cls, value: object) -> object:
        """Allow CORS origins to be supplied as a comma-separated env string."""
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return ["*"]
            return [origin.strip() for origin in stripped.split(",") if origin.strip()]
        return value


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a process-wide singleton of validated settings."""
    return Settings()  # type: ignore[call-arg]


# Eagerly resolved module-level handle for convenient imports.
settings: Settings = get_settings()
