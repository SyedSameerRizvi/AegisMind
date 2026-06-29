"""Async Qdrant client lifecycle + collection schema verification.

A single ``AsyncQdrantClient`` is created per process. The ``threat_intel``
collection is provisioned with TWO named vectors:

  * ``dense``  — 384-dim BAAI/bge-small-en-v1.5 vectors (cosine distance)
  * ``bm25``   — native sparse vectors with IDF modifier (BM25 scoring)

This dual-vector layout is what enables the hybrid Dense + Sparse RRF search
implemented in ``app/services/retriever.py``.
"""

from __future__ import annotations

from typing import Optional

from qdrant_client import AsyncQdrantClient
from qdrant_client.http import models as qmodels

from app.config import Settings, get_settings


def build_async_client(settings: Optional[Settings] = None) -> AsyncQdrantClient:
    """Construct an ``AsyncQdrantClient`` from validated settings.

    If ``qdrant_local_path`` is set, Qdrant runs embedded in-process against
    on-disk storage (no server required). Otherwise it connects to the server
    at ``qdrant_url``.
    """
    cfg = settings or get_settings()
    if cfg.qdrant_local_path:
        return AsyncQdrantClient(path=cfg.qdrant_local_path)
    api_key: Optional[str] = cfg.qdrant_api_key or None
    return AsyncQdrantClient(url=cfg.qdrant_url, api_key=api_key)


async def collection_exists(client: AsyncQdrantClient, name: str) -> bool:
    """Return True if a collection with ``name`` already exists."""
    return await client.collection_exists(collection_name=name)


async def ensure_collection(
    client: AsyncQdrantClient,
    settings: Optional[Settings] = None,
    *,
    recreate: bool = False,
) -> None:
    """Verify (or create) the hybrid ``threat_intel`` collection schema.

    Args:
        client: Live async Qdrant client.
        settings: Optional settings override; falls back to the global singleton.
        recreate: When True, drop and rebuild the collection from scratch.
    """
    cfg = settings or get_settings()
    name = cfg.qdrant_collection

    exists = await collection_exists(client, name)

    if exists and recreate:
        await client.delete_collection(collection_name=name)
        exists = False

    if exists:
        # Schema verification: confirm the expected named vectors are present.
        await verify_schema(client, cfg)
        return

    sparse_params = (
        qmodels.SparseVectorParams(modifier=qmodels.Modifier.IDF)
        if cfg.qdrant_sparse_idf
        else qmodels.SparseVectorParams()
    )
    await client.create_collection(
        collection_name=name,
        vectors_config={
            cfg.dense_vector_name: qmodels.VectorParams(
                size=cfg.dense_vector_size,
                distance=qmodels.Distance.COSINE,
            )
        },
        sparse_vectors_config={cfg.sparse_vector_name: sparse_params},
    )


async def verify_schema(client: AsyncQdrantClient, settings: Settings) -> None:
    """Assert the live collection exposes the dense + sparse named vectors.

    Raises:
        RuntimeError: if the collection's vector configuration does not match
            the expected hybrid schema.
    """
    info = await client.get_collection(collection_name=settings.qdrant_collection)

    vectors_cfg = info.config.params.vectors
    sparse_cfg = info.config.params.sparse_vectors

    # Dense named vector must exist with the configured dimensionality.
    dense_ok = False
    if isinstance(vectors_cfg, dict):
        dense_params = vectors_cfg.get(settings.dense_vector_name)
        dense_ok = (
            dense_params is not None
            and getattr(dense_params, "size", None) == settings.dense_vector_size
        )

    sparse_ok = bool(
        isinstance(sparse_cfg, dict)
        and settings.sparse_vector_name in sparse_cfg
    )

    if not dense_ok:
        raise RuntimeError(
            f"Qdrant collection '{settings.qdrant_collection}' is missing a valid "
            f"dense named vector '{settings.dense_vector_name}' "
            f"(expected size {settings.dense_vector_size})."
        )
    if not sparse_ok:
        raise RuntimeError(
            f"Qdrant collection '{settings.qdrant_collection}' is missing the "
            f"sparse named vector '{settings.sparse_vector_name}'."
        )


async def close_client(client: AsyncQdrantClient) -> None:
    """Gracefully close the async Qdrant client."""
    await client.close()
