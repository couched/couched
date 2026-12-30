import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";

import { describe, expect, it } from "vitest";

import { BASIS } from "../domain/basis.js";
import {
  annomiUtterances,
  boilerplate,
  chunkAnnomi,
  chunkMarkdown,
  chunkPages,
  parseCsv,
  parseFrontmatter,
  plainText,
  rejoinWords,
  splitLong,
} from "./chunk.js";
import { citations, groundedIds } from "./gather.js";
import { fuse, spread, textQuery } from "./search.js";
import { RISK_GUIDANCE, SOURCES, sourcesWithout } from "./sources.js";

describe("chunkMarkdown", () => {
  it("keeps the heading path and drops frontmatter", () => {
    const chunks = chunkMarkdown(
      "---\nid: x\n---\n# CBT rubric\n\nIntro.\n\n## Guided discovery (CTRS item 7)\n\nQuestions, not lectures.\n",
    );
    expect(chunks.map((c) => c.headingPath)).toEqual([
      "CBT rubric",
      "CBT rubric › Guided discovery (CTRS item 7)",
    ]);
    expect(chunks[1]?.text).toBe("Questions, not lectures.");
  });

  it("splits long sections at paragraphs", () => {
    const paragraph = "word ".repeat(200).trim();
    expect(splitLong([paragraph, paragraph, paragraph].join("\n\n")).length).toBeGreaterThan(1);
  });
});

describe("chunkPages", () => {
  const footer = "Addressing Suicidal Thoughts and Behaviors in Substance Abuse Treatment";
  const pages = [
    `Chapter 1\nIntroduction\n${"Ask directly about suicidal thoughts. ".repeat(20)}\n${footer}\n12`,
    `${"Asking does not put the idea in their head. ".repeat(20)}\n${footer}\n13`,
    `Vignette 1—Clayton\n${"COUNSELOR: How are you sleeping? ".repeat(20)}\n${footer}\n14`,
  ];

  it("drops running footers and records chapters and PDF pages", () => {
    expect(boilerplate(pages).size).toBeGreaterThan(0);
    const chunks = chunkPages("TIP 50", pages, 12);
    expect(chunks.every((c) => !c.text.includes(footer))).toBe(true);
    expect(chunks[0]?.headingPath).toMatch(/^TIP 50 › Chapter 1 Introduction › PDF p/);
    expect(chunks.at(-1)?.headingPath).toContain("Vignette 1—Clayton");
  });
});

describe("a chapter's name at the top of every page", () => {
  const said = (about: string) => `Let them say what they make of ${about}. `.repeat(12);
  const pages = [
    `Chapter 3—Listening as\na Style\n${said("change")}`,
    `Chapter 3—Listening as a Style\n${said("silence")}`,
    `Part 1, Chapter 4—Building Readiness\n${said("doubt")}`,
    `Module 5: Homework\n${said("practice")}\nChapter 5\n[This form is for the client]`,
  ];

  it("says where a passage is from and isn't repeated in it", () => {
    const chunks = chunkPages("TIP", pages, 42);
    expect([...new Set(chunks.map((c) => c.headingPath.split(" › ")[1]))]).toEqual([
      "Chapter 3—Listening as a Style",
      "Chapter 4—Building Readiness",
      "Module 5: Homework",
    ]);
    expect(chunks.some((c) => c.text.includes("Chapter 4"))).toBe(false);
  });

  it("doesn't wait for ever for the end of a sentence", () => {
    const talk = Array.from({ length: 300 }, () => "Client: well, I don't really know").join("\n");
    const longest = Math.max(
      ...chunkPages("Manual", [talk]).map((c) => c.text.split(/\s+/).length),
    );
    expect(longest).toBeLessThan(620);
  });
});

it("reads a PDF without the signs a database refuses", () => {
  expect(plainText("a\u0000b\tc\n\uf0b7 one")).toBe("a b c\n• one");
});

describe("words broken at the end of a line", () => {
  it("are put back together when the whole word is used elsewhere", () => {
    const page =
      "The impairment is real.\nThis caused im\npairment, or a treat-\nment, and treatment.";
    expect(rejoinWords([page])[0]).toContain("caused impairment\n");
    expect(rejoinWords([page])[0]).toContain("a treatment\n");
  });

  it("leaves two words, and real hyphens, alone", () => {
    const page =
      "It may be so, maybe.\nWe may be late and it may\nbe dark in evidence-\nbased care.";
    expect(rejoinWords([page])).toEqual([page]);
  });
});

