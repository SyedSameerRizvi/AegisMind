# ── AegisMind RAG backend — production image ───────────────────────────────
# Builds a self-contained FastAPI service with all ML models AND the seeded
# Qdrant collection baked in, so the container starts fast and needs no network
# for models at runtime (only the Groq API for inference).
#
# Designed for Hugging Face Spaces (Docker SDK, listens on 7860) but also works
# on Render, Railway, Fly.io, or any Docker host — they inject $PORT.

FROM python:3.11-slim

# libgomp1 is required by onnxruntime (FastEmbed) and PyTorch at runtime.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    # Make the `app` package importable when scripts are run by file path.
    PYTHONPATH=/app \
    # Persisted cache locations (kept in the image after the build steps).
    HF_HOME=/app/.cache/huggingface \
    FASTEMBED_CACHE_PATH=/app/.cache/fastembed \
    HF_HUB_DISABLE_SYMLINKS_WARNING=1 \
    # Run Qdrant embedded (no separate server); IDF needs a real server so off.
    QDRANT_LOCAL_PATH=/app/.qdrant_local \
    QDRANT_SPARSE_IDF=false

WORKDIR /app

# 1) Dependencies (cached layer — only re-runs when requirements change).
COPY requirements.txt .
RUN pip install -r requirements.txt

# 2) Application code + build scripts.
COPY app ./app
COPY scripts ./scripts

# 3) Bake models + seed the embedded Qdrant collection.
#    GROQ_API_KEY is required by config validation but NOT used here, so a
#    throwaway placeholder is passed inline (it is NOT persisted into the image).
RUN GROQ_API_KEY=build-placeholder-key python scripts/download_models.py \
    && GROQ_API_KEY=build-placeholder-key python -m app.database.ingest_feeds --recreate

# Hugging Face Spaces runs the container as UID 1000 (non-root). Make the
# runtime-writable dirs (embedded Qdrant + model caches) world-writable so the
# server can open them regardless of the runtime user.
RUN chmod -R 777 /app/.qdrant_local /app/.cache

# 4) Runtime. Hugging Face Spaces defaults to port 7860; other hosts set $PORT.
ENV PORT=7860
EXPOSE 7860
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
