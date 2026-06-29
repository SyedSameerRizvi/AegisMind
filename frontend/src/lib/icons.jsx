import React from "react";

/**
 * Hand-drafted line-art icon set for AegisMind.
 * Each icon shares a 24x24 viewBox, inherits `currentColor`, and uses
 * round caps/joins so they read as bespoke engineering glyphs rather than a
 * generic font-pack. Pass any `className` for sizing/coloring.
 */
const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  xmlns: "http://www.w3.org/2000/svg",
};

export function DashboardIcon({ className = "h-5 w-5" }) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M4 5.5h6.2v5.2H4z" />
      <path d="M13.8 5.5H20v3.2h-6.2z" />
      <path d="M13.8 12h6.2v6.5h-6.2z" />
      <path d="M4 13.7h6.2v4.8H4z" />
      <circle cx="16.9" cy="6.9" r="0.5" fill="currentColor" />
    </svg>
  );
}

export function TerminalIcon({ className = "h-5 w-5" }) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <rect x="3.2" y="5" width="17.6" height="14" rx="2.4" />
      <path d="M6.6 9.4l3 2.6-3 2.6" />
      <path d="M12.2 14.6h5" />
    </svg>
  );
}

export function PipelineIcon({ className = "h-5 w-5" }) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <circle cx="5.5" cy="12" r="2.3" />
      <circle cx="18.5" cy="6.4" r="2.3" />
      <circle cx="18.5" cy="17.6" r="2.3" />
      <path d="M7.6 10.8l8.9-3.4" />
      <path d="M7.6 13.2l8.9 3.4" />
    </svg>
  );
}

export function LoopAuditIcon({ className = "h-5 w-5" }) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M5 9.5A7 7 0 0 1 18.6 8" />
      <path d="M19 5.5V8.2h-2.7" />
      <path d="M19 14.5A7 7 0 0 1 5.4 16" />
      <path d="M5 18.5V15.8h2.7" />
      <path d="M11.2 12.2l1.6 1.6 2.6-3.2" />
    </svg>
  );
}

export function ThreatDbIcon({ className = "h-5 w-5" }) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <ellipse cx="12" cy="6.2" rx="6.4" ry="2.6" />
      <path d="M5.6 6.2v5.6c0 1.44 2.87 2.6 6.4 2.6s6.4-1.16 6.4-2.6V6.2" />
      <path d="M5.6 11.8v4c0 1.27 2.24 2.33 5.2 2.55" />
      <path d="M16.7 14.4l3 1.3v2.2c0 1.6-1.3 2.6-3 3-1.7-.4-3-1.4-3-3v-2.2z" />
    </svg>
  );
}

export function SettingsIcon({ className = "h-5 w-5" }) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="2.7" />
      <path d="M12 3.4v2.3M12 18.3v2.3M20.6 12h-2.3M5.7 12H3.4" />
      <path d="M17.8 6.2l-1.6 1.6M7.8 16.2l-1.6 1.6M17.8 17.8l-1.6-1.6M7.8 7.8L6.2 6.2" />
    </svg>
  );
}

export function ShieldPulseIcon({ className = "h-5 w-5" }) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M12 3.2l6.6 2.5v5.1c0 4.3-2.9 7.4-6.6 8.8-3.7-1.4-6.6-4.5-6.6-8.8V5.7z" />
      <path d="M8.4 12.2h2l1.2-2.4 1.4 4 1-1.6h1.6" />
    </svg>
  );
}

export function BoltIcon({ className = "h-5 w-5" }) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M12.6 3.2L6.4 13h4.3l-1 7.8L15.6 11h-4.3z" />
    </svg>
  );
}

export function CopyIcon({ className = "h-4 w-4" }) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <rect x="8.4" y="8.4" width="11" height="11" rx="2.2" />
      <path d="M5.6 15.4H5A1.4 1.4 0 0 1 3.6 14V5A1.4 1.4 0 0 1 5 3.6h9A1.4 1.4 0 0 1 15.4 5v.6" />
    </svg>
  );
}

export function CheckIcon({ className = "h-4 w-4" }) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M4.5 12.5l4.5 4.5 10.5-11" />
    </svg>
  );
}

export function FlaskIcon({ className = "h-4 w-4" }) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M9.4 3.6v5.2L4.9 17a2 2 0 0 0 1.8 3h10.6a2 2 0 0 0 1.8-3l-4.5-8.2V3.6" />
      <path d="M8 3.6h8" />
      <path d="M7.6 13.4h8.8" />
    </svg>
  );
}

export function RocketIcon({ className = "h-4 w-4" }) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M12 3.4c3.2 1.4 5 4.3 5 8.1l-2.3 2.3H9.3L7 11.5c0-3.8 1.8-6.7 5-8.1z" />
      <circle cx="12" cy="9.4" r="1.4" />
      <path d="M9.3 13.8c-1.5.5-2.4 1.9-2.6 4 2.1-.2 3.5-1.1 4-2.6" />
      <path d="M14.7 13.8c1.5.5 2.4 1.9 2.6 4-2.1-.2-3.5-1.1-4-2.6" />
    </svg>
  );
}

export function SignalIcon({ className = "h-4 w-4" }) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M4 14.5l3-2 3 3 3.5-6 3 4 3.5-3" />
    </svg>
  );
}
