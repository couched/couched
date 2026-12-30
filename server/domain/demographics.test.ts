import { describe, expect, it } from "vitest";

import { readDemographics, sampleDemographics } from "./demographics.js";

it("picks a grown-up, someone else each time", () => {
  const many = Array.from({ length: 300 }, () => sampleDemographics());
  expect(many.every(({ age }) => age >= 22 && age <= 65)).toBe(true);
  expect(new Set(many.map(({ occupation }) => occupation)).size).toBeGreaterThan(15);
  expect(new Set(many.map(({ ethnicity }) => ethnicity)).size).toBeGreaterThan(12);
  expect(sampleDemographics(() => 0.999)).toMatchObject({ age: 65 });
});

describe("reading what the therapist wrote", () => {
  it.each([
    ["32-year-old Hispanic woman", { age: 32, pronouns: "she/her" }],
    ["45-year-old African-American man", { age: 45, pronouns: "he/him" }],
    ["early 20s Korean-American non-binary person", { age: 22, pronouns: "they/them" }],
    ["Irish, 5 children", {}],
  ])("%s", (text, read) => expect(readDemographics(text)).toEqual(read));
});
