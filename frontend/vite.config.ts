import { defineConfig } from "vitest/config";
import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";
import legacy from "@vitejs/plugin-legacy";

// Vite loads .env before evaluating vite.config.ts, so process.env is populated here.
const backendTarget = process.env.BACKEND_URL || "http://127.0.0.1:8080";
const appVersion =
  process.env.VITE_APP_VERSION ||
  process.env.GITHUB_SHA?.slice(0, 7) ||
  process.env.COMMIT_SHA?.slice(0, 7) ||
  "dev";

export default defineConfig({
  plugins: [
    preact(),
    tailwindcss(),
    legacy({
      // Produce a nomodule ES5/SystemJS bundle for older browsers that do not
      // support ES modules (e.g. older Kindle experimental browsers).
      targets: ["defaults", "ie 11"],
      additionalLegacyPolyfills: ["whatwg-fetch"]
    })
  ],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion)
  },
  server: {
    proxy: {
      // Preserve the original Host header so share URLs reflect the host the
      // user actually invoked (e.g. a LAN IP instead of localhost).
      "/v1": { target: backendTarget, changeOrigin: false },
      "/healthz": { target: backendTarget, changeOrigin: false },
      "/readyz": { target: backendTarget, changeOrigin: false }
    }
  },
  build: {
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
