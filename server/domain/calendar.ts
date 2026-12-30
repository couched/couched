/** How long after the last session this one is: a week, unless they agreed otherwise. */
const COUNT = [
  "",
  "a week",
  "two weeks",
  "three weeks",
  "four weeks",
  "five weeks",
  "six weeks",
  "seven weeks",
  "eight weeks",
];
export const laterBy = (weeks: number): string => `${COUNT[weeks] ?? `${weeks} weeks`} later`;
