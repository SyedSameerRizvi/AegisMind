import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { GlassPanel, SectionHeader, StatusDot } from "./Primitives.jsx";
import { PipelineIcon, SignalIcon } from "../lib/icons.jsx";

/* ── status helpers ───────────────────────────────────────────────────── */
function StepBadge({ status, index }) {
  const map = {
    idle: { ring: "border-slate-300 text-slate-400", dot: "bg-slate-300" },
    active: {
      ring: "border-fusion-400 text-fusion-600 shadow-glow-soft",
      dot: "bg-fusion-400",
    },
    done: { ring: "border-emerald-400 text-emerald-600", dot: "bg-emerald-400" },
  };
  const s = map[status] || map.idle;
  return (
    <span
      className={`grid h-7 w-7 place-items-center rounded-lg border bg-white/70 font-mono text-xs font-bold ${s.ring}`}
    >
      {status === "done" ? "✓" : index}
    </span>
  );
}

function StepShell({ index, status, title, subtitle, children }) {
  return (
    <div
      className={`relative rounded-2xl border p-4 transition-colors duration-500 ${
        status === "active"
          ? "border-fusion-300/80 bg-white/55"
          : "border-slate-200/70 bg-white/35"
      }`}
    >
      <div className="mb-3 flex items-center gap-2.5">
        <StepBadge status={status} index={index} />
        <div className="leading-tight">
          <p className="text-sm font-semibold text-slate-800">{title}</p>
          <p className="text-[11px] text-slate-400">{subtitle}</p>
        </div>
        <span className="ml-auto">
          <StatusDot
            color={
              status === "done"
                ? "bg-emerald-400"
                : status === "active"
                ? "bg-fusion-400"
                : "bg-slate-300"
            }
            pulse={status === "active"}
          />
        </span>
      </div>
      {children}
    </div>
  );
}

/* ── Step 1 · Log Translation ─────────────────────────────────────────── */
function LogTranslation({ status, tokens, tags }) {
  const show = status !== "idle";
  return (
    <StepShell
      index={1}
      status={status}
      title="Log Translation"
      subtitle="Raw Signal → JSON claim tags"
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        {/* raw tokens */}
        <div className="space-y-1.5">
          {tokens.map((tk, i) => (
            <motion.div
              key={tk}
              initial={{ opacity: 0, x: -10 }}
              animate={show ? { opacity: 1, x: 0 } : { opacity: 0.35, x: -10 }}
              transition={{ delay: i * 0.08 }}
              className="truncate rounded-md border border-slate-200 bg-slate-50/80 px-2 py-1 font-mono text-[10px] text-slate-500"
            >
              {tk}
            </motion.div>
          ))}
        </div>

        {/* flow connector */}
        <div className="relative flex h-full w-10 items-center justify-center">
          <svg viewBox="0 0 40 80" className="h-full w-full">
            <defs>
              <linearGradient id="flow" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#a5f3fc" />
                <stop offset="100%" stopColor="#0891b2" />
              </linearGradient>
            </defs>
            {[16, 40, 64].map((y, i) => (
              <motion.path
                key={y}
                d={`M2 ${y} C 16 ${y}, 24 40, 38 40`}
                stroke="url(#flow)"
                strokeWidth="1.6"
                fill="none"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={
                  show
                    ? { pathLength: 1, opacity: 1 }
                    : { pathLength: 0, opacity: 0 }
                }
                transition={{ duration: 0.6, delay: 0.2 + i * 0.12 }}
              />
            ))}
            <circle cx="38" cy="40" r="3" fill="#06b6d4" />
          </svg>
        </div>

        {/* JSON claim tags */}
        <div className="space-y-1.5">
          {tags.map((tag, i) => (
            <motion.div
              key={tag.k}
              initial={{ opacity: 0, x: 10, scale: 0.96 }}
              animate={
                show
                  ? { opacity: 1, x: 0, scale: 1 }
                  : { opacity: 0.3, x: 10, scale: 0.96 }
              }
              transition={{ delay: 0.45 + i * 0.1 }}
              className="rounded-md border border-fusion-300/60 bg-fusion-50/70 px-2 py-1 font-mono text-[10px] shadow-glow-soft"
            >
              <span className="text-fusion-600">"{tag.k}"</span>
              <span className="text-slate-400">: </span>
              <span className="text-slate-700">"{tag.v}"</span>
            </motion.div>
          ))}
        </div>
      </div>
    </StepShell>
  );
}

