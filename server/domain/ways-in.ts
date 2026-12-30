/**
 * Every address Couched answers at. The framework underneath comes with its own
 * chat, database tools, file uploads, provider settings and more, open to anyone
 * signed in. None of that is part of Couched, and some of it would get around
 * the daily limits or show what a patient is holding back. So this is a list of
 * what is let in, and everything else isn't there: a new version of the
 * framework can't open a door nobody looked at.
 */
const FRAMEWORK = "/_agent-native";

const ACCOUNT = ["/auth/login", "/auth/register", "/auth/logout", "/auth/session"];
/** Used by every page, or by whatever watches that the site is up. */
const PLUMBING = ["/ui-capability", "/speculation-rules.json", "/ping"];
/** Connecting an assistant (MCP), and how it signs in. */
const ASSISTANTS = ["/mcp", "/mcp/oauth/authorize", "/mcp/oauth/token", "/mcp/oauth/register"];
const APPROVALS = /^\/mcp\/approvals(\/[\w-]+){0,2}$/;
const DISCOVERY =
  /^\/\.well-known\/(oauth-protected-resource|oauth-authorization-server|openid-configuration)(\/mcp)?$/;

export type Way = "open" | "closed";

/** `actions` are the names of Couched's own. */
export function wayIn(pathname: string, actions: ReadonlySet<string>): Way {
  const path = plain(pathname);
  if (path === null) return "closed";
  if (path === "/mcp" || path.startsWith("/mcp/"))
    return ASSISTANTS.includes(path) || APPROVALS.test(path) ? "open" : "closed";
  if (path.startsWith("/.well-known")) return DISCOVERY.test(path) ? "open" : "closed";
  // Pages and files: the page itself decides which addresses it knows.
  if (!/^\/_agent[-_]native/.test(path)) return "open";
  const inside = path.slice(FRAMEWORK.length);
  if (ACCOUNT.includes(inside) || PLUMBING.includes(inside)) return "open";
  const action = /^\/actions\/([\w-]+)$/.exec(inside)?.[1];
  return action && actions.has(action) ? "open" : "closed";
}

/** One spelling for each address, so /_agent-native//x or /%5Fagent-native/x can't slip past. Null when it can't be read. */
export function plain(pathname: string): string | null {
  try {
    const path = decodeURIComponent(pathname)
      .toLowerCase()
      .replace(/\\/g, "/")
      .replace(/\/{2,}/g, "/");
    if (path.includes("%") || path.split("/").includes("..")) return null;
    return path.length > 1 ? path.replace(/\/$/, "") : path;
  } catch {
    return null;
  }
}
