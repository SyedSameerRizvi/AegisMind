import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite dev server. The `/api` proxy lets the dashboard optionally talk to the
// FastAPI backend (uvicorn on :8000) without CORS friction during development.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
