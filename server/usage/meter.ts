/**
 * Stands at the door of every model call made for someone signed in: may it be
 * made, on whose key, and what did it cost. Tests and evals have nobody signed
 * in, so they pass straight through.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

import type { AgentEngine } from "@agent-native/core/agent/engine";
import { getRequestUserEmail, hasRequestContext } from "@agent-native/core/server/request-context";
import { calculateCost } from "@agent-native/core/usage";
import { eq, sql } from "drizzle-orm";

import { stillHere } from "../account/gone.js";
import { getDb, schema } from "../db/index.js";
import {
  costOf,
  dollars,
  refusal,
  type Refusal,
  RUNNING,
  type Tokens,
} from "../domain/spending.js";
import { DEMO_ENGINE_NAME } from "../llm/demo-engine.js";
import { RUNNING_CALL, standingOf } from "./limits.js";
import { engineWith, readOwnKey } from "./own-key.js";

const { modelCalls } = schema;

/** The next AI call can't be made. Nothing was sent, so nothing is lost. */
/** A model call while serving a request, with nobody signed in to count it against. */
export class UnownedCall extends Error {
  constructor() {
    super("Sign in to use the AI.");
  }
}

export class LimitError extends Error {
  constructor(
    readonly code: Refusal,
    limit: number | null,
  ) {
    super(
      code === "paused"
        ? "This account is paused."
        : code === "limit"
          ? `You’ve used today’s ${dollars(limit ?? 0)} of AI. There’s more after midnight UTC, or add your own Claude key in the app.`
          : "Couched has used up its AI for today. There’s more after midnight UTC, or add your own Claude key in the app.",
    );
    this.name = "LimitError";
  }
}

/** One thing a person asked for. It can take several calls: once the first is allowed, the rest are too, so nothing stops halfway. */
const asked = new AsyncLocalStorage<{ allowed: boolean; finishing: boolean }>();

export function asOneThing<T>(
  work: () => Promise<T>,
  options: { finishing?: boolean } = {},
): Promise<T> {
  return asked.run({ allowed: false, finishing: options.finishing ?? false }, work);
}

export interface Call {
  /** Their own key's engine, or null to use the site's. */
  engine: AgentEngine | null;
  finish: (result: {
    job: string;
    engine: string;
    model: string;
    tokens: Tokens;
    outcome: string;
    ms: number;
  }) => Promise<void>;
}

/**
 * Null outside any request: tests, evals and the command line. Inside one,
 * somebody must be signed in, or nothing would count the call; it isn't made.
 *
 * Whether there is money left and writing down that some of it is about to be
 * spent happen as one step, one person after another, across every server the
 * site runs on. So a hundred calls at once get as far as the limit, not past it.
 */
export async function openCall(): Promise<Call | null> {
  const owner = getRequestUserEmail();
  if (!owner) {
    if (hasRequestContext()) throw new UnownedCall();
    return null;
  }
  const thing = asked.getStore();
  const key = (await readOwnKey(owner))?.value ?? null;
  const id = randomUUID();
  await getDb().transaction(async (tx) => {
    await stillHere(tx, owner);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('couched-spending'))`);
    const standing = await standingOf(owner, {
      ownKey: key !== null,
      finishing: thing?.finishing ?? false,
      db: tx,
    });
    const no = refusal(standing);
    if (no && !(thing?.allowed && no !== "paused")) throw new LimitError(no, standing.personLimit);
    const nothingYet = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      ms: 0,
    };
    await tx.insert(modelCalls).values({
      id,
      ownerEmail: owner,
      job: "",
      engine: "",
      model: "",
      ...nothingYet,
      costMicros: RUNNING,
      ownKey: key !== null,
      outcome: RUNNING_CALL,
    });
  });
  if (thing) thing.allowed = true;
  return {
    engine: key ? engineWith(key) : null,
    async finish({ tokens, ...call }) {
      try {
        await getDb()
          .update(modelCalls)
          .set({ ...call, ...tokens, costMicros: costOfCall(call, tokens) })
          // guard:allow-unscoped — the call this began; they may have deleted their account since, and it still cost something
          .where(eq(modelCalls.id, id));
      } catch (error) {
        // The reply matters more than the bookkeeping. The call goes on counting as the most it could have cost.
        console.error(
          "[usage] couldn't record a call:",
          error instanceof Error ? error.message : error,
        );
      }
    },
  };
}

function costOfCall({ engine, model }: { engine: string; model: string }, tokens: Tokens): number {
  // Demo replies are written in advance.
  if (engine === DEMO_ENGINE_NAME) return 0;
  // The framework counts in hundredths of a cent.
  return (
    costOf(model, tokens) ??
    calculateCost(
      tokens.inputTokens,
      tokens.outputTokens,
      model,
      tokens.cacheReadTokens,
      tokens.cacheWriteTokens,
    ) * 100
  );
}
