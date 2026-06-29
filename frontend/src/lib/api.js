/**
 * AegisMind backend client.
 * Calls go through the Vite dev proxy (`/api/*` → http://127.0.0.1:8000),
 * so there are no CORS concerns in development.
 */

// In development, calls go to "/api" and Vite proxies them to the local
// backend. In production (Netlify), set VITE_API_BASE to the deployed backend
// URL (e.g. https://<user>-aegismind.hf.space) at build time.
const BASE = (import.meta.env.VITE_API_BASE || "/api").replace(/\/+$/, "");

/** POST /analyze — run the full agentic RAG pipeline on a raw log. */
export async function analyzeLog({ log, target }) {
  const res = await fetch(`${BASE}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ log, target: target || null }),
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body && body.detail) detail = body.detail;
    } catch {
      /* non-JSON error body */
    }
    throw new Error(detail);
  }
  return res.json();
}

/** GET /ready — readiness probe; resolves with point count or throws. */
export async function checkReady() {
  const res = await fetch(`${BASE}/ready`);
  if (!res.ok) throw new Error(`backend not ready (HTTP ${res.status})`);
  return res.json();
}

/** POST /chat — ask the assistant, optionally grounded in the current analysis. */
export async function chatWithAssistant({ messages, report, log, sources }) {
  const res = await fetch(`${BASE}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages,
      report: report || null,
      log: log || null,
      sources: sources || [],
    }),
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body && body.detail) detail = body.detail;
    } catch {
      /* non-JSON error body */
    }
    throw new Error(detail);
  }
  const data = await res.json();
  return data.reply;
}

/* ── Response → UI mapping helpers ─────────────────────────────────────── */

/** Sigmoid-normalize a raw cross-encoder logit into a 0–100 confidence. */
export function relevancePct(score) {
  if (score === null || score === undefined) return 50;
  const pct = 100 / (1 + Math.exp(-score));
  return Math.round(pct * 10) / 10;
}

/** First few words of a source's text → a compact card label. */
export function shortLabel(text) {
  if (!text) return "source document";
  const words = text.trim().split(/\s+/).slice(0, 6).join(" ");
  return words.replace(/[.,;:]$/, "");
}

/** Map API sources → reranker stack cards (sorted by cross-encoder score). */
export function buildRerankCards(resp) {
  const sources = [...(resp.sources || [])];
  const sorted = sources.sort(
    (a, b) => (b.rerank_score ?? -Infinity) - (a.rerank_score ?? -Infinity)
  );
  // Normalize bar widths within the returned set (relative ranking),
  // floored so even the weakest match shows a visible sliver.
  const scores = sorted.map((s) => s.rerank_score ?? 0);
  const max = Math.max(...scores, 0.0001);
  const min = Math.min(...scores, 0);
  const span = max - min || 1;
  return sorted.map((s) => {
    const raw = s.rerank_score ?? 0;
    const bar = Math.max(8, Math.round(((raw - min) / span) * 100));
    return {
      id: s.id,
      label: shortLabel(s.text),
      scoreLabel: relevancePct(raw).toFixed(1) + "%",
      bar,
    };
  });
}

/** Map API sources → 4 hybrid-fusion stream blocks (illustrative, real-driven). */
export function buildStreams(resp) {
  const cards = buildRerankCards(resp);
  const blocks = [];
  for (let i = 0; i < 4; i += 1) {
    const c = cards[i];
    const base = c ? c.bar / 100 : 0.18 + (3 - i) * 0.05;
    blocks.push({
      dense: Math.min(0.99, Math.max(0.12, base)),
      sparse: Math.min(0.99, Math.max(0.1, base * 0.9 + 0.05)),
    });
  }
  return blocks;
}

/** Map exact_keywords → Step-1 JSON claim tags. */
export function buildTags(resp) {
  const kws = (resp.exact_keywords || []).slice(0, 4);
  const keys = ["component", "fault", "vector", "context"];
  if (kws.length === 0) return [{ k: "signal", v: "unresolved" }];
  return kws.map((v, i) => ({ k: keys[i] || `term_${i + 1}`, v }));
}

/** Extract fenced bash/sh code blocks from the markdown report. */
export function extractCommands(report) {
  if (!report) return "";
  const blocks = [];
  const re = /```(?:bash|sh|shell)?\s*\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(report)) !== null) {
    const body = m[1].trim();
    if (body) blocks.push(body);
  }
  if (blocks.length) return blocks.join("\n\n");
  // Fallback: scan for command-looking lines.
  const lines = report
    .split("\n")
    .filter((l) => /^\s*(sudo|apt-get|yum|kubectl|systemctl|openssl|\$)/.test(l));
  return lines.join("\n");
}

/** Build the metadata chip row from the strongest grounded source. */
export function buildMatch(resp) {
  const sources = resp.sources || [];
  const nist =
    sources.find((s) => s.source === "NIST_NVD") || sources[0] || null;
  const meta = (nist && nist.metadata) || {};
  const verdict = resp.validation?.verdict || "—";
  const cvss =
    meta.cvss_score !== undefined && meta.cvss_score !== null
      ? `${meta.cvss_score} / 10`
      : meta.severity || meta.threat_level || "n/a";
  return [
    { label: "Top Match", value: nist ? nist.id : "—", accent: "text-rose-600" },
    { label: "Affected", value: meta.affected_component || "n/a" },
    { label: "CVSS", value: cvss, accent: "text-fusion-600" },
    {
      label: "Validation",
      value: verdict,
      accent: verdict === "PASS" ? "text-emerald-600" : "text-amber-600",
    },
  ];
}
