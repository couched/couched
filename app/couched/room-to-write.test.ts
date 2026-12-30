import { describe, expect, it } from "vitest";

import { roomIn } from "./room-to-write";

describe("how much room there is", () => {
  it.each([
    ["a phone held upright", 700, false, null],
    ["a box being written in, with room enough", 700, true, null],
    ["a phone held sideways", 343, false, "low"],
    ["a keyboard open", 440, true, "low writing"],
    ["a keyboard open on a large phone", 560, true, "writing"],
    ["a keyboard open, held sideways", 190, true, "low writing least"],
  ])("%s", (_, height, writing, room) => expect(roomIn(height, writing)).toBe(room));
});
