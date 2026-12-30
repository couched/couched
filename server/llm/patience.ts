/**
 * How long one request waits for the AI, however many calls it makes: sending a
 * message can take four. After that something is stuck, and the person is better
 * off trying again. It has to be less than what a proxy allows: Cloudflare gives
 * up after about two minutes, and then people would see its error, not ours.
 */
import { AsyncLocalStorage } from "node:async_hooks";

const PATIENCE_MS = 90_000;
const asked = new AsyncLocalStorage<AbortSignal>();

/** Everything `work` asks the AI shares one wait. */
export const withPatience = <T>(work: () => Promise<T>): Promise<T> =>
  asked.run(AbortSignal.timeout(PATIENCE_MS), work);

/** What is left of this request's wait, or a whole one outside a request. */
export const patienceLeft = (): AbortSignal => asked.getStore() ?? AbortSignal.timeout(PATIENCE_MS);

/** What a call that ran out of it says. */
export const TOOK_TOO_LONG = "The model took too long to answer.";
