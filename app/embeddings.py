"""FastEmbed embedding runtime — shared dense + sparse vectorizers.

Loading FastEmbed models is expensive (ONNX graph + tokenizer init), so a single
``EmbeddingService`` instance is created at application startup and reused. The
underlying FastEmbed calls are synchronous/CPU-bound, so every public method
offloads work to a worker thread via ``asyncio.to_thread`` to preserve the
fully-async I/O contract of the surrounding FastAPI service.
"""

from __future__ import annotations

import asyncio
from typing import List, Tuple

from fastembed import SparseTextEmbedding, TextEmbedding


class EmbeddingService:
    """Holds the dense (bge) and sparse (bm25) FastEmbed models."""

    def __init__(self, dense_model: str, sparse_model: str) -> None:
        self._dense_model_name: str = dense_model
        self._sparse_model_name: str = sparse_model
        # Eager construction — fail fast if a model name is invalid.
        self._dense: TextEmbedding = TextEmbedding(model_name=dense_model)
        self._sparse: SparseTextEmbedding = SparseTextEmbedding(model_name=sparse_model)

    # ─── Synchronous cores (run inside worker threads) ─────────────────────
    def _embed_dense_sync(self, texts: List[str]) -> List[List[float]]:
        """Return one dense float vector per input text."""
        vectors: List[List[float]] = []
        for embedding in self._dense.embed(texts):
            # FastEmbed yields numpy arrays; normalize to plain Python floats.
            vectors.append([float(value) for value in embedding.tolist()])
        return vectors

    def _embed_sparse_sync(
        self, texts: List[str]
    ) -> List[Tuple[List[int], List[float]]]:
        """Return one (indices, values) sparse pair per input text."""
        pairs: List[Tuple[List[int], List[float]]] = []
        for embedding in self._sparse.embed(texts):
            indices: List[int] = [int(i) for i in embedding.indices.tolist()]
            values: List[float] = [float(v) for v in embedding.values.tolist()]
            pairs.append((indices, values))
        return pairs

    # ─── Async public API ──────────────────────────────────────────────────
    async def embed_dense(self, text: str) -> List[float]:
        """Embed a single string into a dense vector."""
        result = await asyncio.to_thread(self._embed_dense_sync, [text])
        return result[0]

    async def embed_dense_batch(self, texts: List[str]) -> List[List[float]]:
        """Embed a batch of strings into dense vectors."""
        return await asyncio.to_thread(self._embed_dense_sync, texts)

    async def embed_sparse(self, text: str) -> Tuple[List[int], List[float]]:
        """Embed a single string into a sparse (indices, values) pair."""
        result = await asyncio.to_thread(self._embed_sparse_sync, [text])
        return result[0]

    async def embed_sparse_batch(
        self, texts: List[str]
    ) -> List[Tuple[List[int], List[float]]]:
        """Embed a batch of strings into sparse (indices, values) pairs."""
        return await asyncio.to_thread(self._embed_sparse_sync, texts)

    @property
    def dense_model_name(self) -> str:
        return self._dense_model_name

    @property
    def sparse_model_name(self) -> str:
        return self._sparse_model_name
