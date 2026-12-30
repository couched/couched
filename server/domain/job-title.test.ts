import { expect, it } from "vitest";

import { jobIn, jobInSentence, jobOnly } from "./job-title.js";

it.each([
  ["Bookkeeper", "bookkeeper"],
  ["Retired teacher", "retired teacher"],
  ["Retired HGV driver", "retired HGV driver"],
  ["HGV driver", "HGV driver"],
  ["IT support technician", "IT support technician"],
  ["GP receptionist", "GP receptionist"],
  ["A&E nurse", "A&E nurse"],
  ["TikTok creator", "TikTok creator"],
  ["unemployed", "unemployed"],
])("%s is %s in a sentence", (occupation, said) => expect(jobInSentence(occupation)).toBe(said));

it("can be just the job", () => {
  expect(jobOnly("Farmer (third generation)")).toBe("farmer");
  expect(jobOnly("Nurse, on leave since June")).toBe("nurse");
});

it.each([
  ["High-stress ER nurse working night shifts", "High-stress ER nurse"],
  ["Band 6 staff nurse on an acute ward, rotating nights", "Band 6 staff nurse"],
  ["Chef", "Chef"],
])("finds the job in what is written about their work: %s", (work, job) =>
  expect(jobIn(work)).toBe(job),
);
