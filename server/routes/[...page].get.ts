import { brotliCompressSync, constants, gzipSync } from "node:zlib";

import { createH3SSRHandler } from "@agent-native/core/server/ssr-handler";
import { defineEventHandler, type H3Event } from "h3";

import { contentSecurityPolicy } from "../security/headers.js";
import { withNonce } from "../security/nonce.js";
import { personCheck } from "../security/person-check.js";
import { reactsOwn } from "../security/react-scripts.js";

const page = createH3SSRHandler(() => import("virtual:react-router/server-build"));

/** Quick rather than smallest: it is done for every page. */
const brotli = (html: string) =>
  brotliCompressSync(html, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } });

/** The framework's page, with Couched's own content policy. */
export default defineEventHandler((event) =>
  withNonce(event.req.headers.get("cookie"), (nonce) => withPolicy(event, nonce)),
);

async function withPolicy(event: H3Event, nonce: string) {
  const response = await page(event);
  if (
    !(response instanceof Response) ||
    !response.headers.get("content-type")?.includes("text/html")
  )
    return response;
  const html = await response.text();
  const headers = new Headers(response.headers);
  headers.set(
    "content-security-policy",
    contentSecurityPolicy(html, {
      nonce,
      dev: process.env.NODE_ENV === "development",
      react: await reactsOwn(),
      checksPeople: personCheck() !== null,
    }),
  );
  // Set by the framework so other sites can read the page; nothing needs to.
  headers.delete("access-control-allow-origin");
  // Each page has its own nonce, so no proxy or browser may keep it for anyone else.
  for (const cache of ["cache-control", "cdn-cache-control", "netlify-cdn-cache-control"])
    headers.set(cache, "no-store");
  headers.delete("surrogate-control");
  // Said before the page itself, so the styles aren't fetched after every script: nothing can be drawn without them.
  for (const [link] of html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*>/g)) {
    const href = /\bhref="([^"]+)"/.exec(link)?.[1];
    if (href?.startsWith("/")) headers.append("link", `<${href}>; rel=preload; as=style`);
  }
  headers.append("vary", "accept-encoding");
  const accepted = event.req.headers.get("accept-encoding") ?? "";
  const kind = ["br", "gzip"].find((name) => accepted.includes(name));
  if (kind) headers.set("content-encoding", kind);
  return new Response(kind === "br" ? brotli(html) : kind ? gzipSync(html) : html, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
