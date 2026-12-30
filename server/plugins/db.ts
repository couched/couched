/**
 * Couched's migrations. Append new entries; never edit one that has run.
 * Keep each change additive so older code still works during a deploy.
 */
import { runMigrations } from "@agent-native/core/db";

/** A profile from before migration 25, in the parts it has since. A patient made before 23 December 2026 has no `person`. */
function inTodaysParts(old: string): string {
  const intake = `(${old}->'intake')`;
  const hidden = `(${old}->'hidden')`;
  const said = (...parts: string[]) => `concat_ws(' ', ${parts.join(", ")})`;
  const text = (key: string) => `NULLIF(${hidden}->>'${key}', '')`;
  const person = (key: string) => `NULLIF(${hidden}->'person'->>'${key}', '')`;
  const list = (from: string, each: string) =>
    `COALESCE((SELECT jsonb_agg(${each}) FROM jsonb_array_elements(${from}) AS item), '[]'::jsonb)`;
  return `jsonb_build_object(
    'intake', ${intake},
    'hidden', jsonb_build_object(
      'demographics', concat(${intake}->>'age', ' years old, ', ${intake}->>'pronouns'),
      'work', ${intake}->>'occupation',
      'relationships', ${said(text("livingSituation"))},
      'circumstances', ${said(text("history"))},
      'concerns', COALESCE('Came about ' || NULLIF(${intake}->>'cameAbout', '') || '.', ${text("openingWords")}, ''),
      'communication', ${said(`COALESCE(${person("communication")}, ${hidden}->'speech'->>'register')`, person("coping"))},
      'attitude', ${said(text("previousTherapy"), text("openness"))},
      'challenges', '',
      'difficulty', 'standard',
      'notes', concat_ws('; ', ${person("speechPatterns")}, (SELECT string_agg(habit, '; ') FROM jsonb_array_elements_text(${hidden}->'speech'->'habits') AS habit)),
      'personality', ${said(person("personality"))},
      'defenses', ${hidden}->'defenses',
      'attachment', ${said(person("attachment"))},
      'coreBeliefs', ${hidden}->'coreBeliefs',
      'triggers', ${list(`${hidden}->'triggers'`, "to_jsonb(concat_ws(': ', item->>'what', NULLIF(item->>'reaction', '')))")},
      'trauma', ${said(person("trauma"))},
      'risk', ${hidden}->'risk',
      'facts', ${hidden}->'facts'
    ),
    'unsaid', ${list(`${old}->'unsaid'`, "jsonb_build_object('id', item->'id', 'content', item->'content')")}
  )`;
}

