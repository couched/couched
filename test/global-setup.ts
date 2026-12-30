import { closeDbExec } from "@agent-native/core/db";

import { dropTemplate, makeTemplate, templateUrl } from "./databases.js";

export default async function setup(): Promise<() => Promise<void>> {
  await makeTemplate();
  const before = process.env.DATABASE_URL;
  process.env.DATABASE_URL = templateUrl(); // guard:allow-env-mutation — tests only
  const { default: migrate } = await import("../server/plugins/db.js");
  const { runBetterAuthMigrations } = await import("@agent-native/core/server");
  // Every migration on an empty database, and a second time, when there is nothing left to do.
  const log = console.log;
  console.log = () => undefined;
  try {
    await runBetterAuthMigrations(); // the framework's own tables, logins included
    await migrate({});
    await migrate({});
  } finally {
    console.log = log;
    await closeDbExec();
  }
  process.env.DATABASE_URL = before ?? ""; // guard:allow-env-mutation — tests only
  return async () => {
    await dropTemplate();
  };
}
