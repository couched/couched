import { expect, it } from "vitest";

import { allianceAfter, moodIn, sessionLike } from "./how-far-along.js";

it.each([
  [1, 1, 1],
  [17, 1, 2],
  [50, 1, 6],
  [2, 4, 4],
])("%i messages in, session %i feels like session %i", (messages, number, like) =>
  expect(sessionLike(messages, number)).toBe(like),
);

it("trusts more the longer they have talked", () => {
  expect([2, 8, 15, 30].map(allianceAfter)).toEqual([
    "building (early sessions)",
    "developing trust",
    "established working alliance",
    "strong therapeutic relationship",
  ]);
});

it("reads a mood in the last thing the patient said", () => {
  expect(moodIn([])).toContain("nervous");
  expect(
    moodIn([
      { speaker: "patient", text: "I'm so angry with him." },
      { speaker: "therapist", text: "You sound worried." },
    ]),
  ).toBe("frustrated/angry");
  expect(moodIn([{ speaker: "patient", text: "It's a Tuesday." }])).toContain("mixed");
});
