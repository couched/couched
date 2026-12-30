import { describe, expect, it } from "vitest";

import {
  annomiUtterances,
  chunkAnnomi,
  chunkMarkdown,
  chunkPages,
  parseCsv,
  parseFrontmatter,
  splitLong,
} from "./chunk.js";

const sentence =
  "They looked at the floor and said that nothing much had happened since last week. ";

describe("markdown", () => {
  it("keeps the headings a section sits under", () => {
    const chunks = chunkMarkdown(
      "---\ntitle: CBT\n---\n# CBT\nIntro.\n## Agenda\nSet one.\n### Early\nAsk.\n## Homework\nAgree it.",
    );
    expect(chunks.map((chunk) => [chunk.headingPath, chunk.text])).toEqual([
      ["CBT", "Intro."],
      ["CBT › Agenda", "Set one."],
      ["CBT › Agenda › Early", "Ask."],
      ["CBT › Homework", "Agree it."],
    ]);
  });

  it("reads the lines at the top", () => {
    expect(parseFrontmatter("---\ntitle: A\nurl: https://a.b/c\n---\nBody").data).toEqual({
      title: "A",
      url: "https://a.b/c",
    });
    expect(parseFrontmatter("No lines").body).toBe("No lines");
  });
});

it("splits long text without losing a word", () => {
  const long = Array.from({ length: 12 }, () => sentence.repeat(6).trim()).join("\n\n");
  const pieces = splitLong(long);
  expect(pieces.length).toBeGreaterThan(1);
  expect(pieces.every((piece) => piece.split(/\s+/).length <= 520)).toBe(true);
  expect(pieces.join("\n\n")).toBe(long);
});

describe("pages of a PDF", () => {
  it("leaves out what repeats on every page, and says which pages it is from", () => {
    const pages = Array.from(
      { length: 6 },
      (_, n) => `TIP 50 Page ${n + 1}\n${sentence.repeat(8)}Number ${"abcdef"[n]}.\n${n + 1}`,
    );
    const chunks = chunkPages("TIP 50", pages, 10);
    expect(chunks.map((chunk) => chunk.text).join(" ")).not.toContain("Page");
    expect(chunks[0]!.headingPath).toMatch(/^TIP 50 › PDF pp?\. 10/);
    expect(chunks.at(-1)!.meta.pages).toEqual([expect.any(Number), 15]);
  });

  it("starts again at a chapter", () => {
    const chunks = chunkPages("TIP 50", [
      sentence.repeat(10),
      `Chapter 2\nAsking about suicide\n${sentence.repeat(10)}`,
    ]);
    expect(chunks.map((chunk) => chunk.headingPath)).toEqual([
      "TIP 50 › PDF p. 1",
      "TIP 50 › Chapter 2 Asking about suicide › PDF p. 2",
    ]);
  });
});

it("reads a CSV with quotes, commas and line breaks inside", () => {
  expect(parseCsv('a,b\r\n1,"two, ""quoted""\nlines"\n')).toEqual([
    { a: "1", b: 'two, "quoted"\nlines' },
  ]);
});

describe("AnnoMI", () => {
  const row = (id: number, who: string, text: string, more: Record<string, string> = {}) => ({
    transcript_id: "1",
    utterance_id: String(id),
    mi_quality: "high",
    topic: "sleep",
    video_title: "V",
    video_url: "https://v",
    interlocutor: who,
    utterance_text: text,
    main_therapist_behaviour: "n/a",
    ...more,
  });
  const client = "I lie there for hours and then it is morning.";
  const counsellor = "So the nights are long and nothing seems to help much.";

  it("keeps an answer worth learning from, with what it answered", () => {
    const [chunk] = chunkAnnomi(
      annomiUtterances([
        row(1, "client", client),
        row(2, "therapist", counsellor, {
          main_therapist_behaviour: "reflection",
          reflection_subtype: "complex",
        }),
      ]),
    );
    expect(chunk).toMatchObject({
      text: `Client: ${client}\nCounsellor: ${counsellor}`,
      meta: { label: "complex reflection" },
    });
  });

  it("leaves out poor sessions, small noises and the second annotator's copy", () => {
    const rows = [
      row(1, "client", client),
      row(2, "therapist", "Mm-hmm."),
      row(3, "client", client),
      row(4, "therapist", counsellor, { mi_quality: "low" }),
    ];
    expect(chunkAnnomi(annomiUtterances(rows))).toEqual([]);
    expect(annomiUtterances([row(1, "client", client), row(1, "client", client)])).toHaveLength(1);
  });
});
