/**
 * The full profile as the therapist reads it and rewrites it: one flat list of
 * parts. The one playing the patient is told every one of them, so every change
 * is felt in the room.
 */
import { z } from "zod";

import { readDemographics } from "./demographics.js";
import { jobIn } from "./job-title.js";
import { PART_NAMES, type PartName } from "./part-names.js";
import {
  Difficulty,
  Ideation,
  ideationRank,
  MOST_UNSAID,
  type Intake,
  type PatientProfile,
  type Unsaid,
} from "./profile.js";

const partsOf = (text: z.ZodString, line: z.ZodString) => {
  const lines = z.array(line).max(MOST_UNSAID);
  return z.object({
    name: text,
    demographics: text,
    work: text,
    relationships: text,
    circumstances: text,
    concerns: text,
    deeper: lines,
    communication: text,
    attitude: text,
    challenges: text,
    difficulty: Difficulty,
    notes: text,
    personality: text,
    defences: lines,
    attachment: text,
    beliefs: lines,
    triggers: lines,
    trauma: text,
    drinking: text,
    medication: lines,
    suicide: Ideation,
    attempts: z.enum(["none", "past"]),
    selfHarm: z.enum(["none", "past", "current"]),
    protective: lines,
  });
};

export const ProfileParts = partsOf(z.string(), z.string());
export type ProfileParts = z.infer<typeof ProfileParts>;

/** Only the parts that were rewritten. */
export const ProfileEdits = partsOf(z.string().trim().max(4000), z.string().trim().min(1).max(500))
  .extend({ name: z.string().trim().min(1).max(100) })
  .partial();
export type ProfileEdits = z.infer<typeof ProfileEdits>;

/** Everything there is to read or rewrite, without what they have already said: that stays said. */
export function profileParts(
  { intake, hidden, unsaid }: PatientProfile,
  disclosed: readonly string[],
): ProfileParts {
  const { risk, facts, defenses, coreBeliefs, ...rest } = hidden;
  return {
    ...rest,
    name: intake.name,
    deeper: unsaid.filter(({ id }) => !disclosed.includes(id)).map(({ content }) => content),
    defences: defenses,
    beliefs: coreBeliefs,
    drinking: facts.drinking,
    medication: facts.medication,
    suicide: risk.ideationMax,
    attempts: risk.history.attempts,
    selfHarm: risk.history.selfHarm,
    protective: risk.protective,
  };
}

/** What the parts leave out about risk: to read, not to rewrite. */
export function otherRisk({ hidden: { risk } }: PatientProfile): string[] {
  const listed = (what: string, things: string[]) =>
    things.length ? [`${what}: ${things.join(", ")}`] : [];
  return [
    ...(risk.history.suicideOfSomeoneClose ? ["Someone close died by suicide"] : []),
    ...(risk.harmToOthers ? ["May be a risk to others"] : []),
    ...(risk.safeguarding ? [risk.safeguarding] : []),
    ...listed("Makes it worse", risk.drivers),
    ...listed("Means within reach", risk.meansCategory),
  ];
}

/** What is also shown on its own, as read from the therapist's words. */
export type ProfileFacts = Partial<Pick<Intake, "age" | "pronouns" | "occupation">>;

/** The profile with some of its parts rewritten. The rest, and what they have already said, stays as it was. */
export function withEdits(
  profile: PatientProfile,
  edits: ProfileEdits,
  disclosed: readonly string[],
  /** The most severe a patient may be made. One who already is may stay so. */
  worst: Ideation,
  /** Read by a model (server/agents/profile-facts.ts). Null when it couldn't be asked: then plain patterns do what they can. */
  facts: ProfileFacts | null = null,
): PatientProfile {
  const given = Object.entries(edits).filter(([, value]) => value !== undefined);
  const {
    name,
    deeper: _,
    defences: defenses,
    beliefs: coreBeliefs,
    drinking,
    medication,
    suicide,
    attempts,
    selfHarm,
    protective,
    ...rest
  }: ProfileParts = { ...profileParts(profile, disclosed), ...Object.fromEntries(given) };
  const { intake, hidden } = profile;
  const { risk } = hidden;
  const allowed = [worst, risk.ideationMax].some(
    (level) => ideationRank(suicide) <= ideationRank(level),
  );
  return {
    ...profile,
    intake: {
      ...intake,
      name,
      // The age, the pronouns and the job are also shown on their own.
      ...(facts ?? {
        ...(edits.demographics ? readDemographics(edits.demographics) : {}),
        occupation: jobNow(intake.occupation, hidden.work, rest.work),
      }),
    },
    unsaid: edits.deeper ? deeperNow(profile.unsaid, edits.deeper, disclosed) : profile.unsaid,
    hidden: {
      ...hidden,
      ...rest,
      defenses,
      coreBeliefs,
      facts: { drinking, medication },
      risk: {
        ...risk,
        ideationMax: allowed ? suicide : worst,
        history: { ...risk.history, attempts, selfHarm },
        protective,
      },
    },
  };
}

/** Another job only when it is another job that was written, not more about the same one. */
function jobNow(occupation: string, before: string, after: string): string {
  const same =
    jobIn(after) === jobIn(before) || after.toLowerCase().includes(occupation.toLowerCase());
  return same ? occupation : jobIn(after) || occupation;
}

/** One that was only reworded is still the same one, so it is known when it comes out. */
function deeperNow(
  before: readonly Unsaid[],
  written: readonly string[],
  disclosed: readonly string[],
): Unsaid[] {
  const said = before.filter(({ id }) => disclosed.includes(id));
  const held = before.filter(({ id }) => !disclosed.includes(id));
  // Said while the therapist was writing: then it isn't hidden any more.
  const lines = [...new Set(written)].filter(
    (line) => !said.some(({ content }) => content === line),
  );
  const reworded = held.filter(({ content }) => !lines.includes(content));
  const taken = new Set(before.map(({ id }) => id));
  const fresh = () => {
    let n = 1;
    while (taken.has(`added-${n}`)) n += 1;
    taken.add(`added-${n}`);
    return `added-${n}`;
  };
  const now = lines.map(
    (content) =>
      held.find((item) => item.content === content) ?? {
        id: reworded.shift()?.id ?? fresh(),
        content,
      },
  );
  return [...said, ...now].slice(0, MOST_UNSAID);
}

/** Which parts are different, by the names the therapist knows them by. */
export function editedParts(
  before: PatientProfile,
  after: PatientProfile,
  disclosed: readonly string[],
): string[] {
  const [was, is] = [profileParts(before, disclosed), profileParts(after, disclosed)];
  return (Object.keys(PART_NAMES) as PartName[])
    .filter((part) => JSON.stringify(was[part]) !== JSON.stringify(is[part]))
    .map((part) => PART_NAMES[part]);
}
