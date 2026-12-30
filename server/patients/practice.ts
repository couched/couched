/**
 * Practising one skill in short scenes. A scene is written when asked for, kept
 * with every reply in it, and belongs to the therapist who asked. What to
 * practise comes from their own session feedback. Replying in one, and looking
 * at a reply, is `practice-replies.ts`.
 */
import { randomUUID } from "node:crypto";

import { and, count, desc, eq, sql } from "drizzle-orm";

import { stillHere } from "../account/gone.js";
import type { CoachScene } from "../agents/coach.js";
import { type Scene, writeScene } from "../agents/practice.js";
import { getDb, schema } from "../db/index.js";
import type { PracticeAttempt, PracticeWith } from "../db/schema.js";
import { leadingTo, type Placed, stillThere } from "../domain/practice-talk.js";
import { sampleTraits } from "../domain/random-traits.js";
import {
  comingUp,
  type OwnSkill,
  SKILL_IDS,
  SKILLS,
  skillById,
  type SkillId,
  type Target,
} from "../domain/skills.js";
import { coachNotesAt } from "./coach-notes.js";
import { type Options, PatientError } from "./errors.js";
import { knownPatient } from "./known.js";
import { suggestedSkills } from "./reviews.js";
import { LONGEST_LIST } from "./store.js";

const { practiceScenes } = schema;

export interface SkillSummary {
  id: SkillId;
  name: string;
  about: string;
  timesSuggested: number;
  practised: number;
}

/** Their own skills are kept under this name, with the words beside it. */
export const OWN = "own";

/** Every skill, the ones their feedback keeps suggesting first; and the last few they wrote themselves. */
export async function listSkills(
  ownerEmail: string,
): Promise<{ skills: SkillSummary[]; own: OwnSkill[] }> {
  const suggested = comingUp(await suggestedSkills(ownerEmail));
  const done = await getDb()
    .select({ skill: practiceScenes.skill, n: count() })
    .from(practiceScenes)
    .where(
      and(
        eq(practiceScenes.ownerEmail, ownerEmail),
        sql`jsonb_array_length(${practiceScenes.attempts}) > 0`,
      ),
    )
    .groupBy(practiceScenes.skill);
  const first = suggested.map(({ id }) => id);
  const skills = [...first, ...SKILL_IDS.filter((id) => !first.includes(id))].map((id) => ({
    id,
    name: skillById(id).name,
    about: skillById(id).about,
    timesSuggested: suggested.find((skill) => skill.id === id)?.times ?? 0,
    practised: done.find((row) => row.skill === id)?.n ?? 0,
  }));
  const written = await getDb()
    .select({ own: practiceScenes.own })
    .from(practiceScenes)
    .where(and(eq(practiceScenes.ownerEmail, ownerEmail), eq(practiceScenes.skill, OWN)))
    .orderBy(desc(practiceScenes.createdAt))
    .limit(40);
  // The latest wording of each.
  const own = new Map<string, OwnSkill>();
  for (const row of written)
    if (row.own && !own.has(row.own.name.toLowerCase()))
      own.set(row.own.name.toLowerCase(), row.own);
  return { skills, own: [...own.values()].slice(0, 5) };
}

export interface SceneView {
  id: string;
  skill: { id: SkillId | typeof OWN; name: string } | null;
  name: string;
  who: string;
  before: string;
  lines: Scene["lines"];
  /** Who they asked to practise with, to ask for them again. */
  withWho: PracticeWith | null;
}

type SceneRow = typeof practiceScenes.$inferSelect;

/** A new scene for a skill, for one of their own, or for any skill when none is named: then it isn't said which until they've answered. */
export async function startPractice(
  ownerEmail: string,
  skill: SkillId | OwnSkill | null,
  { who, patientId, ...options }: Options & Partial<PracticeWith> = {},
): Promise<SceneView> {
  const recent = await getDb()
    .select({ skill: practiceScenes.skill, scene: practiceScenes.scene })
    .from(practiceScenes)
    .where(eq(practiceScenes.ownerEmail, ownerEmail))
    .orderBy(desc(practiceScenes.createdAt))
    .limit(24);
  const target: Target =
    skill && typeof skill === "object"
      ? { own: skill }
      : { id: skill ?? anySkill(recent.map((row) => row.skill)) };
  const kept = "id" in target ? target.id : OWN;
  const known = patientId ? await knownPatient(ownerEmail, patientId) : null;
  const asked = known ? null : who?.trim() || ("own" in target && target.own.who?.trim()) || null;
  const withWho = known || asked ? { who: asked, patientId: patientId ?? null } : null;
  const person = sampleTraits(
    Math.random,
    recent.map((row) => row.scene.name),
  );
  const scene = await writeScene({
    target,
    who: asked,
    known,
    person,
    before: recent
      .filter((row) => row.skill === kept)
      .slice(0, 6)
      .map((row) => row.scene),
    ...options,
  });
  const id = randomUUID();
  await getDb().transaction(async (tx) => {
    await stillHere(tx, ownerEmail);
    await tx.insert(practiceScenes).values({
      id,
      ownerEmail,
      skill: kept,
      own: "own" in target ? target.own : null,
      blind: skill === null,
      withWho,
      scene,
    });
  });
  return {
    id,
    skill: skill ? named(target) : null,
    name: scene.name,
    who: scene.who,
    before: scene.before,
    lines: scene.lines,
    withWho,
  };
}

