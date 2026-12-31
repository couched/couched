/** What a browser may do with Couched's pages. The framework's defaults allow for apps shown inside other sites; Couched never is. */
import { createHash } from "node:crypto";

import { FROM } from "../../app/couched/film.js";
import { CHALLENGES } from "./person-check.js";
import { isReactsOwn, type ReactsOwn } from "./react-scripts.js";

/** On every response, whoever wrote it. */
export function hardenHeaders(headers: Headers): void {
  headers.set("x-frame-options", "DENY");
  headers.set("permissions-policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  headers.set("referrer-policy", "same-origin");
}

/**
 * The policy for one page. Scripts run from Couched itself, or when they carry
 * this page's nonce, which React writes on every script it renders. A script
 * that got into the page any other way has no nonce, so it doesn't run.
 */
export function contentSecurityPolicy(
  html: string,
  options: {
    nonce: string;
    dev: boolean;
    react: ReactsOwn;
    /** Whether the page may ask Cloudflare if it's a person signing up. */
    checksPeople: boolean;
  },
): string {
  const hashes = [
    ...new Set(
      frameworkScripts(html, options.react).map(
        (code) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`,
      ),
    ),
  ];
  return [
    "default-src 'self'",
    [
      "script-src 'self'",
      `'nonce-${options.nonce}'`,
      ...hashes,
      ...(options.checksPeople ? [CHALLENGES] : []),
    ].join(" "),
    `frame-src ${options.checksPeople ? CHALLENGES : "'none'"}`,
    // React writes style attributes, which can't be named by a hash.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    `media-src ${FROM}`,
    // The development server tells the page about changes over a socket.
    `connect-src 'self'${options.dev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/**
 * The framework writes a few scripts around React's render, which can't carry
 * the nonce. They are allowed by their hash, and only where nothing from the
 * page can be: at the very top of <head>, before the first thing React writes
 * (its charset); as a plain assignment of data that must parse as JSON; or as
 * React's own scripts for showing what finished late (react-scripts.ts).
 */
export function frameworkScripts(html: string, react: ReactsOwn): string[] {
  const head = /<head\b[^>]*>/i.exec(html);
  const rendered = html.search(/<meta charset/i);
  const early = (at: number) => !!head && head.index < at && at < rendered;
  return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, attributes = "", code = ""]) => code && !/\b(src|nonce)=/i.test(attributes))
    .filter(({ index, 2: code = "" }) => early(index) || onlyData(code) || isReactsOwn(code, react))
    .map(({ 2: code = "" }) => code);
}

const ASSIGNS = [
  /^window\.__AGENT_NATIVE_CONFIG__=Object\.assign\(\{\},window\.__AGENT_NATIVE_CONFIG__,([\s\S]*)\);$/,
  /^globalThis\.__AGENT_NATIVE_BUILD_ID__=([\s\S]*);$/,
];
function onlyData(code: string): boolean {
  const value = ASSIGNS.map((assigns) => assigns.exec(code)?.[1]).find(
    (found) => found !== undefined,
  );
  if (value === undefined) return false;
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}
