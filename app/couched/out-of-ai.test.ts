import { expect, it } from "vitest";

import { backAt, backFrom } from "./OutOfAi";

const now = new Date("2026-12-21T14:00:00Z");
const said = (until: string) => `Couched is out of AI until ${until}. Nothing is lost.`;

it("tells them on their own clock when there's more", () => {
  expect(backFrom(said("4:20pm UTC"), now)).toBe(backAt("2026-12-21T16:20:00Z", now));
  expect(backFrom(said("3am UTC"), now)).toBe(backAt("2026-12-22T03:00:00Z", now));
});

it("passes on anything it can't turn into a time", () => {
  expect(backFrom(said("Dec 24, 3am Europe/Vilnius"), now)).toBe("from Dec 24, 3am Europe/Vilnius");
  expect(backFrom("Couched is out of AI for now. Nothing is lost.", now)).toBe("later");
});
