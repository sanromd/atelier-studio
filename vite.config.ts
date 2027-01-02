import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// Cross-origin isolation in development matches the production `_headers` file (public/_headers).
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  plugins: [react()],
  resolve: {
    // The vision worker loads the ONNX Runtime glue module from the model cache (src/vision/worker.ts), so it uses
    // the build without the embedded glue; its threads then start from the glue, not from the whole worker.
    alias: {
      "onnxruntime-web/wasm": fileURLToPath(
        new URL("node_modules/onnxruntime-web/dist/ort.wasm.min.mjs", import.meta.url),
      ),
    },
  },
  base: "/",
  worker: { format: "es" },
  server: { headers: isolation },
  preview: { headers: isolation },
  build: { target: "es2022", sourcemap: true },
  test: {
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    environment: "node",
    testTimeout: 120_000,
  },
});
