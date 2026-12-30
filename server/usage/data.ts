/**
 * The database as it is, for whoever runs the site: every table, read only.
 * What would let someone into an account (passwords, sign-in tokens, keys) is
 * never read, so it can't be shown, searched for or stolen from here.
 */
// guard:allow-unscoped — everyone's rows on purpose, for the admin only (requireAdmin in the actions)
import { getTableName, is, Table, sql, type SQL } from "drizzle-orm";

import { getDb, schema } from "../db/index.js";
import { rowsOf } from "../db/rows.js";
import { type Column, isShown, newestBy } from "../domain/data-columns.js";

export const ROWS = 25;
/** Longer than any profile. */
const CELL = 20_000;
const LONGEST_MS = 5_000;

const OURS: ReadonlySet<string> = new Set(
  Object.values(schema).flatMap((table) => (is(table, Table) ? [getTableName(table)] : [])),
);

export interface TableRow {
  name: string;
  /** Couched's own; the rest came with Agent-Native. */
  ours: boolean;
  /** Postgres's own estimate: counting every table each time would be slow. */
  rows: number;
}

export interface TablePage {
  columns: { name: string; type: string; shown: boolean }[];
  /** In the order of the columns that are shown; null where there is nothing. */
  rows: (string | null)[][];
  total: number;
}

type Run = <T>(query: SQL) => Promise<T[]>;

/** Postgres itself refuses to change anything here, and gives up on what takes too long. */
async function reading<T>(work: (run: Run) => Promise<T>): Promise<T> {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`SET TRANSACTION READ ONLY`);
    await tx.execute(sql.raw(`SET LOCAL statement_timeout = ${LONGEST_MS}`));
    return work(async <R>(query: SQL) => rowsOf<R>(await tx.execute(query)));
  });
}

export async function listTables(): Promise<TableRow[]> {
  const found = await reading((run) =>
    run<{ name: string; rows: unknown }>(sql`
      SELECT t.table_name AS name, COALESCE(s.n_live_tup, 0) AS rows
      FROM information_schema.tables t
      LEFT JOIN pg_stat_user_tables s ON s.schemaname = t.table_schema AND s.relname = t.table_name
      WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE' ORDER BY 1`),
  );
  return found.map(({ name, rows }) => ({ name, ours: OURS.has(name), rows: Number(rows) }));
}

/** One page of a table, newest first where it says when. Null when there is no such table. */
export async function readTable(
  table: string,
  { search = "", from = 0 }: { search?: string; from?: number } = {},
): Promise<TablePage | null> {
  return reading(async (run) => {
    // The name came from outside: only one that Postgres itself lists goes any further.
    const all = await run<Column>(sql`
      SELECT c.column_name AS name, c.udt_name AS type
      FROM information_schema.columns c
      JOIN information_schema.tables t USING (table_schema, table_name)
      WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND c.table_name = ${table}
      ORDER BY c.ordinal_position`);
    if (!all.length) return null;
    const columns = all.map((column) => ({ ...column, shown: isShown(column, OURS.has(table)) }));
    const shown = columns.filter((column) => column.shown);
    if (!shown.length) return { columns, rows: [], total: 0 };

    const words = (name: string) => sql`${sql.identifier(name)}::text`;
    const like = `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`;
    const where = search.trim()
      ? sql`WHERE ${sql.join(
          shown.map(({ name }) => sql`${words(name)} ILIKE ${like}`),
          sql` OR `,
        )}`
      : sql``;
    const newest = newestBy(shown);
    const rows = await run<{ cells: (string | null)[] | string }>(sql`
      SELECT json_build_array(${sql.join(
        shown.map(({ name }) => sql`left(${words(name)}, ${sql.raw(String(CELL))})`),
        sql`, `,
      )}) AS cells
      FROM ${sql.identifier(table)} ${where}
      ORDER BY ${newest ? sql`${sql.identifier(newest)} DESC NULLS LAST, ` : sql``}ctid DESC
      LIMIT ${ROWS} OFFSET ${from}`);
    const [counted] = await run<{ n: unknown }>(
      sql`SELECT count(*) AS n FROM ${sql.identifier(table)} ${where}`,
    );
    return {
      columns,
      rows: rows.map(({ cells }) =>
        typeof cells === "string" ? (JSON.parse(cells) as (string | null)[]) : cells,
      ),
      total: Number(counted?.n ?? 0),
    };
  });
}
