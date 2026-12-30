import { expect, it } from "vitest";

import { type Address, addressOf, pathTo, skillIn } from "./address";

const PLACES: [string, Address][] = [
  ["/", { at: "home" }],
  ["/chat/a1", { at: "chat", id: "a1" }],
  ["/session/b2", { at: "session", id: "b2" }],
  ["/practice", { at: "practice", id: null }],
  ["/practice/c3", { at: "practice", id: "c3" }],
];

it.each(PLACES)("%s, there and back", (path, address) => {
  expect(addressOf(path)).toEqual(address);
  expect(pathTo(address)).toBe(path);
});

it("treats anything else as home", () => {
  for (const path of ["/chat", "/session", "/elsewhere", "/session/a/b"])
    expect(addressOf(path)).toEqual({ at: "home" });
  expect(addressOf("/practice/")).toEqual({ at: "practice", id: null });
});

it("takes a skill from the address only when there is one", () => {
  expect(skillIn("?skill=suicide")).toBe("suicide");
  expect(skillIn("?skill=nonsense")).toBeNull();
  expect(skillIn("")).toBeNull();
});
