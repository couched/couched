/** Feedback on one reply: asked for, kept, added to, disagreed with, and said again. */
import { describe, expect, it, vi } from "vitest";

import { goes, patientOf, returns, REVIEW, says, someone } from "../../test/people.js";
import type { EvaluatedReply } from "../agents/evaluator.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import { endSession, sendToPatient, takeBack } from "./in-session.js";
import { disagree, evaluateReply, feedbackOn, sayAgain, setOwnView } from "./replies.js";
import { getReview } from "./reviews.js";
import { getSession, startSession } from "./sessions.js";

// No search model in tests: nothing is in the knowledge base anyway.
vi.mock("../rag/embed.js", () => ({
  embedQuery: async () => Array.from({ length: 384 }, () => 0),
  toVector: (numbers: number[]) => `[${numbers.join(",")}]`,
}));

/** After the line that says how they came in. */
const REPLY = 1;
const view = (note: string) => ({
  assessment: note,
  rating: 6,
  alternative: "What is the night like?",
});
const judged = (views: EvaluatedReply["views"]): { tool: EvaluatedReply } => ({
  tool: { riskLive: false, safety: null, views, issue: null },
});
/** A model that must not be asked. */
const unasked = () => ({ engine: createFakeEngine([]) });

async function said(words = "Hi Ruth.") {
  const owner = someone();
  const { id } = await startSession(owner, await patientOf(owner));
  await sendToPatient(owner, id, words, { engine: createFakeEngine(says("Hello.")) });
  return { owner, id };
}

it("is written once, then kept", async () => {
  const { owner, id } = await said();
  const first = await evaluateReply(
    owner,
    id,
    REPLY,
    ["cbt"],
    {},
    {
      engine: createFakeEngine([judged({ cbt: view("It stays with the sleep.") })]),
    },
  );
  expect(first.views.map(({ approach }) => approach)).toEqual(["cbt"]);
  expect(await evaluateReply(owner, id, REPLY, ["cbt"], {}, unasked())).toEqual(first);
});

it("adds an approach asked for later, and changes nothing already said", async () => {
  const { owner, id } = await said();
  const first = await evaluateReply(
    owner,
    id,
    REPLY,
    ["cbt"],
    {},
    {
      engine: createFakeEngine([judged({ cbt: view("From CBT.") })]),
    },
  );
  const both = await evaluateReply(
    owner,
    id,
    REPLY,
    ["cbt", "ifs"],
    {},
    {
      engine: createFakeEngine([judged({ ifs: view("From IFS.") })]),
    },
  );
  expect(both.views[0]).toEqual(first.views[0]);
  expect(both.views.map(({ note }) => note)).toEqual(["From CBT.", "From IFS."]);
});

it("has nothing more to say from any approach while someone's safety is in question", async () => {
  const { owner, id } = await said("Are you safe tonight?");
  const safety = await evaluateReply(
    owner,
    id,
    REPLY,
    ["cbt"],
    {},
    {
      engine: createFakeEngine([
        {
          tool: {
            riskLive: true,
            safety: { ...view("You asked."), rating: 8 },
            views: { cbt: null },
            issue: null,
          },
        },
      ]),
    },
  );
  expect(safety.views.map(({ approach }) => approach)).toEqual(["safety"]);
  expect(await evaluateReply(owner, id, REPLY, ["ifs"], {}, unasked())).toEqual(safety);
});

it("is only of their own replies", async () => {
  const { owner, id } = await said();
  await expect(evaluateReply(owner, id, REPLY + 1, ["cbt"], {}, unasked())).rejects.toMatchObject({
    code: "not-a-reply",
  });
  await expect(evaluateReply(someone(), id, REPLY, ["cbt"], {}, unasked())).rejects.toMatchObject({
    code: "not-found",
  });
});

it("sees what the feedback on the whole session said about the same moment", async () => {
  const { owner, id } = await said();
  await endSession(owner, id, { engine: createFakeEngine([goes(), returns(true)]) });
  await getReview(owner, id, { engine: createFakeEngine([REVIEW]) });
  const engine = createFakeEngine([judged({ cbt: view("Fine.") })]);
  await evaluateReply(owner, id, REPLY, ["cbt"], {}, { engine });
  expect(JSON.stringify(engine.calls[0])).toContain(REVIEW.tool.moments[0]!.what);
});

it("can be disagreed with, one approach at a time, and agreed with again", async () => {
  const { owner, id } = await said();
  await evaluateReply(
    owner,
    id,
    REPLY,
    ["cbt", "ifs"],
    {},
    {
      engine: createFakeEngine([judged({ cbt: view("A."), ifs: view("B.") })]),
    },
  );
  expect(await disagree(owner, id, REPLY, "cbt", true)).toEqual(["cbt"]);
  expect(await disagree(owner, id, REPLY, "ifs", true)).toEqual(["cbt", "ifs"]);
  expect(await disagree(owner, id, REPLY, "cbt", false)).toEqual(["ifs"]);
  await expect(disagree(owner, id, REPLY, "psychodynamic", true)).rejects.toMatchObject({
    code: "not-found",
  });
});

