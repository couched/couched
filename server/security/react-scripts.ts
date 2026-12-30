/**
 * React's own scripts for showing what finished rendering after the first
 * chunk of a page. The framework renders without passing the page's nonce, so
 * React writes them bare. They are recognised by comparing them with what this
 * same React writes, found once by rendering a little page that waits.
 */
import { createElement, lazy, Suspense } from "react";
import { renderToReadableStream } from "react-dom/server.browser";

export interface ReactsOwn {
  /** Notes the time; always the same. */
  timing: string;
  /** Defines how a finished part takes its place; always the same, followed by the first reveal. */
  runtime: string;
}

/** A reveal: it moves a finished part, named by two ids, into place. Nothing else. */
const REVEALS = /(?:\$RC\("[\w:]+","[\w:]+"\);?)+$/;

export function isReactsOwn(code: string, own: ReactsOwn): boolean {
  if (code === own.timing) return true;
  const reveals = REVEALS.exec(code)?.[0];
  if (!reveals) return false;
  const before = code.slice(0, code.length - reveals.length);
  return before === "" || before === own.runtime;
}

let found: Promise<ReactsOwn> | undefined;
/** Every page waits for this, so one that failed is tried again for the next page instead of being kept. */
export const reactsOwn = (): Promise<ReactsOwn> =>
  (found ??= render().catch((error: unknown) => {
    found = undefined;
    throw error;
  }));

async function render(): Promise<ReactsOwn> {
  const Later = lazy(
    () =>
      new Promise<{ default: () => null }>((resolve) =>
        setTimeout(() => resolve({ default: () => null }), 1),
      ),
  );
  const waits = () => createElement(Suspense, { fallback: null }, createElement(Later));
  const stream = await renderToReadableStream(createElement("div", null, waits(), waits()), {
    signal: AbortSignal.timeout(5_000),
  });
  const html = await new Response(stream).text();
  const [timing = "", first = ""] = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(
    ([, code = ""]) => code,
  );
  const reveal = REVEALS.exec(first)?.[0] ?? "";
  if (!timing.includes("$RT") || !reveal)
    throw new Error("React's own scripts weren't where expected.");
  return { timing, runtime: first.slice(0, first.length - reveal.length) };
}
