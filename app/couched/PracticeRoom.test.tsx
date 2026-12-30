import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CoachAnswer, PatientSummary, SceneFile } from "./api";
import { PracticeRoom } from "./PracticeRoom";

const RYAN: PatientSummary = {
  id: "p1",
  name: "Ryan Cole",
  origin: "described",
  oneLine: "21, car salesman",
  cameAbout: "his temper",
  sessions: 1,
  openSessionId: null,
  stopped: false,
  updatedAt: "",
};
const FEELINGS = { id: "feelings" as const, name: "Hearing the feeling" };
const result = (answer: string) => ({
  skill: FEELINGS,
  band: "mixed" as const,
  note: "You were kind.",
  answer,
  examples: ["Say more?"],
  issue: null,
});
const said = (idx: number, text: string) => ({
  idx,
  text,
  ownView: null,
  result: result(`Answer to ${text}`),
  feedback: null,
});
const SCENE: SceneFile = {
  id: "x1",
  skill: FEELINGS,
  name: "Dean",
  who: "34, scaffolder",
  before: "Second session.",
  lines: [{ speaker: "patient", text: "It's fine." }],
  withWho: null,
  blind: false,
  own: null,
  attempts: [said(0, "one"), said(1, "two")],
  coachNotes: [],
};

/** What each action answers, and what it was last sent. */
const answers = new Map<string, { body: unknown; status?: number }>();
const sent = new Map<string, unknown>();
beforeEach(() => {
  answers.clear();
  sent.clear();
  answers.set("list-skills", {
    body: {
      skills: [{ ...FEELINGS, about: "About it.", timesSuggested: 0, practised: 0 }],
      own: [],
    },
  });
  Element.prototype.scrollTo = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    const name = /actions\/([\w-]+)/.exec(url)?.[1] ?? url;
    if (typeof init?.body === "string") sent.set(name, JSON.parse(init.body));
    const { body, status = 200 } = answers.get(name) ?? { body: { error: "?" }, status: 500 };
    return Promise.resolve(Response.json(body, { status }));
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = (sceneId: string | null) =>
  render(
    <PracticeRoom
      suggested={null}
      sceneId={sceneId}
      patients={[RYAN]}
      coachOpen={false}
      onCoachOpen={vi.fn<(open: boolean) => void>()}
      onTint={vi.fn<(tint: string) => void>()}
      onScene={vi.fn<(id: string | null) => void>()}
      onCoachAction={vi.fn<(answer: CoachAnswer) => void>()}
    />,
  );
const box = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Reply to Dean" });
const patientSaid = () => screen.getByRole("log", { name: "The scene" }).textContent;

describe("who to practise with", () => {
  it("is one of their patients, or whoever they describe", async () => {
    const user = userEvent.setup();
    answers.set("start-practice", { body: { ...SCENE, name: "Ryan" } });
    open(null);
    await user.click(await screen.findByRole("button", { name: "Hearing the feeling" }));
    await user.type(screen.getByLabelText("With"), "someone else");
    expect(screen.queryByRole("button", { name: "Ryan Cole" })).toBeNull();
    await user.clear(screen.getByLabelText("With"));
    await user.click(screen.getByRole("button", { name: "Ryan Cole" }));
    await user.click(screen.getByRole("button", { name: "Start" }));
    expect(sent.get("start-practice")).toEqual({ skill: "feelings", who: null, patientId: "p1" });
    expect(await screen.findByRole("button", { name: "Another moment" })).toBeTruthy();
  });
});

describe("a scene that goes on", () => {
  it("takes back a reply after asking, and puts the words back", async () => {
    const user = userEvent.setup();
    answers.set("get-scene", { body: SCENE });
    answers.set("take-back-practice", {
      body: { text: "one", scene: { ...SCENE, attempts: [] } },
    });
    open("x1");
    await user.click((await screen.findAllByRole("button", { name: "Take back" }))[0]!);
    expect(screen.getByText(/removes everything after it/)).toBeTruthy();
    await user.click(within(screen.getByRole("alert")).getByRole("button", { name: "Take back" }));
    await waitFor(() => expect(box().value).toBe("one"));
    expect(sent.get("take-back-practice")).toEqual({ sceneId: "x1", idx: 0 });
    expect(patientSaid()).not.toContain("Answer to two");
  });

  it("carries on, and keeps the words when it couldn't", async () => {
    const user = userEvent.setup();
    answers.set("get-scene", { body: SCENE });
    answers.set("answer-practice", { body: { error: "No." }, status: 500 });
    open("x1");
    await waitFor(() => expect(patientSaid()).toContain("Answer to two"));
    await user.type(box(), "three{Enter}");
    await waitFor(() => expect(box().value).toBe("three"));
    answers.set("answer-practice", {
      body: { ...result("Answer to three"), idx: 2, feedback: null },
    });
    await user.type(box(), "{Enter}");
    await waitFor(() => expect(patientSaid()).toContain("Answer to three"));
    expect(patientSaid()).toContain("Answer to two");
    expect(sent.get("answer-practice")).toEqual({ sceneId: "x1", text: "three" });
  });

  it("evaluates a reply where it is", async () => {
    const user = userEvent.setup();
    answers.set("get-scene", { body: SCENE });
    answers.set("evaluate-reply", {
      body: {
        views: [
          {
            approach: "cbt",
            name: "CBT",
            band: "helpful",
            rating: 7,
            note: "Good.",
            alternatives: ["Go on."],
          },
        ],
        issue: null,
      },
    });
    open("x1");
    await user.click((await screen.findAllByRole("button", { name: "Evaluate" }))[1]!);
    await user.click(screen.getByRole("button", { name: "See the evaluation" }));
    expect(await screen.findByRole("region", { name: "CBT" })).toBeTruthy();
    expect(sent.get("evaluate-reply")).toEqual({ sceneId: "x1", turnIdx: 1, aim: null });
  });
});

describe("a skill of your own", () => {
  const drafted = (who: string | null) =>
    answers.set("draft-skill", {
      body: { ok: true, name: "Saying goodbye", good: "Say it plainly.", who },
    });
  const wish = () => screen.getByLabelText("What do you want to practise?");
  async function begin() {
    const user = userEvent.setup();
    open(null);
    await user.click(await screen.findByRole("button", { name: /Your own skill/ }));
    return user;
  }

  it("asks who with from the start, like the others, and keeps what they said", async () => {
    drafted("a teenager");
    const user = await begin();
    await user.type(screen.getByLabelText("With"), "a retired judge");
    await user.type(wish(), "ending therapy");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByLabelText(/A good reply would/);
    expect(screen.getByLabelText("With")).toHaveProperty("value", "a retired judge");
    await user.click(screen.getByRole("button", { name: "Start" }));
    await waitFor(() =>
      expect(sent.get("start-practice")).toMatchObject({
        own: { name: "Saying goodbye", who: "a retired judge" },
        who: "a retired judge",
      }),
    );
  });

  it("can be with one of their patients, chosen before anything else", async () => {
    drafted(null);
    const user = await begin();
    await user.click(screen.getByRole("button", { name: "Ryan Cole" }));
    await user.type(wish(), "ending therapy");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(await screen.findByRole("button", { name: "Start" }));
    await waitFor(() =>
      expect(sent.get("start-practice")).toMatchObject({ who: null, patientId: "p1" }),
    );
  });

  it("fills in who their words were about, and forgets it when the words change", async () => {
    drafted("a teenager");
    const user = await begin();
    await user.type(wish(), "ending therapy with a teenager");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByLabelText(/A good reply would/);
    expect(screen.getByLabelText("With")).toHaveProperty("value", "a teenager");
    await user.type(wish(), "!");
    expect(screen.getByLabelText("With")).toHaveProperty("value", "");
  });
});
