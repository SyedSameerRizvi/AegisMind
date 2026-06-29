import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { chatWithAssistant } from "../lib/api.js";

/* ── tiny markdown-lite renderer for assistant replies ─────────────────── */
function renderInline(text) {
  // Split on **bold** and `code`, render the rest as plain spans.
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((p, i) => {
    if (/^\*\*[^*]+\*\*$/.test(p))
      return (
        <strong key={i} className="font-semibold text-slate-800">
          {p.replace(/\*\*/g, "")}
        </strong>
      );
    if (/^`[^`]+`$/.test(p))
      return (
        <code
          key={i}
          className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[11px] text-fusion-300"
        >
          {p.replace(/`/g, "")}
        </code>
      );
    return <span key={i}>{p}</span>;
  });
}

function renderMarkdown(text) {
  const out = [];
  const lines = text.split("\n");
  let inFence = false;
  let fence = [];
  lines.forEach((raw, idx) => {
    if (/^```/.test(raw.trim())) {
      if (inFence) {
        out.push(
          <pre
            key={`f${idx}`}
            className="my-1.5 overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 font-mono text-[11px] leading-relaxed text-slate-200"
          >
            {fence.join("\n")}
          </pre>
        );
        fence = [];
        inFence = false;
      } else {
        inFence = true;
      }
      return;
    }
    if (inFence) {
      fence.push(raw);
      return;
    }
    const line = raw.trimEnd();
    if (!line.trim()) {
      out.push(<div key={idx} className="h-1.5" />);
      return;
    }
    if (/^#{1,6}\s/.test(line)) {
      out.push(
        <p key={idx} className="mt-1 text-[12px] font-bold text-fusion-700">
          {renderInline(line.replace(/^#{1,6}\s/, ""))}
        </p>
      );
      return;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      out.push(
        <div key={idx} className="flex gap-1.5 pl-1 text-[12.5px]">
          <span className="text-fusion-500">•</span>
          <span>{renderInline(line.replace(/^\s*[-*]\s+/, ""))}</span>
        </div>
      );
      return;
    }
    const num = line.match(/^\s*(\d+)\.\s+(.*)$/);
    if (num) {
      out.push(
        <div key={idx} className="flex gap-1.5 pl-1 text-[12.5px]">
          <span className="font-mono font-bold text-fusion-600">{num[1]}.</span>
          <span>{renderInline(num[2])}</span>
        </div>
      );
      return;
    }
    out.push(
      <p key={idx} className="text-[12.5px] leading-relaxed">
        {renderInline(line)}
      </p>
    );
  });
  return out;
}

const SUGGESTIONS_WITH_ANALYSIS = [
  "Explain the remediation commands step by step",
  "Why is this rated CRITICAL?",
  "What is this CVE and how is it exploited?",
  "Summarize this incident in 3 sentences",
];
const SUGGESTIONS_GENERAL = [
  "How does the hybrid retrieval work?",
  "Explain RRF in simple terms",
  "What is a cross-encoder reranker?",
  "What does the self-correction loop do?",
];

export default function AssistantChat({ report, log, sources, hasAnalysis }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  const send = async (text) => {
    const content = (text ?? input).trim();
    if (!content || loading) return;
    setInput("");
    setError(null);
    const next = [...messages, { role: "user", content }];
    setMessages(next);
    setLoading(true);
    try {
      const reply = await chatWithAssistant({
        messages: next,
        report,
        log,
        sources,
      });
      setMessages((m) => [...m, { role: "assistant", content: reply }]);
    } catch (e) {
      const msg = String(e?.message || e);
      setError(msg);
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: `⚠️ I couldn't reach the engine (${msg}). Make sure the backend is running on port 8000.`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const suggestions = hasAnalysis
    ? SUGGESTIONS_WITH_ANALYSIS
    : SUGGESTIONS_GENERAL;

  return (
    <>
      {/* Floating launcher */}
      <motion.button
        onClick={() => setOpen((v) => !v)}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        className="fixed bottom-6 right-6 z-50 grid h-14 w-14 place-items-center rounded-2xl border-2 border-fusion-300/70 bg-gradient-to-br from-fusion-400 to-fusion-600 text-white shadow-glow-cyan"
        aria-label="Open AegisMind Assistant"
      >
        <AnimatePresence mode="wait" initial={false}>
          {open ? (
            <motion.svg
              key="close"
              initial={{ rotate: -90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 90, opacity: 0 }}
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </motion.svg>
          ) : (
            <motion.svg
              key="chat"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 5.5h16v10H9l-4 3v-3H4z" />
              <path d="M8 9.5h8M8 12h5" />
            </motion.svg>
          )}
        </AnimatePresence>
        {!open && (
          <span className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 animate-pulseGlow rounded-full bg-fusion-200 ring-2 ring-white" />
        )}
      </motion.button>

      {/* Chat panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="glass-strong fixed bottom-24 right-6 z-50 flex h-[70vh] max-h-[640px] w-[380px] max-w-[calc(100vw-3rem)] flex-col overflow-hidden p-0"
          >
            {/* header */}
            <div className="flex items-center gap-3 border-b border-fusion-300/40 bg-gradient-to-r from-fusion-50/80 to-white/40 px-4 py-3">
              <div className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-fusion-400 to-fusion-600 text-white shadow-glow-soft">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3.2l6.6 2.5v5.1c0 4.3-2.9 7.4-6.6 8.8-3.7-1.4-6.6-4.5-6.6-8.8V5.7z" />
                  <path d="M9 12l2 2 4-4" />
                </svg>
              </div>
              <div className="leading-tight">
                <p className="text-sm font-bold text-slate-800">AegisMind Assistant</p>
                <p className="flex items-center gap-1.5 text-[10px] font-medium text-slate-500">
                  <span className={`h-1.5 w-1.5 rounded-full ${hasAnalysis ? "bg-emerald-400" : "bg-amber-400"}`} />
                  {hasAnalysis ? "Grounded in current analysis" : "General mode · run an inspection to ground"}
                </p>
              </div>
            </div>

            {/* messages */}
            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {messages.length === 0 && (
                <div className="space-y-3">
                  <p className="text-[12.5px] leading-relaxed text-slate-500">
                    Hi! I can explain the current incident — the report, the
                    matched CVE, the commands — or how AegisMind works under the
                    hood. Ask me anything, or tap a starter:
                  </p>
                  <div className="flex flex-col gap-2">
                    {suggestions.map((s) => (
                      <button
                        key={s}
                        onClick={() => send(s)}
                        className="rounded-xl border border-fusion-300/50 bg-white/50 px-3 py-2 text-left text-[12px] font-medium text-slate-600 transition-colors hover:border-fusion-400 hover:bg-fusion-50/70 hover:text-fusion-700"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 ${
                      m.role === "user"
                        ? "rounded-br-md bg-gradient-to-br from-fusion-400 to-fusion-600 text-white shadow-glow-soft"
                        : "rounded-bl-md border border-slate-200/80 bg-white/70 text-slate-700"
                    }`}
                  >
                    {m.role === "user" ? (
                      <p className="text-[12.5px] leading-relaxed">{m.content}</p>
                    ) : (
                      <div className="space-y-0.5">{renderMarkdown(m.content)}</div>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex justify-start">
                  <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-slate-200/80 bg-white/70 px-4 py-3">
                    {[0, 1, 2].map((d) => (
                      <span
                        key={d}
                        className="h-2 w-2 animate-bounce rounded-full bg-fusion-400"
                        style={{ animationDelay: `${d * 0.15}s` }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* input */}
            <div className="border-t border-slate-200/70 bg-white/40 p-3">
              <div className="flex items-end gap-2">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={onKeyDown}
                  rows={1}
                  placeholder="Ask about the incident or the system…"
                  className="max-h-28 min-h-[42px] flex-1 resize-none rounded-xl border border-slate-300/70 bg-white/70 px-3 py-2.5 text-[13px] text-slate-700 outline-none placeholder:text-slate-400 focus:border-fusion-400 focus:ring-2 focus:ring-fusion-200/60"
                />
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => send()}
                  disabled={loading || !input.trim()}
                  className={`grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl text-white transition-colors ${
                    loading || !input.trim()
                      ? "cursor-not-allowed bg-slate-300"
                      : "bg-gradient-to-br from-fusion-400 to-fusion-600 shadow-glow-soft"
                  }`}
                  aria-label="Send"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4.5 12h13M11 5.5l6.5 6.5L11 18.5" />
                  </svg>
                </motion.button>
              </div>
              <p className="mt-1.5 px-1 text-[9px] text-slate-400">
                Enter to send · Shift+Enter for a new line
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
