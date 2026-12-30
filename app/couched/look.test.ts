import { describe, expect, it } from "vitest";

import { contrast, type Look, paint, readLook, START, styleOf, surprise, THEMES } from "./look";

/** Always the same "random" numbers, so a failure can be looked into. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
const random = seeded(7);
const anyColour = () =>
  `#${Math.floor(random() * 0xffffff)
    .toString(16)
    .padStart(6, "0")}`;
const tried: Pick<Look, "bg" | "accent">[] = [
  ...THEMES,
  ...["#808080", "#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ffffff", "#777777"].flatMap((bg) => [
    { bg, accent: null },
    { bg, accent: bg },
  ]),
  ...Array.from({ length: 400 }, () => ({ bg: anyColour(), accent: anyColour() })),
];

describe("any colours chosen", () => {
  it("leave every word readable, wherever it is", () => {
    for (const look of tried) {
      const colours = paint(look);
      for (const on of ["--bg", "--panel", "--raised", "--float", "--well", "--mine"] as const)
        for (const [text, least] of [
          ["--ink", 7],
          ["--ink-2", 5.5],
          ["--mute", 4.2],
          ["--danger-ink", 4.2],
        ] as const)
          expect(
            contrast(colours[text]!, colours[on]!),
            `${text} on ${on} for ${JSON.stringify(look)}`,
          ).toBeGreaterThanOrEqual(least);
      for (const approach of ["cbt", "dbt", "ifs", "psy", "pc", "mi", "act", "other"] as const)
        expect(
          contrast(colours[`--${approach}`]!, colours["--panel"]!),
          `${approach} for ${JSON.stringify(look)}`,
        ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(colours["--on-key"]!, colours["--key"]!),
        `button for ${JSON.stringify(look)}`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(colours["--key"]!, colours["--bg"]!),
        `button on the page for ${JSON.stringify(look)}`,
      ).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("a kept look", () => {
  it("changes nothing when it's the one you start with", () => expect(styleOf(START)).toBe(""));

  it("comes back as it was", () => {
    const look = surprise(1.1, random);
    expect(readLook(JSON.stringify({ look }))).toEqual(look);
  });

  it("falls back piece by piece when something in it is unknown", () => {
    expect(
      readLook(
        JSON.stringify({
          look: { bg: "red;}", accent: "#112233", font: "toString", size: 40, backdrop: "aurora" },
        }),
      ),
    ).toEqual({ ...START, accent: "#112233", backdrop: "aurora" });
    expect(readLook("{")).toEqual(START);
    expect(readLook(null)).toEqual(START);
    // What the glow was called while it was there for everyone, chosen or not.
    const before = readLook(JSON.stringify({ look: { ...START, backdrop: "light" } }));
    expect(before.backdrop).toBe("dots");
  });
});
