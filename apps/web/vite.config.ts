import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { SW_BUILD_PLACEHOLDER, stampServiceWorker } from "./src/lib/swVersion";

const root = fileURLToPath(new URL("../..", import.meta.url));
const serviceWorkerPath = fileURLToPath(new URL("./dist/sw.js", import.meta.url));

/** P5-08: give each build a different service worker cache name. */
function serviceWorkerBuildId(): Plugin {
  let buildId = "";
  return {
    name: "keyrig-sw-build-id",
    apply: "build",
    enforce: "post",
    buildStart() {
      buildId = Date.now().toString(36);
    },
    closeBundle() {
      if (!existsSync(serviceWorkerPath)) {
        return;
      }
      const source = readFileSync(serviceWorkerPath, "utf8");
      if (!source.includes(SW_BUILD_PLACEHOLDER)) {
        return;
      }
      writeFileSync(serviceWorkerPath, stampServiceWorker(source, buildId));
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorkerBuildId()],
  resolve: {
    alias: {
      "@keyrig/shared": `${root}packages/shared/src/index.ts`,
      "@keyrig/providers": `${root}packages/providers/src/index.ts`,
      "@keyrig/core": `${root}packages/core/src/index.ts`,
    },
  },
  server: {
    port: 5199,
    strictPort: true,
    // Local dev only. The browser calls /v1 on the Vite origin, and Vite sends
    // it to the local FreeLLMAPI server. Then the browser skips its CORS check.
    proxy: {
      "/v1": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Split the frameworks from the app code. A deploy then keeps the
        // vendor chunk in the browser cache, and no chunk holds everything.
        manualChunks(id: string) {
          if (!id.includes("node_modules")) {
            return undefined;
          }
          if (id.includes("framer-motion") || id.includes("motion-dom") || id.includes("motion-utils")) {
            return "motion";
          }
          // three.js is a large renderer. It loads only when a 3D scene arrives.
          if (id.includes("node_modules/three")) {
            return "three";
          }
          if (id.includes("react")) {
            return "react";
          }
          return "vendor";
        },
      },
    },
  },
});
