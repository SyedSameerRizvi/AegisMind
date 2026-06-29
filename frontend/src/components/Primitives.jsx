import React from "react";
import { motion } from "framer-motion";

/**
 * GlassPanel — the core translucent cyber-glass surface used everywhere.
 * Animates in with a soft rise + fade.
 */
export function GlassPanel({ children, className = "", delay = 0, strong = false }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
      className={`${strong ? "glass-strong" : "glass"} ${className}`}
    >
      {children}
    </motion.section>
  );
}

/** SectionHeader — eyebrow label + title + optional trailing slot. */
export function SectionHeader({ eyebrow, title, icon = null, trailing = null }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <div className="flex items-center gap-3">
        {icon && (
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-fusion-300/60 bg-fusion-50/70 text-fusion-600 shadow-glow-soft">
            {icon}
          </span>
        )}
        <div>
          {eyebrow && <p className="label-eyebrow">{eyebrow}</p>}
          <h2 className="text-lg font-700 font-semibold leading-tight text-slate-800">
            {title}
          </h2>
        </div>
      </div>
      {trailing}
    </div>
  );
}

/** StatusDot — small colored indicator with optional pulse. */
export function StatusDot({ color = "bg-fusion-400", pulse = false, className = "" }) {
  return (
    <span className={`relative inline-flex h-2.5 w-2.5 ${className}`}>
      {pulse && (
        <span
          className={`absolute inline-flex h-full w-full animate-ping rounded-full ${color} opacity-60`}
        />
      )}
      <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${color}`} />
    </span>
  );
}