/* ── Step 2 · Hybrid Retrieval Fusion ─────────────────────────────────── */
function HybridRetrieval({ status, kValue, onKChange, streams }) {
  const pct = ((kValue - 10) / 90) * 100;
  // k biases the dense/sparse overlap: higher k → flatter, more even fusion.
  const denseWeight = 0.5 + (100 - kValue) / 360; // ~0.5..0.75
  const sparseWeight = 1 - denseWeight;

  return (
    <StepShell
      index={2}
      status={status}
      title="Hybrid Retrieval Fusion"
      subtitle="Dense × BM25 · Reciprocal Rank Fusion"
    >
      {/* Chrome RRF slider */}
      <div className="mb-4 rounded-xl border border-slate-200/80 bg-white/50 px-3.5 py-3">
        <div className="flex items-center justify-between">
          <span className="label-eyebrow">RRF factor · k</span>
          <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-fusion-300 shadow-inner">
            {kValue}
          </span>
        </div>
        <div className="relative mt-3 h-8">
          {/* track */}
          <div className="absolute top-1/2 h-2 w-full -translate-y-1/2 rounded-full bg-gradient-to-r from-slate-200 to-slate-300 shadow-inner" />
          {/* fill */}
          <div
            className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-gradient-to-r from-fusion-300 to-fusion-600 shadow-glow-soft"
            style={{ width: `${pct}%` }}
          />
          {/* chrome thumb */}
          <div
            className="pointer-events-none absolute top-1/2 z-10 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-gradient-to-b from-slate-100 to-slate-300 shadow-[0_2px_8px_rgba(8,145,178,0.5)]"
            style={{ left: `${pct}%` }}
          >
            <span className="absolute inset-1 rounded-full bg-gradient-to-b from-white to-fusion-200" />
          </div>
          <input
            type="range"
            min={10}
            max={100}
            value={kValue}
            onChange={(e) => onKChange(Number(e.target.value))}
            className="absolute inset-0 z-20 w-full cursor-pointer opacity-0"
            aria-label="RRF k value"
          />
        </div>
        <div className="mt-1 flex justify-between font-mono text-[9px] text-slate-400">
          <span>10</span>
          <span>balanced fusion</span>
          <span>100</span>
        </div>
      </div>

      {/* 4 vertical data-stream blocks */}
      <div className="grid grid-cols-4 gap-2.5">
        {streams.map((s, i) => {
          const active = status !== "idle";
          const fused = (s.dense * denseWeight + s.sparse * sparseWeight).toFixed(2);
          return (
            <div
              key={i}
              className="relative flex h-40 flex-col items-center justify-end overflow-hidden rounded-xl border border-slate-200/80 bg-gradient-to-b from-slate-50/60 to-white/40 p-2"
            >
              {/* flowing stream particles */}
              {active && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-60">
                  {[0, 1, 2].map((p) => (
                    <span
                      key={p}
                      className="absolute left-1/2 h-6 w-px -translate-x-1/2 animate-streamflow bg-gradient-to-b from-fusion-400/0 via-fusion-400/80 to-fusion-400/0"
                      style={{
                        left: `${28 + p * 22}%`,
                        animationDelay: `${i * 0.2 + p * 0.5}s`,
                      }}
                    />
                  ))}
                </div>
              )}

              {/* overlapping dense + sparse bars */}
              <div className="relative flex h-full w-full items-end justify-center gap-1.5">
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: active ? `${s.dense * 100}%` : "0%" }}
                  transition={{ duration: 0.7, delay: 0.1 + i * 0.08 }}
                  className="w-3.5 rounded-t-md bg-gradient-to-t from-fusion-600 to-fusion-300 shadow-glow-soft"
                  title={`dense ${s.dense}`}
                />
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: active ? `${s.sparse * 100}%` : "0%" }}
                  transition={{ duration: 0.7, delay: 0.18 + i * 0.08 }}
                  className="w-3.5 rounded-t-md bg-gradient-to-t from-indigo-400 to-sky-300 opacity-80 mix-blend-multiply"
                  title={`bm25 ${s.sparse}`}
                />
              </div>

              <div className="relative z-10 mt-2 w-full rounded-md bg-white/70 py-1 text-center">
                <p className="font-mono text-[11px] font-bold text-slate-700">
                  {active ? fused : "—"}
                </p>
                <p className="font-mono text-[8px] uppercase tracking-wider text-fusion-600/70">
                  fused
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* legend */}
      <div className="mt-2.5 flex items-center justify-center gap-4 text-[10px] font-medium text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-fusion-400" /> Dense vector
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-sky-300" /> BM25 sparse
        </span>
        <span className="flex items-center gap-1.5">
          <SignalIcon className="h-3.5 w-3.5 text-fusion-600" /> live distribution
        </span>
      </div>
    </StepShell>
  );
}

