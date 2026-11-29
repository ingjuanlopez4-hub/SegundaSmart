import { defineConfig, devices } from "@playwright/test";

const port = 3300;
// Isolated server: its own migrated SQLite and local disk storage. Empty values
// win over .env/.env.local, so remote Turso, Blob and OpenAI are never used.
const env = {
  DATABASE_URL: "file:./e2e.db",
  TURSO_DATABASE_URL: "",
  TURSO_AUTH_TOKEN: "",
  BLOB_READ_WRITE_TOKEN: "",
  OPENAI_API_KEY: "",
  APP_URL: `http://127.0.0.1:${port}`,
  NEXT_TELEMETRY_DISABLED: "1",
};

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  globalTeardown: "./e2e/teardown.ts",
  use: {
    baseURL: env.APP_URL,
    // The system Chrome (preinstalled on GitHub's Ubuntu runners): no browser download.
    channel: "chrome",
    trace: "retain-on-failure",
  },
  projects: [{ name: "mobile", use: { ...devices["Pixel 5"], channel: "chrome" } }],
  webServer: {
    // Requires a prior `npm run build`.
    command: `npx prisma migrate reset --force --skip-seed --skip-generate && npx next start -H 127.0.0.1 -p ${port}`,
    url: `${env.APP_URL}/login`,
    env,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
