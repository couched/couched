/** Practising one skill in short scenes. */
import { describe, expect, it, vi } from "vitest";

import { patientOf, someone } from "../../test/people.js";
import { SCENE } from "../../test/scene.js";
import { MOST_REPLIES } from "../domain/practice-talk.js";
import { RUTH } from "../domain/ready-made.js";
import { SKILL_IDS } from "../domain/skills.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import {
  answerPractice,
  disagreeInPractice,
  evaluatePractice,
  ratePractice,
  sayAgainInPractice,
  takeBackPractice,
} from "./practice-replies.js";
import {
  coachScene,
  deleteScene,
  getScene,
  listScenes,
  listSkills,
  startPractice,
} from "./practice.js";

// No search model in tests: nothing is in the knowledge base anyway.
vi.mock("../rag/embed.js", () => ({
  embedQuery: async () => Array.from({ length: 384 }, () => 0),
  toVector: (numbers: number[]) => `[${numbers.join(",")}]`,
}));

const TRUTH = SCENE.truth;
const JUDGED = {
  band: "helpful",
  note: "You asked plainly.",
  examples: ["What is that like for you?", "Tell me more about the nights."],
  issue: null,
};
const written = () => ({ engine: createFakeEngine([{ tool: SCENE }]) });
const judged = () => ({
  engine: createFakeEngine([{ tool: { answer: "Most nights." } }, { tool: JUDGED }]),
});
const ASKED = "Are you thinking about suicide?";
const evaluated = (rating = 7) => ({
  engine: createFakeEngine([
    {
      tool: {
        riskLive: false,
        safety: null,
        views: { cbt: { assessment: "You asked.", rating, alternative: "Say more?" } },
        issue: null,
      },
    },
  ]),
});
const texts = (scene: { attempts: { text: string }[] }) => scene.attempts.map(({ text }) => text);

describe("a scene for any skill", () => {
  it("doesn't say which skill until they have answered", async () => {
    const owner = someone();
    const scene = await startPractice(owner, null, written());
    expect(scene.skill).toBeNull();
    expect((await getScene(owner, scene.id)).skill).toBeNull();
    expect((await listScenes(owner))[0]?.skill).toBeNull();
    expect((await coachScene(owner, scene.id)).scene.skill).toBeNull();

    const answer = await answerPractice(owner, scene.id, ASKED, null, judged());
    expect(answer.skill.name).toBeTruthy();
    expect((await getScene(owner, scene.id)).skill).toEqual(answer.skill);
  });
});

it("never shows what is really going on for the person, not even to the Coach", async () => {
  const owner = someone();
  const scene = await startPractice(owner, "suicide", written());
  await answerPractice(owner, scene.id, ASKED, null, judged());
  for (const shown of [
    scene,
    await getScene(owner, scene.id),
    await listScenes(owner),
    await coachScene(owner, scene.id),
  ])
    expect(JSON.stringify(shown)).not.toContain(TRUTH);
});

it("is theirs alone", async () => {
  const [owner, other] = [someone(), someone()];
  const { id } = await startPractice(owner, "feelings", written());
  for (const attempt of [
    () => getScene(other, id),
    () => answerPractice(other, id, ASKED, null, judged()),
    () => ratePractice(other, id, "helpful"),
    () => deleteScene(other, id),
    () => coachScene(other, id),
    () => takeBackPractice(other, id, 0),
    () => evaluatePractice(other, id, 0, ["cbt"], {}, evaluated()),
    () => sayAgainInPractice(other, id, 0, ASKED, evaluated()),
    () => disagreeInPractice(other, id, 0, "cbt", true),
  ])
    await expect(attempt()).rejects.toMatchObject({ code: "not-found" });
  expect(await listScenes(other)).toEqual([]);
  await expect(getScene(owner, id)).resolves.toMatchObject({ id });
});

it("keeps what they thought of their latest try", async () => {
  const owner = someone();
  const { id } = await startPractice(owner, "feelings", written());
  await expect(ratePractice(owner, id, "mixed")).rejects.toMatchObject({ code: "not-found" });
  await answerPractice(owner, id, "That sounds hard.", null, judged());
  await answerPractice(owner, id, ASKED, null, judged());
  await ratePractice(owner, id, "mixed");
  expect((await getScene(owner, id)).attempts.map(({ ownView }) => ownView)).toEqual([
    null,
    "mixed",
  ]);
});

