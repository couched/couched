/**
 * Couched's own tables. Auth, orgs, settings and chat threads come from
 * Agent-Native. Every row carries owner_email so each query can be scoped to
 * the signed-in therapist; child rows repeat it rather than relying on a join.
 */
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  vector,
} from "drizzle-orm/pg-core";

import type { Evaluation } from "../agents/evaluator.js";
import type { Judged, Scene } from "../agents/practice.js";
import type { ReviewSummary } from "../agents/reviewer.js";
import type { Suggestion } from "../agents/suggester.js";
import type { LineKind } from "../domain/line-kinds.js";
import type { Said } from "../domain/practice-talk.js";
import type { PatientProfile } from "../domain/profile.js";
import type { OwnSkill, SkillId } from "../domain/skills.js";
import type { PatientState } from "../domain/state-rules.js";

export const patients = pgTable(
  "patients",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    name: text("name").notNull(),
    origin: text("origin", { enum: ["described", "random", "ready-made"] }).notNull(),
    /** The full profile, including what the patient hasn't said. Never sent to the browser. */
    profile: jsonb("profile").$type<PatientProfile>().notNull(),
    /** Current state, carried between sessions. Never sent to the browser. */
    state: jsonb("state").$type<PatientState>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("patients_owner_updated_idx").on(table.ownerEmail, table.updatedAt)],
);

export const patientSessions = pgTable(
  "patient_sessions",
  {
    id: text("id").primaryKey(),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    ownerEmail: text("owner_email").notNull(),
    number: integer("number").notNull(),
    minutes: integer("minutes").notNull().default(0),
    status: text("status", { enum: ["open", "ended"] })
      .notNull()
      .default("open"),
    /** Where an open session is: talking, or closing (time is up). */
    phase: text("phase", { enum: ["talk", "closing"] })
      .notNull()
      .default("talk"),
    /** Goes up with everything that happens in the session, so something worked out from an older version is never saved over a newer one. */
    version: integer("version").notNull().default(0),
    endedBy: text("ended_by", { enum: ["therapist", "clock", "patient"] }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    /** How many weeks until they are seen again, as was agreed. Null means one. */
    weeksUntilNext: integer("weeks_until_next"),
    /** Whether they come to the next session, known when this one ends. Never sent out: the therapist finds out when it's time. Null means they do. */
    comesBack: boolean("comes_back"),
    /** When the therapist found out that they didn't come. There are no sessions after that. */
    stoppedAt: timestamp("stopped_at", { withTimezone: true }),
    /** What happened to them since the session before. Only they know, until they say it or their full profile is opened. */
    week: text("week"),
  },
  (table) => [
    uniqueIndex("patient_sessions_number_idx").on(table.patientId, table.number),
    index("patient_sessions_owner_idx").on(table.ownerEmail, table.status),
  ],
);

/** How a reply went for the patient: kept for the feedback, never shown during a session. */
export interface TurnMeta {
  trust: number;
  distress: number;
  /** How the therapist's words landed, written to be shown after the session. Absent on older turns. */
  felt?: string;
  disclosed: string | null;
  /** Suicidal ideation level after this reply. Absent on turns recorded before it was kept. */
  ideation?: string;
  /** Whether this reply let the therapist know of thoughts of suicide. Absent on turns recorded before it was kept. */
  told?: boolean;
  /** Once suicide has been spoken of: whether they've said yes to something definite for tonight. */
  agreed?: boolean | null;
  /** On a change to the patient: who they were before and after, so deleting the session can undo it. */
  change?: { before: PatientProfile; after: PatientProfile };
}

export const turns = pgTable(
  "turns",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => patientSessions.id, { onDelete: "cascade" }),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    ownerEmail: text("owner_email").notNull(),
    idx: integer("idx").notNull(),
    speaker: text("speaker", { enum: ["therapist", "patient", "note"] }).notNull(),
    /** What this line is, when that matters later. Null on everything ordinary. */
    kind: text("kind").$type<LineKind>(),
    text: text("text").notNull(),
    nonverbal: text("nonverbal"),
    meta: jsonb("meta").$type<TurnMeta>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("turns_session_idx").on(table.sessionId, table.idx),
    index("turns_patient_idx").on(table.patientId),
  ],
);

/** Every change to who a patient is, in a session or between them, so that what it did can be shown. */
export const patientChanges = pgTable(
  "patient_changes",
  {
    id: text("id").primaryKey(),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    ownerEmail: text("owner_email").notNull(),
    /** The line it left in the room. When that is taken back, so is this. */
    turnId: text("turn_id").references(() => turns.id, { onDelete: "cascade" }),
    /** What the therapist asked for; null when they wrote in the profile themselves. */
    asked: text("asked"),
    before: jsonb("before").$type<PatientProfile>().notNull(),
    after: jsonb("after").$type<PatientProfile>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("patient_changes_patient_idx").on(table.patientId, table.createdAt),
    index("patient_changes_turn_idx").on(table.turnId),
  ],
);

