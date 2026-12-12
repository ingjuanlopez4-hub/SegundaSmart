import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    fileParallelism: false,
    // Only the app's own tests. Without this, vitest also ran the stale copy in
    // artifacts/staging-local/workspace/, doubling run time and mixing results.
    // scripts/staging-local.mjs copies this file into that workspace, where the
    // same pattern resolves to the copy's own src/.
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      // Server logic and API contracts; UI components are covered by the E2E suite.
      include: ["src/lib/**/*.ts", "src/app/api/**/*.ts"],
      // Browser-only photo preparation runs in the E2E suite instead.
      exclude: ["**/*.test.ts", "**/*.d.ts", "src/lib/photo-client.ts", "src/lib/photo-worker.ts"],
      reporter: ["text-summary", "html"],
      // A few points below the measured baseline (95/90/96/95): CI fails if coverage drops.
      thresholds: { statements: 93, branches: 88, functions: 93, lines: 93 },
    },
  },
});
