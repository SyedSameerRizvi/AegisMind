# AegisMind RAG — Cyber-Fusion Dashboard

A React + Tailwind + Framer Motion operations console for the AegisMind RAG
engine. Design language: **Cyber-Fusion Light-Mode** — a warm light-gray canvas
layered with translucent cyan glassmorphism panels, glowing hairline borders,
and fluid micro-interactions.

## Run

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
npm run build    # production bundle in dist/
```

The Vite dev server proxies `/api/*` → `http://127.0.0.1:8000` (the FastAPI
backend), so the simulated pipeline can later be swapped for live `/analyze`
calls without CORS changes.

## Architecture

| File | Section |
|------|---------|
| `src/App.jsx` | Layout shell + the live pipeline orchestration state machine |
| `src/components/Sidebar.jsx` | Translucent cyber-glass nav with asymmetrical active glow |
| `src/components/IngestionConsole.jsx` | Monospace log intake, segmented target buttons, raised EXECUTE button |
| `src/components/PipelineMatrix.jsx` | 3-stage flow: log translation, hybrid RRF fusion (chrome `k` slider + data streams), reranker stack |
| `src/components/SelfCorrectionConsole.jsx` | Live audit ticker + horizontal correction-state timeline |
| `src/components/RemediationEngine.jsx` | Command-center output: highlighted shell panel + Copy / Dry-Run / Deploy controls |
| `src/components/Primitives.jsx` | `GlassPanel`, `SectionHeader`, `StatusDot` |
| `src/lib/icons.jsx` | Hand-drafted SVG line-art icon set |

## Interactivity

- **EXECUTE DEEP INSPECTION** drives a timed agentic run: translation → fusion →
  rerank → a simulated hallucination → automatic query rewrite (retry 2/3) →
  verified pass, streaming flags into the audit ticker and advancing the
  timeline.
- **RRF `k` slider** (10–100) live-rebalances the dense/BM25 fusion weights and
  the displayed fused scores.
- **Target segmented buttons**, **Copy**, **Dry-Run toggle**, and the multi-state
  **Deploy Hotfix** button are all wired to React handlers.
- The raw-log textarea feeds the Step-1 token extraction in real time.
