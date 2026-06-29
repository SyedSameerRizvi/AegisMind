"""The Detective Module — Hybrid Reciprocal Rank Fusion search engine.

Executes a dense semantic search and a sparse BM25 keyword search against the
Qdrant ``threat_intel`` collection *concurrently* via ``asyncio.gather``, then
fuses the two ranked lists with Reciprocal Rank Fusion (RRF):

    Score(d) = 1 / (k + dense_rank) + 1 / (k + sparse_rank)     (k = 60)

Documents present in only one list contribute only that list's term. The top
``fused_limit`` (default 20) documents are returned.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional, Tuple

from qdrant_client import AsyncQdrantClient
from qdrant_client.http import models as qmodels

from app.config import Settings, get_settings
from app.embeddings import EmbeddingService
from app.models import RetrievedDocument, RewriteResult


class Retriever:
    """Hybrid dense + sparse retriever with RRF fusion."""

    def __init__(
        self,
        client: AsyncQdrantClient,
        embedder: EmbeddingService,
        settings: Optional[Settings] = None,
    ) -> None:
        self._client = client
        self._embedder = embedder
        self._settings = settings or get_settings()

    # ─── Individual search legs ────────────────────────────────────────────
    async def _dense_search(self, semantic_query: str) -> List[qmodels.ScoredPoint]:
        """Dense vector search using the semantic query."""
        dense_vector = await self._embedder.embed_dense(semantic_query)
        response = await self._client.query_points(
            collection_name=self._settings.qdrant_collection,
            query=dense_vector,
            using=self._settings.dense_vector_name,
            limit=self._settings.dense_search_limit,
            with_payload=True,
        )
        return list(response.points)

    async def _sparse_search(self, keyword_query: str) -> List[qmodels.ScoredPoint]:
        """Sparse (BM25) vector search using the exact keywords."""
        if not keyword_query.strip():
            return []
        sparse_indices, sparse_values = await self._embedder.embed_sparse(
            keyword_query
        )
        if not sparse_indices:
            return []
        response = await self._client.query_points(
            collection_name=self._settings.qdrant_collection,
            query=qmodels.SparseVector(
                indices=sparse_indices, values=sparse_values
            ),
            using=self._settings.sparse_vector_name,
            limit=self._settings.sparse_search_limit,
            with_payload=True,
        )
        return list(response.points)

    # ─── Public hybrid entrypoint ──────────────────────────────────────────
    async def search(self, rewrite: RewriteResult) -> List[RetrievedDocument]:
        """Run both searches concurrently and fuse them with RRF."""
        dense_points, sparse_points = await self._gather_searches(rewrite)
        return self._reciprocal_rank_fusion(dense_points, sparse_points)

    async def _gather_searches(
        self, rewrite: RewriteResult
    ) -> Tuple[List[qmodels.ScoredPoint], List[qmodels.ScoredPoint]]:
        """Concurrently execute the dense and sparse search legs."""
        dense_points, sparse_points = await asyncio.gather(
            self._dense_search(rewrite.semantic_query),
            self._sparse_search(rewrite.keyword_string()),
        )
        return dense_points, sparse_points

    # ─── RRF fusion ─────────────────────────────────────────────────────────
    def _reciprocal_rank_fusion(
        self,
        dense_points: List[qmodels.ScoredPoint],
        sparse_points: List[qmodels.ScoredPoint],
    ) -> List[RetrievedDocument]:
        """Merge two ranked lists into a single fused, sorted document list."""
        k: int = self._settings.rrf_k

        # Accumulator keyed by the native feed id (from payload), preserving the
        # best-seen rank from each modality and the document body/metadata.
        fused: Dict[str, RetrievedDocument] = {}

        def _payload_of(point: qmodels.ScoredPoint) -> Dict[str, Any]:
            return point.payload or {}

        def _feed_id(point: qmodels.ScoredPoint) -> str:
            payload = _payload_of(point)
            # Prefer the human-readable id stored in payload; fall back to UUID.
            return str(payload.get("id", point.id))

        # ── Dense leg ──
        for idx, point in enumerate(dense_points):
            rank = idx + 1  # 1-based rank
            payload = _payload_of(point)
            feed_id = _feed_id(point)
            doc = fused.get(feed_id)
            if doc is None:
                doc = RetrievedDocument(
                    id=feed_id,
                    text=str(payload.get("text", "")),
                    metadata=dict(payload.get("metadata", {}) or {}),
                )
                fused[feed_id] = doc
            doc.dense_rank = rank
            doc.rrf_score += 1.0 / (k + rank)

        # ── Sparse leg ──
        for idx, point in enumerate(sparse_points):
            rank = idx + 1  # 1-based rank
            payload = _payload_of(point)
            feed_id = _feed_id(point)
            doc = fused.get(feed_id)
            if doc is None:
                doc = RetrievedDocument(
                    id=feed_id,
                    text=str(payload.get("text", "")),
                    metadata=dict(payload.get("metadata", {}) or {}),
                )
                fused[feed_id] = doc
            doc.sparse_rank = rank
            doc.rrf_score += 1.0 / (k + rank)

        # Sort by fused score descending; tie-break by id for determinism.
        ranked = sorted(
            fused.values(),
            key=lambda d: (-d.rrf_score, d.id),
        )
        return ranked[: self._settings.fused_limit]
