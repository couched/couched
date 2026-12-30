/**
 * The exact shape of everything that is sent out: to the page, the Coach and
 * MCP clients. Nothing hidden (inner thoughts, defences, what hasn't been
 * said) appears here, except in `PatientProfileOut` and `PatientChangesOut`, which
 * the therapist opens themselves. Trust only after it is asked for: in words in feedback
 * on a session, and which way it moved in how a reply landed. The page
 * imports the types from this file, so the two can't drift apart.
 */
import { z } from "zod";

import { FIRST_VIEWS } from "../domain/approaches.js";
import { COACH_ACTIONS } from "../domain/coach-actions.js";
import { ProfileParts } from "../domain/profile-parts.js";
import { Intake } from "../domain/profile.js";
import { SKILL_IDS } from "../domain/skills.js";

export const Origin = z.enum(["described", "random", "ready-made"]);

export const PatientSummaryOut = z.object({
  id: z.string(),
  name: z.string(),
  origin: Origin,
  oneLine: z.string(),
  cameAbout: z.string().describe("What they came about, in a few words"),
  sessions: z.number().int(),
  openSessionId: z.string().nullable(),
  stopped: z.boolean().describe("They didn't come back and have stopped therapy"),
  updatedAt: z.string(),
});

export const PatientFileOut = z.object({
  id: z.string(),
  origin: Origin,
  intake: Intake,
  cameOut: z.array(z.string()),
  sessions: z.array(
    z.object({
      id: z.string(),
      number: z.number().int(),
      status: z.enum(["open", "ended"]),
      minutes: z.number().int(),
    }),
  ),
});

/** All of who they are. Only for the page, and only when the therapist opens it. */
export const PatientProfileOut = z.object({
  name: z.string(),
  about: z.string().describe("Age and work"),
  cameAbout: z.string(),
  toldYou: z.array(z.string()).describe("What they held back at first and have said since"),
  parts: ProfileParts.describe("All of who they are, to read and to rewrite"),
  otherRisk: z.array(z.string()).describe("Other things about risk, to read only"),
  lived: z
    .array(z.object({ number: z.number().int(), happened: z.string() }))
    .describe("What happened to them before each session, since the one before it, to read only"),
});

/** What changes did to them. Only for the page, and only when the therapist opens it. */
export const PatientChangesOut = z.object({
  changes: z.array(
    z.object({
      at: z.string(),
      asked: z.string().nullable().describe("The therapist's words; null when they edited it"),
      differences: z.array(
        z.object({
          part: z.string(),
          lines: z.array(z.object({ is: z.enum(["same", "gone", "new"]), text: z.string() })),
        }),
      ),
    }),
  ),
});

export const PublicTurnOut = z.object({
  idx: z.number().int(),
  speaker: z.enum(["therapist", "patient", "note"]),
  text: z.string(),
  nonverbal: z.string().nullable(),
  changeId: z
    .string()
    .optional()
    .describe("On a note that the therapist changed the patient here: which change it was"),
});

export const BandOut = z.enum(["helpful", "mixed", "missed"]);

export const SourceOut = z.object({
  title: z.string(),
  heading: z.string(),
  url: z.string().nullable(),
});

/** What they could say to the patient's last message, asked for with "What could I say?". */
export const SuggestionsOut = z.object({
  to: z.string().describe("The patient's message that these answer"),
  turnIdx: z.number().int().optional().describe("Which line of the session that is"),
  suggestions: z
    .array(
      z.object({
        approach: z.enum([...FIRST_VIEWS, "safety"]),
        name: z.string(),
        say: z.string(),
        why: z.string(),
      }),
    )
    .describe("One from each point of view"),
});

/** Questions to the Coach and the answers, oldest first. */
export const CoachNotesOut = z.array(
  z.object({
    question: z.string(),
    answer: z.string(),
    sources: z.array(SourceOut),
    suggested: SuggestionsOut.nullish().describe("When the answer was things they could say"),
  }),
);

