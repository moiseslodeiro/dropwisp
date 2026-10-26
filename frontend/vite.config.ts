import { defineConfig } from "vitest/config";
import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";

// Vite loads .env before evaluating vite.config.ts, so process.env is populated here.
const backendTarget = process.env.BACKEND_URL || "http://127.0.0.1:8080";
const appVersion =
  process.env.VITE_APP_VERSION ||
  process.env.GITHUB_SHA?.slice(0, 7) ||
  process.env.COMMIT_SHA?.slice(0, 7) ||
  "dev";

export default defineConfig({
  plugins: [preact(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion)
  },
  server: {
    proxy: {
      "/v1": { target: backendTarget, changeOrigin: true },
      "/healthz": { target: backendTarget, changeOrigin: true },
      "/readyz": { target: backendTarget, changeOrigin: true }
    }
  },
  build: {
    target: "es2020",
    sourcemap: false,
    cssCodeSplit: true,
    minify: "esbuild"
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/test/setup.ts"
  }
});
