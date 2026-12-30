import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { profileParts } from "../../server/domain/profile-parts";
import { RUTH } from "../../server/domain/ready-made";
import type { CoachAnswer, FullProfile, SessionView, Step } from "./api";
import { SessionRoom } from "./SessionRoom";

const SESSION: SessionView = {
  id: "s1",
  patientId: "p1",
  patientName: "Ruth Hale",
  about: "58, bookkeeper",
  cameAbout: "not sleeping",
  email: "Hello.",
  number: 1,
  status: "open",
  walkedOut: false,
  stopped: false,
  phase: "talk",
  minutes: 10,
  clock: "",
  turns: [
    { idx: 0, speaker: "therapist", text: "Hi Ruth.", nonverbal: null },
    { idx: 1, speaker: "patient", text: "Hello.", nonverbal: null },
  ],
  evaluations: [],
  coachNotes: [],
  previousSessionId: null,
};
const STEP: Step = {
  therapistIdx: 2,
  events: [{ kind: "patient", text: "It is, rather.", nonverbal: null }],
  walkedOut: false,
  phase: "talk",
  minutes: 12,
  clock: "",
};

/** Each action answers when the test says so. */
const waiting = new Map<string, (answer: unknown, status?: number) => void>();
const called: string[] = [];
/** What each action was last sent. */
const sent = new Map<string, unknown>();
beforeEach(() => {
  waiting.clear();
  called.length = 0;
  sent.clear();
  Element.prototype.scrollTo = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    const name = /actions\/([\w-]+)/.exec(url)?.[1] ?? url;
    called.push(name);
    if (typeof init?.body === "string") sent.set(name, JSON.parse(init.body));
    return new Promise<Response>((resolve) =>
      waiting.set(name, (answer, status = 200) => resolve(Response.json(answer, { status }))),
    );
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const answer = async (name: string, body: unknown, status?: number) => {
  await waitFor(() => expect(waiting.has(name)).toBe(true));
  waiting.get(name)!(body, status);
  waiting.delete(name);
};

function open(session: SessionView = SESSION) {
  const does = {
    onCoachOpen: vi.fn<(open: boolean) => void>(),
    onNext: vi.fn<() => Promise<void>>(() => Promise.resolve()),
    onPractise: vi.fn<(skill: string) => void>(),
    onChanged: vi.fn<() => void>(),
    onOther: vi.fn<(sessionId: string, latest: boolean) => void>(),
    onDeleted: vi.fn<(what: "session" | "patient") => void>(),
    onCoachAction: vi.fn<(answer: CoachAnswer) => void>(),
  };
  return {
    ...does,
    ...render(<SessionRoom opened={session} latest coachOpen={false} {...does} />),
  };
}
/** What has been said, without the Coach's copy of the last line. */
const room = () => within(screen.getByRole("log", { name: "You and Ruth" }));
const box = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: /Ruth/ });

it("offers no next session with someone who has stopped coming, but a way to try again", () => {
  open({ ...SESSION, status: "ended", stopped: true });
  expect(screen.queryByRole("button", { name: /^Next session/ })).toBeNull();
  expect(screen.getByText(/Take back a reply, or reopen the session, to try/)).toBeDefined();
  cleanup();
  open({ ...SESSION, status: "ended", stopped: true, walkedOut: true });
  expect(screen.getByText(/Take back a reply to try again with Ruth/)).toBeDefined();
  expect(screen.queryByRole("button", { name: "Reopen session" })).toBeNull();
  cleanup();
  // Sent away before a word was said: there is no reply to take back.
  open({ ...SESSION, turns: SESSION.turns.slice(1), status: "ended", stopped: true });
  expect(screen.getByText(/^Reopen the session to try again with Ruth/)).toBeDefined();
  cleanup();
  open({ ...SESSION, status: "ended" });
  expect(screen.getByRole("button", { name: "Next session with Ruth" })).toBeDefined();
});

