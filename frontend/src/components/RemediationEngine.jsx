import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { GlassPanel, SectionHeader } from "./Primitives.jsx";
import {
  ShieldPulseIcon,
  CopyIcon,
  CheckIcon,
  FlaskIcon,
  RocketIcon,
} from "../lib/icons.jsx";

/* Lightweight bash highlighter — comments / sudo / commands / flags / strings. */
function highlight(line) {
  if (line.trim().startsWith("#")) {
    return <span className="text-slate-500 italic">{line}</span>;
  }
  const parts = line.split(/("[^"]*"|\s)/g).filter((p) => p !== "");
  return parts.map((tok, i) => {
    if (/^"[^"]*"$/.test(tok))
      return (
        <span key={i} className="text-amber-300">
          {tok}
        </span>
      );
    if (tok === "sudo")
      return (
        <span key={i} className="font-bold text-rose-300">
          {tok}
        </span>
      );
    if (/^(apt-get|yum|kubectl|systemctl|iptables|openssl|install|update|upgrade)$/.test(tok))
      return (
        <span key={i} className="text-fusion-300">
          {tok}
        </span>
      );
    if (/^--?[\w-]+$/.test(tok))
      return (
        <span key={i} className="text-violet-300">
          {tok}
        </span>
      );
    return (
      <span key={i} className="text-slate-200">
        {tok}
      </span>
    );
  });
}

/* Inline **bold** → <strong>. */
function renderInline(text) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    /^\*\*[^*]+\*\*$/.test(p) ? (
      <strong key={i} className="font-semibold text-slate-800">
        {p.replace(/\*\*/g, "")}
      </strong>
    ) : (
      <span key={i}>{p}</span>
    )
  );
}

