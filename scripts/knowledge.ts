/**
 * Build or refresh the knowledge base: `pnpm knowledge` (all sources) or
 * `pnpm knowledge annomi tip-50` (some). Run inside the app container.
 */
import { closeDbExec } from "@agent-native/core/db";
import { loadEnv } from "@agent-native/core/scripts";

import { ingestAll } from "../server/rag/ingest.js";

loadEnv();

try {
  const only = process.argv.slice(2);
  const started = Date.now();
  const reports = await ingestAll({ only, log: (line) => console.log(line) });
  const missing = reports.filter((report) => report.status === "missing");
  console.log(
    `Done in ${((Date.now() - started) / 1000).toFixed(0)}s. ${reports.length - missing.length} of ${reports.length} sources ready.`,
  );
  // Not a failure: a site may be down today. Told apart from one (server/plugins/knowledge.ts).
  if (missing.length) process.exitCode = 2;
} finally {
  await closeDbExec();
}