/** One they haven't just had. */
function anySkill(recent: string[]): SkillId {
  const rested = SKILLS.filter(({ id }) => !recent.slice(0, 4).includes(id));
  return rested[Math.floor(Math.random() * rested.length)]!.id;
}

export const named = (target: Target) =>
  ("id" in target
    ? { id: target.id, name: skillById(target.id).name }
    : { id: OWN, name: target.own.name }) satisfies SceneView["skill"];

/** What a kept scene is for. */
export const targetOf = ({ skill, own }: SceneRow): Target =>
  skill === OWN ? { own: own ?? { name: "Your own skill", good: null } } : { id: skill };

/** A reply in a scene, as it is shown. */
export const asReply = (
  { idx, text, ownView, result, feedback }: Placed<PracticeAttempt>,
  target: Target,
) => ({
  idx,
  text,
  ownView,
  result: { ...result, skill: named(target) },
  feedback: feedback ? { turnIdx: idx, ownView: null, ...feedback } : null,
});

/** A scene opened again: every reply in it and what was asked about it. */
export async function getScene(ownerEmail: string, sceneId: string) {
  const row = await sceneOf(ownerEmail, sceneId);
  const target = targetOf(row);
  const { name, who, before, lines } = row.scene;
  return {
    id: row.id,
    skill: row.blind && !row.attempts.length ? null : named(target),
    blind: row.blind,
    own: row.own,
    name,
    who,
    before,
    lines,
    withWho: row.withWho,
    attempts: stillThere(row.attempts).map((attempt) => asReply(attempt, target)),
    coachNotes: await coachNotesAt(ownerEmail, { sceneId }),
  };
}

/** What they have practised, last used first. */
export async function listScenes(ownerEmail: string) {
  const rows = await getDb()
    .select({
      id: practiceScenes.id,
      skill: practiceScenes.skill,
      own: practiceScenes.own,
      blind: practiceScenes.blind,
      name: sql<string>`${practiceScenes.scene} ->> 'name'`,
      who: sql<string>`${practiceScenes.scene} ->> 'who'`,
      tries: sql<number>`jsonb_array_length(${practiceScenes.attempts})`,
      at: practiceScenes.usedAt,
    })
    .from(practiceScenes)
    .where(eq(practiceScenes.ownerEmail, ownerEmail))
    .orderBy(desc(practiceScenes.usedAt))
    .limit(LONGEST_LIST);
  return rows.map(({ id, skill, own, blind, name, who, tries, at }) => ({
    id,
    skill:
      blind && !tries
        ? null
        : skill === OWN
          ? (own?.name ?? "Your own skill")
          : skillById(skill).name,
    name,
    who,
    at: at.toISOString(),
  }));
}

/** With every reply in it, and what was asked about it. */
export async function deleteScene(ownerEmail: string, sceneId: string): Promise<void> {
  await sceneOf(ownerEmail, sceneId);
  await getDb()
    .delete(practiceScenes)
    .where(and(eq(practiceScenes.id, sceneId), eq(practiceScenes.ownerEmail, ownerEmail)));
}

/** Everything they practised. */
export async function deleteScenes(ownerEmail: string): Promise<void> {
  await getDb().delete(practiceScenes).where(eq(practiceScenes.ownerEmail, ownerEmail));
}

/** The scene in front of them, for the Coach. What is really going on for the person stays out of it. */
export async function coachScene(
  ownerEmail: string,
  sceneId: string,
): Promise<{ scene: CoachScene; lastPatientText: string | null }> {
  const row = await sceneOf(ownerEmail, sceneId);
  const { name, who, before, lines } = row.scene;
  const target = targetOf(row);
  const { name: skill, good } = "id" in target ? skillById(target.id) : target.own;
  const last = stillThere(row.attempts).at(-1);
  const talk = leadingTo(row.attempts, last?.idx);
  const inTalk = new Set(talk.map(({ idx }) => idx));
  const told = (reply: PracticeAttempt) => inWords(name, reply);
  return {
    lastPatientText:
      last?.result.answer ?? lines.findLast((line) => line.speaker === "patient")?.text ?? null,
    scene: {
      skill: row.blind && !row.attempts.length ? null : { name: skill, good },
      name,
      who,
      before,
      transcript: lines
        .map((line) => `${line.speaker === "therapist" ? "You" : name}: ${line.text}`)
        .join("\n"),
      wentOn: talk.map(told).join("\n\n"),
      otherTries: row.attempts
        .filter((_, idx) => !inTalk.has(idx))
        .map(told)
        .join("\n\n"),
      ownPatient: !!row.withWho?.patientId,
    },
  };
}

const inWords = (name: string, { text, ownView, result }: PracticeAttempt) =>
  [
    `You: ${text}`,
    `${name}: ${result.answer}`,
    result.band
      ? `[Judged ${result.band}${ownView ? `; they thought ${ownView}` : ""}. ${result.note ?? ""}${result.issue ? ` Practice issue: ${result.issue.note}` : ""}]`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

export async function sceneOf(ownerEmail: string, sceneId: string) {
  const [row] = await getDb()
    .select()
    .from(practiceScenes)
    .where(and(eq(practiceScenes.id, sceneId), eq(practiceScenes.ownerEmail, ownerEmail)))
    .limit(1);
  if (!row) throw new PatientError("not-found", "No scene with that id.", 404);
  return row;
}