it("says after a change what to do about what they already told you, once and only while it can be done", () => {
  const changed = (idx: number) => ({
    idx,
    speaker: "note" as const,
    text: "You changed Ruth’s profile: work.",
    nonverbal: null,
    changeId: `c${idx}`,
  });
  const hint = () => screen.queryAllByText(/Your change stays/);
  const [asked, told] = SESSION.turns;
  open({ ...SESSION, turns: [asked!, told!, changed(2), changed(3)] });
  expect(hint()).toHaveLength(1);
  expect(hint()[0]?.textContent).toContain("If Ruth already told you something");
  cleanup();
  // Nothing was said yet, so nothing can be at odds with it.
  open({ ...SESSION, turns: [changed(0)] });
  expect(hint()).toHaveLength(0);
  cleanup();
  open({ ...SESSION, status: "ended", turns: [asked!, told!, changed(2)] });
  expect(hint()).toHaveLength(0);
});

it("says that time goes by while the next session is on its way", async () => {
  const { onNext } = open({ ...SESSION, status: "ended" });
  const started = Promise.withResolvers<void>();
  onNext.mockReturnValueOnce(started.promise);
  await userEvent.click(screen.getByRole("button", { name: "Next session with Ruth" }));
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Time goes by…" });
  expect(button.disabled).toBe(true);
  started.resolve();
  expect(await screen.findByRole("button", { name: "Next session with Ruth" })).toBeDefined();
});

it("shows your words at once, then the answer", async () => {
  open();
  await userEvent.type(box(), "That sounds hard.{Enter}");
  expect(screen.getByText("That sounds hard.")).toBeDefined();
  expect(screen.getByText("Ruth is replying")).toBeDefined();
  await answer("send-to-patient", STEP);
  expect(await room().findByText("It is, rather.")).toBeDefined();
  expect(box().value).toBe("");
});

it("says only what has just come, and only what belongs after it waits", async () => {
  vi.stubGlobal("Highlight", Set);
  vi.stubGlobal("CSS", { highlights: new Map(), supports: () => true });
  const { container } = open();
  const beingSaid = () =>
    [...container.querySelectorAll(".saying")].map((line) => line.textContent);
  const waits = (note: string) => room().getByText(note).style.animationDelay !== "";
  expect(beingSaid()).toEqual([]);

  await userEvent.type(box(), "That sounds hard.{Enter}");
  await answer("send-to-patient", STEP);
  await room().findByText("It is, rather.");
  expect(beingSaid()).toEqual(["It is, rather."]);

  await userEvent.click(screen.getByRole("button", { name: "End session" }));
  await userEvent.click(screen.getByRole("button", { name: "End it" }));
  await answer("end-session", {
    ...STEP,
    therapistIdx: null,
    phase: "ended",
    events: [
      { kind: "note", text: "You end the session." },
      { kind: "patient", text: "Next week, then?", nonverbal: null },
      { kind: "note", text: "Ruth leaves." },
    ],
  });
  await room().findByText("Next week, then?");
  expect(beingSaid()).toEqual(["Next week, then?"]);
  expect(waits("You end the session.")).toBe(false);
  expect(waits("Ruth leaves.")).toBe(true);
});

it("gives your words back when they couldn't be sent", async () => {
  open();
  await userEvent.type(box(), "That sounds hard.{Enter}");
  await answer("send-to-patient", { message: "The AI is busy. Try again in a minute." }, 503);
  expect((await screen.findByRole("alert")).textContent).toContain("The AI is busy");
  expect(box().value).toBe("That sounds hard.");
  expect(screen.queryByText("Ruth is replying")).toBeNull();
});

it("doesn't write over what you've typed since", async () => {
  open();
  await userEvent.type(box(), "First.{Enter}");
  await userEvent.type(box(), "Second");
  await answer("send-to-patient", { message: "No." }, 503);
  await screen.findByRole("alert");
  expect(box().value).toBe("Second");
});

