"""Automated data-seeding pipeline for NIST, MITRE, and CISA threat feeds.

Run standalone to (re)build the ``threat_intel`` Qdrant collection and upsert
every threat document with both a dense (bge) and sparse (bm25) vector:

    python -m app.database.ingest_feeds            # idempotent upsert
    python -m app.database.ingest_feeds --recreate # drop + rebuild collection

Qdrant point IDs must be unsigned ints or UUIDs, so the human-readable feed
identifier (e.g. ``CVE-2026-1142``) is deterministically mapped to a UUIDv5 and
the original id is preserved inside the payload.
"""

from __future__ import annotations

import argparse
import asyncio
import uuid
from typing import Any, Dict, List

from qdrant_client import AsyncQdrantClient
from qdrant_client.http import models as qmodels

from app.config import Settings, get_settings
from app.database.connection import (
    build_async_client,
    close_client,
    ensure_collection,
)
from app.embeddings import EmbeddingService

# Stable namespace so the same feed id always maps to the same Qdrant point id.
_POINT_NAMESPACE = uuid.UUID("a3f1c2d4-5e6f-4a8b-9c0d-1e2f3a4b5c6d")


# ──────────────────────────────────────────────────────────────────────────
# Exact, structured threat-feed payloads
# ──────────────────────────────────────────────────────────────────────────
THREAT_FEEDS: List[Dict[str, Any]] = [
    # 1. NIST NVD
    {
        "id": "CVE-2026-1142",
        "text": (
            "A heap-based buffer overflow vulnerability was discovered in the "
            "OpenSSL toolkit version 3.4.0 during handshake parsing. An "
            "unauthenticated remote attacker can exploit this by sending a "
            "malformed TLS ClientHello payload, leading to arbitrary code "
            "execution or a denial of service (DoS) crash."
        ),
        "metadata": {
            "source": "NIST_NVD",
            "severity": "CRITICAL",
            "cvss_score": 9.8,
            "affected_component": "OpenSSL 3.4.0",
            "remediation": (
                "Upgrade to OpenSSL version 3.4.1 or apply patch-sec-1142.sh "
                "immediately."
            ),
        },
    },
    # 2. MITRE ATT&CK
    {
        "id": "T1203",
        "text": (
            "Exploitation for Client Execution. Adversaries may gain execution "
            "vulnerabilities within client applications to gain unauthorized "
            "system access. This technique involves tricking users into "
            "interacting with malicious files or parsing network payloads that "
            "trigger memory corruption flaws."
        ),
        "metadata": {
            "source": "MITRE_ATTACK",
            "tactic": "Execution",
            "platform": "Linux, Windows, macOS",
            "associated_groups": ["APT29", "CozyBear"],
        },
    },
    # 3. CISA Active Exploits
    {
        "id": "CISA-ALERT-09",
        "text": (
            "Active exploitation of OpenSSL memory corruption flaws observed in "
            "the wild targeting financial infrastructure clusters. Attackers are "
            "utilizing automated scanning scripts to locate exposed edge nodes "
            "utilizing OpenSSL 3.4.0 and injecting shellcode via the TLS layer."
        ),
        "metadata": {
            "source": "CISA_ALERTS",
            "threat_level": "HIGH",
            "date_added": "2026-06-25",
        },
    },
]


def _point_id_for(feed_id: str) -> str:
    """Map a human-readable feed id to a deterministic UUIDv5 string."""
    return str(uuid.uuid5(_POINT_NAMESPACE, feed_id))


async def build_points(
    feeds: List[Dict[str, Any]],
    embedder: EmbeddingService,
    settings: Settings,
) -> List[qmodels.PointStruct]:
    """Vectorize every feed document and assemble Qdrant point structs."""
    texts: List[str] = [doc["text"] for doc in feeds]

    # Batch-embed both representations concurrently.
    dense_vectors, sparse_pairs = await asyncio.gather(
        embedder.embed_dense_batch(texts),
        embedder.embed_sparse_batch(texts),
    )

    points: List[qmodels.PointStruct] = []
    for doc, dense_vec, (sparse_indices, sparse_values) in zip(
        feeds, dense_vectors, sparse_pairs
    ):
        points.append(
            qmodels.PointStruct(
                id=_point_id_for(doc["id"]),
                vector={
                    settings.dense_vector_name: dense_vec,
                    settings.sparse_vector_name: qmodels.SparseVector(
                        indices=sparse_indices,
                        values=sparse_values,
                    ),
                },
                payload={
                    "id": doc["id"],
                    "text": doc["text"],
                    "metadata": doc["metadata"],
                },
            )
        )
    return points


async def ingest(
    *,
    recreate: bool = False,
    settings: Settings | None = None,
    client: AsyncQdrantClient | None = None,
    embedder: EmbeddingService | None = None,
) -> int:
    """Provision the collection and upsert all threat feeds.

    Returns:
        The number of points upserted.
    """
    cfg = settings or get_settings()

    owns_client = client is None
    qdrant = client or build_async_client(cfg)
    active_embedder = embedder or EmbeddingService(
        dense_model=cfg.dense_model, sparse_model=cfg.sparse_model
    )

    try:
        await ensure_collection(qdrant, cfg, recreate=recreate)
        points = await build_points(THREAT_FEEDS, active_embedder, cfg)
        await qdrant.upsert(
            collection_name=cfg.qdrant_collection,
            points=points,
            wait=True,
        )
        count = await qdrant.count(
            collection_name=cfg.qdrant_collection, exact=True
        )
        print(
            f"[ingest] Upserted {len(points)} point(s) into "
            f"'{cfg.qdrant_collection}'. Collection now holds "
            f"{count.count} point(s)."
        )
        return len(points)
    finally:
        if owns_client:
            await close_client(qdrant)


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Seed AegisMind threat feeds.")
    parser.add_argument(
        "--recreate",
        action="store_true",
        help="Drop and rebuild the collection before seeding.",
    )
    return parser.parse_args()


def main() -> None:
    args = _parse_args()
    asyncio.run(ingest(recreate=args.recreate))


if __name__ == "__main__":
    main()
