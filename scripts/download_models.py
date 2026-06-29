"""Pre-download all ML models at image-build time.

Baking the dense (bge), sparse (bm25), and cross-encoder models into the Docker
image means the container starts fast and never depends on model downloads
succeeding at runtime. Invoked from the Dockerfile.
"""

from __future__ import annotations

from app.config import get_settings
from app.embeddings import EmbeddingService


def main() -> None:
    settings = get_settings()

    # Dense + sparse embedding models (FastEmbed) — constructing the service
    # triggers the model downloads into the cache.
    EmbeddingService(
        dense_model=settings.dense_model,
        sparse_model=settings.sparse_model,
    )
    print(f"[models] cached dense='{settings.dense_model}' sparse='{settings.sparse_model}'")

    # Cross-encoder reranker (HuggingFace / sentence-transformers).
    from sentence_transformers import CrossEncoder

    CrossEncoder(settings.reranker_model)
    print(f"[models] cached reranker='{settings.reranker_model}'")
    print("[models] all models cached successfully.")


if __name__ == "__main__":
    main()