it("puts everything back when other words couldn't be said instead", async () => {
  const words = "What was that like?";
  open({
    ...SESSION,
    evaluations: [
      {
        turnIdx: 0,
        ownView: null,
        aim: null,
        evaluation: evaluation(),
        attempts: [{ text: words, evaluation: evaluation() }],
        disagreed: [],
      },
    ],
  });
  await userEvent.click(screen.getByRole("button", { name: "Open the evaluation" }));
  await userEvent.click(screen.getByRole("button", { name: "Say this to Ruth instead" }));
  await userEvent.click(screen.getByRole("button", { name: "Replace" }));
  expect(room().queryByText("Hello.")).toBeNull();
  await answer("say-instead", { message: "The AI is busy. Try again in a minute." }, 503);
  expect(await room().findByText("Hello.")).toBeDefined();
  expect(room().getByText("Hi Ruth.")).toBeDefined();
  expect(box().value).toBe(words);
});

it("says what an evaluation is based on, and leaves out what the AI only knows in general", async () => {
  const ours = evaluation();
  open({
    ...SESSION,
    evaluations: [
      {
        turnIdx: 0,
        ownView: null,
        aim: null,
        evaluation: {
          ...ours,
          views: [...ours.views, { ...ours.views[0]!, approach: "other:gestalt", name: "Gestalt" }],
        },
        attempts: [],
        disagreed: [],
      },
    ],
  });
  await userEvent.click(screen.getByRole("button", { name: "Open the evaluation" }));
  const from = within(screen.getByText("Where this comes from").closest("details")!);
  expect(from.getByText(/Cognitive Therapy Rating Scale/)).toBeDefined();
  expect(from.getByRole<HTMLAnchorElement>("link", { name: "Read the scale" }).href).toMatch(
    /^https:\/\/beckinstitute\.org\//,
  );
  expect(from.queryByText(/Gestalt/)).toBeNull();
});

it("takes what a rating got wrong to the Coach, with that rating and no other", async () => {
  const ours = evaluation();
  const { onCoachOpen } = open({
    ...SESSION,
    evaluations: [
      {
        turnIdx: 0,
        ownView: null,
        aim: null,
        evaluation: {
          ...ours,
          views: [
            ...ours.views,
            { ...ours.views[0]!, approach: "ifs", name: "IFS", note: "Warm." },
          ],
        },
        attempts: [],
        disagreed: ["ifs"],
      },
    ],
  });
  await userEvent.click(screen.getByRole("button", { name: "Open the evaluation" }));
  // Only on pressing it, not under every rating they ever disagreed with.
  expect(screen.queryByLabelText(/What did it get wrong/)).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Disagree" }));
  await answer("disagree", { disagreed: ["ifs", "cbt"] });
  expect(called).not.toContain("ask-coach");
  const send = screen.getByRole<HTMLButtonElement>("button", { name: "Take it to the Coach" });
  expect(send.disabled).toBe(true);
  await userEvent.type(
    screen.getByLabelText(/What did it get wrong/),
    "I slowed down on purpose{Enter}",
  );
  await waitFor(() => expect(called).toContain("ask-coach"));
  expect(onCoachOpen).toHaveBeenLastCalledWith(true);
  expect(sent.get("ask-coach")).toMatchObject({
    message:
      "I disagree with the CBT rating (6.5) of my reply “Hi Ruth.”: I slowed down on purpose",
    about: { text: "Hi Ruth.", tried: false, note: "CBT, 6.5: A start. It rushed her." },
  });
  expect(screen.queryByLabelText(/What did it get wrong/)).toBeNull();
});

