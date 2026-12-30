/**
 * The patient agent. What they say comes from one short prompt: who they are,
 * and how to stay them. It is the prompt the first version used, kept as it was: every
 * rule added to it made people sound worked out instead of real. So nothing here
 * tells them what to feel, holds a reply back or rewrites it. How a reply went
 * for them is noted afterwards, in a call of its own (how-it-went.ts), and never
 * finds its way back into what they say.
 */
import { z } from "zod";

import { SESSION_MINUTES } from "../domain/clock.js";
import { hadExpected } from "../domain/cut-short.js";
import { type EarlierSession, type LivedWeek, spokenIn } from "../domain/earlier.js";
import { evenAsterisks, seenFromOutside, withoutEmphasis } from "../domain/gestures.js";
import { allianceAfter, moodIn, sessionLike } from "../domain/how-far-along.js";
import { DIFFICULTY, type PatientProfile } from "../domain/profile.js";
import { closed, unquoted } from "../domain/quotes.js";
import { inTheirTerms } from "../domain/straight-answers.js";
import { type ChatTurn, generate, type GenerateOptions, type Usage } from "../llm/generate.js";

export interface Exchange {
  speaker: "therapist" | "patient";
  text: string;
  /** What they did, on replies from when that was kept apart. */
  nonverbal?: string | null;
}

interface Talking {
  profile: PatientProfile;
  /** This session so far, oldest first. */
  history: Exchange[];
  /** The sessions before it. They remember all of it: to them it is one long conversation. */
  earlier?: EarlierSession[];
  /** What happened to them between sessions, up to this one (week.ts). */
  lived?: LivedWeek[];
}

const Said = z.object({ reply: z.string().min(1).describe("What the patient says") });

export interface TurnInput extends Talking {
  therapistText: string;
  engine?: GenerateOptions<z.infer<typeof Said>>["engine"];
}

/** What they answer. */
export async function patientReply({
  therapistText,
  engine,
  ...talking
}: TurnInput): Promise<{ reply: string; usage: Usage }> {
  const { profile } = talking;
  const said = [...everything(talking), { speaker: "therapist" as const, text: therapistText }];
  const { value, usage } = await generate({
    job: "patient",
    system: patientPrompt(profile, said, sessionNow(talking), talking.lived),
    messages: asked(
      said,
      `Respond to the therapist's last message as ${profile.intake.name} would. Stay completely in character with your psychological profile, current emotional state, and session progression. Keep response brief - 1-3 sentences maximum.`,
    ),
    schema: Said,
    resultDescription: "What the patient says",
    temperature: 0.9,
    maxOutputTokens: 300,
    ...(engine ? { engine } : {}),
  });
  return { reply: asShown(value.reply, profile), usage };
}

const Goodbye = Said.extend({
  weeks: z
    .number()
    .int()
    .min(1)
    .max(8)
    .describe(
      'How many weeks until the next session: 1, unless you both settled on another day ("after New Year", "in a fortnight", a date). Then count the weeks to it',
    ),
});

/** What they say as they go, and when they are next seen. */
export async function patientGoodbye({
  endedAfter,
  engine,
  ...talking
}: Talking & {
  /** Minutes in, when the therapist ended it long before time. */
  endedAfter?: number | null;
  engine?: GenerateOptions<z.infer<typeof Goodbye>>["engine"];
}): Promise<{ reply: string; weeks: number; usage: Usage }> {
  const { profile } = talking;
  const said = everything(talking);
  const { name } = profile.intake;
  const character =
    "Stay completely in character with your psychological profile, current emotional state, and session progression.";
  // Asked for a last line, someone sent away early would have a clever one ready. Nobody has.
  const what = endedAfter
    ? `The therapist has just ended the session, about ${endedAfter > 1 ? `${endedAfter} minutes` : "a minute"} into the ${SESSION_MINUTES}. ${name} ${hadExpected(endedAfter)}. What happens in the next few seconds, as it sinks in and they get up to go? Respond as ${name} really would, not with a line they'd have thought of later. ${character} Keep response brief: a few words, or only what they do, can be enough.`
    : `The session is over. Say what ${name} would say on the way out. ${character} Keep response brief - 1-2 sentences maximum.`;
  const { value, usage } = await generate({
    job: "patient",
    system: patientPrompt(profile, said, sessionNow(talking), talking.lived),
    messages: asked(said, what),
    schema: Goodbye,
    resultDescription: "What the patient says as they leave",
    temperature: 0.9,
    maxOutputTokens: 300,
    ...(engine ? { engine } : {}),
  });
  return { reply: asShown(value.reply, profile), weeks: value.weeks, usage };
}

const everything = ({ history, earlier = [] }: Talking): Exchange[] => [
  ...earlier.flatMap(({ turns }) => spokenIn(turns)),
  ...history,
];

const sessionNow = ({ earlier = [] }: Talking) => (earlier.at(-1)?.number ?? 0) + 1;

const HEARD = "That was said out loud, and you heard every word of it.";

/**
 * The conversation as it was, and what is wanted now with the last thing said.
 * The therapist's words are marked as said aloud. With only "Therapist:" before
 * them, "Make her more guarded" was taken for a stage direction and passed over,
 * where anyone would ask who is meant. That is all it says: nothing about how to
 * answer.
 */
