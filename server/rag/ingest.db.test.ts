import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDb, schema } from "../db/index.js";
import { ingestAll } from "./ingest.js";

const embedded = vi.hoisted(() => ({ texts: [] as string[] }));
vi.mock("./embed.js", () => ({
  embedPassages: async (texts: string[]) => {
    embedded.texts.push(...texts);
    return texts.map((text) => Array.from({ length: 384 }, (_, i) => (i ? 0 : text.length)));
  },
}));

const id = "notes-ruptures";
const { kbChunks, kbDocuments } = schema;
const load = async () => {
  embedded.texts = [];
  const [report] = await ingestAll({ only: [id] });
  return report?.status;
};
const passages = () =>
  getDb().select().from(kbChunks).where(eq(kbChunks.documentId, id)).orderBy(kbChunks.ord);

beforeEach(async () => {
  await getDb().delete(kbDocuments).where(eq(kbDocuments.id, id));
});

describe("loading a source", () => {
  it("does nothing when it hasn't changed", async () => {
    expect(await load()).toBe("added");
    expect(embedded.texts).toHaveLength((await passages()).length);
    expect(await load()).toBe("unchanged");
    expect(embedded.texts).toEqual([]);
  });

  it("embeds again only the passages whose words changed", async () => {
    await load();
    const before = await passages();
    // As if an older version of the file, and of what the catalogue says of it, were loaded.
    await getDb()
      .update(kbDocuments)
      .set({ hash: "older", url: null })
      .where(eq(kbDocuments.id, id));
    await getDb()
      .update(kbChunks)
      .set({ text: "Older words." })
      .where(eq(kbChunks.id, `${id}#1`));

    expect(await load()).toBe("updated");
    expect(embedded.texts).toEqual([`${before[1]!.headingPath}\n${before[1]!.text}`]);
    expect(await passages()).toEqual(before);
    const [document] = await getDb().select().from(kbDocuments).where(eq(kbDocuments.id, id));
    expect(document?.url).toMatch(/^https:/);
  });
});