/** One reply seen through the approaches asked for, when the therapist asked for it. Kept until the reply is taken back. */
export const replyEvaluations = pgTable(
  "reply_evaluations",
  {
    sessionId: text("session_id")
      .notNull()
      .references(() => patientSessions.id, { onDelete: "cascade" }),
    turnIdx: integer("turn_idx").notNull(),
    ownerEmail: text("owner_email").notNull(),
    evaluation: jsonb("evaluation").$type<Evaluation>().notNull(),
    /** What the therapist thought of it themselves, before seeing this. */
    ownView: text("own_view", { enum: ["helpful", "mixed", "missed"] }),
    /** What they wanted to do with it, in their own words, asked before they saw the evaluation. */
    aim: text("aim"),
    /** The same reply said again in their own words, each evaluated the same way. The session itself doesn't change. */
    attempts: jsonb("attempts").$type<ReplyAttempt[]>().notNull().default([]),
    /** The approaches whose rating of it they said they disagree with. */
    disagreed: jsonb("disagreed").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.sessionId, table.turnIdx] })],
);

export interface ReplyAttempt {
  text: string;
  evaluation: Evaluation;
}

/** What is kept about one reply: a row of its own for one in a session, part of the scene for one in practice. */
export interface KeptFeedback {
  evaluation: Evaluation;
  /** What they wanted to do with it, asked before they'd seen anything. */
  aim: string | null;
  /** The same reply said again, each evaluated the same way. */
  attempts: ReplyAttempt[];
  /** The approaches whose rating they disagree with. */
  disagreed: string[];
}

/** A short scene for practising one skill: a few lines with someone new, and a reply to find. */
export const practiceScenes = pgTable(
  "practice_scenes",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    skill: text("skill").$type<SkillId | "own">().notNull(),
    /** Their own skill, in their words, when skill is "own". */
    own: jsonb("own").$type<OwnSkill>(),
    /** They asked for any skill, so it stays unnamed until they've answered. */
    blind: boolean("blind").notNull().default(false),
    /** Who they asked to practise with; null for anyone. */
    withWho: jsonb("with_who").$type<PracticeWith>(),
    scene: jsonb("scene").$type<Scene>().notNull(),
    attempts: jsonb("attempts").$type<PracticeAttempt[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Their last try at it, or question to the Coach about it. */
    usedAt: timestamp("used_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("practice_scenes_owner_idx").on(table.ownerEmail, table.createdAt)],
);

/** The client in their own words, or one of their patients. */
export interface PracticeWith {
  who: string | null;
  patientId: string | null;
}

export interface PracticeAttempt extends Said {
  text: string;
  ownView: "helpful" | "mixed" | "missed" | null;
  result: Judged;
  /** The evaluation they asked for, as in a session. */
  feedback?: KeptFeedback;
}

/** What the therapist asked the Coach, so the answers are still there next time: about a session, about a practice scene, or in one of the chats at home. */
export const coachNotes = pgTable(
  "coach_notes",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").references(() => patientSessions.id, { onDelete: "cascade" }),
    sceneId: text("scene_id").references(() => practiceScenes.id, { onDelete: "cascade" }),
    /** Which chat at home. Null on questions about a session or a scene. */
    chatId: text("chat_id"),
    ownerEmail: text("owner_email").notNull(),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    sources: jsonb("sources")
      .$type<{ title: string; heading: string; url: string | null }[]>()
      .notNull(),
    /** What they could say, when that was the question; the answer has it in words. */
    suggested: jsonb("suggested").$type<{
      to: string;
      turnIdx?: number | undefined;
      suggestions: Suggestion[];
    }>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("coach_notes_session_idx").on(table.sessionId, table.createdAt),
    index("coach_notes_scene_idx").on(table.sceneId),
    index("coach_notes_chat_idx").on(table.ownerEmail, table.chatId),
    index("coach_notes_owner_idx").on(table.ownerEmail, table.createdAt),
  ],
);

/** Feedback on an ended session, written once and kept. */
export const sessionReviews = pgTable(
  "session_reviews",
  {
    sessionId: text("session_id")
      .primaryKey()
      .references(() => patientSessions.id, { onDelete: "cascade" }),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    ownerEmail: text("owner_email").notNull(),
    review: jsonb("review").$type<StoredReview>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("session_reviews_patient_idx").on(table.patientId),
    index("session_reviews_owner_idx").on(table.ownerEmail, table.createdAt),
  ],
);

export interface StoredReview {
  /** Reviews written before the safety work have no `urgent` and no skill id; `raise` came later still. */
  summary: Omit<ReviewSummary, "urgent" | "raise" | "lost" | "skill" | "overall"> & {
    urgent?: ReviewSummary["urgent"];
    raise?: ReviewSummary["raise"];
    /** From 29 December 2026: what most likely cost them this client. */
    lost?: ReviewSummary["lost"];
    /** From 24 December 2026; before that, only how the session ended. */
    overall?: string;
    ending?: string;
    skill: Omit<ReviewSummary["skill"], "id"> & { id?: SkillId };
  };
  trust: { start: number; end: number };
  cameOut: string[];
  stillHolding: boolean;
  /** The knowledge-base passages the review cites, copied in so the review stays readable if the knowledge base is rebuilt. Absent on reviews written before it existed. */
  refs?: Record<string, StoredRef>;
}

export interface StoredRef {
  /** The knowledge-base document; absent on refs stored before it was kept. */
  documentId?: string;
  kind: "rubric" | "scale" | "guidance" | "examples";
  title: string;
  headingPath: string;
  citation: string;
  url: string | null;
  /** Kept for real-session examples, which are shown; other passages are only named. */
  text: string | null;
  label: string | null;
}

/**
 * The knowledge base: rubrics, rating scales, guidance and example exchanges.
 * Shared reference material, not anyone's data, so it has no owner. The
 * full-text column (tsv) is generated by Postgres and left out here.
 */
export const kbDocuments = pgTable("kb_documents", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  kind: text("kind", { enum: ["rubric", "scale", "guidance", "examples"] }).notNull(),
  approach: text("approach"),
  citation: text("citation").notNull(),
  url: text("url"),
  licence: text("licence").notNull(),
  /** Hash of the source file and the chunker version; unchanged means skip on re-ingest. */
  hash: text("hash").notNull(),
  chunks: integer("chunks").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const kbChunks = pgTable(
  "kb_chunks",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => kbDocuments.id, { onDelete: "cascade" }),
    ord: integer("ord").notNull(),
    headingPath: text("heading_path").notNull(),
    text: text("text").notNull(),
    meta: jsonb("meta").$type<Record<string, unknown>>().notNull(),
    embedding: vector("embedding", { dimensions: 384 }).notNull(),
  },
  (table) => [index("kb_chunks_document_idx").on(table.documentId, table.ord)],
);

