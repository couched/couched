import { expect, it } from "vitest";

import { diff, type MarkedLine, markWords } from "./diff.js";

const lines = (before: string[], after: string[]) =>
  diff(before, after).map(({ is, text }) => `${{ same: " ", gone: "-", new: "+" }[is]}${text}`);
const shown = (marked: MarkedLine[]) =>
  marked.map(({ pieces }) => pieces.map((p) => (p.changed ? `[${p.text}]` : p.text)).join(""));

it("puts what went before what came, where it happened", () => {
  expect(lines(["a", "b", "c"], ["a", "x", "c", "d"])).toEqual([" a", "-b", "+x", " c", "+d"]);
  expect(lines([], ["a"])).toEqual(["+a"]);
  expect(lines(["a"], [])).toEqual(["-a"]);
  expect(lines(["a"], ["a"])).toEqual([" a"]);
});

it("marks only the words that differ in a sentence that was reworded", () => {
  const marked = markWords(
    diff(["Capable, quick and proud of it."], ["Capable, quick and very private about it."]),
  );
  expect(shown(marked)).toEqual([
    "Capable, quick and [proud of] it.",
    "Capable, quick and [very private about] it.",
  ]);
});

it("marks nothing between two sentences that only share a word or two", () => {
  const texts = ["Capable, quick and proud of it.", "Loud, and sorry about it."];
  expect(shown(markWords(diff([texts[0]!], [texts[1]!])))).toEqual(texts);
});

it("loses no letter of either version", () => {
  const [was, is] = ["She’s 32,  and tired.", "She’s 21, and not tired."];
  const marked = markWords(diff([was], [is]));
  expect(marked.map(({ pieces }) => pieces.map((p) => p.text).join(""))).toEqual([was, is]);
});
