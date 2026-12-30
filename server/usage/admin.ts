/**
 * The numbers on the admin page. Counts, times and money only: nothing here
 * reads what anyone wrote, and nothing should.
 */
// guard:allow-unscoped — every query counts across everyone, for the admin only (requireAdmin in the actions)
import { sql } from "drizzle-orm";

import { goneAs } from "../account/gone.js";
import { getDb } from "../db/index.js";
import { rowsOf } from "../db/rows.js";
import { SKILLS } from "../domain/skills.js";
import { dayOf } from "../domain/spending.js";
import { currentLimits, type Limits, RUNNING_CALL } from "./limits.js";

export const RANGES = [7, 30, 90] as const;

export interface AdminNumbers {
  limits: Limits;
  /** Costs are only estimates when Couched runs on a Claude subscription. */
  estimated: boolean;
  today: {
    newPeople: number;
    active: number;
    sessions: number;
    practised: number;
    coachQuestions: number;
    spent: number;
    atLimit: number;
  };
  /** Oldest first, today last. */
  days: {
    day: string;
    fresh: number;
    back: number;
    sessions: number;
    spent: number;
    ownKeys: number;
  }[];
  /** People who signed up in this time, and how far they got. */
  steps: { name: string; people: number }[];
  cameFrom: { name: string; people: number }[];
  approaches: { name: string; helpful: number; mixed: number; missed: number; disagreed: number }[];
  skills: { name: string; times: number }[];
  patients: { custom: number; random: number };
  coach: { home: number; session: number; practice: number };
  issues: number;
  jobs: {
    job: string;
    calls: number;
    failed: number;
    typicalMs: number;
    slowMs: number;
    cost: number;
  }[];
  failures: { outcome: string; times: number }[];
  /** How much of what was sent to the model it already had, 0 to 1. */
  reused: number;
}

/** Every call, a running one at the most it may cost: the same as the limits count. */
const CALLS = sql`(SELECT * FROM model_calls)`;
/** Calls that have finished, for how they went. */
const ENDED = sql`(SELECT * FROM model_calls WHERE outcome <> ${RUNNING_CALL})`;

/** Every evaluated reply, in sessions and in practice scenes. */
const EVALUATED = sql`(
  SELECT evaluation, disagreed, created_at FROM reply_evaluations
  UNION ALL SELECT a->'feedback'->'evaluation', a->'feedback'->'disagreed', s.used_at
    FROM practice_scenes s, jsonb_array_elements(s.attempts) a WHERE a->'feedback' IS NOT NULL
)`;

/** Everything someone did, and when. */
const DONE = sql`(
  SELECT owner_email, created_at AS at FROM patients WHERE origin <> 'ready-made'
  UNION ALL SELECT owner_email, started_at FROM patient_sessions
  UNION ALL SELECT owner_email, created_at FROM turns WHERE speaker = 'therapist'
  UNION ALL SELECT owner_email, created_at FROM coach_notes
  UNION ALL SELECT owner_email, created_at FROM practice_scenes
  UNION ALL SELECT owner_email, used_at FROM practice_scenes
  UNION ALL SELECT owner_email, created_at FROM model_calls
)`;
const day = (column: string) => sql.raw(`(${column} AT TIME ZONE 'UTC')::date`);

async function rows<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  return rowsOf<T>(await getDb().execute(query));
}
/** Postgres hands big counts over as text. */
function numbers<T extends Record<string, unknown>>(row: T | undefined): Record<keyof T, number> {
  return Object.fromEntries(
    Object.entries(row ?? {}).map(([name, value]) => [name, Number(value ?? 0)]),
  ) as Record<keyof T, number>;
}

