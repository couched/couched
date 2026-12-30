/**
 * What a page needs to know while it is made: a fresh, unguessable value,
 * written on the scripts the page means to run and named in its content policy,
 * and whether whoever asked may be signed in. The framework takes the cookies
 * away before a loader sees them, so that is looked up first. The page's route
 * and the render share both through the request's async context; kept on
 * globalThis so both see the same store when the development server loads them
 * apart.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";

interface PageFacts {
  nonce: string;
  stranger: boolean;
}

const KEY = Symbol.for("couched.page-facts");
const holder = globalThis as { [KEY]?: AsyncLocalStorage<PageFacts> };
const store = (holder[KEY] ??= new AsyncLocalStorage<PageFacts>());

/** Runs a page's render with a nonce of its own. */
export function withNonce<T>(cookies: string | null, render: (nonce: string) => T): T {
  const nonce = randomBytes(18).toString("base64");
  return store.run({ nonce, stranger: !/session/i.test(cookies ?? "") }, () => render(nonce));
}

/** The nonce of the page being rendered, if any. */
export const pageNonce = (): string | undefined => store.getStore()?.nonce;

/** Whether they can't be signed in, having no cookie from it. When there is no telling, they may be. */
export const isStranger = (): boolean => store.getStore()?.stranger ?? false;
