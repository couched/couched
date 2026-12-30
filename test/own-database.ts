/** Runs before each database test file, before anything of the app is imported. */
import { afterAll } from "vitest";

import { copyOfTemplate, drop, urlOf } from "./databases.js";

const name = await copyOfTemplate();
process.env.DATABASE_URL = urlOf(name); // guard:allow-env-mutation — tests only

afterAll(async () => {
  const { closeDbExec } = await import("@agent-native/core/db");
  await closeDbExec();
  await drop(name);
  // Clearing up can wait its turn when the machine is busy; that says nothing about the tests.
}, 60_000);
