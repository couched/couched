import { describe, expect, it } from "vitest";

import { RUTH } from "./ready-made.js";
import { mentionsUnsaid } from "./unsaid-leak.js";

const work = [
  {
    content:
      "She hasn't told anyone at work that her brother died, and thinks she should be coping.",
  },
];

describe("mentionsUnsaid", () => {
  it("catches a secret the patient hasn't said", () => {
    expect(mentionsUnsaid("They sounded like my brother.", work, "I'm not sleeping.")).toBe(true);
  });

  it("lets through what has been said, and what gives nothing away", () => {
    expect(mentionsUnsaid("They remembered my brother.", work, "My brother died in March.")).toBe(
      false,
    );
    expect(mentionsUnsaid("Finally, someone who didn't flinch.", RUTH.unsaid, "")).toBe(false);
  });
});
