"""AegisMind RAG — FastAPI application entry point.

Wires the four service modules into a single agentic incident-response endpoint.
Heavy resources (Qdrant client, FastEmbed models, cross-encoder, Groq client)
are constructed once during the lifespan startup and shared across requests.

Run:
    uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncIterator, Dict

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from groq import AsyncGroq
from sentence_transformers import CrossEncoder

from app.config import Settings, get_settings
from app.database.connection import (
    build_async_client,
    close_client,
    ensure_collection,
)
from app.embeddings import EmbeddingService
from app.models import (
    AnalyzeRequest,
    AnalyzeResponse,
    ChatRequest,
    ChatResponse,
)
from app.services.assistant import Assistant
from app.services.generator import Auditor
from app.services.reranker import Reranker
from app.services.retriever import Retriever
from app.services.rewriter import Rewriter


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Construct and tear down all shared, long-lived resources."""
    settings: Settings = get_settings()

    # ─── Construct shared resources ────────────────────────────────────────
    qdrant_client = build_async_client(settings)
    await ensure_collection(qdrant_client, settings)

    embedder = EmbeddingService(
        dense_model=settings.dense_model,
        sparse_model=settings.sparse_model,
    )
    cross_encoder = CrossEncoder(settings.reranker_model)
    groq_client = AsyncGroq(
        api_key=settings.groq_api_key,
        timeout=settings.groq_timeout_seconds,
    )

    # ─── Compose the service graph ─────────────────────────────────────────
    rewriter = Rewriter(client=groq_client, settings=settings)
    retriever = Retriever(
        client=qdrant_client, embedder=embedder, settings=settings
    )
    reranker = Reranker(model=cross_encoder, settings=settings)
    auditor = Auditor(
        client=groq_client,
        rewriter=rewriter,
        retriever=retriever,
        reranker=reranker,
        settings=settings,
    )
    assistant = Assistant(client=groq_client, settings=settings)

    # ─── Publish to application state ──────────────────────────────────────
    app.state.settings = settings
    app.state.qdrant_client = qdrant_client
    app.state.embedder = embedder
    app.state.groq_client = groq_client
    app.state.auditor = auditor
    app.state.assistant = assistant

    try:
        yield
    finally:
        await close_client(qdrant_client)
        await groq_client.close()


def create_app() -> FastAPI:
    """Application factory."""
    settings = get_settings()
    app = FastAPI(
        title="AegisMind RAG",
        description=(
            "Autonomous, agentic Cyber Threat Intelligence & Incident Response "
            "Engine. Hybrid RRF retrieval + cross-encoder reranking + "
            "self-correcting LLM synthesis."
        ),
        version="1.0.0",
        lifespan=lifespan,
    )

    # CORS: the frontend (Netlify) is a different origin than the backend
    # (Hugging Face Spaces), so cross-origin requests must be allowed. We do
    # NOT use cookies/credentials, so allow_credentials stays False — which is
    # what makes a wildcard origin valid. Lock CORS_ORIGINS to your Netlify URL
    # in production for tighter security.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    _register_routes(app)
    return app


def _register_routes(app: FastAPI) -> None:
    """Attach HTTP routes to the application."""

    @app.get("/health", tags=["system"])
    async def health() -> Dict[str, str]:
        """Liveness probe."""
        return {"status": "ok", "service": "AegisMind RAG"}

    @app.get("/ready", tags=["system"])
    async def ready(request: Request) -> Dict[str, object]:
        """Readiness probe — confirms Qdrant collection is reachable + populated."""
        settings: Settings = request.app.state.settings
        client = request.app.state.qdrant_client
        try:
            count = await client.count(
                collection_name=settings.qdrant_collection, exact=True
            )
        except Exception as exc:  # noqa: BLE001 — surface the cause to the caller.
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Qdrant not ready: {exc}",
            ) from exc
        return {
            "status": "ready",
            "collection": settings.qdrant_collection,
            "points": count.count,
        }

    @app.post(
        "/analyze",
        response_model=AnalyzeResponse,
        tags=["analysis"],
        summary="Triage a raw security log into a grounded incident-response guide.",
    )
    async def analyze(
        payload: AnalyzeRequest, request: Request
    ) -> AnalyzeResponse:
        """Run the full agentic pipeline on a raw log line."""
        auditor: Auditor = request.app.state.auditor
        try:
            return await auditor.run(payload.log, payload.target)
        except Exception as exc:  # noqa: BLE001 — convert to a clean 502.
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Pipeline failure: {exc}",
            ) from exc

    @app.post(
        "/chat",
        response_model=ChatResponse,
        tags=["analysis"],
        summary="Ask the AegisMind Assistant about the current analysis.",
    )
    async def chat(payload: ChatRequest, request: Request) -> ChatResponse:
        """Context-aware explainer over the current incident + the system."""
        assistant: Assistant = request.app.state.assistant
        try:
            reply = await assistant.reply(
                messages=payload.messages,
                report=payload.report,
                log=payload.log,
                sources=payload.sources,
            )
            return ChatResponse(reply=reply)
        except Exception as exc:  # noqa: BLE001 — convert to a clean 502.
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Assistant failure: {exc}",
            ) from exc


app: FastAPI = create_app()
