import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { GlassPanel, SectionHeader } from "./Primitives.jsx";
import { TerminalIcon, BoltIcon } from "../lib/icons.jsx";

const TARGETS = [
  { id: "linux", label: "Linux Enterprise Server", short: "LNX-ENT" },
  { id: "k8s", label: "Kubernetes Cluster Node", short: "K8S-NODE" },
  { id: "aws", label: "Cloud Native AWS Edge Gateway", short: "AWS-EDGE" },
];

export default function IngestionConsole({
  rawLog,
  onLogChange,
  target,
  onTargetChange,
  onExecute,
  running,
}) {
  return (
    <GlassPanel className="p-6" delay={0.05}>
      <SectionHeader
        eyebrow="Ingestion Console"
        title="Raw Signal Intake"
        icon={<TerminalIcon className="h-5 w-5" />}
        trailing={
          <span className="rounded-full border border-fusion-300/60 bg-fusion-50/70 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-fusion-600">
            SIGSEGV · live
          </span>
        }
      />

      {/* Deep-etched monospace log textarea */}
      <div className="relative rounded-2xl border border-slate-300/70 bg-gradient-to-b from-slate-50/90 to-slate-100/80 p-1 shadow-[inset_0_2px_10px_rgba(15,43,51,0.10)]">
        <div className="flex items-center justify-between rounded-t-xl border-b border-slate-200/80 bg-white/50 px-4 py-2">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-slate-400">
            stdin · raw_log
          </span>
        </div>
        <textarea
          value={rawLog}
          onChange={(e) => onLogChange(e.target.value)}
          spellCheck={false}
          rows={4}
          className="block w-full resize-none rounded-b-xl bg-transparent px-4 py-3.5 font-mono text-[13px] leading-relaxed text-slate-700 outline-none placeholder:text-slate-400 selection:bg-fusion-200/70"
          placeholder="Paste a raw firewall / kernel / system error log…"
        />
        {/* caret accent */}
        <span className="pointer-events-none absolute bottom-4 right-5 font-mono text-fusion-500">
          <span className="inline-block h-4 w-2 animate-pulseGlow rounded-[2px] bg-fusion-400/80 align-middle" />
        </span>
      </div>

      {/* Segmented target selector */}
      <div className="mt-5">
        <p className="label-eyebrow mb-2">Target Configuration</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {TARGETS.map((t) => {
            const isActive = target === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onTargetChange(t.id)}
                className={`group relative overflow-hidden rounded-xl border px-3 py-3 text-left transition-all duration-300 ${
                  isActive
                    ? "border-fusion-400/80 bg-gradient-to-br from-white/80 to-fusion-50/70 shadow-glow-soft"
                    : "border-slate-300/70 bg-white/40 hover:border-fusion-300/70 hover:bg-white/60"
                }`}
              >
                {/* metallic click sheen */}
                <AnimatePresence>
                  {isActive && (
                    <motion.span
                      initial={{ x: "-120%" }}
                      animate={{ x: "120%" }}
                      transition={{ duration: 0.7, ease: "easeOut" }}
                      className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                    />
                  )}
                </AnimatePresence>
                <div className="flex items-center justify-between">
                  <span
                    className={`font-mono text-[10px] font-bold tracking-widest ${
                      isActive ? "text-fusion-600" : "text-slate-400"
                    }`}
                  >
                    {t.short}
                  </span>
                  <span
                    className={`h-2 w-2 rounded-full transition-all ${
                      isActive
                        ? "bg-fusion-400 shadow-glow-cyan"
                        : "bg-slate-300 group-hover:bg-fusion-300"
                    }`}
                  />
                </div>
                <p
                  className={`mt-1.5 text-xs font-medium leading-snug ${
                    isActive ? "text-slate-800" : "text-slate-500"
                  }`}
                >
                  {t.label}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* EXECUTE DEEP INSPECTION — multi-layered raised button */}
      <motion.button
        onClick={onExecute}
        disabled={running}
        whileHover={running ? {} : { scale: 1.015, y: -2 }}
        whileTap={running ? {} : { scale: 0.985, y: 1 }}
        className={`group relative mt-6 w-full overflow-hidden rounded-2xl border-2 border-fusion-300/70 px-6 py-4 text-center font-semibold tracking-wide text-white shadow-raised transition-all ${
          running ? "cursor-not-allowed opacity-90" : "cursor-pointer"
        }`}
        style={{
          background:
            "linear-gradient(180deg, #2bd6ef 0%, #06b6d4 55%, #0891b2 100%)",
        }}
      >
        {/* textured raised top highlight */}
        <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 rounded-t-2xl bg-gradient-to-b from-white/45 to-transparent" />
        {/* micro-shimmer hover gradient */}
        <span className="shimmer-surface pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-hover:animate-shimmer" />
        <span className="relative z-10 flex items-center justify-center gap-2.5">
          {running ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/50 border-t-white" />
              <span className="text-[15px]">DEEP INSPECTION RUNNING…</span>
            </>
          ) : (
            <>
              <BoltIcon className="h-5 w-5 drop-shadow" />
              <span className="text-[15px]">EXECUTE DEEP INSPECTION</span>
            </>
          )}
        </span>
        {/* bottom inner shadow lip */}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-fusion-700/60" />
      </motion.button>
    </GlassPanel>
  );
}
