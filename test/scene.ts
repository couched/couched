/** A practice scene, for the tests that need one. */
import type { Scene } from "../server/agents/practice.js";

export const SCENE: Scene = {
  name: "Dean",
  who: "34, scaffolder",
  before: "Second session. He came about his temper.",
  lines: [
    { speaker: "therapist", text: "How was the week?" },
    { speaker: "patient", text: "They'd all be fine without me, put it that way." },
  ],
  truth: "He has thought about suicide most nights this month.",
};