/* Markdown-lite renderer for the analyst report (code fences stripped). */
function renderReport(report) {
  const prose = report.replace(/```[\s\S]*?```/g, "").trim();
  const lines = prose.split("\n");
  const out = [];
  lines.forEach((raw, idx) => {
    const line = raw.trimEnd();
    if (!line.trim()) {
      out.push(<div key={idx} className="h-1.5" />);
      return;
    }
    if (/^#{1,6}\s/.test(line)) {
      out.push(
        <h4 key={idx} className="mt-2 text-[12px] font-bold uppercase tracking-wide text-fusion-700">
          {renderInline(line.replace(/^#{1,6}\s/, ""))}
        </h4>
      );
      return;
    }
    const numbered = line.match(/^\s*(\d+)\.\s+(.*)$/);
    if (numbered) {
      out.push(
        <div key={idx} className="flex gap-2 pl-1 text-[12.5px] text-slate-600">
          <span className="font-mono font-bold text-fusion-600">{numbered[1]}.</span>
          <span>{renderInline(numbered[2])}</span>
        </div>
      );
      return;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      out.push(
        <div key={idx} className="flex gap-2 pl-1 text-[12.5px] text-slate-600">
          <span className="text-fusion-500">▸</span>
          <span>{renderInline(line.replace(/^\s*[-*]\s+/, ""))}</span>
        </div>
      );
      return;
    }
    out.push(
      <p key={idx} className="text-[12.5px] leading-relaxed text-slate-600">
        {renderInline(line)}
      </p>
    );
  });
  return out;
}

function MiniButton({ children, onClick, tone = "ghost", active = false }) {
  const tones = {
    ghost:
      "border-slate-300/70 bg-white/50 text-slate-600 hover:border-fusion-300 hover:text-fusion-700",
    flask: active
      ? "border-violet-400 bg-violet-50 text-violet-700 shadow-glow-soft"
      : "border-slate-300/70 bg-white/50 text-slate-600 hover:border-violet-300 hover:text-violet-700",
  };
  return (
    <motion.button
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.96 }}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${tones[tone] || tones.ghost}`}
    >
      {children}
    </motion.button>
  );
}

export default function RemediationEngine({
  revealed,
  match,
  report,
  commands,
}) {
  const [copied, setCopied] = useState(false);
  const [dryRun, setDryRun] = useState(true);
  const [deployState, setDeployState] = useState("idle"); // idle | confirm | deploying | done
  const [showReport, setShowReport] = useState(true);

  const hasCommands = Boolean(commands && commands.trim());

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(hasCommands ? commands : report || "");
    } catch {
      /* clipboard may be blocked; non-fatal */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDeploy = () => {
    if (!hasCommands) return;
    if (deployState === "idle") {
      setDeployState("confirm");
      setTimeout(() => setDeployState((s) => (s === "confirm" ? "idle" : s)), 3000);
      return;
    }
    if (deployState === "confirm") {
      setDeployState("deploying");
      setTimeout(() => setDeployState("done"), 1800);
    }
  };

  const deployLabel = {
    idle: dryRun ? "DEPLOY HOTFIX · DRY-RUN" : "DEPLOY HOTFIX",
    confirm: "CONFIRM EXECUTION?",
    deploying: "DEPLOYING…",
    done: dryRun ? "DRY-RUN COMPLETE" : "HOTFIX DEPLOYED",
  }[deployState];

  return (
    <GlassPanel className="p-6" delay={0.2}>
      <SectionHeader
        eyebrow="Verified Remediation Engine"
        title="Command Center Output"
        icon={<ShieldPulseIcon className="h-5 w-5" />}
        trailing={
          revealed && (
            <span className="flex items-center gap-1.5 rounded-full border border-emerald-300/60 bg-emerald-50/70 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-emerald-600">
              <CheckIcon className="h-3.5 w-3.5" /> live · grounded
            </span>
          )
        }
      />

      <AnimatePresence mode="wait">
        {!revealed ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="grid h-56 place-items-center rounded-2xl border border-dashed border-slate-300/80 bg-white/30 text-center"
          >
            <div>
              <div className="mx-auto mb-3 grid h-12 w-12 animate-floaty place-items-center rounded-2xl border border-fusion-300/60 bg-fusion-50/70 text-fusion-500">
                <ShieldPulseIcon className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium text-slate-500">
                Awaiting verified synthesis output
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Run a deep inspection to generate a grounded remediation guide.
              </p>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="filled"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
          >
            {/* match metadata */}
            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {match.map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl border border-slate-200/80 bg-white/55 px-3.5 py-2.5"
                >
                  <p className="font-mono text-[9px] uppercase tracking-widest text-slate-400">
                    {m.label}
                  </p>
                  <p className={`mt-0.5 truncate text-sm font-bold ${m.accent || "text-slate-800"}`}>
                    {m.value}
                  </p>
                </div>
              ))}
            </div>

            {/* analyst report (markdown-lite, scrollable) */}
            <div className="mb-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/50">
              <button
                onClick={() => setShowReport((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left"
              >
                <span className="label-eyebrow">Analyst Report · synthesized</span>
                <span className="font-mono text-[10px] text-fusion-600">
                  {showReport ? "− hide" : "+ show"}
                </span>
              </button>
              <AnimatePresence initial={false}>
                {showReport && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="border-t border-slate-200/70"
                  >
                    <div className="max-h-64 space-y-1 overflow-y-auto px-4 py-3">
                      {report ? renderReport(report) : (
                        <p className="text-xs text-slate-400">No report text returned.</p>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* curved high-contrast code panel */}
            <div className="relative overflow-hidden rounded-[20px] border border-slate-700/40 bg-gradient-to-b from-slate-900 to-slate-800 shadow-[0_18px_40px_-18px_rgba(8,145,178,0.7)]">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                  <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.3em] text-fusion-300/70">
                    remediation.sh
                  </span>
                </div>
                <span className="font-mono text-[10px] text-slate-500">bash · root</span>
              </div>
              <pre className="max-h-56 overflow-auto px-5 py-4 font-mono text-[12.5px] leading-relaxed">
                {hasCommands ? (
                  commands.split("\n").map((line, i) => (
                    <div key={i} className="flex gap-4">
                      <span className="select-none text-slate-600">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <code className="whitespace-pre">{highlight(line)}</code>
                    </div>
                  ))
                ) : (
                  <div className="text-slate-400">
                    # No shell commands were grounded for this log signature.
                  </div>
                )}
              </pre>
              <span className="pointer-events-none absolute -bottom-10 left-1/2 h-20 w-2/3 -translate-x-1/2 rounded-[100%] bg-fusion-500/30 blur-2xl" />
            </div>

            {/* tactical mini-button row */}
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <MiniButton onClick={handleCopy}>
                {copied ? (
                  <>
                    <CheckIcon className="h-4 w-4 text-emerald-500" /> Copied
                  </>
                ) : (
                  <>
                    <CopyIcon className="h-4 w-4" /> Copy
                  </>
                )}
              </MiniButton>

              <MiniButton tone="flask" active={dryRun} onClick={() => setDryRun((v) => !v)}>
                <FlaskIcon className="h-4 w-4" />
                Dry-Run {dryRun ? "ON" : "OFF"}
              </MiniButton>

              <div className="ml-auto">
                <motion.button
                  whileHover={hasCommands ? { scale: 1.02, y: -1 } : {}}
                  whileTap={hasCommands ? { scale: 0.97 } : {}}
                  onClick={handleDeploy}
                  disabled={!hasCommands}
                  className={`relative flex items-center gap-2 overflow-hidden rounded-xl border-2 px-5 py-2.5 text-xs font-bold tracking-wide text-white shadow-raised transition-colors ${
                    !hasCommands
                      ? "cursor-not-allowed border-slate-300 bg-slate-300"
                      : deployState === "confirm"
                      ? "border-amber-300 bg-gradient-to-b from-amber-400 to-amber-600"
                      : deployState === "done"
                      ? "border-emerald-300 bg-gradient-to-b from-emerald-400 to-emerald-600"
                      : "border-fusion-300 bg-gradient-to-b from-fusion-400 to-fusion-600"
                  }`}
                >
                  {hasCommands && (
                    <span className="shimmer-surface pointer-events-none absolute inset-0 animate-shimmer opacity-40" />
                  )}
                  <span className="relative z-10 flex items-center gap-2">
                    {deployState === "deploying" ? (
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                    ) : deployState === "done" ? (
                      <CheckIcon className="h-4 w-4" />
                    ) : (
                      <RocketIcon className="h-4 w-4" />
                    )}
                    {deployLabel}
                  </span>
                </motion.button>
              </div>
            </div>
            <p className="mt-2.5 text-[10px] text-slate-400">
              Deploy is a guarded simulation — commands are never executed on a
              host from this console.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </GlassPanel>
  );
}
