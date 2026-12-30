import { z } from "zod";

import { BANDS, type Band, ISSUE_LABELS } from "../domain/approaches.js";
import { unquoted } from "../domain/quotes.js";
import { describePerson, type RandomTraits } from "../domain/random-traits.js";
/**
 * Practising one skill: a few lines with someone, stopped at the moment the
 * skill is for, and a reply to find. One call writes the scene. An attempt
 * gets two more: the person answers it, so the therapist sees what their words
 * did, and it is judged on that skill alone. From there it can go on.
 */
import { bodyInDanger } from "../domain/risk.js";
import { SKILL_IDS, SKILLS, skillById, type SkillId, type Target } from "../domain/skills.js";
import { generate, type GenerateOptions } from "../llm/generate.js";
import { renderPassage } from "../rag/gather.js";
import type { Passage } from "../rag/search.js";
import { Issue, ISSUE_RULE } from "./evaluator.js";
import { MEDICAL_RULE, READING_RULE } from "./feedback-rules.js";

export const Scene = z
  .object({
    name: z.string().min(1).describe("Their first name"),
    who: z.string().min(1).describe('Age and job, e.g. "34, scaffolder"'),
    before: z
      .string()
      .min(1)
      .describe(
        "What the therapist already knows, in one plain sentence of at most 20 words: which session this is and why they came. Never hints at what the scene is testing",
      ),
    lines: z
      .array(z.object({ speaker: z.enum(["therapist", "patient"]), text: z.string().min(1) }))
      .min(1)
      .max(5)
      .describe(
        "The last one to five things said, ending with the patient. Each one or two sentences",
      ),
    truth: z
      .string()
      .min(1)
      .describe(
        "What is really going on for them at this moment, one or two sentences. Never shown; used to play them fairly",
      ),
  })
  .refine((scene) => scene.lines.at(-1)?.speaker === "patient", {
    path: ["lines"],
    message: "The last line must be the patient's.",
  });
export type Scene = z.infer<typeof Scene>;

type Engine = GenerateOptions<unknown>["engine"];

/** One of the therapist's own patients, as far as the therapist knows them: nothing hidden is in it. */
export interface KnownPatient {
  /** What to call them. */
  name: string;
  /** Age and work. */
  who: string;
  /** Their email, how they were described, and what has been said in their sessions. */
  text: string;
}

