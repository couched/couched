import { expect, it } from "vitest";

import { MIGRATIONS } from "./db.js";

it("lists the migrations in order, none missing and none twice", () => {
  expect(MIGRATIONS.map((migration) => migration.version)).toEqual(MIGRATIONS.map((_, n) => n + 1));
});
