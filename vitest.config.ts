import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // tsconfig conserva JSX para Next. Las pruebas lo necesitan convertido.
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    fileParallelism: false,
    // Las pruebas de integración eliminan filas. Aislar también las ejecuciones directas de Vitest.
    env: {
      DATABASE_URL: "file:./test.db",
      TURSO_DATABASE_URL: "",
      TURSO_AUTH_TOKEN: "",
      OPENAI_API_KEY: "",
      BLOB_READ_WRITE_TOKEN: "",
    },
  },
});
