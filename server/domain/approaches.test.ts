import { describe, expect, it } from "vitest";

import { approachesNamed, approachIdFor } from "./approaches.js";

describe("approachesNamed", () => {
  it("hears which point of view a question asks for", () => {
    expect(approachesNamed("How did I do from an IFS point of view?")).toEqual(["ifs"]);
    expect(approachesNamed("Compare the person-centred and ACT views")).toEqual([
      "personCentred",
      "act",
    ]);
    expect(approachesNamed("What would psychoanalysis say about her silence?")).toEqual([
      "psychodynamic",
    ]);
  });

  it("doesn't take ordinary words for an approach", () => {
    expect(approachesNamed("How should I act when he cries, in general? Mi scusi.")).toEqual([]);
  });
});

describe("approachIdFor", () => {
  it("keeps ours as ours and takes any other by name", () => {
    expect(
      ["cbt", "CBT", "Person centered", " Compassion  focused ", "DBT", "General", "Gestalt"].map(
        approachIdFor,
      ),
    ).toEqual([
      "cbt",
      "cbt",
      "personCentred",
      "other:compassion focused",
      "dbt",
      "general",
      "other:gestalt",
    ]);
  });
});
