import { expect, it } from "vitest";

import { MESSAGES_A_DAY, tooMany } from "./messages.js";

it("takes a few messages a day from one person, and only so many in all", () => {
  expect(tooMany({ fromThem: 0, inAll: 0 })).toBeNull();
  expect(
    tooMany({ fromThem: MESSAGES_A_DAY.person - 1, inAll: MESSAGES_A_DAY.site - 1 }),
  ).toBeNull();
  expect(tooMany({ fromThem: MESSAGES_A_DAY.person, inAll: 5 })).toMatch(/tomorrow/);
  expect(tooMany({ fromThem: 0, inAll: MESSAGES_A_DAY.site })).toMatch(/A lot of messages/);
});
