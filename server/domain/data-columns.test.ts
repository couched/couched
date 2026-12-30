import { expect, it } from "vitest";

import { isShown, newestBy } from "./data-columns.js";

const text = (name: string) => ({ name, type: "text" });

it("never shows what would let someone into an account", () => {
  for (const name of [
    "password",
    "access_token",
    "token",
    "private_key",
    "encrypted_value",
    "token_hash",
    "a2a_secret",
    "code",
    "backup_codes",
    "value",
    "identifier",
    "credential_refs_json",
  ])
    expect(isShown(text(name), false), name).toBe(false);
});

it("shows the rest, and all of Couched's own but what can't be read", () => {
  expect(isShown(text("email"), false)).toBe(true);
  expect(isShown({ name: "input_tokens", type: "int4" }, false)).toBe(true);
  expect(isShown({ name: "access_token_expires_at", type: "timestamptz" }, false)).toBe(true);
  expect(isShown({ name: "profile", type: "jsonb" }, true)).toBe(true);
  expect(isShown({ name: "embedding", type: "vector" }, true)).toBe(false);
});

it("puts the newest first where a table says when", () => {
  expect(newestBy([text("id"), text("created_at"), text("updated_at")])).toBe("updated_at");
  expect(newestBy([text("id")])).toBeNull();
});