/** A chat with the Coach at home, by its first question. */
export const ChatSummaryOut = z.object({
  id: z.string(),
  title: z.string(),
  at: z.string().describe("When something was last said in it"),
});

/** One Coach turn: what it says, and what the page should do next. */
export const CoachAnswerOut = z.object({
  reply: z.string(),
  action: z.enum(COACH_ACTIONS),
  description: z.string().nullable(),
  patientId: z.string().nullable(),
  change: z.string().nullable(),
  skill: z.enum(SKILL_IDS).nullable(),
  sources: z.array(SourceOut),
  chatId: z.string().nullable().describe("The chat at home it was kept in, if it was"),
});

export const EvaluationOut = z.object({
  views: z.array(
    z.object({
      approach: z
        .string()
        .describe(
          "cbt, dbt, personCentred, psychodynamic, general, ifs, mi or act; other:<name> for any other approach; or safety, alone, while someone's safety is in question",
        ),
      name: z.string(),
      band: BandOut,
      rating: z.number().optional().describe("Out of 10. Older evaluations have only the band"),
      note: z.string().describe("The assessment"),
      alternatives: z
        .array(z.string())
        .describe("What this point of view would have said instead, word for word"),
    }),
  ),
  issue: z
    .object({ kind: z.string(), label: z.string(), note: z.string() })
    .nullable()
    .describe("A practice issue (safety, ethics, role), separate from the ratings"),
});

export const ReplyFeedbackOut = z.object({
  turnIdx: z.number().int(),
  ownView: BandOut.nullable().describe("What the therapist thought of it themselves, if they said"),
  aim: z
    .string()
    .nullable()
    .describe("What the therapist wanted to do with this reply, in their own words, if they said"),
  evaluation: EvaluationOut,
  attempts: z
    .array(z.object({ text: z.string(), evaluation: EvaluationOut }))
    .describe("The same reply said again in their own words; the session itself is unchanged"),
  disagreed: z
    .array(z.string())
    .describe("The approaches whose rating they said they disagree with (see disagree)"),
});

export const LandedOut = z.object({
  moved: z
    .enum(["opened", "same", "pulled-back"])
    .describe("What the patient's trust did after this reply"),
  felt: z
    .string()
    .nullable()
    .describe(
      "How it landed, in the patient's words; null when it wasn't kept or would give away something unsaid",
    ),
});

const PractisedOut = z.object({
  id: z.enum([...SKILL_IDS, "own"]).describe('"own" for a skill they wrote themselves'),
  name: z.string(),
});

export const OwnSkillIn = z.object({
  name: z.string().trim().min(1).max(120),
  good: z
    .string()
    .trim()
    .min(1)
    .max(600)
    .nullable()
    .describe(
      "What a good reply does, checked by the therapist; null to see only how the person reacts",
    ),
  who: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .optional()
    .describe(
      'The client they want to practise with, if they said, e.g. "someone recovering from anorexia"; null for anyone',
    ),
});

export const SceneOut = z.object({
  id: z.string(),
  skill: PractisedOut.nullable().describe(
    "Null until the first answer when any skill was asked for",
  ),
  name: z.string(),
  who: z.string(),
  before: z.string().describe("What the therapist already knows"),
  lines: z.array(z.object({ speaker: z.enum(["therapist", "patient"]), text: z.string() })),
  withWho: z
    .object({ who: z.string().nullable(), patientId: z.string().nullable() })
    .nullable()
    .describe(
      "Who they asked to practise with: in their words, or one of their patients. With a patient, the scene is made up and isn't part of that patient's sessions",
    ),
});

export const JudgedOut = z.object({
  skill: PractisedOut,
  band: BandOut.nullable().describe("Null when they only asked to see the reaction"),
  note: z.string().nullable(),
  answer: z.string().describe("What the person says back"),
  examples: z.array(z.string()).describe("Good replies to the same line; better tried for first"),
  issue: EvaluationOut.shape.issue,
});