describe("the catalogue", () => {
  it("has each id once, and every committed file", () => {
    expect(new Set(SOURCES.map(({ id }) => id)).size).toBe(SOURCES.length);
    for (const { committed, file, sha256, url } of SOURCES)
      expect(committed ? existsSync(file) : Boolean(sha256 && url), file).toBe(true);
  });

  it("keeps a copy only of papers anyone may copy, and says whose words they are", () => {
    const papers = SOURCES.filter(({ file }) => file.startsWith("knowledge/papers/"));
    expect(papers.map(({ file }) => basename(file)).toSorted()).toEqual(
      readdirSync("knowledge/papers").toSorted(),
    );
    for (const { file, id, licence } of papers) {
      const { data } = parseFrontmatter(readFileSync(file, "utf8"));
      expect(data.id).toBe(id);
      expect(data.licence).toBe(licence);
      expect(licence).toMatch(/^CC(0| BY( \d\.0)?)$/);
      expect(data.authors && data.published && data.changes).toBeTruthy();
    }
  });

  it("has everything an evaluation says it is based on", () => {
    const urls = new Set(SOURCES.map(({ url }) => url));
    const links = Object.values(BASIS).flatMap(({ read }) =>
      read ? [read.url.split("#")[0]!] : [],
    );
    expect(links.filter((url) => !urls.has(url))).toEqual([]);
  });

  it("leaves out what whoever runs the site names, and says when there is no such source", () => {
    const left = sourcesWithout("ctrs, annomi").map(({ id }) => id);
    expect(left).toHaveLength(SOURCES.length - 2);
    expect(left).not.toContain("ctrs");
    expect(left).not.toContain("annomi");
    expect(sourcesWithout("")).toEqual(SOURCES);
    expect(() => sourcesWithout("ctsr")).toThrow("no source ctsr");
  });

  it("knows its guidance on risk", () => {
    const ids = SOURCES.map(({ id }) => id);
    expect(RISK_GUIDANCE.filter((id) => !ids.includes(id))).toEqual([]);
  });
});

describe("AnnoMI", () => {
  const csv = [
    "transcript_id,mi_quality,video_title,video_url,topic,utterance_id,interlocutor,timestamp,utterance_text,main_therapist_behaviour,client_talk_type,reflection_subtype,question_subtype",
    '1,high,Steve,https://x,alcohol,0,client,00:00,"I drink most nights, to be honest, it helps me sleep.",n/a,sustain,n/a,n/a',
    '1,high,Steve,https://x,alcohol,1,therapist,00:05,"So the drinking has become part of how you get to sleep at night.",reflection,n/a,complex,n/a',
    '1,high,Steve,https://x,alcohol,1,therapist,00:05,"So the drinking has become part of how you get to sleep at night.",reflection,n/a,complex,n/a',
    '2,low,Bad,https://y,alcohol,0,client,00:00,"I drink most nights, to be honest, it helps me sleep.",n/a,sustain,n/a,n/a',
    '2,low,Bad,https://y,alcohol,1,therapist,00:05,"You need to stop drinking now, it is really bad for you.",therapist_input,n/a,n/a,n/a',
  ].join("\n");

  it("parses quoted CSV, removes repeated annotator rows and keeps only high-quality exchanges", () => {
    const utterances = annomiUtterances(parseCsv(csv));
    expect(utterances).toHaveLength(4);
    const chunks = chunkAnnomi(utterances);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.text).toBe(
      "Client: I drink most nights, to be honest, it helps me sleep.\nCounsellor: So the drinking has become part of how you get to sleep at night.",
    );
    expect(chunks[0]?.meta.label).toBe("complex reflection");
  });
});

describe("search", () => {
  it("fuses rankings so an id high in both lists wins", () => {
    const fused = fuse([
      ["a", "b", "c"],
      ["b", "d", "a"],
    ]);
    expect(fused[0]?.id).toBe("b");
    expect(fused.map((f) => f.id)).toEqual(["b", "a", "d", "c"]);
  });

  it("takes no more than so many from one document", () => {
    const ranked = ["tip-35#1", "tip-35#9", "tip-35#4", "cbt#0"].map((id) => ({ id }));
    expect(spread(ranked, 2).map(({ id }) => id)).toEqual(["tip-35#1", "tip-35#9", "cbt#0"]);
    expect(spread(ranked)).toEqual(ranked);
  });

  it("builds an OR query from plain words only", () => {
    expect(textQuery("Self-harm: what's 'safe'?) & | !")).toBe("self <-> harm | what | safe");
    expect(textQuery("!!")).toBeNull();
    // Somebody breaking off, the way patients do.
    expect(textQuery("I just- I was thinking-- maybe")).toBe("just | was | thinking | maybe");
    expect(textQuery("a flashback in session")).toBe("flashback");
    expect(textQuery("session")).toBe("session");
  });

  it("keeps only cited ids that were retrieved", () => {
    const given = [{ id: "a#1" }, { id: "b#2" }];
    expect(groundedIds(["a#1", "zz#9", null, "a#1"], given)).toEqual(["a#1"]);
  });

  it("groups citations by source, with short titles and no item numbers", () => {
    const cited = citations([
      {
        documentId: "tip-50",
        title: "TIP 50: Addressing…",
        headingPath: "TIP 50 › Chapter 1 Introduction › PDF pp. 14–15",
        url: "https://example.org/tip50.pdf",
      },
      {
        documentId: "tip-50",
        title: "TIP 50: Addressing…",
        headingPath: "TIP 50 › Chapter 1 Introduction › PDF p. 17",
        url: "https://example.org/tip50.pdf",
      },
      {
        documentId: "approach-cbt",
        title: "CBT rubric",
        headingPath: "CBT rubric › Guided discovery (CTRS item 7)",
        url: null,
      },
    ]);
    expect(cited).toEqual([
      {
        title: "SAMHSA TIP 50",
        heading: "PDF pp. 14–15, PDF p. 17",
        url: "https://example.org/tip50.pdf",
      },
      { title: "CBT rubric", heading: "Guided discovery", url: null },
    ]);
  });
});
