// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

import { ActionError, api, askAhead, logIn, OUT_OF_AI, problem, signUp, whoIsHere } from "./api";

type Answer = Response | (() => Response) | Error;
/** A server that answers in turn, and remembers what it was asked. */
function server(...answers: Answer[]) {
  const asked: { url: string; method: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    asked.push({
      url,
      method: init.method ?? "GET",
      body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
    });
    const next = answers.shift() ?? Response.json({});
    if (next instanceof Error) throw next;
    return typeof next === "function" ? next() : next;
  });
  return asked;
}
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

it("tells being logged out from not getting an answer", async () => {
  const session = (answer: Answer) => server(answer);
  session(Response.json({ email: "a@example.com" }));
  expect(await whoIsHere()).toEqual({ email: "a@example.com" });
  session(Response.json({ error: "Not authenticated" }));
  expect(await whoIsHere()).toBe("nobody");
  session(Response.json({}, { status: 401 }));
  expect(await whoIsHere()).toBe("nobody");
  session(Response.json({}, { status: 502 }));
  expect(await whoIsHere()).toBe("unknown");
  session(new Response("<html>"));
  expect(await whoIsHere()).toBe("unknown");
  session(new TypeError("offline"));
  expect(await whoIsHere()).toBe("unknown");
});

describe("signing up", () => {
  it("passes on the admin's link, logs in, and notes where they came from", async () => {
    window.history.replaceState(null, "", "/?setup=code123&utm_source=newsletter");
    const asked = server(Response.json({}), Response.json({}), Response.json({ noted: true }));
    await signUp("a@example.com", "a long enough password");
    await vi.waitFor(() => expect(asked).toHaveLength(3));
    expect(asked.map(({ url }) => url)).toEqual([
      "/_agent-native/auth/register",
      "/_agent-native/auth/login",
      "/_agent-native/actions/note-where-from",
    ]);
    expect(asked[0]?.body).toMatchObject({ email: "a@example.com", setup: "code123" });
    expect(asked[2]?.body).toEqual({ from: "newsletter" });
  });

  it("stops at what the server said was wrong", async () => {
    const asked = server(
      Response.json({ error: "An account with that email already exists." }, { status: 422 }),
    );
    await expect(signUp("a@example.com", "a long enough password")).rejects.toThrow(
      "An account with that email already exists.",
    );
    expect(asked).toHaveLength(1);
  });

  it("says plainly when the site can't be reached", async () => {
    server(new TypeError("Failed to fetch"));
    await expect(logIn("a@example.com", "x")).rejects.toThrow("Couldn't connect. Try again.");
  });
});

describe("an action", () => {
  it("sends a question in the address, and anything else as JSON", async () => {
    const asked = server(Response.json({ ok: 1 }), Response.json({ ok: 2 }));
    await api.howItLanded("s1", 3);
    await api.send("s1", "Hello");
    expect(asked[0]).toMatchObject({
      url: "/_agent-native/actions/how-it-landed?sessionId=s1&turnIdx=3",
      method: "GET",
    });
    expect(asked[1]).toMatchObject({ method: "POST", body: { sessionId: "s1", text: "Hello" } });
  });

  it("proves it is the app before something that can't be undone, and once more if asked", async () => {
    const asked = server(
      new Response(null, { status: 204 }),
      Response.json({ code: "ui_capability_required", error: "No." }, { status: 403 }),
      new Response(null, { status: 204 }),
      Response.json({ id: "p1", name: "Ruth", message: "Deleted." }),
    );
    await expect(api.remove("p1")).resolves.toMatchObject({ id: "p1" });
    expect(asked.map(({ url }) => url)).toEqual([
      "/_agent-native/ui-capability",
      "/_agent-native/actions/delete-patient",
      "/_agent-native/ui-capability",
      "/_agent-native/actions/delete-patient",
    ]);
  });

  it("opens the out-of-AI card wherever it runs out, but not when a key is being tried", async () => {
    const heard = vi.fn<(event: Event) => void>();
    window.addEventListener(OUT_OF_AI, heard);
    const out = () =>
      Response.json({ error: "That’s today’s share.", code: "limit" }, { status: 429 });
    server(out(), out());
    await expect(api.send("s1", "Hello")).rejects.toMatchObject({ code: "limit" });
    expect(heard).toHaveBeenCalledTimes(1);
    await expect(api.saveKey("sk-ant-x")).rejects.toBeInstanceOf(ActionError);
    expect(heard).toHaveBeenCalledTimes(1);
    window.removeEventListener(OUT_OF_AI, heard);
  });
});

describe("what a failure says", () => {
  it.each([
    [
      new Error("String must contain at most 2000 character(s): too_big"),
      "That's too long to send. Keep it under 2,000 characters.",
    ],
    [new ActionError("x", "limit"), "That’s today’s free AI used up. Nothing is lost."],
    [new ActionError("x", "site_limit"), "Couched is out of AI for today. Nothing is lost."],
    [new ActionError("x", "model_limit"), "Couched is out of AI for now. Nothing is lost."],
    [new ActionError("That key didn't work.", "own_key"), "That key didn't work."],
    [
      new Error("Invalid action parameters: {...}"),
      "That couldn't be sent. Try again, or reload the page.",
    ],
    [new Error(""), "Something went wrong. Try again."],
  ])("%s", (error, said) => expect(problem(error)).toBe(said));
});

describe("asking ahead", () => {
  const list = () => Response.json({ patients: [{ id: "p1" }] });
  it("uses the answer once, then asks again", async () => {
    const asked = server(list, list, list, list, list);
    askAhead("s1");
    expect(asked.map(({ url }) => url)).toContain("/_agent-native/actions/get-session?id=s1");
    expect((await api.listPatients()).patients).toHaveLength(1);
    expect(asked).toHaveLength(5);
    await api.listPatients();
    expect(asked).toHaveLength(6);
  });

  it("never uses one from before something was changed", async () => {
    const asked = server();
    askAhead(null);
    await api.startSession("p1");
    await api.listPatients();
    expect(asked.map(({ url }) => url).filter((url) => /list-patients/.test(url))).toHaveLength(2);
  });

  it("never uses one from before they logged in", async () => {
    const asked = server(
      ...Array.from({ length: 4 }, () => Response.json({ error: "Unauthorized" }, { status: 401 })),
      Response.json({}),
      Response.json({ patients: [{ id: "p1" }] }),
    );
    askAhead(null);
    await logIn("a@example.com", "a long enough password");
    expect((await api.listPatients()).patients).toHaveLength(1);
    expect(asked).toHaveLength(6);
  });

  it("says so when it couldn't connect", async () => {
    server(new TypeError("offline"));
    askAhead(null);
    await expect(api.listPatients()).rejects.toMatchObject({ code: "offline" });
  });
});
