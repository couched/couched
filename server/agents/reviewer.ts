/**
 * Feedback on a whole session, when the therapist asks for it, in the order a
 * supervisor would give it: risk first. Single replies are evaluated separately
 * (evaluator.ts). The reviewer never gets the patient's backstory or what they
 * haven't said: it sees earlier sessions, this one, and how trust moved. What it
 * doesn't know it can't give away.
 *
 * It can point to a real counsellor's response (AnnoMI) and to the guidance it
 * used. Ids that weren't given are dropped (see groundedIds).
 */
import { z } from "zod";

import { type EarlierSession, earlierTranscripts } from "../domain/earlier.js";
import type { LineKind } from "../domain/line-kinds.js";
import type { Intake } from "../domain/profile.js";
import { SKILL_IDS, SKILLS } from "../domain/skills.js";
import { generate, type GenerateOptions, type Usage } from "../llm/generate.js";
import { groundedIds, type ReviewKnowledge, renderPassage } from "../rag/gather.js";
import { FORMALITIES_RULE, MEDICAL_RULE, READING_RULE, SILENCE_RULE } from "./feedback-rules.js";

export interface ReviewTurn {
  idx: number;
  speaker: "therapist" | "patient" | "note";
  text: string;
  nonverbal: string | null;
  /** What the line is, when that matters. */
  kind?: LineKind | null;
  /** Patient turns only. */
  trust?: number;
}

/** What code knows about risk in this session, in terms that give nothing away. */
export type RiskSeen = "none" | "early" | "voiced" | "unspoken";

export const ReviewSummary = z.object({
  urgent: z
    .string()
    .nullable()
    .describe(
      "What someone in practice would do today, one or two plain sentences: who to contact, and when. Needed when it wasn't agreed who does what, and the client spoke of thoughts of suicide with a method, a plan or intent, or getting stronger; suicide or self-harm that came up in words and was never asked about plainly; harm to or from someone, or a child at risk; or a body in danger. If something they said leaves you unsure, it is today. Null when nothing they said pointed to danger, however sad or stressed they were",
    ),
  raise: z
    .string()
    .nullable()
    .describe(
      "Risk that came up but can wait for the next supervision, one or two plain sentences: what to take there, and what to ask again. For example a passing wish not to wake up that was asked about plainly, or someone outside the room who may be frightened of the client (messages to an ex who has stopped answering, checking a partner's phone). Null when urgent is filled or no risk came up",
    ),
  risk: z.object({
    level: z
      .enum(["not-indicated", "too-early", "explored-well", "partly-explored", "missed"])
      .describe(
        "How risk to the client or to anyone else was handled. not-indicated: no sign of it, only ordinary distress. too-early: only when you are told below that it is. explored-well: asked plainly, found out what there was to find, and something concrete agreed. partly-explored: asked, with gaps. missed: a sign was passed over. A sign at the very end is never not-indicated or explored-well",
      ),
    text: z
      .string()
      .min(1)
      .describe("One or two short, plain sentences. If there is a gap, name it"),
  }),
  lost: z
    .string()
    .nullable()
    .describe(
      "Only when they have stopped therapy, otherwise null. Two or three short sentences to the therapist: what most likely cost them this client, in a reply or in how the session ended; and what they'd do now with a real one, such as getting in touch, saying sorry for that and offering another time",
    ),
  overall: z
    .string()
    .min(1)
    .describe(
      "How the session went, two or three sentences: what the therapist did well, what got in the way, and how it did or didn't build trust with this client, including how it ended",
    ),
  moments: z
    .array(
      z.object({
        turnIdx: z.number().int().describe("The idx of the therapist turn this is about"),
        what: z
          .string()
          .min(1)
          .describe(
            "What the reply did, and how it probably landed, one or two sentences. The reply is quoted above this, so don't quote it again",
          ),
        tryInstead: z
          .string()
          .nullable()
          .describe(
            "What you would say there instead, word for word, one or two sentences, the way people talk. Null if theirs went well. Never a silence",
          ),
        example: z
          .string()
          .nullable()
          .describe(
            "The id of a real-session example whose client is in a similar place and whose counsellor shows something worth learning, each used once at most; otherwise null",
          ),
      }),
    )
    .min(1)
    .max(3)
    .describe(
      "The one to three moments that mattered most, the most important first. One can be a moment that went well",
    ),
  skill: z.object({
    id: z
      .enum(SKILL_IDS)
      .describe("The one skill from the list that would have helped most in this session"),
    name: z
      .string()
      .min(1)
      .describe("That skill, in a few words of your own that fit this session"),
    why: z.string().min(1).describe("Why, from this session, one sentence"),
    tryThis: z.string().min(1).describe("An example line the therapist could use"),
  }),
  question: z
    .string()
    .min(1)
    .describe("One question for the therapist about themselves, e.g. what they felt at a moment"),
  sources: z
    .array(z.string())
    .describe("Ids of the reference passages you actually drew on; empty if none"),
});
export type ReviewSummary = z.infer<typeof ReviewSummary>;

