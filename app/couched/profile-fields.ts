/** The full profile's parts in the order they are read, and rewritten: the first version's form for a patient of your own, and then what lies underneath. */
import type { PartName } from "../../server/domain/part-names";
import type { FullProfile } from "./api";

export const OPEN: { title: string; parts: PartName[] }[] = [
  { title: "Basic demographics", parts: ["name", "demographics", "work"] },
  { title: "Life situation & background", parts: ["relationships", "circumstances"] },
  {
    title: "Mental health & therapy goals",
    parts: ["concerns", "communication", "attitude"],
  },
  {
    title: "Therapeutic approach & difficulty",
    parts: ["challenges", "difficulty", "notes"],
  },
  {
    title: "Underneath",
    parts: ["personality", "defences", "attachment", "beliefs", "triggers"],
  },
];

/** What they may not have told you yet. */
export const HIDDEN: PartName[] = [
  "deeper",
  "trauma",
  "drinking",
  "medication",
  "suicide",
  "attempts",
  "selfHarm",
  "protective",
];

type Choices<K extends PartName> = Record<Extract<FullProfile["parts"][K], string>, string>;
const difficulty: Choices<"difficulty"> = {
  beginner: "Beginner-friendly (cooperative, insightful)",
  standard: "Standard difficulty",
  challenging: "More challenging (resistant, complex issues)",
  expert: "Expert level (severe symptoms, multiple diagnoses)",
};
const suicide: Choices<"suicide"> = {
  none: "No thoughts of it",
  "wish-dead": "Has wished to be dead, without thoughts of suicide",
  thoughts: "Has thoughts of it, no method in mind",
  "thoughts-method": "Has thoughts of it and of a way, without meaning to act",
  "intent-no-plan": "Has thoughts of it and some intent, no plan",
  "plan-and-intent": "Has thoughts of it, intent and a plan",
};
const attempts: Choices<"attempts"> = { none: "None", past: "In the past" };
const selfHarm: Choices<"selfHarm"> = { none: "None", past: "In the past", current: "Now" };

/** The parts that are one of a few things. */
export const CHOICES: Partial<Record<PartName, Record<string, string>>> = {
  difficulty,
  suicide,
  attempts,
  selfHarm,
};

/** More severe than a patient can be made here. Shown only for one who already is. */
export const TOO_SEVERE = ["intent-no-plan", "plan-and-intent"];

/** What the first version suggested writing, for a box that is empty. */
export const EXAMPLES: Partial<Record<PartName, string>> = {
  demographics: "32-year-old Hispanic woman",
  work: "High-stress ER nurse working night shifts",
  relationships: "Recently divorced with two teenagers",
  circumstances: "Caring for a sick parent while managing a full-time job",
  concerns: "Panic attacks that started after a car accident",
  deeper: "Childhood trauma they haven’t told anyone about",
  communication: "Intellectualizes emotions, uses humor to deflect",
  attitude: "Been to therapy before but quit when it got difficult",
  challenges: "Easily triggered by direct questions about family",
  notes: "Speech patterns, phrases they use, cultural considerations",
};
