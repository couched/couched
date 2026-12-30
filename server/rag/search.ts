/**
 * Hybrid search: Postgres full-text and pgvector over the same chunks, merged
 * by reciprocal rank fusion. Full-text finds exact terms ("CTRS", "safety
 * plan"); vectors find the same idea in other words. Each result carries
 * what a citation needs: the source, its heading path and a link.
 */
import { sql, type SQL } from "drizzle-orm";

import { getDb } from "../db/index.js";
import { rowsOf } from "../db/rows.js";
import type { ApproachId } from "../domain/approaches.js";
import { embedQuery, toVector } from "./embed.js";
import type { SourceKind } from "./sources.js";

export interface Passage {
  id: string;
  documentId: string;
  title: string;
  kind: SourceKind;
  approach: string | null;
  citation: string;
  url: string | null;
  headingPath: string;
  text: string;
  meta: Record<string, unknown>;
  score: number;
}

export interface SearchOptions {
  k?: number;
  kinds?: SourceKind[];
  approach?: ApproachId;
  documentIds?: string[];
  /** At most this many from one document, so a long manual doesn't fill the answer. */
  perDocument?: number;
  /** Search only one way, for comparing in evals. */
  mode?: "hybrid" | "text" | "vector";
}

/** The constant in 1 / (k + rank); 60 is the value from the original RRF paper. */
const RRF_K = 60;
const CANDIDATES = 40;

export async function searchKnowledge(
  query: string,
  options: SearchOptions = {},
): Promise<Passage[]> {
  if (process.env.COUCHED_KNOWLEDGE === "off") return []; // guard:allow-env-credential — a switch
  const k = options.k ?? 5;
  const mode = options.mode ?? "hybrid";
  const where = filters(options);

  const [byText, byVector] = await Promise.all([
    mode === "vector" ? Promise.resolve([]) : textRanking(query, where),
    mode === "text" ? Promise.resolve([]) : vectorRanking(query, where),
  ]);
  const ids = spread(fuse([byText, byVector]), options.perDocument).slice(0, k);
  if (!ids.length) return [];

  const rows = rowsOf<PassageRow>(
    await getDb().execute(sql`
      SELECT c.id, c.document_id, c.heading_path, c.text, c.meta,
             d.title, d.kind, d.approach, d.citation, d.url
      FROM kb_chunks c JOIN kb_documents d ON d.id = c.document_id
      WHERE c.id IN (${sql.join(
        ids.map((entry) => sql`${entry.id}`),
        sql`, `,
      )})`),
  );
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap(({ id, score }) => {
    const row = byId.get(id);
    return row ? [toPassage(row, score)] : [];
  });
}

/** Reciprocal rank fusion: ids ranked high in either list rise to the top. */
export function fuse(rankings: string[][]): { id: string; score: number }[] {
  const scores = new Map<string, number>();
  for (const ranking of rankings) {
    ranking.forEach((id, index) => scores.set(id, (scores.get(id) ?? 0) + 1 / (RRF_K + index + 1)));
  }
  return [...scores.entries()]
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score);
}

/** The best first, with no more than `most` from any one document. A passage's id is its document's, then # and its place in it. */
export function spread<T extends { id: string }>(ranked: T[], most = Infinity): T[] {
  const taken = new Map<string, number>();
  return ranked.filter(({ id }) => {
    const document = id.slice(0, id.lastIndexOf("#"));
    const count = (taken.get(document) ?? 0) + 1;
    taken.set(document, count);
    return count <= most;
  });
}

/** On nearly every page here, so finding them says nothing: "respond to a flashback in the session" is about flashbacks. */
const EVERYWHERE = new Set(
  "ask asked client clients patient patients reply respond said say session sessions tell therapist therapy".split(
    " ",
  ),
);

/** Words for an OR full-text query; anything that isn't a plain word is dropped, so input can't break the query. */
export function textQuery(query: string): string | null {
  // A dash only counts inside a word: "I just- I don't" breaks off, and would break the query too.
  const words = query.toLowerCase().match(/[a-z][a-z0-9]*(?:-[a-z0-9]+)*/g) ?? [];
  const found = [...new Set(words)].filter((word) => word.length > 2);
  const telling = found.filter((word) => !EVERYWHERE.has(word));
  const terms = (telling.length ? telling : found).slice(0, 40);
  return terms.length ? terms.map((term) => term.replace(/-/g, " <-> ")).join(" | ") : null;
}

async function textRanking(query: string, where: SQL): Promise<string[]> {
  const terms = textQuery(query);
  if (!terms) return [];
  const rows = rowsOf<{ id: string }>(
    await getDb().execute(sql`
      SELECT c.id FROM kb_chunks c JOIN kb_documents d ON d.id = c.document_id
      WHERE c.tsv @@ to_tsquery('english', ${terms}) AND ${where}
      ORDER BY ts_rank_cd(c.tsv, to_tsquery('english', ${terms}), 32) DESC
      LIMIT ${CANDIDATES}`),
  );
  return rows.map((row) => row.id);
}

async function vectorRanking(query: string, where: SQL): Promise<string[]> {
  const vector = toVector(await embedQuery(query));
  const rows = rowsOf<{ id: string }>(
    await getDb().execute(sql`
      SELECT c.id FROM kb_chunks c JOIN kb_documents d ON d.id = c.document_id
      WHERE ${where}
      ORDER BY c.embedding <=> ${vector}::vector
      LIMIT ${CANDIDATES}`),
  );
  return rows.map((row) => row.id);
}

function filters(options: SearchOptions): SQL {
  const parts: SQL[] = [sql`TRUE`];
  if (options.kinds?.length)
    parts.push(
      sql`d.kind IN (${sql.join(
        options.kinds.map((kind) => sql`${kind}`),
        sql`, `,
      )})`,
    );
  if (options.approach) parts.push(sql`d.approach = ${options.approach}`);
  if (options.documentIds?.length)
    parts.push(
      sql`d.id IN (${sql.join(
        options.documentIds.map((id) => sql`${id}`),
        sql`, `,
      )})`,
    );
  return sql.join(parts, sql` AND `);
}

interface PassageRow {
  id: string;
  document_id: string;
  heading_path: string;
  text: string;
  meta: Record<string, unknown> | null;
  title: string;
  kind: SourceKind;
  approach: string | null;
  citation: string;
  url: string | null;
}

function toPassage(row: PassageRow, score: number): Passage {
  return {
    id: row.id,
    documentId: row.document_id,
    title: row.title,
    kind: row.kind,
    approach: row.approach,
    citation: row.citation,
    url: row.url,
    headingPath: row.heading_path,
    text: row.text,
    meta: row.meta ?? {},
    score,
  };
}

/** Every passage of some documents, in order: for when a whole rubric belongs in a prompt. */
export async function documentPassages(documentIds: string[]): Promise<Passage[]> {
  if (!documentIds.length) return [];
  const rows = rowsOf<PassageRow>(
    await getDb().execute(sql`
      SELECT c.id, c.document_id, c.heading_path, c.text, c.meta,
             d.title, d.kind, d.approach, d.citation, d.url
      FROM kb_chunks c JOIN kb_documents d ON d.id = c.document_id
      WHERE d.id IN (${sql.join(
        documentIds.map((id) => sql`${id}`),
        sql`, `,
      )})
      ORDER BY d.id, c.ord`),
  );
  return rows.map((row) => toPassage(row, 0));
}
