/**
 * Waits until the database answers. `docker compose up` already does this, but
 * after a computer restart Docker starts the containers in any order, and an app
 * that starts first fails its setup.
 */
import postgres from "postgres";

const TRIES = 120;

for (let tries = 1; ; tries += 1) {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 3 });
  try {
    await sql`select 1`;
    break;
  } catch (error) {
    if (tries === TRIES) throw error;
    if (tries === 1) console.log("Waiting for the database…");
    await new Promise((resolve) => setTimeout(resolve, 1000));
  } finally {
    await sql.end({ timeout: 1 });
  }
}
