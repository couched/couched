import { expect, it } from "vitest";

import { evenAsterisks, seenFromOutside, withoutEmphasis } from "./gestures.js";

const REPLY = "*crosses arms* It's fine. *looks at the photo* Really.";

it("drops asterisks that don't pair up, so none show on the page", () => {
  expect(evenAsterisks("*crosses arms It's fine.")).toBe("crosses arms It's fine.");
  expect(evenAsterisks(REPLY)).toBe(REPLY);
});

it.each([
  ["she/her", "*picks at my cuff* My mum did.", "*picks at her cuff* My mum did."],
  ["he/him", "*My voice goes, and I look away* Sorry.", "*His voice goes* Sorry."],
  ["they/them", "*hugs myself* I'm fine.", "*hugs themselves* I'm fine."],
  ["xe/xem", "*pulls my coat round me* Cold.", "*pulls their coat round them* Cold."],
  ["she/her", "*I look at the floor* Yes.", "Yes."],
  ["she/her", '*mouths "my fault"* Yes.', '*mouths "my fault"* Yes.'],
  ["he/him", "*looks at you* It was me.", "*looks at you* It was me."],
])("shows what they do as the therapist sees it (%s): %s", (pronouns, reply, seen) => {
  expect(seenFromOutside(reply, pronouns)).toBe(seen);
});

it.each([
  ["I'm fine. How are *you*, though?", "I'm fine. How are you, though?"],
  ["I did *not* say that.", "I did not say that."],
  [
    "Fourteen months, so, *shrugs* take your pick.",
    "Fourteen months, so, *shrugs* take your pick.",
  ],
  ["It's... *pause* fine.", "It's... *pause* fine."],
  ["*nods* Yes.", "*nods* Yes."],
])("knows a word they lean on from something they do: %s", (reply, shown) =>
  expect(withoutEmphasis(reply)).toBe(shown),
);
