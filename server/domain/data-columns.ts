/** Which columns the admin's view of the database may show, and what puts the newest row first. */
import { anyOf } from "./patterns.js";

/** How many rows make a page, for the server and the page's own buttons alike. */
export const ROWS = 25;

export interface Column {
  name: string;
  /** As Postgres calls it: text, int4, jsonb, timestamptz… */
  type: string;
}

/** Names a secret goes by. The framework has some two hundred tables and may add more, so a name that only might be one counts. */
const SECRET = anyOf([
  /pass/,
  /secret/,
  /token/,
  /credential/,
  /private/,
  /cipher/,
  /encrypted/,
  /hash/,
  /digest/,
  /ticket/,
  /backup/,
  /code/,
  /key/,
  /value/,
  // Where a password reset keeps its token.
  /identifier/,
  /config/,
  /headers/,
  /payload/,
  /cookie/,
  /auth/,
  /share/,
]);
/** A count or a time gives nobody a way in: input_tokens, access_token_expires_at. */
const HARMLESS = /^(int\d|float\d|numeric|bool|date|timestamp|timestamptz)$/;
/** Numbers for the search in the sources; nothing to read. */
const UNREADABLE = /^(vector|tsvector|bytea)$/;

/** `ours`: Couched's own tables, where no secret is kept. */
export const isShown = ({ name, type }: Column, ours: boolean): boolean =>
  !UNREADABLE.test(type) && (ours || HARMLESS.test(type) || !SECRET.test(name));

const TIMES = ["updated_at", "created_at", "started_at", "used_at", "at"];
export const newestBy = (columns: readonly Column[]): string | null =>
  TIMES.find((time) => columns.some(({ name }) => name === time)) ?? null;
