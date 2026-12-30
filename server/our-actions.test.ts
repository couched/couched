import { readdirSync } from "node:fs";

import { expect, it } from "vitest";

import { onlyOurs, OUR_ACTIONS } from "./our-actions.js";

it("is exactly what is in actions/", () => {
  const files = readdirSync("actions").filter(
    (file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && file !== "run.ts",
  );
  expect([...OUR_ACTIONS].sort()).toEqual(files.map((file) => file.replace(/\.ts$/, "")).sort());
});

it("leaves the framework's actions out", () => {
  expect(onlyOurs({ "list-patients": 1, "list-api-keys": 2 })).toEqual({ "list-patients": 1 });
});
