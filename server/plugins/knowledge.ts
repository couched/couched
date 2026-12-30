/**
 * Gets the Coach's knowledge base ready in the background at startup: builds it
 * the first time (a few minutes, downloading the public sources), and loads the
 * embedding model so the first question doesn't wait for it. Never blocks or
 * fails startup.
 */
import { spawn } from "node:child_process";
import { constants, setPriority } from "node:os";

import { defineNitroPlugin } from "@agent-native/core/server";
import { sql } from "drizzle-orm";

import { getDb } from "../db/index.js";
import { rowsOf } from "../db/rows.js";
import { embedQuery } from "../rag/embed.js";
import { SOURCES } from "../rag/sources.js";

/** How scripts/knowledge.ts ends when it is done but a source could not be downloaded. */
const SOME_MISSING = 2;

async function loadedSources() {
  const [row] = rowsOf<{ n: number | string }>(
    await getDb().execute(sql`SELECT count(DISTINCT document_id) AS n FROM kb_chunks`),
  );
  return { loaded: Number(row?.n ?? 0), total: SOURCES.length };
}

/**
 * In a process of its own, at the lowest priority: embedding takes every core
 * it can get, and the app has to stay quick. It skips what is already there, so
 * a build cut short picks up where it stopped.
 */
function build() {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", "scripts/knowledge.ts"], {
      stdio: ["ignore", "ignore", "inherit"],
    });
    child.once("error", reject);
    // The lowest there is, set by Node itself: the image has no other tools. Lowering it needs no rights.
    if (child.pid) setPriority(child.pid, constants.priority.PRIORITY_LOW);
    child.once("exit", (code, signal) =>
      code === 0 || code === SOME_MISSING
        ? resolve()
        : reject(new Error(`building it stopped with ${signal ?? `code ${code}`}`)),
    );
  });
}

export default defineNitroPlugin(() => {
  if (process.env.COUCHED_KNOWLEDGE === "off") return; // guard:allow-env-credential — a switch, for the end-to-end test: nothing to download
  setTimeout(() => {
    void (async () => {
      try {
        const { loaded, total } = await loadedSources();
        if (loaded < total) {
          console.log(
            `[knowledge] Building the Coach's knowledge base (${loaded} of ${total} sources ready). Couched works meanwhile.`,
          );
          await build();
          const after = await loadedSources();
          console.log(
            after.loaded < total
              ? `[knowledge] Ready, with ${after.loaded} of ${total} sources. Restart to try the rest again.`
              : "[knowledge] Ready.",
          );
        }
        await embedQuery("warm up");
      } catch (error) {
        console.warn("[knowledge] Not ready:", error instanceof Error ? error.message : error);
      }
    })();
  }, 2000);
});
