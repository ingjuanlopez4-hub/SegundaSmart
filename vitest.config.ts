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
  },
});
