import React, { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { GlassPanel, SectionHeader } from "./Primitives.jsx";
import { LoopAuditIcon } from "../lib/icons.jsx";

const TIMELINE = [
  { id: "gen", label: "Generation", color: "fusion" },
  { id: "halluc", label: "Hallucination Eval", color: "amber" },
  { id: "rewrite", label: "Query Rewriting", color: "violet" },
  { id: "verify", label: "Integrity Verify", color: "emerald" },
];

const COLOR_MAP = {
  fusion: { dot: "bg-fusion-400", ring: "ring-fusion-300", text: "text-fusion-600", glow: "shadow-glow-cyan" },
  amber: { dot: "bg-amber-400", ring: "ring-amber-300", text: "text-amber-600", glow: "shadow-[0_0_18px_rgba(251,191,36,0.6)]" },
  violet: { dot: "bg-violet-400", ring: "ring-violet-300", text: "text-violet-600", glow: "shadow-[0_0_18px_rgba(167,139,250,0.6)]" },
  emerald: { dot: "bg-emerald-400", ring: "ring-emerald-300", text: "text-emerald-600", glow: "shadow-[0_0_18px_rgba(52,211,153,0.6)]" },
};

function flagStyle(kind) {
  switch (kind) {
    case "pass":
      return "text-emerald-600";
    case "alert":
      return "text-amber-600";
    case "rewrite":
      return "text-violet-600";
    default:
      return "text-fusion-600";
  }
}

export default function SelfCorrectionConsole({ ticker, activeStage, retries }) {
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [ticker]);

  return (
    <GlassPanel className="p-6" delay={0.15}>
      <SectionHeader
        eyebrow="Self-Correction Audit"
        title="Agentic Verification Loop"
        icon={<LoopAuditIcon className="h-5 w-5" />}
        trailing={
          <span className="rounded-full border border-violet-300/60 bg-violet-50/70 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-violet-600">
            retry {retries}/3
          </span>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* LEFT — high-speed ticker */}
        <div className="overflow-hidden rounded-2xl border border-slate-800/30 bg-slate-900/90 shadow-inner">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-fusion-300/80">
              audit::stream
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 animate-pulseGlow rounded-full bg-fusion-400" />
              <span className="font-mono text-[10px] text-slate-400">tail -f</span>
            </span>
          </div>
          <div
            ref={scrollRef}
            className="bg-fusion-grid h-52 space-y-1 overflow-y-auto px-4 py-3 font-mono text-[12px] leading-relaxed"
          >
            <AnimatePresence initial={false}>
              {ticker.length === 0 && (
                <p className="text-slate-500">// awaiting deep inspection trigger…</p>
              )}
              {ticker.map((line) => (
                <motion.div
                  key={line.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="flex items-start gap-2"
                >
                  <span className="select-none text-slate-600">
                    {String(line.t).padStart(2, "0")}:
                  </span>
                  <span className={`font-semibold ${flagStyle(line.kind)}`}>
                    {line.tag}
                  </span>
                  <span className="text-slate-300">{line.msg}</span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>

        {/* RIGHT — horizontal timeline */}
        <div className="flex flex-col justify-center rounded-2xl border border-slate-200/70 bg-white/50 px-5 py-6">
          <p className="label-eyebrow mb-6">Correction State Machine</p>
          <div className="relative flex items-start justify-between">
            {/* base connector line */}
            <div className="absolute left-0 right-0 top-[11px] h-0.5 bg-slate-200" />
            {/* progress connector */}
            <motion.div
              className="absolute left-0 top-[11px] h-0.5 bg-gradient-to-r from-fusion-400 via-violet-400 to-emerald-400"
              initial={{ width: "0%" }}
              animate={{
                width: `${(activeStage / (TIMELINE.length - 1)) * 100}%`,
              }}
              transition={{ duration: 0.6, ease: "easeInOut" }}
            />

            {TIMELINE.map((node, i) => {
              const reached = i <= activeStage;
              const current = i === activeStage;
              const c = COLOR_MAP[node.color];
              return (
                <div
                  key={node.id}
                  className="relative z-10 flex w-1/4 flex-col items-center text-center"
                >
                  <motion.span
                    animate={
                      current
                        ? { scale: [1, 1.25, 1] }
                        : { scale: 1 }
                    }
                    transition={{ repeat: current ? Infinity : 0, duration: 1.4 }}
                    className={`grid h-6 w-6 place-items-center rounded-full ring-4 ring-white ${
                      reached ? `${c.dot} ${current ? c.glow : ""}` : "bg-slate-300"
                    }`}
                  >
                    {reached && !current && (
                      <span className="text-[10px] font-bold text-white">✓</span>
                    )}
                    {current && (
                      <span className="h-2 w-2 rounded-full bg-white" />
                    )}
                  </motion.span>
                  <p
                    className={`mt-3 text-[11px] font-semibold leading-tight ${
                      reached ? c.text : "text-slate-400"
                    }`}
                  >
                    {node.label}
                  </p>
                  <p className="mt-0.5 font-mono text-[9px] text-slate-400">
                    {String(i + 1).padStart(2, "0")}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-6 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
            <p className="text-[11px] text-slate-500">
              <span className="font-semibold text-slate-700">Loop policy:</span>{" "}
              grounding + utility binary gate, max 3 self-correcting retries
              before best-effort fallback.
            </p>
          </div>
        </div>
      </div>
    </GlassPanel>
  );
}
