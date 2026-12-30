/** The tables as the code describes them (schema.ts), against the ones the migrations really make on an empty database. */
import { is, sql } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { expect, it } from "vitest";

import { getDb, schema } from "./index.js";
import { rowsOf } from "./rows.js";

const tables = Object.values(schema).flatMap((value) =>
  is(value, PgTable) ? [getTableConfig(value)] : [],
);

it.each(tables.map((table) => [table.name, table] as const))(
  "%s",
  async (name, { columns, indexes }) => {
    const made = rowsOf<{ name: string; optional: boolean; type: string }>(
      await getDb().execute(sql`
      SELECT a.attname AS name, NOT a.attnotnull AS optional, format_type(a.atttypid, a.atttypmod) AS type
      FROM pg_attribute a WHERE a.attrelid = ${name}::regclass AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated = ''`),
    );
    const TYPES: Record<string, string> = { serial: "integer" };
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
    const described = columns.map((column) => ({
      name: column.name,
      optional: !column.notNull,
      type: TYPES[column.getSQLType()] ?? column.getSQLType(),
    }));
    expect(made.sort(byName)).toEqual(described.sort(byName));

    const there = rowsOf<{ indexname: string }>(
      await getDb().execute(sql`SELECT indexname FROM pg_indexes WHERE tablename = ${name}`),
    ).map((row) => row.indexname);
    expect(there).toEqual(expect.arrayContaining(indexes.map((index) => index.config.name)));
  },
);
