import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: "jsdom",
    // jsdom owns browser storage; Node 26 otherwise exposes an unavailable native getter.
    execArgv: process.allowedNodeEnvironmentFlags.has("--no-experimental-webstorage") ? ["--no-experimental-webstorage"] : [],
    maxWorkers: 4,
    testTimeout: 15000,
    hookTimeout: 15000,
    setupFiles: ["./test/setup.ts"],
    include: ["test/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "lcov"],
      reportsDirectory: "coverage",
      include: ["src/**/*.{ts,tsx}", "worker/**/*.ts"],
      exclude: ["src/main.tsx", "src/vite-env.d.ts"],
      thresholds: { statements: 46, branches: 34, functions: 32, lines: 57 },
    },
  },
});