export const MIGRATIONS = [
  {
    version: 1,
    name: "patients-sessions-turns",
    sql: `CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  owner_email TEXT NOT NULL,
  name TEXT NOT NULL,
  origin TEXT NOT NULL CHECK (origin IN ('described', 'random', 'ready-made')),
  profile JSONB NOT NULL,
  state JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS patients_owner_updated_idx ON patients (owner_email, updated_at);

CREATE TABLE IF NOT EXISTS patient_sessions (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  owner_email TEXT NOT NULL,
  number INTEGER NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'ended')),
  ended_by TEXT CHECK (ended_by IN ('therapist', 'clock', 'patient')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS patient_sessions_number_idx ON patient_sessions (patient_id, number);
CREATE INDEX IF NOT EXISTS patient_sessions_owner_idx ON patient_sessions (owner_email, status);
CREATE UNIQUE INDEX IF NOT EXISTS patient_sessions_one_open_idx ON patient_sessions (patient_id) WHERE status = 'open';

CREATE TABLE IF NOT EXISTS turns (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES patient_sessions(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  owner_email TEXT NOT NULL,
  idx INTEGER NOT NULL,
  speaker TEXT NOT NULL CHECK (speaker IN ('therapist', 'patient', 'note')),
  text TEXT NOT NULL,
  nonverbal TEXT,
  meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS turns_session_idx ON turns (session_id, idx);

CREATE TABLE IF NOT EXISTS patient_memories (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES patient_sessions(id) ON DELETE CASCADE,
  owner_email TEXT NOT NULL,
  memory TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS patient_memories_patient_idx ON patient_memories (patient_id, created_at)`,
  },
  {
    version: 2,
    name: "intake-is-a-referral",
    // The intake became a referral; the rest of it moved into the hidden profile.
    sql: `UPDATE patients SET profile = jsonb_set(
  jsonb_set(
    profile,
    '{hidden}',
    (profile->'hidden') || jsonb_build_object(
      'livingSituation', profile->'intake'->'livingSituation',
      'previousTherapy', profile->'intake'->'previousTherapy',
      'openness', profile->'intake'->'openness',
      'openingWords', profile->'intake'->'inTheirWords'
    )
  ),
  '{intake}',
  ((profile->'intake') - 'livingSituation' - 'previousTherapy' - 'openness' - 'inTheirWords' - 'referral')
    || jsonb_build_object('referredBy', profile->'intake'->'referral', 'referralNote', profile->'intake'->'referral')
)
WHERE profile->'intake'->'inTheirWords' IS NOT NULL`,
  },
  {
    version: 3,
    name: "session-reviews",
    sql: `CREATE TABLE IF NOT EXISTS session_reviews (
  session_id TEXT PRIMARY KEY REFERENCES patient_sessions(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  owner_email TEXT NOT NULL,
  review JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS session_reviews_owner_idx ON session_reviews (owner_email, created_at)`,
  },
  {
    version: 4,
    name: "knowledge-base",
    // Full-text and vectors in one table, searched together (server/rag/search.ts).
    sql: `CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS kb_documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('rubric', 'scale', 'guidance', 'examples')),
  approach TEXT,
  citation TEXT NOT NULL,
  url TEXT,
  licence TEXT NOT NULL,
  hash TEXT NOT NULL,
  chunks INTEGER NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS kb_chunks (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES kb_documents(id) ON DELETE CASCADE,
  ord INTEGER NOT NULL,
  heading_path TEXT NOT NULL,
  text TEXT NOT NULL,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  embedding vector(384) NOT NULL,
  tsv tsvector GENERATED ALWAYS AS (to_tsvector('english', heading_path || ' ' || text)) STORED
);
CREATE INDEX IF NOT EXISTS kb_chunks_document_idx ON kb_chunks (document_id, ord);
CREATE INDEX IF NOT EXISTS kb_chunks_tsv_idx ON kb_chunks USING gin (tsv);
CREATE INDEX IF NOT EXISTS kb_chunks_embedding_idx ON kb_chunks USING hnsw (embedding vector_cosine_ops)`,
  },
  {
    version: 5,
    name: "session-phase",
    // talk → closing (time is up; the next message is the goodbye) → door (one answer to what they said on the way out).
    sql: `ALTER TABLE patient_sessions ADD COLUMN IF NOT EXISTS phase TEXT NOT NULL DEFAULT 'talk'`,
  },
  {
    version: 6,
    name: "reply-evaluations",
    sql: `CREATE TABLE IF NOT EXISTS reply_evaluations (
  session_id TEXT NOT NULL REFERENCES patient_sessions(id) ON DELETE CASCADE,
  turn_idx INTEGER NOT NULL,
  owner_email TEXT NOT NULL,
  evaluation JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, turn_idx)
)`,
  },
  {
    version: 7,
    name: "intake-is-an-email",
    // The referral became the short email the client sent; for patients made before, what they'd say first is the closest thing.
    sql: `UPDATE patients SET profile = jsonb_set(
  profile,
  '{intake}',
  ((profile->'intake') - 'referredBy' - 'referralNote')
    || jsonb_build_object('email', COALESCE(profile->'hidden'->'openingWords', profile->'intake'->'referralNote'))
)
WHERE profile->'intake'->'email' IS NULL`,
  },
  {
    version: 8,
    name: "plain-arrivals",
    // Arrivals used to carry a habit ("Checks phone frequently."). They just come in.
    sql: `UPDATE turns SET text = regexp_replace(text, '^(A week later[.] )?([^ ]+) comes in[.].*$', '\\1\\2 comes in and sits down.')
WHERE speaker = 'note' AND idx = 0`,
  },
  {
    version: 9,
    name: "coach-notes",
    sql: `CREATE TABLE IF NOT EXISTS coach_notes (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES patient_sessions(id) ON DELETE CASCADE,
  owner_email TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS coach_notes_session_idx ON coach_notes (session_id, created_at)`,
  },
  {
    version: 10,
    name: "practice",
    sql: `ALTER TABLE patient_memories ADD COLUMN IF NOT EXISTS week TEXT;
ALTER TABLE reply_evaluations ADD COLUMN IF NOT EXISTS own_view TEXT;
ALTER TABLE reply_evaluations ADD COLUMN IF NOT EXISTS attempts JSONB NOT NULL DEFAULT '[]'::jsonb;
CREATE TABLE IF NOT EXISTS practice_scenes (
  id TEXT PRIMARY KEY,
  owner_email TEXT NOT NULL,
  skill TEXT NOT NULL,
  blind BOOLEAN NOT NULL DEFAULT FALSE,
  scene JSONB NOT NULL,
  attempts JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS practice_scenes_owner_idx ON practice_scenes (owner_email, created_at)`,
  },
  {
    version: 11,
    name: "own-skills-and-plain-starts",
    // "Hamza comes in and sits down." read as if his email had just walked in.
    sql: `ALTER TABLE practice_scenes ADD COLUMN IF NOT EXISTS own JSONB;
UPDATE turns SET text = CASE WHEN s.number = 1 THEN 'First session. You start.' ELSE 'Session ' || s.number || ', a week later. You start.' END
FROM patient_sessions s
WHERE turns.session_id = s.id AND turns.speaker = 'note' AND turns.idx = 0 AND turns.text LIKE '%comes in and sits down.'`,
  },
  {
    version: 12,
    name: "coach-chat-kept",
    sql: `ALTER TABLE coach_notes ALTER COLUMN session_id DROP NOT NULL;
ALTER TABLE coach_notes ADD COLUMN IF NOT EXISTS scene_id TEXT REFERENCES practice_scenes(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS coach_notes_owner_idx ON coach_notes (owner_email, created_at)`,
  },
  {
    version: 13,
    name: "next-session-agreed",
    sql: `ALTER TABLE patient_memories ADD COLUMN IF NOT EXISTS weeks INTEGER`,
  },
  {
    version: 14,
    name: "chats-at-home",
    // It used to be one long chat; what was asked on one day becomes one.
    sql: `ALTER TABLE coach_notes ADD COLUMN IF NOT EXISTS chat_id TEXT;
UPDATE coach_notes SET chat_id = md5(owner_email || (created_at AT TIME ZONE 'UTC')::date::text)
WHERE session_id IS NULL AND scene_id IS NULL AND chat_id IS NULL`,
  },
  {
    version: 15,
    name: "came-about",
    sql: `UPDATE patients SET profile = jsonb_set(profile, '{intake,cameAbout}', '""') WHERE profile->'intake'->'cameAbout' IS NULL`,
  },
  {
    version: 16,
    name: "practice-last-used",
    // Tries weren't dated before, so what is known is when it was made and when the Coach was asked about it.
    sql: `ALTER TABLE practice_scenes ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ;
UPDATE practice_scenes SET used_at = GREATEST(created_at, (SELECT max(n.created_at) FROM coach_notes n WHERE n.scene_id = practice_scenes.id)) WHERE used_at IS NULL;
ALTER TABLE practice_scenes ALTER COLUMN used_at SET DEFAULT now();
ALTER TABLE practice_scenes ALTER COLUMN used_at SET NOT NULL`,
  },
  {
    version: 17,
    name: "spending-and-admin",
    sql: `CREATE TABLE IF NOT EXISTS model_calls (
  id TEXT PRIMARY KEY,
  owner_email TEXT NOT NULL,
  job TEXT NOT NULL,
  engine TEXT NOT NULL,
  model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  cache_read_tokens INTEGER NOT NULL,
  cache_write_tokens INTEGER NOT NULL,
  cost_micros BIGINT NOT NULL,
  own_key BOOLEAN NOT NULL,
  outcome TEXT NOT NULL,
  ms INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS model_calls_owner_idx ON model_calls (owner_email, created_at);
CREATE INDEX IF NOT EXISTS model_calls_created_idx ON model_calls (created_at);
CREATE TABLE IF NOT EXISTS site_limits (
  id TEXT PRIMARY KEY,
  person_micros BIGINT,
  site_micros BIGINT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS people (
  owner_email TEXT PRIMARY KEY,
  daily_micros BIGINT,
  paused BOOLEAN NOT NULL DEFAULT FALSE,
  came_from TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE reply_evaluations ADD COLUMN IF NOT EXISTS disagreed JSONB NOT NULL DEFAULT '[]'::jsonb`,
  },
  {
    version: 18,
    name: "contact-messages",
    sql: `CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  text TEXT NOT NULL,
  account TEXT,
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS contact_messages_idx ON contact_messages (read, created_at)`,
  },
  {
    version: 19,
    name: "line-kinds-versions-and-indexes",
    // What a line is used to be read from its wording. The wordings here are the ones that were ever used.
    sql: `ALTER TABLE patient_sessions ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE turns ADD COLUMN IF NOT EXISTS kind TEXT;
UPDATE turns SET kind = CASE
  WHEN speaker = 'patient' AND meta->>'why' = 'At the door' THEN 'at-the-door'
  WHEN speaker <> 'note' THEN NULL
  WHEN text LIKE '% hasn’t come.' THEN 'missed'
  WHEN text LIKE '% comes in the week after. You start.' THEN 'came-after-all'
  WHEN text LIKE 'About fifteen minutes left.%' THEN 'fifteen-left'
  WHEN text LIKE 'About five minutes left.%' THEN 'five-left'
  WHEN text LIKE 'That''s time, but %' THEN 'running-over'
  WHEN text LIKE 'That''s time. %' THEN 'time-up'
  WHEN text LIKE '% comes back and sits down.' THEN 'back-inside'
  WHEN text LIKE 'You changed %: “%”.' THEN 'changed'
END
WHERE kind IS NULL;
CREATE INDEX IF NOT EXISTS turns_patient_idx ON turns (patient_id);
CREATE INDEX IF NOT EXISTS patient_memories_session_idx ON patient_memories (session_id);
CREATE INDEX IF NOT EXISTS coach_notes_scene_idx ON coach_notes (scene_id);
CREATE INDEX IF NOT EXISTS coach_notes_chat_idx ON coach_notes (owner_email, chat_id);
CREATE INDEX IF NOT EXISTS session_reviews_patient_idx ON session_reviews (patient_id);
CREATE INDEX IF NOT EXISTS session_reviews_owner_idx ON session_reviews (owner_email, created_at)`,
  },
  {
    version: 20,
    name: "tries",
    sql: `CREATE TABLE IF NOT EXISTS tries (
  key TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  times INTEGER NOT NULL,
  PRIMARY KEY (key, starts_at)
);
CREATE INDEX IF NOT EXISTS tries_starts_idx ON tries (starts_at)`,
  },
  {
    version: 21,
    name: "gone",
    sql: `CREATE TABLE IF NOT EXISTS gone (
  key TEXT PRIMARY KEY,
  paused BOOLEAN NOT NULL DEFAULT false,
  left_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`,
  },
  {
    version: 22,
    name: "aim",
    sql: `ALTER TABLE reply_evaluations ADD COLUMN IF NOT EXISTS aim TEXT`,
  },
  {
    version: 23,
    name: "suggested",
    sql: `ALTER TABLE coach_notes ADD COLUMN IF NOT EXISTS suggested JSONB`,
  },
  {
    version: 24,
    name: "when-they-were-here",
    // The admin page asks when each person last said something.
    sql: `CREATE INDEX IF NOT EXISTS turns_said_idx ON turns (owner_email, created_at) WHERE speaker = 'therapist'`,
  },
  {
    version: 25,
    name: "todays-parts",
    // Who a patient is has the parts the first version had. Older patients get theirs from what was written about them.
    // Nobody waits at the door any more, or stays away; and nothing reads patient_memories.
    sql: `ALTER TABLE patient_sessions ADD COLUMN IF NOT EXISTS weeks_until_next INTEGER;
UPDATE patient_sessions s SET weeks_until_next = m.weeks FROM patient_memories m WHERE m.session_id = s.id AND m.weeks IS NOT NULL;
UPDATE patient_sessions SET phase = 'talk' WHERE phase IN ('door', 'absent');
UPDATE patients SET profile = ${inTodaysParts("profile")} WHERE profile->'hidden'->'demographics' IS NULL;
UPDATE turns SET meta = jsonb_set(jsonb_set(meta, '{change,before}', ${inTodaysParts("meta->'change'->'before'")}), '{change,after}', ${inTodaysParts("meta->'change'->'after'")})
  WHERE meta->'change' IS NOT NULL AND meta->'change'->'before'->'hidden'->'demographics' IS NULL`,
  },
  {
    version: 26,
    name: "patient-changes",
    // Changes made in a session were kept with the line they left there; those are copied.
    sql: `CREATE TABLE IF NOT EXISTS patient_changes (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  owner_email TEXT NOT NULL,
  turn_id TEXT REFERENCES turns(id) ON DELETE CASCADE,
  asked TEXT,
  before JSONB NOT NULL,
  after JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS patient_changes_patient_idx ON patient_changes (patient_id, created_at);
CREATE INDEX IF NOT EXISTS patient_changes_turn_idx ON patient_changes (turn_id);
INSERT INTO patient_changes (id, patient_id, owner_email, turn_id, asked, before, after, created_at)
  SELECT id, patient_id, owner_email, id, substring(text FROM '“(.*)”'), meta->'change'->'before', meta->'change'->'after', created_at
  FROM turns WHERE meta->'change' IS NOT NULL
  ON CONFLICT (id) DO NOTHING`,
  },
  {
    version: 27,
    name: "patients-who-stop",
    sql: `ALTER TABLE patient_sessions ADD COLUMN IF NOT EXISTS comes_back BOOLEAN;
ALTER TABLE patient_sessions ADD COLUMN IF NOT EXISTS stopped_at TIMESTAMPTZ`,
  },
  {
    version: 28,
    name: "weeks-between",
    sql: `ALTER TABLE patient_sessions ADD COLUMN IF NOT EXISTS week TEXT`,
  },
  {
    version: 29,
    name: "practise-with",
    sql: `ALTER TABLE practice_scenes ADD COLUMN IF NOT EXISTS with_who JSONB`,
  },
];

export default runMigrations(MIGRATIONS, { table: "couched_migrations" });
