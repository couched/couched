import path from "node:path";

import { defineConfig } from "vitest/config";

const resolve = { alias: { "@": path.resolve(import.meta.dirname, "./app") } };
const exclude = ["**/node_modules/**", "**/.output/**", "e2e/**"];

export default defineConfig({
  test: {
    projects: [
      // Rules, prompts and helpers: no database, no network.
      {
        resolve,
        test: {
          name: "unit",
          include: ["{actions,app,server,evals}/**/*.test.ts"],
          exclude: [...exclude, "**/*.db.test.ts"],
          env: { DATABASE_URL: "pglite:memory" },
        },
      },
      // What the page does with what it gets, and with what comes too late.
      {
        resolve,
        test: { name: "page", include: ["app/**/*.test.tsx"], exclude, environment: "happy-dom" },
      },
      // What is saved, and what happens when two things happen at once: a real Postgres.
      {
        resolve,
        test: {
          name: "database",
          include: ["{actions,server,test}/**/*.db.test.ts"],
          exclude,
          globalSetup: "test/global-setup.ts",
          setupFiles: ["test/own-database.ts"],
          testTimeout: 20_000,
        },
      },
    ],
    coverage: {
      include: ["server/**/*.ts", "actions/**/*.ts", "app/**/*.{ts,tsx}"],
      exclude: ["**/*.test.*", "server/plugins/**", "server/routes/**"],
      reporter: ["text-summary", "html"],
      // A floor a little under where it is, so it can't slip unnoticed. The
      // page's screens are tested in a browser (e2e/), which isn't counted here.
      thresholds: {
        "server/**": { lines: 85, functions: 80 },
        "actions/**": { lines: 75 },
      },
    },
  },
});