export async function adminNumbers(range: number, now = new Date()): Promise<AdminNumbers> {
  const today = dayOf(now).toISOString();
  const since = new Date(dayOf(now).getTime() - (range - 1) * 86_400_000).toISOString();
  const limits = await currentLimits();

  const [
    todays,
    days,
    steps,
    cameFrom,
    approaches,
    skills,
    made,
    coach,
    issues,
    jobs,
    failures,
    reuse,
    reached,
  ] = await Promise.all([
    rows<Record<string, unknown>>(sql`SELECT
      (SELECT count(*) FROM "user" WHERE created_at >= ${today}) AS "newPeople",
      (SELECT count(DISTINCT owner_email) FROM ${DONE} d WHERE at >= ${today}) AS active,
      (SELECT count(*) FROM patient_sessions WHERE started_at >= ${today}) AS sessions,
      (SELECT count(*) FROM practice_scenes WHERE created_at >= ${today}) AS practised,
      (SELECT count(*) FROM coach_notes WHERE created_at >= ${today}) AS "coachQuestions",
      (SELECT sum(cost_micros) FROM ${CALLS} calls WHERE created_at >= ${today} AND NOT own_key) AS spent`),
    rows<{ day: string } & Record<string, unknown>>(sql`
      WITH who AS (SELECT DISTINCT d.owner_email, ${day("d.at")} AS day FROM ${DONE} d WHERE d.at >= ${since}),
      seen AS (
        SELECT who.day, count(*) FILTER (WHERE ${day("u.created_at")} = who.day) AS fresh, count(*) FILTER (WHERE ${day("u.created_at")} < who.day) AS back
        FROM who JOIN "user" u ON lower(u.email) = lower(who.owner_email) GROUP BY who.day
      ),
      held AS (SELECT ${day("started_at")} AS day, count(*) AS sessions FROM patient_sessions WHERE started_at >= ${since} GROUP BY 1),
      paid AS (
        SELECT ${day("created_at")} AS day, sum(cost_micros) FILTER (WHERE NOT own_key) AS spent, sum(cost_micros) FILTER (WHERE own_key) AS own
        FROM ${CALLS} calls WHERE created_at >= ${since} GROUP BY 1
      )
      SELECT to_char(g, 'YYYY-MM-DD') AS day, fresh, back, sessions, spent, own AS "ownKeys"
      FROM generate_series((${since}::timestamptz AT TIME ZONE 'UTC')::date, (${today}::timestamptz AT TIME ZONE 'UTC')::date, interval '1 day') g
      LEFT JOIN seen ON seen.day = g::date LEFT JOIN held ON held.day = g::date LEFT JOIN paid ON paid.day = g::date
      ORDER BY g`),
    rows<Record<string, unknown>>(sql`
      SELECT count(*) AS joined,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM patients p WHERE p.owner_email = u.email AND p.origin <> 'ready-made')) AS made,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM patient_sessions s WHERE s.owner_email = u.email)) AS started,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM patient_sessions s WHERE s.owner_email = u.email AND s.status = 'ended')) AS finished,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM ${DONE} d WHERE d.owner_email = u.email AND ${day("d.at")} > ${day("u.created_at")})) AS back
      FROM "user" u WHERE u.created_at >= ${since}`),
    rows<{ name: string | null; people: unknown }>(sql`
      SELECT p.came_from AS name, count(*) AS people FROM "user" u LEFT JOIN people p ON p.owner_email = u.email
      WHERE u.created_at >= ${since} GROUP BY 1 ORDER BY 2 DESC LIMIT 8`),
    rows<{ name: string } & Record<string, unknown>>(sql`
      SELECT min(v->>'name') AS name,
        count(*) FILTER (WHERE v->>'band' = 'helpful') AS helpful, count(*) FILTER (WHERE v->>'band' = 'mixed') AS mixed, count(*) FILTER (WHERE v->>'band' = 'missed') AS missed,
        count(*) FILTER (WHERE e.disagreed ? (v->>'approach')) AS disagreed
      FROM ${EVALUATED} e, jsonb_array_elements(e.evaluation->'views') v
      WHERE e.created_at >= ${since} GROUP BY v->>'approach' ORDER BY count(*) DESC LIMIT 12`),
    rows<{ skill: string; times: unknown }>(
      sql`SELECT skill, count(*) AS times FROM practice_scenes WHERE created_at >= ${since} GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
    ),
    rows<Record<string, unknown>>(
      sql`SELECT count(*) FILTER (WHERE origin = 'described') AS custom, count(*) FILTER (WHERE origin = 'random') AS random FROM patients WHERE created_at >= ${since}`,
    ),
    rows<Record<string, unknown>>(sql`
      SELECT count(*) FILTER (WHERE session_id IS NULL AND scene_id IS NULL) AS home,
             count(*) FILTER (WHERE session_id IS NOT NULL) AS session,
             count(*) FILTER (WHERE scene_id IS NOT NULL) AS practice
      FROM coach_notes WHERE created_at >= ${since}`),
    rows<Record<string, unknown>>(
      sql`SELECT count(*) AS n FROM ${EVALUATED} e WHERE created_at >= ${since} AND jsonb_typeof(evaluation->'issue') = 'object'`,
    ),
    rows<{ job: string } & Record<string, unknown>>(sql`
      SELECT job, count(*) AS calls, count(*) FILTER (WHERE outcome <> 'ok') AS failed,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY ms) FILTER (WHERE outcome = 'ok') AS "typicalMs",
        percentile_cont(0.95) WITHIN GROUP (ORDER BY ms) FILTER (WHERE outcome = 'ok') AS "slowMs",
        sum(cost_micros) AS cost
      FROM ${ENDED} calls WHERE created_at >= ${since} GROUP BY job ORDER BY cost DESC`),
    rows<{ outcome: string; times: unknown }>(
      sql`SELECT outcome, count(*) AS times FROM ${ENDED} calls WHERE created_at >= ${since} AND outcome <> 'ok' GROUP BY 1 ORDER BY 2 DESC`,
    ),
    rows<{ reused: unknown; local: unknown }>(sql`
      SELECT coalesce(sum(cache_read_tokens)::float / nullif(sum(input_tokens), 0), 0) AS reused, count(*) FILTER (WHERE engine = 'couched-claude-code') AS local
      FROM ${CALLS} calls WHERE created_at >= ${since}`),
    atLimit(limits.person, today),
  ]);

  const step = numbers(steps[0]);
  const names = new Map<string, string>(SKILLS.map(({ id, name }) => [id, name]));
  return {
    limits,
    estimated: Number(reuse[0]?.local ?? 0) > 0,
    today: { ...numbers(todays[0]), atLimit: reached } as AdminNumbers["today"],
    days: days.map(({ day: date, ...counts }) => ({
      day: date,
      ...(numbers(counts) as Omit<AdminNumbers["days"][number], "day">),
    })),
    steps: [
      { name: "Signed up", people: step.joined ?? 0 },
      { name: "Created a patient", people: step.made ?? 0 },
      { name: "Started a session", people: step.started ?? 0 },
      { name: "Finished a session", people: step.finished ?? 0 },
      { name: "Came back another day", people: step.back ?? 0 },
    ],
    cameFrom: cameFrom.map(({ name, people }) => ({
      name: name ?? "Unknown",
      people: Number(people),
    })),
    approaches: approaches.map(({ name, ...counts }) => ({
      name,
      ...(numbers(counts) as Omit<AdminNumbers["approaches"][number], "name">),
    })),
    // Someone's own skill is in their words, so it isn't named here.
    skills: skills.map(({ skill, times }) => ({
      name: names.get(skill) ?? "One of their own",
      times: Number(times),
    })),
    patients: numbers(made[0]) as AdminNumbers["patients"],
    coach: numbers(coach[0]) as AdminNumbers["coach"],
    issues: Number(issues[0]?.n ?? 0),
    jobs: jobs.map(({ job, ...counts }) => ({
      job,
      ...(numbers(counts) as Omit<AdminNumbers["jobs"][number], "job">),
    })),
    failures: failures.map(({ outcome, times }) => ({ outcome, times: Number(times) })),
    reused: Number(reuse[0]?.reused ?? 0),
  };
}

export interface Person {
  email: string;
  joined: string;
  /** The last time they did something; null when they only signed up. */
  seen: string | null;
  sessions: number;
  spentToday: number;
  spent: number;
  ownKey: boolean;
  /** Their own daily limit; null when it's the same as everyone's. */
  limit: number | null;
  paused: boolean;
}

/** A few to begin with, then more at a time. */
const FIRST = 10;
const PAGE = 50;

/** Everyone with an account, whoever was here last first. */
export async function listPeople(
  search: string,
  from: number,
  now = new Date(),
): Promise<{ people: Person[]; total: number }> {
  const today = dayOf(now).toISOString();
  const like = `%${search
    .trim()
    .toLowerCase()
    .replace(/[\\%_]/g, "\\$&")}%`;
  const found = await rows<Record<string, unknown>>(sql`
    WITH found AS (
      SELECT u.email, u.created_at, (SELECT max(at) FROM ${DONE} d WHERE d.owner_email = u.email) AS seen, count(*) OVER () AS total
      FROM "user" u WHERE lower(u.email) LIKE ${like}
      ORDER BY seen DESC NULLS LAST, u.created_at DESC LIMIT ${from ? PAGE : FIRST} OFFSET ${from}
    )
    SELECT f.*, p.daily_micros, coalesce(p.paused, false) AS paused,
      (SELECT count(*) FROM patient_sessions s WHERE s.owner_email = f.email) AS sessions,
      EXISTS (SELECT 1 FROM app_secrets a WHERE a.scope = 'user' AND a.scope_id = f.email AND a.key = 'COUCHED_OWN_CLAUDE_KEY') AS own_key
    FROM found f LEFT JOIN people p ON p.owner_email = f.email
    ORDER BY f.seen DESC NULLS LAST, f.created_at DESC`);
  const iso = (value: unknown) => new Date(value as string).toISOString();
  const kept = await keptOf(
    found.map((row) => String(row.email)),
    today,
  );
  return {
    total: Number(found[0]?.total ?? 0),
    people: found.map((row) => ({
      email: String(row.email),
      joined: iso(row.created_at),
      seen: row.seen ? iso(row.seen) : null,
      sessions: Number(row.sessions),
      spentToday: kept.get(String(row.email))?.today ?? 0,
      spent: kept.get(String(row.email))?.inAll ?? 0,
      ownKey: row.own_key === true,
      limit: row.daily_micros === null ? null : Number(row.daily_micros),
      paused: row.paused === true || kept.get(String(row.email))?.paused === true,
    })),
  };
}

/**
 * What each of these people spent on the site's money, and whether they were
 * paused before. Both also from an account with the same email that they
 * deleted, as the limits count it (`spentBy` and `standingOf`).
 */
async function keptOf(
  emails: string[],
  today: string,
): Promise<Map<string, { today: number; inAll: number; paused: boolean }>> {
  const kept = new Map(emails.map((email) => [email, { today: 0, inAll: 0, paused: false }]));
  if (!emails.length) return kept;
  const whose = new Map(
    emails.flatMap((email) => [[email, email] as const, [goneAs(email), email] as const]),
  );
  const names = sql.join(
    [...whose.keys()].map((name) => sql`${name}`),
    sql`, `,
  );
  const [spent, paused] = await Promise.all([
    rows<{ name: string; today: unknown; in_all: unknown }>(sql`
      SELECT owner_email AS name, sum(cost_micros) FILTER (WHERE created_at >= ${today}) AS today, sum(cost_micros) AS in_all
      FROM ${CALLS} calls WHERE NOT own_key AND owner_email IN (${names}) GROUP BY 1`),
    rows<{ name: string }>(sql`SELECT key AS name FROM gone WHERE paused AND key IN (${names})`),
  ]);
  const of = (name: string) => kept.get(whose.get(name) ?? "");
  for (const row of spent) {
    const person = of(row.name);
    if (!person) continue;
    person.today += Number(row.today ?? 0);
    person.inAll += Number(row.in_all ?? 0);
  }
  for (const { name } of paused) {
    const person = of(name);
    if (person) person.paused = true;
  }
  return kept;
}

/** How many people have used all of today's limit, counting what they spent before deleting an account with the same email. */
async function atLimit(everyone: number | null, today: string): Promise<number> {
  const spent = await rows<{ name: string; spent: unknown; daily: unknown }>(sql`
    SELECT c.owner_email AS name, p.daily_micros AS daily, sum(c.cost_micros) AS spent
    FROM ${CALLS} c LEFT JOIN people p USING (owner_email)
    WHERE c.created_at >= ${today} AND NOT c.own_key GROUP BY 1, 2`);
  // Nobody left today: nobody came back either.
  const back = spent.some(({ name }) => name.startsWith("deleted:"))
    ? await rows<{ email: string; daily: unknown }>(
        sql`SELECT u.email, p.daily_micros AS daily FROM "user" u LEFT JOIN people p ON p.owner_email = u.email`,
      )
    : [];
  const whose = new Map(back.map((person) => [goneAs(person.email), person]));
  const people = new Map<string, { spent: number; daily: unknown }>();
  for (const row of spent) {
    const now = whose.get(row.name);
    const name = now?.email ?? row.name;
    const daily = now ? now.daily : row.daily;
    people.set(name, { spent: (people.get(name)?.spent ?? 0) + Number(row.spent), daily });
  }
  return [...people.values()].filter((person) => {
    const limit = person.daily === null ? everyone : Number(person.daily);
    return limit !== null && person.spent >= limit;
  }).length;
}

/** The email an account was made with, however it was typed here; null if there is none. */
export async function accountEmail(email: string): Promise<string | null> {
  const [row] = await rows<{ email: string }>(
    sql`SELECT email FROM "user" WHERE lower(email) = ${email.trim().toLowerCase()} LIMIT 1`,
  );
  return row?.email ?? null;
}

export const personExists = async (email: string): Promise<boolean> =>
  (await accountEmail(email)) !== null;