/** One AI call: what it was for, what it cost and how it went. Never what was said. */
export const modelCalls = pgTable(
  "model_calls",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    job: text("job").notNull(),
    engine: text("engine").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    cacheReadTokens: integer("cache_read_tokens").notNull(),
    cacheWriteTokens: integer("cache_write_tokens").notNull(),
    /** Millionths of a dollar. */
    costMicros: bigint("cost_micros", { mode: "number" }).notNull(),
    /** Paid with their own key, so it isn't the site's money. */
    ownKey: boolean("own_key").notNull(),
    /** "ok", or the code of the error it ended in. */
    outcome: text("outcome").notNull(),
    ms: integer("ms").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("model_calls_owner_idx").on(table.ownerEmail, table.createdAt),
    index("model_calls_created_idx").on(table.createdAt),
  ],
);

/** The daily limits set on the admin page: one row. Null means no limit; no row, the usual ones. */
export const siteLimits = pgTable("site_limits", {
  id: text("id").primaryKey(),
  personMicros: bigint("person_micros", { mode: "number" }),
  siteMicros: bigint("site_micros", { mode: "number" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** What the admin page keeps about one person. Most people have no row. */
export const people = pgTable("people", {
  ownerEmail: text("owner_email").primaryKey(),
  /** Their own daily limit. Null: the same as everyone. */
  dailyMicros: bigint("daily_micros", { mode: "number" }),
  paused: boolean("paused").notNull().default(false),
  /** The site whose link brought them here, or a utm_source. */
  cameFrom: text("came_from"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Tries at logging in, signing up and the like, counted for a while. The key is a hash of who and what, never the thing itself. */
export const tries = pgTable(
  "tries",
  {
    key: text("key").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    times: integer("times").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.key, table.startsAt] }),
    index("tries_starts_idx").on(table.startsAt),
  ],
);

/**
 * What stays of someone who deleted their account: a one-way name for their
 * email, when they left, and whether they were paused. Their spending stays under the same name
 * in model_calls. So leaving and signing up again undoes neither.
 */
export const gone = pgTable("gone", {
  key: text("key").primaryKey(),
  paused: boolean("paused").notNull().default(false),
  leftAt: timestamp("left_at", { withTimezone: true }).notNull().defaultNow(),
});

/** What people wrote in the contact form, for the admin to read. */
export const contactMessages = pgTable(
  "contact_messages",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    text: text("text").notNull(),
    /** The account it was sent from, or null without one. */
    account: text("account"),
    read: boolean("read").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("contact_messages_idx").on(table.read, table.createdAt)],
);