/** What came of a reply in a scene, and its place, to evaluate it or take it back. */
export const AnsweredOut = JudgedOut.extend({
  idx: z.number().int().describe("The reply's place in the scene"),
  feedback: ReplyFeedbackOut.nullable().describe("Its evaluation, once asked for"),
});

/** A practice scene in the list of them. */
export const SceneSummaryOut = z.object({
  id: z.string(),
  skill: z.string().nullable().describe("Null while they haven't answered a surprise one"),
  name: z.string(),
  who: z.string(),
  at: z.string(),
});

/** Something they want to practise, put into words, or why it can't be practised here. */
export const DraftedSkillOut = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    name: z.string(),
    good: z.string(),
    who: z
      .string()
      .nullable()
      .describe("The client they asked for, if they said; pass it on to start-practice"),
  }),
  z.object({ ok: z.literal(false), why: z.string(), instead: z.enum(SKILL_IDS).nullable() }),
]);

/** A scene with every reply in it, opened again. */
export const SceneFileOut = SceneOut.extend({
  blind: z.boolean().describe("They asked for any skill"),
  own: OwnSkillIn.nullable().describe("The skill in their own words, if it is theirs"),
  attempts: z
    .array(
      z.object({
        idx: AnsweredOut.shape.idx,
        text: z.string(),
        ownView: BandOut.nullable(),
        result: JudgedOut,
        feedback: AnsweredOut.shape.feedback,
      }),
    )
    .describe("Their replies, oldest first, without the ones they took back"),
  coachNotes: CoachNotesOut,
});

export const SkillsOut = z.object({
  skills: z
    .array(
      z.object({
        id: z.enum(SKILL_IDS),
        name: z.string(),
        about: z.string().describe("What it is, for the therapist"),
        timesSuggested: z
          .number()
          .int()
          .describe("How many of the last sessions' feedback said to practise this"),
        practised: z.number().int().describe("Scenes answered"),
      }),
    )
    .describe("Suggested ones first"),
  own: z.array(OwnSkillIn).describe("Skills they wrote themselves, latest first"),
});

export const SessionOut = z.object({
  id: z.string(),
  patientId: z.string(),
  patientName: z.string(),
  about: z.string().describe("Age and work"),
  cameAbout: z
    .string()
    .describe("What they came about, in a few words; empty if it was never kept"),
  email: z.string().describe("The short email the patient sent before the first session"),
  number: z.number().int(),
  status: z.enum(["open", "ended"]),
  walkedOut: z.boolean().describe("The patient got up and left before it was over"),
  stopped: z
    .boolean()
    .describe(
      "They didn't come to the next session and have stopped therapy: there are no more, unless a reply in this one is taken back or it is reopened",
    ),
  phase: z
    .enum(["talk", "closing"])
    .describe("For an open session: talking, or closing (time to say goodbye)"),
  minutes: z.number().int(),
  clock: z.string(),
  turns: z.array(PublicTurnOut),
  evaluations: z.array(ReplyFeedbackOut).describe("Replies the therapist asked to have evaluated"),
  coachNotes: CoachNotesOut.describe(
    "What the therapist asked the Coach about this session; the patient never heard it",
  ),
  previousSessionId: z.string().nullable().describe("The session before this one, or null"),
});

export const StartedOut = SessionOut.extend({ arrival: z.string(), resumed: z.boolean() });

export const RoomEventOut = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("patient"), text: z.string(), nonverbal: z.string().nullable() }),
  z.object({ kind: z.literal("note"), text: z.string() }),
  z.object({ kind: z.literal("coach"), text: z.string() }),
]);

export const StepOut = z.object({
  therapistIdx: z
    .number()
    .int()
    .nullable()
    .describe(
      "Where your message sits in the session, for matching feedback; null if it didn't reach the patient",
    ),
  events: z
    .array(RoomEventOut)
    .describe(
      "What happened, in order: the patient's words, notes from the room, or the Coach stepping in",
    ),
  walkedOut: z.boolean().describe("The patient has had enough: they got up and left"),
  phase: z
    .enum(["talk", "closing", "ended"])
    .describe(
      "talk; closing: time is up, say goodbye (a question still gets a short answer) or keep-talking; ended",
    ),
  minutes: z.number().int(),
  clock: z.string(),
});

