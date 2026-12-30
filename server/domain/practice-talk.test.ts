import { describe, expect, it } from "vitest";

import { leadingTo, type Said, stillThere, triedAt, withoutFrom } from "./practice-talk.js";

const reply = (text: string, more: Said = {}) => ({ text, ...more });
const texts = (list: { text: string }[]) => list.map(({ text }) => text);

describe("a scene that goes on", () => {
  const talk = [reply("a"), reply("b", { after: 0 }), reply("c", { after: 1 })];

  it("follows each reply back to the scene", () => {
    expect(texts(leadingTo(talk, 2))).toEqual(["a", "b", "c"]);
    expect(leadingTo(talk, undefined)).toEqual([]);
  });

  it("takes back a reply and what came after, and keeps every place", () => {
    const now = withoutFrom(talk, 1);
    expect(texts(stillThere(now))).toEqual(["a"]);
    const again = [...now, reply("d", { after: 0 })];
    expect(stillThere(again).map(({ idx }) => idx)).toEqual([0, 3]);
    expect(texts(leadingTo(again, 3))).toEqual(["a", "d"]);
    expect(texts(triedAt(again, 0))).toEqual(["b", "d"]);
  });

  it("reads scenes from before: every reply was another go at the same line", () => {
    const old = [reply("a"), reply("b"), reply("c")];
    expect(texts(stillThere(old))).toEqual(["a", "b", "c"]);
    expect(texts(leadingTo(old, 2))).toEqual(["c"]);
    expect(texts(triedAt(old, undefined))).toEqual(["a", "b", "c"]);
  });

  it("never goes round in a circle", () => {
    expect(texts(leadingTo([reply("a", { after: 0 })], 0))).toEqual(["a"]);
  });
});
