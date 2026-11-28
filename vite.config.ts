import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// The engine's JSON-RPC is reached at /json, the same path websockify serves on the Pi.
// In development it is the fake engine (npm run fake-engine) on 127.0.0.1:7700.
const FAKE_ENGINE = process.env.GX_ENGINE_WS ?? "ws://127.0.0.1:7700";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { "/json": { target: FAKE_ENGINE, ws: true } },
  },
  preview: {
    proxy: { "/json": { target: FAKE_ENGINE, ws: true } },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
    include: ["src/**/*.test.{ts,tsx}", "test/**/*.test.ts"],
  },
});
