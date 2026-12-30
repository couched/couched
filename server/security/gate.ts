/**
 * The first thing every request meets: is this one of Couched's addresses, is
 * it a reasonable size, sent the way it is read, and has this place been trying
 * too often? Signing up with an admin's address needs the link from the log, and
 * signing up or writing to us needs a person, when the site checks that.
 */
import { defineEventHandler, getHeader, getRequestIP, type H3Event, setResponseStatus } from "h3";

import { doorAt } from "../domain/tries.js";
import { plain, wayIn } from "../domain/ways-in.js";
import { OUR_ACTIONS } from "../our-actions.js";
import { maySignUp, NEEDS_LINK } from "./admin-sign-up.js";
import { isPerson, PERSON_HEADER, personCheck } from "./person-check.js";
import { countTry } from "./tries.js";

/** Far more than the longest thing anyone can write here. */
export const BIGGEST_BODY = 512 * 1024;

export const gate = defineEventHandler(async (event) => {
  const { pathname } = event.url;
  const refuse = (status: number, error: string) => {
    setResponseStatus(event, status);
    return { error };
  };
  if (wayIn(pathname, OUR_ACTIONS) === "closed") return refuse(404, "Not found");
  // Following a link from somewhere else shouldn't log anyone out.
  if (pathname.toLowerCase().includes("/auth/logout") && event.req.method !== "POST")
    return refuse(405, "Use POST.");
  // A body that doesn't say how long it is could go on for ever.
  if (getHeader(event, "transfer-encoding")) return refuse(411, "Say how long it is.");
  if (Number(getHeader(event, "content-length") ?? 0) > BIGGEST_BODY)
    return refuse(413, "That’s too long.");

  const door = doorAt(event.req.method, plain(pathname) ?? "");
  if (!door) return undefined;
  const readsEmail = door === "login" || door === "register";
  // The framework also reads forms. What it reads has to be what is checked here.
  if (readsEmail && !isJson(getHeader(event, "content-type")))
    return refuse(415, "Send it as JSON.");
  const body = readsEmail ? await sent(event) : {};
  const email = typeof body.email === "string" ? body.email : null;
  const wait = await countTry(door, { address: addressOf(event), account: email });
  if (wait !== null)
    return refuse(
      429,
      `Too many tries. Wait ${wait === 1 ? "a minute" : `${wait} minutes`}, then try again.`,
    );
  if (door === "register" && email && !maySignUp(email, body.setup)) return refuse(403, NEEDS_LINK);
  const check = door === "register" || door === "contact" ? personCheck() : null;
  if (check) {
    const token = getHeader(event, PERSON_HEADER);
    // The framework's own sign-in page, for connecting an assistant, can't show the check.
    if (!token && door === "register")
      return refuse(403, "Create your account on the homepage first, then log in here.");
    const person = await isPerson(check, token, addressOf(event));
    if (person === "no")
      return refuse(403, "We couldn’t tell that you’re a person. Reload the page and try again.");
    if (person === "unknown")
      return refuse(503, "We couldn’t check that you’re a person. Try again in a minute.");
  }
  return undefined;
});

const isJson = (type: string | undefined) => /^application\/json\s*(;|$)/i.test(type ?? "");

/** A copy of what was sent: the framework reads the body itself later. */
async function sent(event: H3Event): Promise<Record<string, unknown>> {
  const body: unknown = await event.req
    .clone()
    .json()
    .catch(() => null);
  return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
}

/**
 * Where a request came from. Anyone can write a header, so one is believed only
 * if whoever runs the site says their proxy sets it, such as cf-connecting-ip.
 * In a list, the last one is what the nearest proxy wrote; the ones before it
 * could have come from anyone.
 */
export function addressOf(event: H3Event): string | null {
  const trusted = process.env.COUCHED_IP_HEADER; // guard:allow-env-credential — a header's name, not a credential
  return (
    (trusted ? getHeader(event, trusted)?.split(",").at(-1)?.trim() : getRequestIP(event)) || null
  );
}