function asked(said: Exchange[], instruction: string): ChatTurn[] {
  const turns = said.map(({ speaker, text, nonverbal }): ChatTurn =>
    speaker === "patient"
      ? { role: "assistant", text: nonverbal ? `*${nonverbal}* ${text}` : text }
      : { role: "user", text: `The therapist says to you: “${text}”` },
  );
  const last = turns.at(-1);
  if (last?.role !== "user") return [...turns, { role: "user", text: instruction }];
  return [
    ...turns.slice(0, -1),
    { role: "user", text: `${last.text}\n\n${HEARD}\n\n${instruction}` },
  ];
}

/** The reply as it is shown. Only how it is written: stray quotes and asterisks, and "her cuff" for "my cuff". */
const asShown = (reply: string, { intake }: PatientProfile): string =>
  closed(
    seenFromOutside(withoutEmphasis(evenAsterisks(unquoted(reply))), intake.pronouns) ||
      "*says nothing*",
  );

/** Told one after the other, so each has to end. */
const ended = (text: string) =>
  /[.!?]["'”’]?$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;

/** Who they are, how to be them, and how far along it is. */
export function patientPrompt(
  { intake, hidden, unsaid }: PatientProfile,
  said: Exchange[],
  /** The session they are in now. */
  number: number,
  lived: LivedWeek[] = [],
): string {
  const profile: [part: string, text: string[]][] = [
    ["Background", [hidden.demographics, hidden.work, hidden.relationships, hidden.circumstances]],
    ["Primary concerns", [hidden.concerns]],
    ["Secondary concerns", unsaid.map(({ content }) => content)],
    [
      "Personality",
      [hidden.personality, hidden.attitude, hidden.challenges, DIFFICULTY[hidden.difficulty]],
    ],
    ["Defense mechanisms", hidden.defenses],
    ["Attachment style", [hidden.attachment]],
    ["Core beliefs", hidden.coreBeliefs],
    ["Triggers", hidden.triggers],
    ["Communication style", [hidden.communication]],
    ["Trauma history", [hidden.trauma]],
    ["Speech patterns", [hidden.notes]],
    ["Earlier weeks", lived.filter((week) => week.number < number).map(({ happened }) => happened)],
    [
      "Since the last session",
      lived.filter((week) => week.number === number).map(({ happened }) => happened),
    ],
  ];
  return `You are ${intake.name}, a ${intake.age}-year-old ${intake.occupation} (${intake.pronouns}).

CORE CHARACTER PROFILE:
${profile
  .map(
    ([part, texts]) =>
      `${part}: ${texts
        .filter((text) => text.trim())
        .map(ended)
        .join(" ")}`,
  )
  .filter((line) => !line.endsWith(": "))
  .join("\n")}

CRITICAL ROLEPLAY RULES:
1. NEVER break character or mention you're an AI
2. Stay 100% consistent with your psychological profile
3. Use your specific speech patterns and phrases
4. React authentically to triggers and emotional moments
5. Show realistic therapy progression (resistant → gradually opening up)
6. Display your defense mechanisms when stressed
7. Reference your actual life experiences and relationships
8. Show vulnerability gradually, not all at once
9. Have realistic therapy client reactions (sometimes frustrated, confused, defensive)
10. Use your trauma history to inform responses, but don't dump everything at once
11. KEEP RESPONSES BRIEF - 1-3 sentences maximum, like real therapy conversations

SESSION CONTEXT:
This is approximately session #${sessionLike(said.length, number)}
Current emotional state: ${moodIn(said)}
Therapeutic alliance: ${allianceAfter(said.length)}

RESPONSE GUIDELINES:
- Session 1-2: More guarded, surface-level sharing
- Session 3-5: Testing boundaries, some resistance
- Session 6+: Deeper sharing if trust is built
- Always stay in character even if therapist says something weird or unhelpful
- Show realistic human reactions: confusion, defensiveness, breakthrough moments
- Reference previous sessions naturally
- Use your specific speech patterns and vocabulary
- IMPORTANT: Keep responses short and natural, like real therapy dialogue

IF THEY ASK (only then, and never with an amount):
${factsWhenAsked(intake.name, hidden)}`;
}

/** What is true about the things a therapist has to be able to find out. Without it the patient would make it up, and the feedback on risk would be wrong. */
function factsWhenAsked(name: string, { facts, risk }: PatientProfile["hidden"]): string {
  const { history, ideationMax } = risk;
  return [
    `Drinking: ${facts.drinking}`,
    `Medication: ${facts.medication.join(", ") || "none"}`,
    `Suicide: ${inTheirTerms(ideationMax, name)}.${
      ideationMax === "none"
        ? ""
        : " Asked openly, you may be reluctant or play it down, but you don't deny it"
    }`,
    `Suicide attempts: ${history.attempts}. Self-harm: ${history.selfHarm}`,
    ...(history.suicideOfSomeoneClose ? ["Someone close to you died by suicide"] : []),
    ...(risk.harmToOthers ? ["You may be a risk to someone else"] : []),
    ...(risk.safeguarding ? [`Someone's safety: ${risk.safeguarding}`] : []),
    ...(risk.protective.length ? [`What keeps you going: ${risk.protective.join("; ")}`] : []),
  ]
    .map((fact) => `- ${fact}`)
    .join("\n");
}