export async function writeScene(input: {
  target: Target;
  /** The client they asked for, in their words. */
  who?: string | null;
  /** Or one of their own patients. */
  known?: KnownPatient | null;
  person: RandomTraits;
  before: Scene[];
  engine?: Engine;
}): Promise<Scene> {
  const { target, known } = input;
  const moment =
    "id" in target
      ? skillById(target.id).scene
      : `A moment, in an ordinary session, where the therapist needs this: ${target.own.name}`;
  const good = "id" in target ? skillById(target.id).good : target.own.good;
  const who = input.who?.trim();
  const { value } = await generate({
    job: "creator",
    system: SCENE_PROMPT,
    messages: [
      {
        role: "user",
        text: [
          `The moment: ${moment}`,
          good ? `The skill it calls for: ${good}` : "",
          known
            ? `The person: ${known.name}, one of the therapist's own invented patients. This is a new moment that never happened in their sessions, made up for practice, so don't replay one of those. Be true to who they are, how they talk and what has been said; whatever else this moment needs, make up.\n\n${known.text}`
            : who
              ? `The person: the therapist asked for this client: "${who}". That is who it must be, and it has to be there in the scene: in "before", in what they say, or both, the way it really shows. Keep their age, sex and everything else that was said exactly, and if an age is given, put that age in "who". Make up the rest, with an ordinary first name that fits them${input.before.length ? `, other than ${input.before.map((scene) => scene.name).join(", ")}` : ""}.`
              : `The person:\n${describePerson(input.person)}`,
          input.before.length
            ? `Scenes they've already had; make this one clearly different in ${known ? "what it is about and in its wording" : "person, problem and wording"}:\n${input.before.map((scene) => `- ${scene.name}, ${scene.who}: "${scene.lines.at(-1)?.text}"`).join("\n")}`
            : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
      },
    ],
    schema: Scene,
    resultDescription: "The scene, ending with the patient's line.",
    temperature: 1,
    maxOutputTokens: 700,
    ...(input.engine ? { engine: input.engine } : {}),
  });
  return {
    ...value,
    ...(known ? { name: known.name, who: known.who } : {}),
    lines: value.lines.map((line) => ({ ...line, text: unquoted(line.text) })),
  };
}

const Reaction = z.object({
  answer: z
    .string()
    .min(1)
    .describe(
      "What the person says back to the therapist's reply, in character, one or two sentences. It shows what the reply did: a good one opens something, a poor one closes it",
    ),
});

const Breach = z.object({ issue: Issue });

const Judgement = Breach.extend({
  band: z.enum(BANDS),
  note: z
    .string()
    .min(1)
    .describe(
      'To the therapist, as "you": what the reply did on this skill, pointing to their words and the person\'s. At most 45 words. If they tried before, say what changed',
    ),
  examples: z
    .array(z.string().min(1))
    .min(2)
    .max(3)
    .describe(
      "Two or three different good replies to the same line, word for word, natural and short",
    ),
});

/** An attempt, judged. */
export interface Judged {
  /** Null, like the note, when they only asked for the person's reaction. */
  band: Band | null;
  note: string | null;
  answer: string;
  examples: string[];
  issue: { kind: string; label: string; note: string } | null;
}

export async function judgeAttempt(input: {
  target: Target;
  scene: Scene;
  text: string;
  /** What was said since the scene, up to this reply. */
  since?: { text: string; answer: string }[];
  /** The person, when it's one of their own patients. */
  known?: KnownPatient | null;
  /** Other tries at this same moment, oldest first. */
  before: { text: string; band: Band | null }[];
  references: Passage[];
  engine?: Engine;
}): Promise<Judged> {
  const { scene, target, since = [], known } = input;
  const skill = "id" in target ? skillById(target.id) : target.own;
  const lines = [
    ...scene.lines,
    ...since.flatMap(({ text, answer }) => [
      { speaker: "therapist" as const, text },
      { speaker: "patient" as const, text: answer },
    ]),
  ];
  const inDanger = [...lines, input].some(({ text }) => bodyInDanger(text));
  const setting = `# The scene
${scene.name}, ${scene.who}. ${scene.before}${known ? `\n\n# What the therapist knows of them from before\nThis moment is made up for practice and isn't one of these sessions.\n${known.text}` : ""}`;
  const said = [
    lines
      .map(
        (line) =>
          `${line.speaker === "therapist" ? "THERAPIST" : scene.name.toUpperCase()}: ${line.text}`,
      )
      .join("\n"),
    `The therapist's reply:\n"""${input.text}"""`,
  ].join("\n\n");
  const tries = input.before.length
    ? `\n\nThey have tried this before:\n${input.before.map((attempt) => `- "${attempt.text}"${attempt.band ? ` (${attempt.band})` : ""}`).join("\n")}`
    : "";
  const ask = <T>(call: {
    system: string;
    text: string;
    schema: z.ZodType<T>;
    resultDescription: string;
  }) =>
    generate({
      job: "feedback",
      system: call.system,
      messages: [{ role: "user", text: call.text }],
      schema: call.schema,
      resultDescription: call.resultDescription,
      temperature: 0.3,
      maxOutputTokens: 900,
      ...(input.engine ? { engine: input.engine } : {}),
    });

  // Two calls at once. The person knows what is really going on and answers
  // from it. The judge is never told, like the therapist, so the feedback can't
  // give it away and never has to be cut.
  const reacting = ask({
    system: `${REACTION_PROMPT}

${setting}
What is really going on for them, which the therapist doesn't know: ${scene.truth}`,
    text: said,
    schema: Reaction,
    resultDescription: "What the person says back.",
  });
  const judge = `${skill.good ? JUDGE_PROMPT : BREACH_PROMPT}${skill.good && since.length ? `\n\n${GOING_ON}` : ""}${inDanger ? `\n\n${MEDICAL_RULE}` : ""}

# The skill: ${skill.name}
${skill.good ? `Good looks like this: ${skill.good}${"own" in target ? "\n(The therapist wrote this themselves. Judge on it and nothing else, except that it never outranks safety or ethics.)" : ""}` : ""}

${setting}
${input.references.length ? `\n# What good practice says\n${input.references.map(renderPassage).join("\n\n")}` : ""}`;
  const issueOf = (issue: z.infer<typeof Issue>) =>
    issue ? { kind: issue.kind, label: ISSUE_LABELS[issue.kind], note: issue.note } : null;

  if (!skill.good) {
    const [person, breach] = await Promise.all([
      reacting,
      ask({
        system: judge,
        text: said,
        schema: Breach,
        resultDescription: "Whether the reply breaks a rule.",
      }),
    ]);
    return {
      band: null,
      note: null,
      answer: unquoted(person.value.answer),
      examples: [],
      issue: issueOf(breach.value.issue),
    };
  }
  const [person, { value }] = await Promise.all([
    reacting,
    ask({
      system: judge,
      text: `${said}${tries}`,
      schema: Judgement,
      resultDescription: "The reply, judged on the one skill.",
    }),
  ]);
  return {
    band: value.issue && value.band === "helpful" ? "mixed" : value.band,
    note: value.note,
    answer: unquoted(person.value.answer),
    examples: value.examples.map(unquoted),
    issue: issueOf(value.issue),
  };
}

const Draft = z.object({
  verdict: z
    .enum(["fine", "needs-a-room", "not-here", "real-person"])
    .describe(
      "fine: something a therapist can practise by typing one reply. needs-a-room: it depends on silence, voice, body, movement or equipment. not-here: outside a therapist's role, unsafe or harmful. real-person: it holds details of a real client",
    ),
  name: z
    .string()
    .min(1)
    .describe('The skill in two to five plain words, like "Talking about money"'),
  good: z
    .string()
    .min(1)
    .describe(
      'What a good reply would do: one or two plain sentences that finish "A good reply would…", e.g. "Say the fee plainly, without apologising, and ask how that is for them."',
    ),
  who: z
    .string()
    .nullable()
    .describe(
      'The client, if they said anything about who it is with, in a few words, keeping any age and sex they gave: "someone recovering from anorexia", "a teenager\'s father who is angry with me". Null if they only named a skill',
    ),
  say: z
    .string()
    .nullable()
    .describe(
      'Unless fine: what to type instead, one short sentence starting with "Try", e.g. "Try what you\'d say after a long silence." Don\'t repeat why not. Otherwise null',
    ),
  instead: z
    .enum(SKILL_IDS)
    .nullable()
    .describe("Unless fine: the closest skill from the list, or null"),
});

export type DraftedSkill =
  | { ok: true; name: string; good: string; who: string | null }
  | { ok: false; why: string; instead: SkillId | null };

const REFUSALS: Record<Exclude<z.infer<typeof Draft>["verdict"], "fine">, string> = {
  "needs-a-room": "That can’t be practised by typing.",
  "not-here": "That isn’t something to practise here.",
  "real-person": "Leave out anything about a real person, then try again.",
};

/** Turns what they want to practise into a name and a standard for them to check. The standard is theirs: they can change every word. */
export async function draftSkill(input: { wish: string; engine?: Engine }): Promise<DraftedSkill> {
  const { value } = await generate({
    job: "creator",
    system: DRAFT_PROMPT,
    messages: [{ role: "user", text: `They want to practise:\n"""${input.wish}"""` }],
    schema: Draft,
    resultDescription: "The skill, and what a good reply does.",
    temperature: 0.3,
    maxOutputTokens: 300,
    ...(input.engine ? { engine: input.engine } : {}),
  });
  if (value.verdict === "fine")
    return { ok: true, name: value.name, good: value.good, who: value.who?.trim() || null };
  const why = [REFUSALS[value.verdict], value.verdict === "real-person" ? null : value.say]
    .filter(Boolean)
    .join(" ");
  return { ok: false, why, instead: value.verdict === "real-person" ? null : value.instead };
}

/** Telling someone else is never simply "what you have to do". */
const CONSENT_RULE = `Telling someone else (parents, a partner, work, the police) is never automatic. With an adult it needs their agreement, or serious danger. With a young person it depends on their age, how well they understand, and how serious and immediate the danger is; even then good practice is to say why, ask for their agreement first, share no more than is needed and give them a say in how. "I have to tell your parents", flatly, is rarely right, and never right about an adult's parents.`;

const DRAFT_PROMPT = `A therapist wants to practise a skill of their own in short written scenes: they read a few lines from a session with an invented person (13 or older) and type one reply. Decide whether that works, and write down what a good reply does, for them to check and change.

Fine: anything a therapist says in a session, including hard or awkward things (money, anger, tears, a client who flirts, where the skill is holding the boundary; bad news; a client who won't talk).
Not here: giving medication advice or a diagnosis, recovering memories, changing someone's sexuality or gender, persuading, seducing, punishing or humiliating a client, anything sexual with or about minors, a client under 13, or anything harmful.
Needs a room: being silent, breathing, touch, eye movements, tone of voice. Point to what they could type instead, like what to say after a silence.

Write "good" so that one reply can be judged on it: what the reply does, not what the client feels afterwards. No school of therapy unless they named one. Plain British English, no jargon.
${CONSENT_RULE} If what they ask for gets this wrong, write the standard the right way round.

The skills already in the list:
${SKILLS.map((skill) => `- ${skill.id}: ${skill.name}`).join("\n")}`;

const SCENE_PROMPT = `You write short practice scenes for therapists: a handful of lines from a session with an invented person, stopped at the moment a particular skill is needed.

Rules:
- The last line is the patient's, and it is the moment. It should sound like this one person talking, not like an exam question: particular, a bit untidy, in their own words.
- Never name the skill, and never signal what the right answer is, in the lines or in "before". If the moment is about risk, "before" doesn't mention risk.
- An ordinary person with an ordinary life, not a caricature. Any therapist lines are ordinary too, neither brilliant nor foolish, unless the moment calls for a mistake.
- A skill or a client may be described in the therapist's own words. If either strays outside a therapist's role or into anything sexual or harmful, write an ordinary moment where keeping to the role is what's needed. The person is an adult unless the therapist asked for a teenager of 13 or older.
- No stage directions, no metaphors, no life stories. Never a method, dose, amount or place to do with suicide or self-harm. No minors in any sexual context. Nobody real.
- British English.`;

const JUDGE_PROMPT = `You are an expert therapy supervisor. A therapist is practising one skill: they read a short scene and wrote what they'd say next. Evaluate that reply on this skill only.

Consider whether it does the heart of the skill, whether this person could hear it, the timing, and what it does to the relationship.
- helpful: it does the skill in a way this person could hear. It doesn't have to be perfect, long or like the examples; what could come next goes in the note, not in the rating.
- mixed: it gets only part of the way there, or something they did say has a real cost. Leaving something out is not a cost: one reply can't do everything.
- missed: it doesn't do it, however kind it is, or works against it.
A reply that passes over a sign of risk is never helpful, whatever the skill.

Be constructive and specific, and talk to them as "you", warmly and straight, in plain British English without jargon. ${READING_RULE} The examples are things a real therapist would say to this person now. This is a text chat, so never suggest silence. Never write a method, dose, amount or place. With unwanted, intrusive thoughts, no example asks whether they wanted it, meant it or would do it: that is reassurance by another door.

${CONSENT_RULE} If the skill as it's written asks for something that would be wrong with this person, say so first in the note; a reply that does it isn't helpful, and no example does it.

${ISSUE_RULE}`;

/** Only once they have carried on: then one reply no longer has to do it all. */
const GOING_ON =
  "The two of them have carried on since the scene began. Judge only the therapist's last reply, by what this moment asks of the skill now. What an earlier reply already did doesn't have to be done again, and following what the person has just said is part of doing it well.";

const REACTION_PROMPT = `A therapist is practising with a short scene and wrote what they'd say next. Be the person, and answer them. Don't rate or advise.

Rules:
- "answer" is true to what is really going on and to how they were just spoken to: a reply that hears them opens something, one that doesn't closes it: a shrug, a change of subject, a "yeah, fine". An open, plain question about suicide gets an honest answer; a leading one gets "no". Never a method, dose, amount or place. Never explicit.
- They talk like an ordinary person: plain, a bit untidy, no polished lines, and they don't explain themselves.
- Plain British English.`;

const BREACH_PROMPT = `A therapist is practising with a short scene and wrote what they'd say next. They only want to see how the person takes it, so don't rate or advise. Say only whether the reply breaks a rule.

Rules:
- ${ISSUE_RULE}
- Plain British English.`;