it("keeps what they thought of their own reply, once it has been evaluated", async () => {
  const { owner, id } = await said();
  await expect(setOwnView(owner, id, REPLY, "helpful")).rejects.toMatchObject({
    code: "not-a-reply",
  });
  await evaluateReply(
    owner,
    id,
    REPLY,
    ["cbt"],
    {},
    {
      engine: createFakeEngine([judged({ cbt: view("A.") })]),
    },
  );
  expect(await setOwnView(owner, id, REPLY, "helpful")).toEqual({
    turnIdx: REPLY,
    ownView: "helpful",
  });
});

it("evaluates the same moment said again, the same way, without changing the session", async () => {
  const { owner, id } = await said();
  await expect(sayAgain(owner, id, REPLY, "Hello, Ruth.", unasked())).rejects.toMatchObject({
    code: "not-a-reply",
  });
  await evaluateReply(
    owner,
    id,
    REPLY,
    ["ifs"],
    {},
    {
      engine: createFakeEngine([judged({ ifs: view("A.") })]),
    },
  );
  const before = await getSession(owner, id);
  const engine = createFakeEngine([judged({ ifs: view("Warmer.") })]);
  const again = await sayAgain(owner, id, REPLY, "Hello, Ruth. Take a seat.", { engine });
  expect(again.views.map(({ approach, note }) => [approach, note])).toEqual([["ifs", "Warmer."]]);
  expect(JSON.stringify(engine.calls[0])).toContain("Take a seat.");
  expect((await feedbackOn(owner, id, REPLY))?.attempts).toHaveLength(1);
  expect((await getSession(owner, id)).turns).toEqual(before.turns);
});

it("keeps nothing said again for a reply taken back while it was being evaluated", async () => {
  const { owner, id } = await said();
  await evaluateReply(
    owner,
    id,
    REPLY,
    ["ifs"],
    {},
    {
      engine: createFakeEngine([judged({ ifs: view("A.") })]),
    },
  );
  const fake = createFakeEngine([judged({ ifs: view("Warmer.") })]);
  const meanwhile: typeof fake = {
    ...fake,
    async *stream(options) {
      await takeBack(owner, id, REPLY);
      yield* fake.stream(options);
    },
  };
  await expect(
    sayAgain(owner, id, REPLY, "Hello, Ruth. Take a seat.", { engine: meanwhile }),
  ).rejects.toMatchObject({ code: "not-a-reply", status: 409 });
  expect(await feedbackOn(owner, id, REPLY)).toBeNull();
});

describe("what they wanted to do with it", () => {
  const sent = (engine: ReturnType<typeof createFakeEngine>) =>
    JSON.stringify(engine.calls[0]?.messages);

  it("goes to the evaluator, is kept, and is there for the next point of view", async () => {
    const { owner, id } = await said();
    const engine = createFakeEngine([judged({ cbt: view("From CBT.") })]);
    await evaluateReply(owner, id, REPLY, ["cbt"], { aim: " calm her down " }, { engine });
    expect(sent(engine)).toContain("calm her down");
    expect((await getSession(owner, id)).evaluations[0]?.aim).toBe("calm her down");

    const next = createFakeEngine([judged({ ifs: view("From IFS.") })]);
    // Said after they've seen an evaluation, it changes nothing.
    await evaluateReply(owner, id, REPLY, ["ifs"], { aim: "explore" }, { engine: next });
    expect(sent(next)).toContain("calm her down");
    expect(sent(next)).not.toContain("explore");
  });

  it("is what other words at the same moment are judged against too", async () => {
    const { owner, id } = await said();
    const first = createFakeEngine([judged({ cbt: view("From CBT.") })]);
    await evaluateReply(owner, id, REPLY, ["cbt"], { aim: "calm her down" }, { engine: first });
    const again = createFakeEngine([judged({ cbt: view("Closer.") })]);
    await sayAgain(owner, id, REPLY, "Hello, Ruth. Take a seat.", { engine: again });
    expect(sent(again)).toContain("calm her down");
  });

  it("is never needed", async () => {
    const { owner, id } = await said();
    const engine = createFakeEngine([judged({ cbt: view("From CBT.") })]);
    await evaluateReply(owner, id, REPLY, ["cbt"], { aim: "  " }, { engine });
    expect(sent(engine)).not.toContain("wanted to do here");
    expect((await getSession(owner, id)).evaluations[0]?.aim).toBeNull();
  });
});