it("lists scenes by when they were last used", async () => {
  const owner = someone();
  const first = await startPractice(owner, "feelings", written());
  const second = await startPractice(owner, "opening", written());
  expect((await listScenes(owner)).map(({ id }) => id)).toEqual([second.id, first.id]);
  await answerPractice(owner, first.id, ASKED, null, judged());
  expect((await listScenes(owner)).map(({ id }) => id)).toEqual([first.id, second.id]);
  await deleteScene(owner, second.id);
  expect((await listScenes(owner)).map(({ id }) => id)).toEqual([first.id]);
});

it("offers every skill, and the ones they wrote themselves", async () => {
  const owner = someone();
  const own = { name: "Talking about weight", good: null };
  const scene = await startPractice(owner, own, written());
  expect(scene.skill).toEqual({ id: "own", name: own.name });
  const { skills, own: theirs } = await listSkills(owner);
  expect(skills.map(({ id }) => id).toSorted()).toEqual([...SKILL_IDS].toSorted());
  expect(theirs).toEqual([own]);
});

describe("a scene that goes on", () => {
  it("carries on from their answer, and is judged with what was said", async () => {
    const owner = someone();
    const { id } = await startPractice(owner, "feelings", written());
    expect((await answerPractice(owner, id, "That sounds hard.", null, judged())).idx).toBe(0);
    const next = judged();
    expect((await answerPractice(owner, id, "What are nights like?", null, next)).idx).toBe(1);
    const [person, judge] = next.engine.calls.map((call) => JSON.stringify(call));
    for (const asked of [person, judge]) {
      expect(asked).toContain("THERAPIST: That sounds hard.");
      expect(asked).toContain("DEAN: Most nights.");
    }
    expect(judge).not.toContain("They have tried this before");
    expect(texts(await getScene(owner, id))).toEqual([
      "That sounds hard.",
      "What are nights like?",
    ]);
  });

  it("goes back to before a reply, which the next go is compared with", async () => {
    const owner = someone();
    const { id } = await startPractice(owner, "feelings", written());
    await answerPractice(owner, id, "Hm.", null, judged());
    await answerPractice(owner, id, "Cheer up.", null, judged());
    await answerPractice(owner, id, "Anyway.", null, judged());
    const { text, scene } = await takeBackPractice(owner, id, 1);
    expect(text).toBe("Cheer up.");
    expect(texts(scene)).toEqual(["Hm."]);
    const again = judged();
    expect((await answerPractice(owner, id, "Tell me more.", null, again)).idx).toBe(3);
    const judge = JSON.stringify(again.engine.calls[1]);
    expect(judge).toContain("They have tried this before");
    expect(judge).toContain("Cheer up.");
    expect(judge).not.toContain("Anyway.");
    expect(texts(await getScene(owner, id))).toEqual(["Hm.", "Tell me more."]);
    await expect(takeBackPractice(owner, id, 1)).rejects.toMatchObject({ code: "not-a-reply" });
    const { scene: forCoach } = await coachScene(owner, id);
    expect(forCoach.wentOn).toContain("Tell me more.");
    expect(forCoach.wentOn).not.toContain("Cheer up.");
    expect(forCoach.otherTries).toContain("Cheer up.");
  });

  it("answers a reply only once when it is sent twice", async () => {
    const owner = someone();
    const { id } = await startPractice(owner, "feelings", written());
    const sent = await Promise.allSettled([
      answerPractice(owner, id, "Hello.", null, judged()),
      answerPractice(owner, id, "Hello.", null, judged()),
    ]);
    expect(sent.map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
    expect((await getScene(owner, id)).attempts).toHaveLength(1);
  });

  it("ends somewhere", async () => {
    const owner = someone();
    const { id } = await startPractice(owner, "feelings", written());
    for (let n = 0; n < MOST_REPLIES; n++)
      await answerPractice(owner, id, `Reply ${n}`, null, judged());
    await expect(answerPractice(owner, id, "More", null, judged())).rejects.toMatchObject({
      code: "not-a-reply",
    });
  });
});

describe("evaluating a reply in a scene", () => {
  it("is kept with the reply, and more views can be added", async () => {
    const owner = someone();
    const { id } = await startPractice(owner, "feelings", written());
    await answerPractice(owner, id, "That sounds hard.", null, judged());
    const asked = evaluated();
    await evaluatePractice(owner, id, 0, ["cbt"], { aim: "To slow down" }, asked);
    const call = JSON.stringify(asked.engine.calls[0]);
    expect(call).toContain("Hearing the feeling");
    expect(call).toContain("To slow down");
    expect(call).not.toContain(TRUTH);
    expect(call).not.toContain("Most nights."); // Their answer: no hindsight.

    const more = {
      engine: createFakeEngine([
        {
          tool: { views: { ifs: { assessment: "Fine.", rating: 6, alternative: "Which part?" } } },
        },
      ]),
    };
    const both = await evaluatePractice(owner, id, 0, ["cbt", "ifs"], {}, more);
    expect(both.views.map(({ approach }) => approach)).toEqual(["cbt", "ifs"]);
    expect(await disagreeInPractice(owner, id, 0, "ifs", true)).toEqual(["ifs"]);
    const [reply] = (await getScene(owner, id)).attempts;
    expect(reply?.feedback).toMatchObject({ aim: "To slow down", disagreed: ["ifs"] });
  });

  it("goes with the words when they are said instead", async () => {
    const owner = someone();
    const { id } = await startPractice(owner, "feelings", written());
    await answerPractice(owner, id, "Cheer up.", null, judged());
    await expect(sayAgainInPractice(owner, id, 0, "Go on.", evaluated())).rejects.toMatchObject({
      code: "not-a-reply",
    });
    await evaluatePractice(owner, id, 0, ["cbt"], {}, evaluated(3));
    await sayAgainInPractice(owner, id, 0, "Go on.", evaluated(8));
    expect(texts(await getScene(owner, id))).toEqual(["Cheer up."]);
    const said = await answerPractice(owner, id, "Go on.", null, { ...judged(), insteadOf: 0 });
    expect(said.feedback?.evaluation.views[0]?.rating).toBe(8);
    expect(texts(await getScene(owner, id))).toEqual(["Go on."]);
  });

  it("has nothing to say about a reply taken back meanwhile", async () => {
    const owner = someone();
    const { id } = await startPractice(owner, "feelings", written());
    await answerPractice(owner, id, "Hm.", null, judged());
    await takeBackPractice(owner, id, 0);
    await expect(evaluatePractice(owner, id, 0, ["cbt"], {}, evaluated())).rejects.toMatchObject({
      code: "not-a-reply",
    });
  });
});

describe("who it is with", () => {
  it("is whoever they ask for", async () => {
    const owner = someone();
    const asked = written();
    const who = "a teenager who jokes about everything";
    const scene = await startPractice(owner, "suicide", { ...asked, who });
    expect(JSON.stringify(asked.engine.calls[0])).toContain(who);
    expect(scene.withWho).toEqual({ who, patientId: null });
    expect((await getScene(owner, scene.id)).withWho).toEqual(scene.withWho);
  });

  it("can be one of their own patients, and nothing hidden goes into it", async () => {
    const owner = someone();
    const patientId = await patientOf(owner);
    const { hidden, unsaid, intake } = RUTH;
    const asked = written();
    const scene = await startPractice(owner, "suicide", { ...asked, patientId });
    expect(scene.name).toBe(intake.name.split(" ")[0]);
    expect(scene.who).toContain(String(intake.age));
    const reply = judged();
    await answerPractice(owner, scene.id, ASKED, null, reply);
    const look = evaluated();
    await evaluatePractice(owner, scene.id, 0, ["cbt"], {}, look);
    const calls = [asked, reply, look].flatMap(({ engine }) => engine.calls);
    expect(calls).toHaveLength(4);
    for (const call of calls) {
      const told = JSON.stringify(call);
      expect(told).toContain(intake.email.slice(0, 30));
      for (const secret of [hidden.trauma, ...unsaid.map(({ content }) => content)])
        expect(told).not.toContain(JSON.stringify(secret).slice(1, -1));
    }
    expect((await coachScene(owner, scene.id)).scene.ownPatient).toBe(true);
  });

  it("is never somebody else's patient", async () => {
    const patientId = await patientOf(someone());
    await expect(
      startPractice(someone(), "suicide", { ...written(), patientId }),
    ).rejects.toMatchObject({ code: "not-found" });
  });
});
