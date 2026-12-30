/**
 * A real Postgres for the tests that need one. Before the run, every migration
 * is applied to an empty database; then each test file gets a copy of its own,
 * so files can run side by side and none of them sees yours.
 */
import postgres from "postgres";

const TEMPLATE = "couched_test_template";
const PREFIX = "couched_test_";

/** The server the app uses, or another one in TEST_DATABASE_URL. Your own database on it is never opened. */
const server = () => process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? ""; // guard:allow-env-credential — tests only

export function urlOf(database: string): string {
  const url = new URL(server());
  url.pathname = `/${database}`;
  return url.toString();
}

export async function asAdmin<T>(work: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(urlOf("postgres"), { max: 1, onnotice: () => undefined });
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

export const drop = (name: string) =>
  asAdmin((sql) => sql.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`));

export async function copyOfTemplate(): Promise<string> {
  const name = `${PREFIX}${process.pid}_${Math.random().toString(36).slice(2, 10)}`;
  await asAdmin((sql) => sql.unsafe(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE}`));
  return name;
}

export async function makeTemplate(): Promise<void> {
  await asAdmin(async (sql) => {
    // Left behind by a run that was stopped halfway.
    const left = await sql<
      { datname: string }[]
    >`SELECT datname FROM pg_database WHERE starts_with(datname, ${PREFIX})`;
    for (const { datname } of left)
      await sql.unsafe(`DROP DATABASE IF EXISTS ${datname} WITH (FORCE)`);
    await sql.unsafe(`CREATE DATABASE ${TEMPLATE}`);
  });
}

export const templateUrl = () => urlOf(TEMPLATE);
export const dropTemplate = () => drop(TEMPLATE);
