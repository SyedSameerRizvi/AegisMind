import React, { useCallback, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import IngestionConsole from "./components/IngestionConsole.jsx";
import PipelineMatrix from "./components/PipelineMatrix.jsx";
import SelfCorrectionConsole from "./components/SelfCorrectionConsole.jsx";
import RemediationEngine from "./components/RemediationEngine.jsx";
import AssistantChat from "./components/AssistantChat.jsx";
import { StatusDot } from "./components/Primitives.jsx";
import { ShieldPulseIcon } from "./lib/icons.jsx";
import {
  analyzeLog,
  buildRerankCards,
  buildStreams,
  buildTags,
  buildMatch,
  extractCommands,
} from "./lib/api.js";

const DEFAULT_LOG =
  "2026-06-28T16:42:01.402Z CRITICAL [node-auth-04] openssl_handshake: core dumped at memory block 0x00007f9c81b2, segmentation fault (SIGSEGV) in libc.so.6 during client negotiation.";

// Maps the segmented-button id → the human label sent to the backend.
const TARGET_LABELS = {
  linux: "Linux Enterprise Server",
  k8s: "Kubernetes Cluster Node",
  aws: "Cloud Native AWS Edge Gateway",
};

/* Pre-run placeholder visuals (dimmed while idle, replaced by live data). */
const PLACEHOLDER_TAGS = [
  { k: "component", v: "—" },
  { k: "fault", v: "—" },
  { k: "vector", v: "—" },
];
const PLACEHOLDER_STREAMS = [
  { dense: 0.4, sparse: 0.34 },
  { dense: 0.36, sparse: 0.3 },
  { dense: 0.3, sparse: 0.26 },
  { dense: 0.24, sparse: 0.22 },
];
const PLACEHOLDER_CARDS = [
  { id: "awaiting", label: "run inspection to retrieve", scoreLabel: "—", bar: 12 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Extract a handful of high-signal tokens from the live raw log (Step-1 left). */
function deriveTokens(log) {
  const raw = log
    .replace(/\n/g, " ")
    .split(/[\s,]+/)
    .map((w) => w.replace(/[.,;]$/, ""))
    .filter((w) => w && w.length > 3);
  const picks = raw.filter((w) => /[a-z0-9_/.]/i.test(w)).slice(0, 5);
  return picks.length ? picks : [log.slice(0, 18) || "raw_signal"];
}

export default function App() {
  const [rawLog, setRawLog] = useState(DEFAULT_LOG);
  const [target, setTarget] = useState("linux");
  const [kValue, setKValue] = useState(60);

  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const [latency, setLatency] = useState(null);

  const [statuses, setStatuses] = useState({
    translate: "idle",
    retrieve: "idle",
    rerank: "idle",
  });
  const [ticker, setTicker] = useState([]);
  const [activeStage, setActiveStage] = useState(0);
  const [retries, setRetries] = useState(1);
  const [revealed, setRevealed] = useState(false);

  // Live data state (populated from the /analyze response).
  const [tags, setTags] = useState(PLACEHOLDER_TAGS);
  const [streams, setStreams] = useState(PLACEHOLDER_STREAMS);
  const [rerankCards, setRerankCards] = useState(PLACEHOLDER_CARDS);
  const [report, setReport] = useState("");
  const [commands, setCommands] = useState("");
  const [match, setMatch] = useState([]);
  // Grounding context for the assistant chatbot.
  const [sources, setSources] = useState([]);
  const [analyzedLog, setAnalyzedLog] = useState("");

  const runToken = useRef(0);
  const tokens = useMemo(() => deriveTokens(rawLog), [rawLog]);

  const pushTick = useCallback((t, tag, msg, kind) => {
    setTicker((prev) => [
      ...prev,
      { id: `${t}-${tag}-${prev.length}`, t, tag, msg, kind },
    ]);
  }, []);

  const runPipeline = useCallback(async () => {
    if (running) return;
    const token = ++runToken.current;
    const alive = () => runToken.current === token;
    const t0 = performance.now();

    // reset
    setRunning(true);
    setError(null);
    setLatency(null);
    setRevealed(false);
    setTicker([]);
    setRetries(1);
    setActiveStage(0);
    setStatuses({ translate: "idle", retrieve: "idle", rerank: "idle" });

    // ── Animate the retrieval stages while the request is in flight ──
    pushTick(1, "[SIGNAL]", "Parsing raw log → claim tags…", "info");
    setStatuses((s) => ({ ...s, translate: "active" }));
    await sleep(420);
    if (!alive()) return;
    setStatuses((s) => ({ ...s, translate: "done", retrieve: "active" }));
    pushTick(2, "[FUSION]", `Hybrid RRF retrieval · k=${kValue}…`, "info");
    await sleep(420);
    if (!alive()) return;
    setStatuses((s) => ({ ...s, retrieve: "done", rerank: "active" }));
    pushTick(3, "[RERANK]", "Cross-encoder rescoring candidates…", "info");
    await sleep(420);
    if (!alive()) return;
    setStatuses((s) => ({ ...s, rerank: "done" }));
    pushTick(4, "[GEN]", "Llama-3-70B synthesis + grounding gate…", "info");

    // ── Real backend call ──
    let resp;
    try {
      resp = await analyzeLog({ log: rawLog, target: TARGET_LABELS[target] });
    } catch (e) {
      if (!alive()) return;
      const msg = String(e?.message || e);
      pushTick(5, "[ERROR]", `${msg} — is the backend running?`, "alert");
      setError(msg);
      setActiveStage(0);
      setStatuses({ translate: "idle", retrieve: "idle", rerank: "idle" });
      setRunning(false);
      return;
    }
    if (!alive()) return;

    setLatency(((performance.now() - t0) / 1000).toFixed(2));

    // ── Populate every panel from the live response ──
    setTags(buildTags(resp));
    setStreams(buildStreams(resp));
    setRerankCards(buildRerankCards(resp));
    setReport(resp.incident_report || "");
    setCommands(extractCommands(resp.incident_report || ""));
    setMatch(buildMatch(resp));
    setSources(resp.sources || []);
    setAnalyzedLog(rawLog);

    const verdict = resp.validation?.verdict;
    const usedRetries = resp.retries_used || 1;
    const semantic = (resp.semantic_query || "").slice(0, 64);
    setRetries(usedRetries);

    pushTick(5, "[QUERY]", `"${semantic}"`, "info");

    // ── Drive the self-correction timeline from the REAL outcome ──
    setActiveStage(1);
    pushTick(6, "[PASS 1]", "Grounding evaluation against sources…", "pass");
    await sleep(420);
    if (!alive()) return;

    if (usedRetries > 1 || verdict !== "PASS" || resp.warning) {
      pushTick(
        7,
        "[ALERT]",
        resp.validation?.grounding_ok === false
          ? "Ungrounded content detected — refining."
          : "Validation gate tripped — refining query.",
        "alert"
      );
      await sleep(420);
      if (!alive()) return;
      setActiveStage(2);
      pushTick(8, "[REWRITE]", `Adjusting search terms · retry ${usedRetries}…`, "rewrite");
      await sleep(420);
      if (!alive()) return;
    }

    setActiveStage(3);
    if (verdict === "PASS") {
      pushTick(9, "[PASS 2]", "Grounding verified — synthesis accepted.", "pass");
    } else {
      pushTick(9, "[WARN]", "Returned best-effort output (gate not fully passed).", "alert");
    }
    if (resp.validation?.reasoning) {
      pushTick(10, "[AUDIT]", resp.validation.reasoning.slice(0, 130), "info");
    }

    setRevealed(true);
    setRunning(false);
  }, [running, kValue, rawLog, target, pushTick]);

  return (
    <div className="mx-auto min-h-screen max-w-[1500px] p-5">
      <main className="flex min-w-0 flex-1 flex-col gap-5">
        {/* Top status bar */}
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-strong flex items-center justify-between px-6 py-4"
        >
          <div className="flex items-center gap-3.5">
            <div className="relative grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-fusion-400 to-fusion-600 text-white shadow-glow-cyan">
              <ShieldPulseIcon className="h-6 w-6" />
              <span className="absolute -right-0.5 -top-0.5 h-3 w-3 animate-pulseGlow rounded-full bg-fusion-300 ring-2 ring-white" />
            </div>
            <div>
              <p className="label-eyebrow">AegisMind · Threat Operations</p>
              <h1 className="text-xl font-bold tracking-tight text-slate-800">
                Operations Dashboard
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-5">
            <div className="hidden items-center gap-2 md:flex">
              <StatusDot color={error ? "bg-rose-400" : "bg-emerald-400"} pulse />
              <span className="text-xs font-medium text-slate-500">
                {error ? "Backend offline" : "Live engine"}
              </span>
            </div>
            <div className="hidden items-center gap-2 lg:flex">
              <span className="font-mono text-[11px] text-slate-400">latency</span>
              <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-fusion-300">
                {running ? "··· ms" : latency ? `${latency}s` : "—"}
              </span>
            </div>
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-fusion-400 to-fusion-600 font-bold text-white shadow-glow-soft">
              A
            </div>
          </div>
        </motion.header>

        {/* Backend error banner */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex items-center gap-3 rounded-2xl border border-rose-300/70 bg-rose-50/80 px-5 py-3"
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-rose-100 font-bold text-rose-600">
                !
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-rose-700">
                  Could not reach the AegisMind backend
                </p>
                <p className="truncate font-mono text-xs text-rose-500">
                  {error} · start it with{" "}
                  <span className="font-bold">
                    uvicorn app.main:app --port 8000
                  </span>
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dashboard grid */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="flex flex-col gap-5">
            <IngestionConsole
              rawLog={rawLog}
              onLogChange={setRawLog}
              target={target}
              onTargetChange={setTarget}
              onExecute={runPipeline}
              running={running}
            />
            <SelfCorrectionConsole
              ticker={ticker}
              activeStage={activeStage}
              retries={retries}
            />
            <RemediationEngine
              revealed={revealed}
              match={match}
              report={report}
              commands={commands}
            />
          </div>

          <div className="flex flex-col gap-5">
            <PipelineMatrix
              statuses={statuses}
              kValue={kValue}
              onKChange={setKValue}
              tokens={tokens}
              tags={tags}
              streams={streams}
              rerankCards={rerankCards}
            />
          </div>
        </div>

        <footer className="px-2 pb-2 text-center font-mono text-[10px] uppercase tracking-[0.3em] text-slate-400">
          AegisMind RAG · Cyber-Fusion Console · Qdrant × Groq × Cross-Encoder
        </footer>
      </main>

      {/* Floating context-aware explainer chatbot */}
      <AssistantChat
        report={report}
        log={analyzedLog}
        sources={sources}
        hasAnalysis={revealed}
      />
    </div>
  );
}
