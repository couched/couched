/**
 * What you could ask or do from here.
 * On the home screen: suggestions above the box. Questions are sent as they are;
 * anything that makes or changes a patient only fills the box, so a tap never
 * creates something you didn't mean to.
 * In a session: questions for the Coach, never lines to say to the patient.
 */
import type { SessionView } from "./api";

export type Hint = { label: string } & ({ send: string } | { fill: string });

export type Moment =
  | { at: "away" }
  | { at: "describing" }
  /** A patient has just been made, or changed, and hasn't been met since. */
  | { at: "made"; patient: string }
  | { at: "home"; patient: string | null; practised: boolean };

const question = (label: string): Hint => ({ label, send: label });
const wording = (label: string): Hint => ({ label, fill: label });

export function hintsFor(moment: Moment): Hint[] {
  switch (moment.at) {
    case "away":
      return [];
    case "describing":
      return [
        {
          label: "A nurse with panic attacks",
          fill: "A nurse in her thirties with panic attacks. Jokes a lot, and cancels when sessions get close. Difficulty level: beginner",
        },
        {
          label: "A widower who says he’s fine",
          fill: "A widower in his sixties who says he’s fine. His daughter made him come. He isn’t sleeping. Difficulty level: standard",
        },
        {
          label: "A man sent by his work",
          fill: "A man in his forties with BPD, sent by work after shouting at a colleague. Thinks therapy is a waste of time. Difficulty level: challenging",
        },
      ];
    case "made":
      // As different as they can be, to show that anything goes.
      return [
        wording(`Make ${moment.patient} 10 years older`),
        wording(`Give ${moment.patient} a difficult sister`),
        wording(`Make ${moment.patient} more guarded`),
      ];
    case "home":
      return [
        question("How does a session work?"),
        question(
          moment.practised ? "What should I practise next?" : "How do I open a first session?",
        ),
        moment.patient
          ? { label: `Change ${moment.patient}`, fill: `Make ${moment.patient} more guarded` }
          : question("How do I ask about suicide?"),
      ];
  }
}

/** What the Coach can be asked, here and now. */
export interface CoachAsks {
  title: string;
  /** "How am I doing", from an approach's point of view; null until there's something to look at. */
  pointOfView: { lead: string; ask: (approach: string) => string } | null;
  questions: string[];
  /** Who can be changed, by first name, while you're with them, and some ways to. Anything else can be typed. */
  change?: { first: string; ways: readonly string[] };
}

/** Before a word is said anything can be different. Once you're talking, how they are still can, but a fact may already have come up. */
const BEFORE = [
  "more guarded",
  "angrier",
  "10 years older",
  "recently bereaved",
  "fed up with therapy",
];
const DURING = ["more guarded", "more open", "angrier", "more talkative"];

/** "an ACT", "a CBT": by how the letters are said. Names they typed stay as typed. */
function pointOfView(lead: string): CoachAsks["pointOfView"] {
  const spoken = ["General", "Psychodynamic", "Person-centred", "Motivational interviewing"];
  return {
    lead,
    ask: (approach) => {
      const letters = /^[A-Z]+$/.test(approach);
      const an = letters ? /^[AEFHILMNORSX]/.test(approach) : /^[aeio]/i.test(approach);
      return `${lead} from ${an ? "an" : "a"} ${spoken.includes(approach) ? approach.toLowerCase() : approach} point of view?`;
    },
  };
}

/** Beside a practice scene. While the skill is still a secret, nothing here asks what it is. */
export function practiceAsks(scene: {
  tried: boolean;
  secret: boolean;
  name: string;
  rated: boolean;
}): CoachAsks {
  const { tried, secret, name, rated } = scene;
  if (!tried)
    return {
      title: "Before you answer",
      pointOfView: null,
      questions: [
        `What should I notice about ${name}?`,
        ...(secret ? [] : ["What does this skill ask of me?", "Why is this hard to do?"]),
      ],
    };
  return {
    title: "Ask about it",
    pointOfView: pointOfView("How was my reply"),
    questions: [
      ...(rated ? ["Why was it rated like that?"] : []),
      "What worked in what I said?",
      `Why did ${name} answer like that?`,
      "Show me another way to say it",
      "Where could I go from here?",
    ],
  };
}

export function coachAsks(session: {
  status: SessionView["status"];
  phase: SessionView["phase"];
  number: number;
  replies: number;
  first: string;
}): CoachAsks {
  const { status, phase, number, replies, first } = session;
  if (status === "ended") {
    return {
      title: "Ask about this session",
      pointOfView: replies ? pointOfView("How did I do") : null,
      questions: [
        "What did I do well?",
        "What did I miss?",
        `Where did I lose ${first}?`,
        `What did ${first} stir up in me?`,
        "What was my best reply?",
        `What might ${first} be feeling now?`,
        "What should I practise next?",
        "How do I start the next session?",
      ],
    };
  }
  if (phase === "closing")
    return {
      title: "Ask about this moment",
      pointOfView: null,
      questions: ["How do I end this well?", "What should we agree before next time?"],
    };
  if (!replies) {
    return {
      title: "Before you start",
      change: { first, ways: number === 1 ? BEFORE : DURING },
      pointOfView: null,
      questions:
        number === 1
          ? ["How do I start?", "What should I listen for?"]
          : ["How do I start?", "What should I pick up from last time?"],
    };
  }
  return {
    title: "Ask about this session",
    change: { first, ways: DURING },
    pointOfView: pointOfView("How am I doing so far"),
    questions: [
      "What should I try next?",
      "What am I missing?",
      `What might ${first} be feeling?`,
      `What is ${first} avoiding?`,
      "Why do I feel stuck here?",
      "Am I asking too many questions?",
      "Should I ask about risk?",
    ],
  };
}