it("closes the line when they take the disagreement back, and keeps the words if the Coach is busy", async () => {
  open({
    ...SESSION,
    evaluations: [
      {
        turnIdx: 0,
        ownView: null,
        aim: null,
        evaluation: evaluation(),
        attempts: [],
        disagreed: [],
      },
    ],
  });
  await userEvent.type(
    screen.getByRole("textbox", { name: "Ask your coach" }),
    "One moment{Enter}",
  );
  await waitFor(() => expect(called).toContain("ask-coach"));
  await userEvent.click(screen.getByRole("button", { name: "Open the evaluation" }));
  await userEvent.click(screen.getByRole("button", { name: "Disagree" }));
  await answer("disagree", { disagreed: ["cbt"] });
  const line = () => screen.queryByLabelText<HTMLInputElement>(/What did it get wrong/);
  await userEvent.type(line()!, "Too harsh{Enter}");
  expect(line()?.value).toBe("Too harsh");
  expect(called.filter((name) => name === "ask-coach")).toHaveLength(1);
  await userEvent.click(screen.getByRole("button", { name: "You disagree" }));
  expect(line()).toBeNull();
});

it("takes nothing back while the feedback is being written", async () => {
  open({ ...SESSION, status: "ended" });
  await userEvent.click(screen.getByRole("button", { name: "Feedback on the whole session" }));
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Take back" }).disabled).toBe(true);
  await answer("review-session", { message: "Something changed. Try again." }, 409);
  await screen.findByRole("button", { name: "Try the feedback again" });
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Take back" }).disabled).toBe(false);
});

it("shows what a change did from the Coach's answer, and offers nothing when nothing changed", async () => {
  open();
  for (const [n, changeId] of [null, "c1"].entries()) {
    await userEvent.type(
      screen.getByRole("textbox", { name: "Ask your coach" }),
      "Make her quieter{Enter}",
    );
    await answer("ask-coach", {
      reply: `Done, ${n}.`,
      action: "change_patient",
      description: null,
      patientId: "p1",
      change: "quieter",
      skill: null,
      sources: [],
      chatId: null,
    });
    await answer("change-patient", { changed: [], changeId });
    await answer("get-session", SESSION);
    await screen.findByText(`Done, ${n}.`);
    expect(screen.queryAllByRole("button", { name: "What changed" })).toHaveLength(n);
    // The button isn't kept with the answer, so the page may not load itself again meanwhile.
    expect(document.querySelectorAll("[data-only-here]")).toHaveLength(n);
  }
  await userEvent.click(screen.getByRole("button", { name: "What changed" }));
  await waitFor(() => expect(called).toContain("get-patient-changes"));
});

it("does nothing the Coach was asked for once you've left", async () => {
  const { unmount, onCoachAction } = open();
  await userEvent.type(
    screen.getByRole("textbox", { name: "Ask your coach" }),
    "Start one with Marcus{Enter}",
  );
  await waitFor(() => expect(called).toContain("ask-coach"));
  unmount();
  const start: CoachAnswer = {
    reply: "All right.",
    action: "start_session",
    description: null,
    patientId: "p2",
    change: null,
    skill: null,
    sources: [],
    chatId: null,
  };
  await answer("ask-coach", start);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(onCoachAction).not.toHaveBeenCalled();
});

function evaluation() {
  return {
    views: [
      {
        approach: "cbt",
        name: "CBT",
        band: "mixed" as const,
        rating: 6.5,
        note: "A start. It rushed her.",
        alternatives: ["And then?"],
      },
    ],
    issue: null,
  };
}

describe("what they wanted to do with a reply", () => {
  const ask = async () => {
    open();
    await userEvent.click(screen.getByRole("button", { name: "Evaluate" }));
  };

  it("is asked with the point of view, sent along, and shown with the evaluation", async () => {
    await ask();
    await userEvent.type(screen.getByLabelText(/What did you want to do here/), "Calm her down");
    await userEvent.click(screen.getByRole("button", { name: "See the evaluation" }));
    await answer("evaluate-reply", evaluation());
    expect(sent.get("evaluate-reply")).toMatchObject({ aim: "Calm her down" });
    // Every usual point of view, without choosing one first.
    expect(sent.get("evaluate-reply")).not.toHaveProperty("approaches");
    expect(await screen.findByText(/What you wanted: “Calm her down”/)).toBeTruthy();
    // All of it at once, nothing to open first.
    expect(screen.getByRole("img", { name: "6.5 out of 10" })).toBeTruthy();
    expect(screen.getByText("A start. It rushed her.")).toBeTruthy();
    expect(screen.getByText(/“And then\?”/)).toBeTruthy();
    expect(screen.queryByLabelText(/What did you want to do here/)).toBeNull();
  });

  it("can be left empty", async () => {
    await ask();
    await userEvent.click(screen.getByRole("button", { name: "See the evaluation" }));
    await answer("evaluate-reply", evaluation());
    expect(sent.get("evaluate-reply")).toMatchObject({ aim: null });
    await screen.findByRole("button", { name: "Say it again" });
    expect(screen.queryByText(/What you wanted/)).toBeNull();
  });
});

