/**
 * The gate on its own, sent what someone trying to get round it would send. The
 * browser tests (e2e/gate.spec.ts) send the same to the built site.
 */
import { H3, mockEvent } from "h3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { someone } from "../../test/people.js";
import { adminLinks } from "./admin-sign-up.js";
import { addressOf, BIGGEST_BODY, gate } from "./gate.js";

const ADMIN = "admin@example.com";
const PASSWORD = "a long enough password";
const THROUGH = "through to the framework";

const site = new H3().use(gate).all("/**", () => THROUGH);
const send = async (path: string, init: RequestInit = {}) => {
  const answer = await site.fetch(new Request(`http://localhost${path}`, init));
  return { status: answer.status, through: (await answer.text()) === THROUGH };
};
const json = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

beforeEach(() => vi.stubEnv("COUCHED_ADMIN_EMAIL", ADMIN));
afterEach(() => vi.unstubAllEnvs());

describe("the gate", () => {
  it("lets Couched's own actions through, and nothing else of the framework's", async () => {
    expect(await send("/_agent-native/actions/list-patients")).toEqual({
      status: 200,
      through: true,
    });
    for (const path of [
      "/_agent-native/agent-chat",
      "/_agent-native/actions/db-query",
      "/_agent-native/actions/get-admin-numbers-but-not",
      "/_agent-native/auth/ba/sign-up/email",
      "/_AGENT-NATIVE/actions/db-query",
    ])
      expect(await send(path, { method: "POST" }), path).toEqual({ status: 404, through: false });
  });

  it("logs nobody out for following a link", async () => {
    const path = "/_agent-native/auth/logout";
    expect(await send(path)).toEqual({ status: 405, through: false });
    expect(await send(path, { method: "POST" })).toEqual({ status: 200, through: true });
  });

  it("doesn't read a body that won't say how long it is, or is too long", async () => {
    const chunked = await send("/_agent-native/actions/contact-us", {
      ...json({ text: "Hi" }),
      headers: { "content-type": "application/json", "transfer-encoding": "chunked" },
    });
    expect(chunked.status).toBe(411);
    const long = await send("/_agent-native/actions/contact-us", {
      ...json({ text: "Hi" }),
      headers: { "content-type": "application/json", "content-length": String(BIGGEST_BODY + 1) },
    });
    expect(long.status).toBe(413);
  });

  describe("signing up with the admin's address", () => {
    const register = (init: RequestInit) => send("/_agent-native/auth/register", init);

    it("needs the link from the log, however the address is written", async () => {
      for (const email of [ADMIN, ADMIN.toUpperCase(), ` ${ADMIN} `])
        expect((await register(json({ email, password: PASSWORD }))).status, email).toBe(403);
      const [link] = await adminLinks("http://localhost");
      const setup = new URL(link!.link).searchParams.get("setup");
      expect(await register(json({ email: ADMIN, password: PASSWORD, setup }))).toEqual({
        status: 200,
        through: true,
      });
    });

    it("can't be sent any other way than the one that is checked", async () => {
      const fields = { email: ADMIN, password: PASSWORD };
      for (const init of [
        { method: "POST", body: new URLSearchParams(fields) },
        { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify(fields) },
        {
          method: "POST",
          body: Object.entries(fields).reduce(
            (form, [k, v]) => (form.append(k, v), form),
            new FormData(),
          ),
        },
        { method: "POST", body: JSON.stringify(fields) },
      ])
        expect(await register(init)).toEqual({ status: 415, through: false });
    });

    it("lets anyone else sign up", async () => {
      expect(await register(json({ email: someone(), password: PASSWORD }))).toEqual({
        status: 200,
        through: true,
      });
    });
  });

  describe("checking for a person", () => {
    const cloudflare = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
    const REGISTER = "/_agent-native/auth/register";
    const CONTACT = "/_agent-native/actions/contact-us";
    const join = (headers: Record<string, string> = {}) =>
      json({ email: someone(), password: PASSWORD }, headers);
    beforeEach(() => {
      vi.stubEnv("COUCHED_TURNSTILE_SITE_KEY", "public");
      vi.stubEnv("COUCHED_TURNSTILE_SECRET", "private");
      vi.stubGlobal(
        "fetch",
        cloudflare
          .mockReset()
          .mockImplementation(async (_, init) =>
            Response.json(
              (init.body as string).includes('"good"')
                ? { success: true }
                : { success: false, "error-codes": ["invalid-input-response"] },
            ),
          ),
      );
    });
    afterEach(() => vi.unstubAllGlobals());

    it("is needed to sign up and to write to us, however the address is spelled", async () => {
      for (const path of [REGISTER, CONTACT, `${REGISTER}/`, "/_agent-native//auth/register"]) {
        expect((await send(path, join())).status, path).toBe(403);
        expect((await send(path, join({ "x-person-check": "made up" }))).status, path).toBe(403);
        expect((await send(path, join({ "x-person-check": "good" }))).status, path).toBe(200);
      }
    });

    it("isn't asked of anyone logging in or already practising", async () => {
      expect((await send("/_agent-native/auth/login", join())).status).toBe(200);
      expect((await send("/_agent-native/actions/list-patients")).status).toBe(200);
      expect(cloudflare).not.toHaveBeenCalled();
    });

    it("says to try later when Cloudflare can't be asked", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      cloudflare.mockRejectedValue(new Error("down"));
      expect((await send(REGISTER, join({ "x-person-check": "good" }))).status).toBe(503);
    });
  });

  it("counts a login however it was going to be sent", async () => {
    const form = {
      method: "POST",
      body: new URLSearchParams({ email: someone(), password: "wrong" }),
    };
    expect((await send("/_agent-native/auth/login", form)).status).toBe(415);
  });
});

describe("where a request came from", () => {
  const from = (header: string) =>
    addressOf(mockEvent("/", { headers: { "x-forwarded-for": header } }));

  it("believes no header unless told to", () => {
    expect(from("203.0.113.9")).toBeNull();
  });

  it("takes what the nearest proxy wrote, not what came before it", () => {
    vi.stubEnv("COUCHED_IP_HEADER", "x-forwarded-for");
    expect(from("1.2.3.4, 203.0.113.9")).toBe("203.0.113.9");
  });
});