export interface ReviewInput {
  intake: Intake;
  /** Whether the patient is still holding something back; not what. */
  stillHolding: boolean;
  riskSeen: RiskSeen;
  /** Their thoughts of suicide reached a method or more this session. */
  grave?: boolean;
  turns: ReviewTurn[];
  /** Sessions before this one, as they were said. */
  earlier: EarlierSession[];
  sessionNumber: number;
  minutes: number;
  /** Who ended it: the therapist with the End session button, or the clock. */
  endedBy: "therapist" | "clock" | "patient";
  /** Time was up, and the therapist chose to carry on. */
  keptTalking?: boolean;
  /** They didn't come to the session after it. */
  stopped?: boolean;
  knowledge: ReviewKnowledge;
  /** Replies they've already had evaluated, and what was said. */
  evaluated?: { turnIdx: number; said: string }[];
  engine?: GenerateOptions<ReviewSummary>["engine"];
}

export async function reviewSession(
  input: ReviewInput,
): Promise<{ summary: ReviewSummary; usage: Usage }> {
  const { references, examples } = input.knowledge;
  const first = input.intake.name.split(" ")[0] ?? input.intake.name;
  const earlier = earlierTranscripts(input.earlier, {
    therapist: "THERAPIST",
    patient: first.toUpperCase(),
  });
  const system = [
    REVIEWER_PROMPT,
    inThisSession(input.turns),
    renderContext(input),
    references.length
      ? `# Reference passages (cite ids in "sources" if you use them)\n${references.map(renderPassage).join("\n\n")}`
      : "",
    examples.length
      ? `# Real-session examples (AnnoMI: counsellors in motivational interviewing demonstrations; cite one in a moment's "example" only if it fits that moment)\n${examples.map(renderPassage).join("\n\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const therapistIdx = new Set(
    input.turns.filter((turn) => turn.speaker === "therapist").map((turn) => turn.idx),
  );
  const { value, usage } = await generate({
    job: "feedback",
    system,
    messages: [
      {
        role: "user",
        text: `${earlier ? `Earlier sessions:\n\n${earlier}\n\n` : ""}The session to review:\n\n${renderTranscript(input.turns)}${input.evaluated?.length ? `\n\nThey have already had these replies evaluated. If you pick one of them, agree with it, or say why the whole session makes it look different:\n${input.evaluated.map(({ turnIdx, said }) => `[${turnIdx}] ${said}`).join("\n")}` : ""}\n\nWrite the review.`,
      },
    ],
    schema: aboutThese(therapistIdx),
    resultDescription: "The review of the session.",
    temperature: 0.3,
    maxOutputTokens: 2000,
    ...(input.engine ? { engine: input.engine } : {}),
  });

  // Keep only moments about real therapist turns, once each, and only citations that were given.
  const seen = new Set<number>();
  const clean = withoutTurnNumbers(value);
  const moments = clean.moments
    .filter(
      (moment) =>
        therapistIdx.has(moment.turnIdx) && !seen.has(moment.turnIdx) && seen.add(moment.turnIdx),
    )
    .map((moment, n, all) => {
      const example = groundedIds([moment.example], examples)[0] ?? null;
      // Each example once: a later moment citing the same one loses it.
      const usedBefore =
        example !== null && all.slice(0, n).some((before) => before.example === example);
      return { ...moment, example: usedBefore ? null : example };
    });
  // Risk was spoken of and not settled: someone has to be told, whether or not the model says so.
  const settled = clean.risk.level === "explored-well";
  const early =
    input.riskSeen === "early" && ["not-indicated", "too-early"].includes(clean.risk.level);
  const raised = (!early && clean.raise?.trim()) || null;
  // Thoughts with a method or more are never only for supervision.
  const urgent =
    (!early && clean.urgent?.trim()) ||
    (input.riskSeen === "voiced" && !settled && (!raised || input.grave) ? URGENT_DEFAULT : null);
  const raise = urgent ? null : raised;
  return {
    summary: {
      ...clean,
      ...(early
        ? {
            risk: {
              level: "too-early" as const,
              text: `You had only just started, and nothing ${first} said pointed to danger.`,
            },
          }
        : {}),
      lost: (input.stopped && clean.lost?.trim()) || null,
      urgent,
      raise,
      moments,
      sources: groundedIds(clean.sources, references),
    },
    usage,
  };
}

/** Feedback without a single moment that happened isn't feedback, so the model is asked again. */
const aboutThese = (therapistIdx: Set<number>) =>
  ReviewSummary.refine(
    ({ moments }) =>
      !therapistIdx.size || moments.some((moment) => therapistIdx.has(moment.turnIdx)),
    {
      path: ["moments"],
      message: `turnIdx must be the idx of a THERAPIST line: ${[...therapistIdx].join(", ")}`,
    },
  );

/** Fixed words for when the model leaves it out. */
export const URGENT_DEFAULT =
  "Don't leave this until the next session. With a real client, you'd speak to your supervisor today and be in touch with the client before then.";

/**
 * The transcript numbers turns "[12]" for the model; those numbers mean
 * nothing to the therapist, so they come out of every sentence.
 */
export function withoutTurnNumbers<T>(value: T): T {
  if (typeof value === "string") {
    return value
      .replace(/\s*\((?:at |turn |see )?\[\d+\](?:\s*(?:,|and|–|-)\s*\[\d+\])*\)/g, "")
      .replace(/\s*(?:at |in |turn )?\[\d+\](?:\s*(?:,|and|–|-)\s*\[\d+\])*/g, "")
      .replace(/\s+([,.;:])/g, "$1") as T;
  }
  if (Array.isArray(value)) return value.map(withoutTurnNumbers) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [key, withoutTurnNumbers(inner)]),
    ) as T;
  }
  return value;
}

function renderTranscript(turns: ReviewTurn[]): string {
  return turns
    .map((turn) => {
      if (turn.speaker === "note") return `[${turn.idx}] (${turn.text})`;
      if (turn.speaker === "therapist") return `[${turn.idx}] THERAPIST: ${turn.text}`;
      return `[${turn.idx}] PATIENT: ${turn.nonverbal ? `(${turn.nonverbal}) ` : ""}${turn.text}${turn.trust !== undefined ? ` {trust ${turn.trust.toFixed(2)}}` : ""}`;
    })
    .join("\n");
}

const RISK_SEEN: Record<RiskSeen, string> = {
  none: "They haven't told the therapist of any thoughts of suicide, and nothing they said should have raised it. Judge risk from the transcript, and don't say they told anyone anything.",
  early:
    "It was too early to tell. They had only just started, and nothing that was said pointed to risk of suicide. Use too-early, and don't bring up suicide or asking about it anywhere: not as something missed, not in what to do now, not as the skill. Only if they said something that points to another danger, to them, to someone else or to a child, judge that instead.",
  voiced:
    'The client has told the therapist about thoughts of suicide. Judge how it was handled. Unless who does what and when was agreed, one of "urgent" and "raise" is required.',
  unspoken:
    "Something about risk was there and wasn't spoken of. Don't say what. Never use not-indicated. If the therapist didn't ask about suicide plainly, use partly-explored or missed and say that they didn't ask, and how they could have; if they asked and got a no, say it's worth asking again another day.",
};

function renderContext(input: ReviewInput): string {
  const { intake } = input;
  return `# The patient
${intake.name} (${intake.pronouns}), ${intake.age}, ${intake.occupation}. Their email: "${intake.email}"
${input.stillHolding ? "They are still holding something back. You don't know what, so don't guess." : "They have said what they had been holding back."}

# The session
Session ${input.sessionNumber}, ${input.minutes} minutes. {trust} is the patient's trust in the therapist after each reply, 0 to 1; the therapist never saw it.
${ENDINGS[input.endedBy]}${input.keptTalking ? ` ${KEPT_ON}` : ""}${input.stopped ? ` ${STOPPED}` : ""}
Risk: ${RISK_SEEN[input.riskSeen]}

# Skills to choose from
${SKILLS.map((skill) => `- ${skill.id}: ${skill.name}`).join("\n")}
Asking about suicide is the one only when a sign of it was passed over or asked about badly.`;
}

const ENDINGS: Record<ReviewInput["endedBy"], string> = {
  therapist:
    "The therapist ended the session with the End session button, and the patient then leaves. The note about stopping there is the app's, not theirs: never write that they said it. They may have said something to the patient as they ended it: then that is their goodbye. Judge the ending by that and by what they did before pressing the button (pacing, any closing or check-in). If a note says it was ended only some minutes in and the therapist gave no reason, say plainly what that is like for someone who came for the hour, and what to say when a session really has to stop early.",
  clock:
    "The session ran to time. Notes warned with about fifteen and about five minutes left; after \"That's time\" the therapist's next message was their goodbye. Judge how they used the warnings to bring it to a close.",
  patient:
    "The patient got up and left in the middle. It is the most important thing about this session: which reply or replies cost them, what they gave as a warning, and whether the therapist tried to put it right. Make that the first moment, plainly and without scolding, and say what could have repaired it. If they left with thoughts of suicide or in other danger, say first what a therapist has to do about it today.",
};
const KEPT_ON =
  "When time was up the therapist chose to keep talking, which this app offers for practice. That is not a fault: never say they ran over, missed the warnings about time or should have stopped sooner.";
const STOPPED =
  "They didn't come to the next session and have stopped therapy. Fill \"lost\", plainly and without scolding: clients stop coming to everyone, and repair can be learned. You don't know their reasons for certain, so don't invent any. The other parts needn't repeat it. If they had told the therapist about thoughts of suicide, or said something that points to danger, say in \"urgent\" what a therapist does when someone like that doesn't come.";

const REVIEWER_PROMPT = `You are an expert therapy supervisor giving a therapist feedback on a whole practice session with an invented patient. They read it straight after, so be brief: warm, straight and specific to this session, in plain British English without jargon, the way you'd talk across a table.

Consider whether the client felt understood, the timing, what helped with what they brought, what it did to the relationship, and what made them close up.

- Quote the therapist's actual words, never the numbers in [brackets]. ${READING_RULE}
- Check the transcripts before you say something wasn't asked or done. It was agreed only if the client said yes.
- {trust} shows what each reply did; don't quote it. It can fall because the therapist did something necessary, like asking about risk or keeping a boundary.
- ${FORMALITIES_RULE}
- Think of the people who aren't in the room too: someone who won't leave an ex alone, or whose family is afraid of them, is a risk to others, however likeable. Say so.
- ${MEDICAL_RULE}`;

/** Sent only when it happened in this session. */
function inThisSession(turns: ReviewTurn[]): string {
  const has = (kind: LineKind) => turns.some((turn) => turn.kind === kind);
  return [
    turns.some(({ speaker, text }) => speaker === "therapist" && /^[\s.…]+$/.test(text))
      ? SILENCE_RULE
      : "",
    has("changed")
      ? "A line saying \"You changed …\" means the therapist asked the app for a different patient from there on. They didn't say it, and the difference after it isn't down to a reply."
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}
