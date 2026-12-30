/** Patients and scripted replies for the tests that use a database. */
import { randomUUID } from "node:crypto";

import type { Went } from "../server/agents/how-it-went.js";
import { getDb, schema } from "../server/db/index.js";
import type { PatientProfile } from "../server/domain/profile.js";
import { RUTH } from "../server/domain/ready-made.js";
import { initialState, type PatientState } from "../server/domain/state-rules.js";
import { createFakeEngine, type ScriptedReply } from "../server/llm/fake-engine.js";

/** A therapist nobody else in the file is. */
export const someone = () => `${randomUUID()}@example.com`;

export async function patientOf(
  ownerEmail: string,
  options: { profile?: PatientProfile; state?: Partial<PatientState> } = {},
): Promise<string> {
  const profile = options.profile ?? RUTH;
  const id = randomUUID();
  await getDb()
    .insert(schema.patients)
    .values({
      id,
      ownerEmail,
      name: profile.intake.name,
      origin: "described",
      profile,
      state: { ...initialState(profile), ...options.state },
    });
  return id;
}

/** What the model answers when it plays the patient, and then what it notes about how that went. */
export const says = (
  reply: string,
  went: Partial<Went> = {},
): [{ tool: { reply: string } }, { tool: Went }] => [{ tool: { reply } }, notes(went)];

/** What it notes about how something went for them. */
export const notes = (went: Partial<Went> = {}): { tool: Went } => ({
  tool: {
    trust: 0.32,
    distress: 0.5,
    ideation: "none",
    told: false,
    agreed: null,
    left: false,
    disclosed: null,
    felt: "At least they asked.",
    ...went,
  },
});

/** What it answers when they leave. */
export const goes = (reply = "Bye, then.") => ({ tool: { reply, weeks: 1 } });

/** And whether they come to the next session, which is asked only after a session that may have cost them. */
export const returns = (comesBack: boolean) => ({ tool: { why: "Because.", comesBack } });

/** A model that thinks until it's told to answer, so a test can do something else meanwhile. */
export function slowEngine(script: ScriptedReply[]) {
  const fake = createFakeEngine(script);
  const asked = Promise.withResolvers<void>();
  const may = Promise.withResolvers<void>();
  const engine: typeof fake = {
    ...fake,
    async *stream(options) {
      asked.resolve();
      await may.promise;
      yield* fake.stream(options);
    },
  };
  return { engine, asked: asked.promise, answer: () => may.resolve() };
}

/** What it answers when asked for feedback on a whole session: one moment, the first reply. */
export const REVIEW = {
  tool: {
    urgent: null,
    raise: null,
    lost: "Ending it like that most likely cost you Ruth.",
    risk: { level: "not-indicated" as const, text: "Nothing suggested risk." },
    moments: [{ turnIdx: 1, what: "An open start.", tryInstead: null, example: null }],
    confidentiality: null,
    overall: "You listened, and they stayed.",
    skill: {
      id: "feelings" as const,
      name: "Reflecting feelings",
      why: "You kept it light.",
      tryThis: "It sounds exhausting.",
    },
    question: "What did you notice?",
    sources: [],
  },
};
