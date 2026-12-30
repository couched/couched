import { beforeAll, describe, expect, it, vi } from "vitest";

import { getDb, schema } from "../db/index.js";
import { documentPassages, searchKnowledge } from "./search.js";

/** Which way a text points: the first number is sleep, the second is money. */
const point = (sleep: number, money: number) => [
  sleep,
  money,
  ...Array.from({ length: 382 }, () => 0),
];
vi.mock("./embed.js", () => ({
  embedQuery: async (query: string) =>
    (/tired|night/.test(query) ? [1, 0] : [0, 1]).concat(Array.from({ length: 382 }, () => 0)),
  toVector: (numbers: number[]) => `[${numbers.join(",")}]`,
}));

beforeAll(async () => {
  const document = (id: string, kind: "rubric" | "guidance", approach: string | null) => ({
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
    .insert(schema.kbDocuments)
    .values([document("cbt", "rubric", "cbt"), document("risk", "guidance", null)]);
  const chunk = (documentId: string, ord: number, text: string, embedding: number[]) => ({
    id: `${documentId}#${ord}`,
    documentId,
    ord,
    headingPath: documentId,
    text,
    meta: {},
    embedding,
  });
  await getDb()
    .insert(schema.kbChunks)
    .values([
      chunk("cbt", 0, "Guided discovery helps with insomnia.", point(1, 0)),
      chunk("cbt", 1, "Agree the fee plainly.", point(0, 1)),
      chunk("risk", 0, "A safety plan lists people to call.", point(0.5, 0.5)),
    ]);
});

describe("searching what the feedback rests on", () => {
  it("finds the exact word", async () => {
    expect(
      (await searchKnowledge("safety plan", { mode: "text" })).map((found) => found.id),
    ).toEqual(["risk#0"]);
  });

  it("finds the same thing in other words", async () => {
    expect(
      (await searchKnowledge("tired all night", { mode: "vector", k: 1 })).map((found) => found.id),
    ).toEqual(["cbt#0"]);
  });

  it("puts what both ways find first", async () => {
    expect((await searchKnowledge("the fee"))[0]?.id).toBe("cbt#1");
  });

  it("looks only where it's told", async () => {
    expect(
      (await searchKnowledge("tired", { kinds: ["guidance"] })).map((found) => found.id),
    ).toEqual(["risk#0"]);
    expect(
      (await searchKnowledge("tired", { approach: "cbt" })).map((found) => found.documentId),
    ).toEqual(["cbt", "cbt"]);
  });

  it("isn't broken by what someone types", async () => {
    await expect(searchKnowledge("'); DROP TABLE kb_chunks; -- & | ! <->")).resolves.toHaveLength(
      3,
    );
  });

  it("reads a whole document in order", async () => {
    expect((await documentPassages(["cbt"])).map((found) => found.id)).toEqual(["cbt#0", "cbt#1"]);
  });
});

it("still finds something when they break off in the middle", async () => {
  const found = await searchKnowledge("I just- I can't-- it's the insomnia", { mode: "text" });
  expect(found.map(({ id }) => id)).toContain("cbt#0");
});
