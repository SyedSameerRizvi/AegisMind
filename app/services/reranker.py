"""The Filtering Module — Cross-Encoder relevance reranking.

Receives the fused top-N documents from the Detective and rescores each with a
HuggingFace cross-encoder (``sentence-transformers/ms-marco-MiniLM-L-6-v2``),
which jointly encodes (query, document) pairs for true semantic relevance —
far more precise than the bi-encoder retrieval scores. Documents are resorted
by cross-encoder score and truncated to the top ``rerank_top_k`` (default 5).

The cross-encoder is a synchronous, CPU/GPU-bound PyTorch model, so prediction
is offloaded to a worker thread to honor the async I/O contract.
"""

from __future__ import annotations

import asyncio
from typing import List, Optional

from sentence_transformers import CrossEncoder

from app.config import Settings, get_settings
from app.models import RetrievedDocument


class Reranker:
    """Cross-encoder reranking filter."""

    def __init__(
        self,
        model: Optional[CrossEncoder] = None,
        settings: Optional[Settings] = None,
    ) -> None:
        self._settings = settings or get_settings()
        # Lazy/eager: accept an injected model (shared at startup) or build one.
        self._model: CrossEncoder = model or CrossEncoder(
            self._settings.reranker_model
        )

    def _predict_sync(self, pairs: List[List[str]]) -> List[float]:
        """Run the blocking cross-encoder prediction over (query, doc) pairs."""
        if not pairs:
            return []
        scores = self._model.predict(pairs)
        # CrossEncoder.predict returns a numpy array of floats.
        return [float(s) for s in scores]

    async def rerank(
        self,
        query: str,
        documents: List[RetrievedDocument],
    ) -> List[RetrievedDocument]:
        """Rescore + resort documents, returning only the top ``rerank_top_k``.

        Args:
            query: The user-facing query (the optimized semantic query).
            documents: Fused candidate documents from the retriever.

        Returns:
            The ``rerank_top_k`` most relevant documents, sorted descending by
            cross-encoder score, each annotated with its ``rerank_score``.
        """
        if not documents:
            return []

        pairs: List[List[str]] = [[query, doc.text] for doc in documents]
        scores = await asyncio.to_thread(self._predict_sync, pairs)

        for doc, score in zip(documents, scores):
            doc.rerank_score = score

        resorted = sorted(
            documents,
            key=lambda d: (
                d.rerank_score if d.rerank_score is not None else float("-inf")
            ),
            reverse=True,
        )
        return resorted[: self._settings.rerank_top_k]
