/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Sora", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        // Warm light-gray canvas tones.
        canvas: {
          50: "#f7f6f3",
          100: "#f1efea",
          200: "#e7e4dc",
          300: "#d9d5ca",
        },
        // Cyber-fusion cyan accent ramp.
        fusion: {
          50: "#ecfeff",
          100: "#cffafe",
          200: "#a5f3fc",
          300: "#67e8f9",
          400: "#22d3ee",
          500: "#06b6d4",
          600: "#0891b2",
          700: "#0e7490",
        },
      },
      boxShadow: {
        glass: "0 8px 32px rgba(8, 145, 178, 0.12), inset 0 1px 0 rgba(255,255,255,0.6)",
        "glow-cyan": "0 0 22px rgba(34, 211, 238, 0.45)",
        "glow-soft": "0 0 16px rgba(34, 211, 238, 0.22)",
        "raised": "0 6px 0 rgba(8,145,178,0.45), 0 10px 24px rgba(8,145,178,0.35)",
        "stack": "0 18px 40px -18px rgba(8,145,178,0.55)",
      },
      backdropBlur: {
        xs: "2px",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        floaty: {
          "0%,100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-6px)" },
        },
        pulseGlow: {
          "0%,100%": { opacity: "0.55", filter: "drop-shadow(0 0 4px rgba(34,211,238,0.5))" },
          "50%": { opacity: "1", filter: "drop-shadow(0 0 12px rgba(34,211,238,0.9))" },
        },
        streamflow: {
          "0%": { transform: "translateY(-110%)" },
          "100%": { transform: "translateY(420%)" },
        },
        gridpan: {
          "0%": { backgroundPosition: "0 0" },
          "100%": { backgroundPosition: "60px 60px" },
        },
      },
      animation: {
        shimmer: "shimmer 2.4s linear infinite",
        floaty: "floaty 5s ease-in-out infinite",
        pulseGlow: "pulseGlow 2.2s ease-in-out infinite",
        streamflow: "streamflow 2.6s linear infinite",
        gridpan: "gridpan 18s linear infinite",
      },
    },
  },
  plugins: [],
};