describe("What could I say?", () => {
  const SAY = "What is it like at three?";
  const suggested = {
    to: "Hello.",
    turnIdx: 1,
    suggestions: [{ approach: "cbt", name: "CBT", say: SAY, why: "It starts from one night." }],
  };
  const ask = () => userEvent.click(screen.getByRole("button", { name: "What could I say?" }));

  it("is asked for beside the box, and the one you pick goes in it and is not sent", async () => {
    const { onCoachOpen } = open();
    await ask();
    expect(onCoachOpen).toHaveBeenLastCalledWith(true);
    await answer("suggest-replies", suggested);
    expect(await screen.findByText("It starts from one night.")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Use this: CBT" }));
    expect(box().value).toBe(SAY);
    expect(onCoachOpen).toHaveBeenLastCalledWith(false);
    await waitFor(() => expect(document.activeElement).toBe(box()));
    expect(called).toEqual(["suggest-replies"]);
  });

  it("isn't there before the patient has said something, or once the session is over", () => {
    const button = () => screen.queryByRole("button", { name: "What could I say?" });
    const { unmount } = open({ ...SESSION, turns: [] });
    expect(button()).toBeNull();
    unmount();
    open({ ...SESSION, status: "ended" });
    expect(button()).toBeNull();
  });

  it("goes under what they had begun themselves, and is replaced by another line, not added to", async () => {
    open();
    await ask();
    await userEvent.type(box(), "I had begun this");
    const other = { approach: "dbt", name: "DBT", say: "Another.", why: "Shorter." };
    await answer("suggest-replies", {
      ...suggested,
      suggestions: [...suggested.suggestions, other],
    });
    await userEvent.click(await screen.findByRole("button", { name: "Use this: CBT" }));
    expect(box().value).toBe(`I had begun this\n\n${SAY}`);
    await userEvent.click(screen.getByRole("button", { name: "Use this: DBT" }));
    expect(box().value).toBe("I had begun this\n\nAnother.");
  });

  it("isn't offered again when they say the same words later on", async () => {
    const line = (idx: number, speaker: "therapist" | "patient", text: string) => ({
      idx,
      speaker,
      text,
      nonverbal: null,
    });
    open({
      ...SESSION,
      turns: [
        ...SESSION.turns,
        line(2, "therapist", "And your brother?"),
        line(3, "patient", "Hello."),
      ],
      coachNotes: [
        {
          question: "What could I say?",
          answer: "",
          sources: [],
          suggested: suggested as never,
        },
      ],
    });
    expect(screen.queryByRole("button", { name: "Use this: CBT" })).toBeNull();
  });

  it("no longer offers it once they've said something else", async () => {
    open({
      ...SESSION,
      coachNotes: [
        {
          question: "What could I say?",
          answer: "",
          sources: [],
          suggested: { ...suggested, to: "Earlier." } as never,
        },
      ],
    });
    expect(screen.getByText("It starts from one night.")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Use this: CBT" })).toBeNull();
  });

  it("asks for the same again when it failed", async () => {
    open();
    await ask();
    await answer("suggest-replies", { message: "The AI is busy. Try again in a minute." }, 503);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(called).toEqual(["suggest-replies", "suggest-replies"]);
  });
});

describe("the full profile", () => {
  const PROFILE: FullProfile = {
    name: "Ruth Calloway",
    about: "52, teacher",
    cameAbout: "her sleep",
    toldYou: [],
    parts: profileParts(RUTH, []),
    otherRisk: [],
    lived: [],
  };
  async function opened() {
    // The page's own dialogs aren't in jsdom.
    HTMLDialogElement.prototype.showModal = function show() {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = () => undefined;
    open();
    await userEvent.click(screen.getByRole("button", { name: "Full profile" }));
    await answer("get-patient-profile", PROFILE);
    return within(await screen.findByRole("dialog", { name: "Ruth Calloway" }));
  }

  it("opens, and keeps what they haven't said behind one more click", async () => {
    const card = await opened();
    expect(card.getByText("intellectualising").closest("details")).toBeNull();
    const secret = card.getByText(RUTH.unsaid[0]!.content, { exact: false });
    expect(secret.closest("details")).toHaveProperty("open", false);
    expect(card.getByText("Life circumstances & stressors")).toBeTruthy();
  });

  it("can be rewritten, and sends only what is different", async () => {
    const card = await opened();
    expect(card.getByText(/Facts are best changed before they come up/)).toBeTruthy();
    await userEvent.click(card.getByRole("button", { name: "Edit" }));
    expect(card.getByText(/Facts are best changed before they come up/)).toBeTruthy();
    const defences = card.getByLabelText(/^Defence mechanisms/);
    await userEvent.clear(defences);
    await userEvent.type(defences, "sulking{enter}{enter}humour");
    await userEvent.selectOptions(card.getByLabelText("Difficulty level"), "expert");
    await userEvent.click(card.getByRole("button", { name: "Save" }));
    const parts = { ...PROFILE.parts, defences: ["sulking", "humour"] };
    await answer("edit-patient-profile", { ...PROFILE, parts });
    expect(sent.get("edit-patient-profile")).toEqual({
      id: "p1",
      edits: { defences: ["sulking", "humour"], difficulty: "expert" },
    });
    await answer("get-session", SESSION);
    expect(await card.findByText("sulking")).toBeTruthy();
    expect(card.getByRole("status").textContent).toContain("next reply");
  });

  it("can be left blank, all but the name", async () => {
    const card = await opened();
    await userEvent.click(card.getByRole("button", { name: "Edit" }));
    await userEvent.clear(card.getByLabelText("Name"));
    await userEvent.click(card.getByRole("button", { name: "Save" }));
    expect(called).not.toContain("edit-patient-profile");
    await userEvent.type(card.getByLabelText("Name"), "Ruth Calloway");
    await userEvent.clear(card.getByLabelText("Trauma history"));
    await userEvent.click(card.getByRole("button", { name: "Save" }));
    await answer("edit-patient-profile", { ...PROFILE, parts: { ...PROFILE.parts, trauma: "" } });
    expect(sent.get("edit-patient-profile")).toEqual({ id: "p1", edits: { trauma: "" } });
    await answer("get-session", SESSION);
  });
});

it("offers to keep talking only when time is up, and then there's nothing left to choose", async () => {
  const user = userEvent.setup();
  open();
  expect(screen.queryByRole("button", { name: "Keep talking" })).toBeNull();
  cleanup();
  open({ ...SESSION, phase: "closing" });
  expect(screen.getByLabelText("Say goodbye to Ruth")).toBeDefined();
  await user.click(screen.getByRole("button", { name: "Keep talking" }));
  const note = { idx: 2, speaker: "note" as const, text: "You keep talking.", nonverbal: null };
  await answer("keep-talking", { ...SESSION, turns: [...SESSION.turns, note] });
  expect(sent.get("keep-talking")).toEqual({ sessionId: "s1" });
  await screen.findByText("You keep talking.");
  expect(screen.getByLabelText("Reply to Ruth")).toBeDefined();
  expect(screen.queryByRole("button", { name: "Keep talking" })).toBeNull();
});
