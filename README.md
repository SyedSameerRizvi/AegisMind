# 🛡️ AegisMind RAG

> An autonomous, agentic **Cyber Threat Intelligence & Incident Response** engine. Paste a cryptic security log → get a **grounded, self-verified** remediation guide in seconds.

<p align="center">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-async-009688?logo=fastapi&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black">
  <img alt="Qdrant" src="https://img.shields.io/badge/Qdrant-vector%20DB-DC244C">
  <img alt="Groq" src="https://img.shields.io/badge/Groq-LLM%20inference-F55036">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-deployed-2496ED?logo=docker&logoColor=white">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-green">
</p>

**🔗 Live demo:** [aegismind-secops.netlify.app](https://aegismind-secops.netlify.app) &nbsp;·&nbsp; **API:** [ssar1-aegismind.hf.space](https://ssar1-aegismind.hf.space)

> ⏳ The backend runs on a free Hugging Face Space that sleeps after inactivity — the first request may take ~30s to wake.

---

## The problem

When a system breaks or is attacked, engineers face a **cryptic error log** like:

```
openssl_handshake: core dumped at 0x00007f9c81b2, segmentation fault (SIGSEGV) in libc.so.6
```

Responding means manually decoding it, cross-referencing **three separate threat databases** (NIST NVD, MITRE ATT&CK, CISA), judging severity, and writing the fix. Slow, expertise-heavy, and error-prone during a live incident.

**AegisMind automates that entire workflow in ~2 seconds — and refuses to hallucinate fake fixes.**

## What it is

A **Retrieval-Augmented Generation (RAG)** system that answers *only* from retrieved threat-intelligence documents, then **fact-checks its own answer** before returning it. A normal LLM might confidently invent a dangerous `sudo` command; AegisMind won't show you a command it can't trace back to a vetted source.

---

## 🏗️ Architecture

```mermaid
flowchart TD
    A["🧑 Analyst pastes raw log"] --> B["FastAPI /analyze<br/>(async)"]
    B --> C["1 · Interpreter<br/>Llama-3.1-8b rewriter<br/>cleans log → query"]
    C -->|"semantic_query + keywords"| D{"2 · Hybrid Retrieval<br/>asyncio.gather"}
    D -->|semantic| E["Dense search<br/>bge-small (meaning)"]
    D -->|keywords| F["Sparse search<br/>BM25 (exact terms)"]
    E -->|ranked list| G["3 · RRF Fusion<br/>k=60 → top 20"]
    F -->|ranked list| G
    G --> H["4 · Cross-Encoder Rerank<br/>MiniLM → top 5"]
    H --> I["5 · Auditor<br/>Llama-3.3-70b synthesize"]
    I -->|draft| J{"Validator (Llama-3.1-8b)<br/>grounded? useful?"}
    J -->|PASS ✅| K["📋 Verified guide<br/>+ sources + verdict"]
    J -->|FAIL ❌ retry < 3| C
    K --> A

    subgraph DB["🗄️ Qdrant · threat_intel"]
        E
        F
    end
```

### The pipeline, phase by phase
| Phase | Module | Role |
|-------|--------|------|
| **1 · Interpreter** | `services/rewriter.py` | Strips log noise (timestamps, PIDs, addresses) → clean `semantic_query` + `exact_keywords` |
| **2 · Detective** | `services/retriever.py` | Runs dense (meaning) + sparse (BM25 keyword) search **concurrently**, fuses with **Reciprocal Rank Fusion** |
| **3 · Filter** | `services/reranker.py` | Cross-encoder re-scores the top 20 → keeps the best 5 (precision) |
| **4 · Auditor** | `services/generator.py` | Llama-3-70B writes the fix grounded in those 5 docs |
| **5 · Self-correction** | `services/generator.py` | A 2nd LLM checks for hallucinations + utility; on failure, re-queries (max 3 retries) |
| **Assistant** | `services/assistant.py` | Context-aware chatbot that explains the result and the system |

> **Why hybrid + RRF?** Security data mixes prose ("memory corruption during TLS handshake" → needs *meaning* search) with exact identifiers (`CVE-2026-1142`, `libc.so.6` → need *keyword* search). RRF merges both rankings fairly: `score(d) = 1/(60 + rank_dense) + 1/(60 + rank_sparse)`.

---

## 🧰 Tech stack

| Layer | Choice | Why |
|-------|--------|-----|
| API | **FastAPI** (async) | Non-blocking I/O; concurrent dense+sparse search via `asyncio.gather` |
| Vector DB | **Qdrant** (embedded) | Native dense **and** sparse vectors in one store; fast nearest-neighbor search |
| Embeddings | **FastEmbed** — `bge-small-en-v1.5` + `bm25` | Lightweight ONNX dense + sparse vectorizers |
| Reranker | **Cross-Encoder** `ms-marco-MiniLM-L-6-v2` | High-precision (query, doc) joint scoring |
| LLM | **Groq** — Llama-3.1-8b + Llama-3.3-70b | Sub-second inference makes the multi-call self-correction loop feasible |
| Frontend | **React + Vite + Tailwind + Framer Motion** | Animated "Cyber-Fusion" operations dashboard |

---

## ✨ Features

- **Agentic self-correction loop** — generates, validates grounding/utility, retries up to 3× before a flagged best-effort fallback.
- **Hybrid RRF retrieval** + cross-encoder reranking (recall → precision cascade).
- **Live operations dashboard** — watch the pipeline animate stage by stage, tune the RRF `k` factor, inspect reranked matches.
- **Context-aware chatbot** — ask follow-ups about the incident or how the system works.
- **Grounded output** — the validator blocks any command/fact not supported by the retrieved sources.

---

## 📁 Project structure

```
secops-rag/
├── app/
│   ├── main.py              # FastAPI app + routes (/analyze, /chat, /health, /ready)
│   ├── config.py            # Pydantic-Settings (env validation)
│   ├── models.py            # Typed request/response contracts
│   ├── embeddings.py        # FastEmbed dense + sparse runtime
│   ├── database/
│   │   ├── connection.py    # Async Qdrant client + schema verification
│   │   └── ingest_feeds.py  # Seeds NIST / MITRE / CISA threat feeds
│   └── services/
│       ├── rewriter.py      # Interpreter
│       ├── retriever.py     # Hybrid RRF engine
│       ├── reranker.py      # Cross-encoder filter
│       ├── generator.py     # Auditor + self-correction loop
│       └── assistant.py     # Chatbot
├── frontend/                # React + Vite dashboard
├── scripts/download_models.py
├── Dockerfile               # Backend image (bakes models + seeded Qdrant)
├── netlify.toml             # Frontend hosting config
└── DEPLOYMENT.md            # Full deploy guide (Netlify + Hugging Face Spaces)
```

---

## 🚀 Local development

### Backend
```bash
cd secops-rag
python -m venv .venv && source .venv/Scripts/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env          # add your GROQ_API_KEY (https://console.groq.com/keys)
python -m app.database.ingest_feeds --recreate
uvicorn app.main:app --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev                   # http://localhost:5173 (proxies /api → :8000)
```

---

## ☁️ Deployment

Split deployment — **frontend on Netlify**, **backend on Hugging Face Spaces** (Docker). Full step-by-step in **[DEPLOYMENT.md](DEPLOYMENT.md)**.

---

## 📝 Notes

- The threat feeds (`CVE-2026-1142`, etc.) are a **synthetic demo dataset** modeling a realistic OpenSSL pre-auth memory-corruption scenario. The architecture is built to ingest real NVD/MITRE/CISA records.
- **Proof of concept** — production use would add authentication, rate limiting, a larger live knowledge base, and human-in-the-loop guardrails (the "Deploy Hotfix" action is intentionally a simulation).

## License

MIT
