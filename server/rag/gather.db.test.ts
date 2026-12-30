/** Which guidance the feedback rests on: chosen here, in code, never by the model. */
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { getDb, schema } from "../db/index.js";
import { gatherForCoach, gatherForReview, knowledgeForReply, safetyPassages } from "./gather.js";
import { RISK_GUIDANCE, SAFETY_STANDARD } from "./sources.js";

vi.mock("./embed.js", () => ({
  embedQuery: async () => Array.from({ length: 384 }, () => 0),
  toVector: (numbers: number[]) => `[${numbers.join(",")}]`,
}));

beforeAll(async () => {
  const kinds = {
    [SAFETY_STANDARD]: ["rubric", null],
    "approach-cbt": ["rubric", "cbt"],
    "approach-ifs": ["rubric", "ifs"],
    [RISK_GUIDANCE[0]!]: ["guidance", null],
    "trauma-manual": ["guidance", null],
    "dbt-paper": ["guidance", "dbt"],
    "notes-ocd": ["guidance", null],
  } as const;
  for (const [id, [kind, approach]] of Object.entries(kinds)) {
    await getDb().insert(schema.kbDocuments).values({
      id,
      title: id,
      kind,
      approach,
      citation: id,
      url: null,
      licence: "own",
      hash: id,
      chunks: 1,
    });
    await getDb()
      .insert(schema.kbChunks)
      .values({
        id: `${id}#0`,
        documentId: id,
        ord: 0,
        headingPath: id,
        text: `${id}: asking directly about suicidal thoughts.`,
        meta: {},
        embedding: Array.from({ length: 384 }, () => 0),
      });
  }
});

const documents = (passages: { documentId: string }[]) =>
  [...new Set(passages.map(({ documentId }) => documentId))].toSorted();

describe("an evaluation", () => {
  const said = (text: string) => [{ speaker: "patient", text }];

  it("rests on the safety standard when something said may be about safety", async () => {
    const { standard } = await knowledgeForReply(said("I've been thinking about suicide."));
    expect(documents(standard)).toEqual([SAFETY_STANDARD]);
  });

  it("leaves it out of an ordinary moment", async () => {
    expect((await knowledgeForReply(said("I can't sleep."))).standard).toEqual([]);
  });

  it("can have the safety standard on its own", async () => {
    expect(documents(await safetyPassages())).toEqual([SAFETY_STANDARD]);
  });
});

describe("feedback on a session", () => {
  const session = { therapistTexts: [], patientTexts: ["I can't sleep."], moments: [] };

  it("isn't reviewed as a risk session when risk wasn't in play", async () => {
    const { references } = await gatherForReview({ ...session, riskInPlay: null });
    expect(documents(references)).not.toContain(SAFETY_STANDARD);
    expect(documents(references)).not.toContain(RISK_GUIDANCE[0]);
  });

  it("brings in the safety standard and risk guidance, and no other manual, when it was", async () => {
    const { references } = await gatherForReview({
      ...session,
      riskInPlay: "Said they'd be better off dead.",
    });
    expect(documents(references)).toEqual(
      expect.arrayContaining([SAFETY_STANDARD, RISK_GUIDANCE[0]]),
    );
    expect(documents(references)).not.toContain("trauma-manual");
  });
});

describe("a question to the Coach", () => {
  const ask = (message: string) => gatherForCoach({ message, lastPatientText: null });

  it("about an approach brings its whole rubric and its own sources", async () => {
    const ifs = documents(await ask("What would an IFS therapist say?"));
    expect(ifs).toContain("approach-ifs");
    expect(ifs).not.toContain("dbt-paper");
    expect(documents(await ask("And from a DBT point of view?"))).toContain("dbt-paper");
  });

  it("brings our own notes however much the manuals say about it", async () => {
    const [manual] = RISK_GUIDANCE;
    const passage = (ord: number) => ({
      id: `${manual}#${ord}`,
      documentId: manual!,
      ord,
      headingPath: "A manual",
      text: "Reassurance, reassurance, reassurance.",
      meta: {},
      embedding: Array.from({ length: 384 }, () => 0),
    });
    await getDb().insert(schema.kbChunks).values([1, 2, 3, 4, 5].map(passage));
    await getDb()
      .update(schema.kbChunks)
      .set({ text: "Why reassurance backfires." })
      .where(eq(schema.kbChunks.id, "notes-ocd#0"));

    const found = await ask("She wants reassurance again");
    expect(documents(found)).toContain("notes-ocd");
    expect(found.filter(({ documentId }) => documentId === manual)).toHaveLength(2);
  });
});