/* ── Step 3 · Cross-Encoder Reranker Stack ────────────────────────────── */
function RerankerStack({ status, cards }) {
  const active = status !== "idle";
  return (
    <StepShell
      index={3}
      status={status}
      title="Cross-Encoder Reranker"
      subtitle="MiniLM precision rescoring"
    >
      <div className="relative">
        {/* scrollable layered stack — every reranked match stays reachable */}
        <div className="flex max-h-60 flex-col gap-3 overflow-y-auto px-2 py-2 pr-2">
          {cards.map((c, i) => (
            <motion.div
              key={c.id}
              initial={{ opacity: 0, y: 24, scale: 0.95 }}
              animate={
                active
                  ? { opacity: 1, y: 0, scale: 1 }
                  : { opacity: 0.3, y: 24, scale: 0.95 }
              }
              transition={{ type: "spring", stiffness: 220, damping: 22, delay: i * 0.1 }}
              whileHover={active ? { scale: 1.02, x: 3 } : {}}
              style={{ rotate: i === 0 ? -1 : i === cards.length - 1 ? 1 : 0 }}
              className="shrink-0 rounded-2xl border border-fusion-300/60 bg-white/75 p-4 shadow-stack backdrop-blur-md"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg border border-fusion-300/70 bg-fusion-50/80 font-mono text-[11px] font-bold text-fusion-600">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-widest text-fusion-600/80">
                      {c.id}
                    </p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-slate-800">
                      {c.label}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-xl font-extrabold text-fusion-600">
                    {c.scoreLabel}
                  </p>
                  <p className="text-[9px] uppercase tracking-wider text-slate-400">
                    relevance
                  </p>
                </div>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: active ? `${c.bar}%` : 0 }}
                  transition={{ duration: 0.9, delay: 0.25 + i * 0.1 }}
                  className="h-full rounded-full bg-gradient-to-r from-fusion-300 to-fusion-600 shadow-glow-soft"
                />
              </div>
            </motion.div>
          ))}
        </div>
        {/* bottom fade hint that more matches lie below the fold */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 rounded-b-xl bg-gradient-to-t from-white/85 to-transparent" />
      </div>
    </StepShell>
  );
}

/* ── Composite matrix ─────────────────────────────────────────────────── */
export default function PipelineMatrix({
  statuses,
  kValue,
  onKChange,
  tokens,
  tags,
  streams,
  rerankCards,
}) {
  return (
    <GlassPanel className="p-6" delay={0.1}>
      <SectionHeader
        eyebrow="Pipeline State Matrix"
        title="Holographic Data-Flow Engine"
        icon={<PipelineIcon className="h-5 w-5" />}
        trailing={
          <div className="hidden items-center gap-2 rounded-full border border-fusion-300/60 bg-white/50 px-3 py-1 sm:flex">
            <StatusDot color="bg-fusion-400" pulse />
            <span className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
              3-stage retrieval
            </span>
          </div>
        }
      />
      <div className="grid grid-cols-1 gap-4">
        <LogTranslation status={statuses.translate} tokens={tokens} tags={tags} />
        <HybridRetrieval
          status={statuses.retrieve}
          kValue={kValue}
          onKChange={onKChange}
          streams={streams}
        />
        <RerankerStack status={statuses.rerank} cards={rerankCards} />
      </div>
    </GlassPanel>
  );
}