export const ReviewOut = z.object({
  sessionId: z.string(),
  patientId: z.string(),
  patientName: z.string(),
  number: z.number().int(),
  minutes: z.number().int(),
  trust: z
    .object({ start: z.string(), end: z.string() })
    .describe("Trust at the start and end, in words; the AI's estimate"),
  cameOut: z
    .array(z.string())
    .describe("What the patient said this session that they had held back"),
  urgent: z
    .string()
    .nullable()
    .describe("What someone in practice would do today, when risk was left open"),
  raise: z
    .string()
    .nullable()
    .describe("Risk to take to supervision and ask about again, when nothing needs doing today"),
  risk: z.object({
    level: z.enum(["not-indicated", "too-early", "explored-well", "partly-explored", "missed"]),
    text: z.string(),
  }),
  lost: z
    .string()
    .nullable()
    .describe("When they stopped coming: what most likely cost the therapist this client"),
  moments: z.array(
    z.object({
      turnIdx: z.number().int(),
      said: z.string(),
      what: z.string(),
      tryInstead: z.string().nullable(),
      example: z
        .object({
          client: z.string(),
          counsellor: z.string(),
          label: z.string().nullable(),
          source: z.string(),
          url: z.string().nullable(),
        })
        .nullable()
        .describe(
          "How a counsellor in a real recorded session answered something similar (AnnoMI)",
        ),
    }),
  ),
  overall: z.string().nullable().describe("How the session went, from 24 December 2026"),
  ending: z.string().nullable().describe("How it ended; only in feedback from before that"),
  skill: z.object({
    id: z.enum(SKILL_IDS).nullable(),
    name: z.string(),
    why: z.string(),
    tryThis: z.string(),
  }),
  question: z.string(),
  sources: z.array(SourceOut).describe("Guidance and scales the review drew on"),
  text: z.string().describe("The review as plain text, for the Coach's context"),
});
export type ReviewOut = z.infer<typeof ReviewOut>;

export type PatientSummary = z.infer<typeof PatientSummaryOut>;
export type PatientFile = z.infer<typeof PatientFileOut>;
export type FullProfile = z.infer<typeof PatientProfileOut>;
export type PatientChanges = z.infer<typeof PatientChangesOut>;
export type PublicTurn = z.infer<typeof PublicTurnOut>;
export type Evaluation = z.infer<typeof EvaluationOut>;
export type ReplyFeedback = z.infer<typeof ReplyFeedbackOut>;
export type Landed = z.infer<typeof LandedOut>;
export type Source = z.infer<typeof SourceOut>;
export type Band = z.infer<typeof BandOut>;
export type ChatSummary = z.infer<typeof ChatSummaryOut>;
export type CoachAnswer = z.infer<typeof CoachAnswerOut>;
export type Answered = z.infer<typeof AnsweredOut>;
export type SceneWith = z.infer<typeof SceneOut>["withWho"];
export type SceneSummary = z.infer<typeof SceneSummaryOut>;
export type OwnSkill = z.infer<typeof OwnSkillIn>;
export type DraftedSkill = z.infer<typeof DraftedSkillOut>;
export type Started = z.infer<typeof StartedOut>;
export type Suggestions = z.infer<typeof SuggestionsOut>;
export type CoachNote = z.infer<typeof CoachNotesOut>[number];
export type SessionView = z.infer<typeof SessionOut>;
export type RoomEvent = z.infer<typeof RoomEventOut>;
export type StepResult = z.infer<typeof StepOut>;
export type SkillList = z.infer<typeof SkillsOut>;
export type Scene = z.infer<typeof SceneOut>;
export type SceneFile = z.infer<typeof SceneFileOut>;
export type Judged = z.infer<typeof JudgedOut>;
