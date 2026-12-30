import { createHash } from "node:crypto";

import { expect, it } from "vitest";

import { contentSecurityPolicy, frameworkScripts, hardenHeaders } from "./headers.js";
import { isReactsOwn, reactsOwn } from "./react-scripts.js";

const NONCE = "abc123";
const sha = (code: string) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`;
const CONFIG =
  'window.__AGENT_NATIVE_CONFIG__=Object.assign({},window.__AGENT_NATIVE_CONFIG__,{"appHomePath":"/"});';
const EARLY = "if(!Object.hasOwn){}";
/** A page as the framework writes it: its own scripts first, then React's, each with the nonce. */
const page = (body = "") =>
  `<!DOCTYPE html><html><head><script data-early>${EARLY}</script><meta charSet="utf-8"/>` +
  `<script nonce="${NONCE}">theme()</script><script data-config>${CONFIG}</script></head>` +
  `<body>${body}<script src="/a.js"></script><script nonce="${NONCE}" type="module">start()</script></body></html>`;
const react = await reactsOwn();
const policy = (html: string, checksPeople = false) =>
  contentSecurityPolicy(html, { nonce: NONCE, dev: false, react, checksPeople });

it("runs what carries the page's nonce, and the framework's own few by their hash", () => {
  expect(policy(page())).toContain(
    `script-src 'self' 'nonce-${NONCE}' ${sha(EARLY)} ${sha(CONFIG)};`,
  );
  expect(/script-src[^;]*unsafe/.test(policy(page()))).toBe(false);
});

it("doesn't run a script that got into the page some other way", () => {
  const injected = "fetch('/steal?'+document.cookie)";
  expect(frameworkScripts(page(`<p>Hi</p><script>${injected}</script>`), react)).toEqual([
    EARLY,
    CONFIG,
  ]);
  expect(policy(page(`<script>${injected}</script>`))).not.toContain(sha(injected));
});

it("doesn't run one dressed as the framework's, past the top of the page or holding code", () => {
  const dressed = [
    `<script data-early>${EARLY}</script>`,
    `<script data-config>window.__AGENT_NATIVE_CONFIG__=Object.assign({},window.__AGENT_NATIVE_CONFIG__,alert(1));</script>`,
    `<script>globalThis.__AGENT_NATIVE_BUILD_ID__=alert(1);</script>`,
  ].join("");
  expect(frameworkScripts(page(dressed), react)).toEqual([EARLY, CONFIG]);
  expect(frameworkScripts(`<html><head><script>${EARLY}</script></head></html>`, react)).toEqual(
    [],
  );
});

it("runs React's own scripts for what finished late, and nothing passed off as them", () => {
  const reveal = '$RC("B:1","S:1")';
  for (const own of [react.timing, `${react.runtime}$RC("B:0","S:0")`, reveal])
    expect(isReactsOwn(own, react)).toBe(true);
  for (const posing of [`${reveal};alert(1)`, `alert(1);${reveal}`, '$RC("B:1",alert(1))', "$RT=1"])
    expect(isReactsOwn(posing, react)).toBe(false);
  expect(frameworkScripts(page(`<script>${reveal}</script>`), react)).toEqual([
    EARLY,
    CONFIG,
    reveal,
  ]);
});

it("can't be put inside another site", () => {
  expect(policy(page())).toContain("frame-ancestors 'none'");
  const headers = new Headers({ "permissions-policy": "camera=*" });
  hardenHeaders(headers);
  expect(headers.get("x-frame-options")).toBe("DENY");
  expect(headers.get("permissions-policy")).toContain("camera=()");
});

it("only talks to sockets in development", () => {
  expect(policy(page())).not.toContain("ws:");
  expect(
    contentSecurityPolicy(page(), { nonce: NONCE, dev: true, react, checksPeople: false }),
  ).toContain("ws:");
});

it("lets Cloudflare's check in only where the site uses it", () => {
  expect(policy(page())).not.toContain("cloudflare");
  expect(policy(page())).toContain("frame-src 'none'");
  const checking = policy(page(), true);
  expect(checking).toMatch(/script-src [^;]*https:\/\/challenges\.cloudflare\.com;/);
  expect(checking).toContain("frame-src https://challenges.cloudflare.com;");
});
