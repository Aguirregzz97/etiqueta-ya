import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// DB-level tests: real queries against the database in .env.local (staging).
// Local only; each test creates its own rows and deletes them.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("./src/test/server-only-stub.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.db.test.ts"],
    setupFiles: ["./src/test/load-env.ts"],
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
