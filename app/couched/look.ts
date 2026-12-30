/**
 * How Couched looks: chosen by whoever is using it, kept in this browser.
 *
 * Only a background and an accent are chosen. Every other colour is worked out
 * from those two, and moved until it can be read, so no choice makes text
 * disappear. styles/night.css holds the look you start with; this sets the same names.
 */
export type Font = keyof typeof FONTS;
export type Corners = keyof typeof CORNERS;
export type Backdrop = (typeof BACKDROPS)[number];

export interface Look {
  /** "#rrggbb" */
  bg: string;
  /** Main buttons and the Coach. Null: plain buttons, and the Coach's own violet. */
  accent: string | null;
  font: Font;
  /** Times the usual text size. */
  size: number;
  corners: Corners;
  backdrop: Backdrop;
}

export const FONTS = {
  onest: { name: "Clean", stack: '"Onest Variable"' },
  nunito: { name: "Round", stack: '"Nunito Variable"' },
  literata: { name: "Book", stack: '"Literata Variable", Georgia, serif' },
  bricolage: { name: "Playful", stack: '"Bricolage Grotesque Variable"' },
  atkinson: { name: "Easy to read", stack: '"Atkinson Hyperlegible Next Variable"' },
  jetbrains: { name: "Typewriter", stack: '"JetBrains Mono Variable", ui-monospace, monospace' },
} as const;

export const CORNERS = {
  round: { name: "Round", round: 1, pill: "99px" },
  soft: { name: "Soft", round: 0.55, pill: "11px" },
  sharp: { name: "Sharp", round: 0.12, pill: "2px" },
} as const;

/** The first is what you start with once you are in; the homepage then has the glow (styles/base.css). */
export const BACKDROPS = ["dots", "glow", "aurora", "plain"] as const;
export const BACKDROP_NAME: Record<Backdrop, string> = {
  dots: "Dots",
  glow: "Glow",
  aurora: "Aurora",
  plain: "Plain",
};

export const SIZES = { min: 0.9, max: 1.3, step: 0.05 } as const;

export const START: Look = {
  bg: "#0b0c0f",
  accent: null,
  font: "onest",
  size: 1,
  corners: "round",
  backdrop: "dots",
};

export const THEMES: { name: string; bg: string; accent: string | null }[] = [
  { name: "Night", bg: START.bg, accent: START.accent },
  { name: "Black", bg: "#000000", accent: null },
  { name: "Slate", bg: "#1b212c", accent: "#9db8ff" },
  { name: "Ocean", bg: "#061725", accent: "#4cc3ff" },
  { name: "Forest", bg: "#0a1a12", accent: "#7fdc8f" },
  { name: "Plum", bg: "#1b0f24", accent: "#e08cff" },
  { name: "Ember", bg: "#1d100c", accent: "#ff9563" },
  { name: "Day", bg: "#f1f3f6", accent: null },
  { name: "Sky", bg: "#dfecfa", accent: "#1f5fd6" },
  { name: "Mint", bg: "#dff1e8", accent: "#137a55" },
  { name: "Sand", bg: "#efe5d3", accent: "#1c6a6e" },
  { name: "Blush", bg: "#f9e4e9", accent: "#b92d5d" },
];

// ---------- Colour ----------

type Rgb = [number, number, number];
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

const rgb = (hex: string): Rgb => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
const hex = (colour: Rgb) =>
  `#${colour.map((part) => Math.round(part).toString(16).padStart(2, "0")).join("")}`;
const mix = (from: Rgb, to: Rgb, share: number) =>
  from.map((part, n) => part + (to[n]! - part) * share) as Rgb;

function luminance(colour: Rgb): number {
  const [r, g, b] = colour.map((part) =>
    part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4,
  ) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** From 1 (the same) to 21 (black on white). Text needs 4.5. */
export function contrast(one: string, other: string): number {
  return ratio(rgb(one), rgb(other));
}
function ratio(one: Rgb, other: Rgb): number {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a) as [
    number,
    number,
  ];
  return (light + 0.05) / (dark + 0.05);
}

/** As little of `toward` as it takes to stand out from `against`. */
function moved(colour: Rgb, toward: Rgb, against: Rgb, enough: number): Rgb {
  for (let share = 0; share < 1; share += 0.02) {
    const now = mix(colour, toward, share).map(Math.round) as Rgb;
    if (ratio(now, against) >= enough) return now;
  }
  return toward;
}

/** Colours that mean something: on dark, and on light. */
const MEANING = {
  danger: ["#ff8080", "#c62f2f"],
  "danger-ink": ["#ffb0b0", "#a82424"],
  ok: ["#6fe6b1", "#0c7d50"],
  warn: ["#ffc45c", "#9a6200"],
  cbt: ["#8fb0ff", "#2b5fe0"],
  dbt: ["#ff9cc0", "#b8246a"],
  ifs: ["#ffad6b", "#bd5408"],
  psy: ["#c0a4ff", "#7a3fe0"],
  pc: ["#6fe6b1", "#0c7d50"],
  mi: ["#ffd968", "#866600"],
  act: ["#6fdcf2", "#08718c"],
  other: ["#c9ced8", "#4c5362"],
} as const;

/** Every colour on the page, by its name in styles/night.css. */
export function paint({ bg, accent }: Pick<Look, "bg" | "accent">) {
  const chosen = rgb(bg);
  const dark = ratio(chosen, WHITE) >= ratio(chosen, BLACK);
  const text = dark ? WHITE : BLACK;
  // A colour from the middle leaves no room for quieter text, so it goes a little darker or lighter.
  const base = moved(chosen, dark ? BLACK : WHITE, text, 14);
  const lift = (inDark: number, inLight: number) => mix(base, WHITE, dark ? inDark : inLight);
  const panel = lift(0.03, 0.55);
  const float = lift(0.13, 0.85);
  const colour = accent ? rgb(accent) : null;
  const mine = colour
    ? mix(dark ? lift(0.06, 0) : float, moved(colour, text, base, 2), dark ? 0.13 : 0.14)
    : dark
      ? float
      : mix(base, BLACK, 0.06);
  // What text is hardest to read on.
  const hardest = [base, float, mine].reduce((worst, on) =>
    ratio(text, on) < ratio(text, worst) ? on : worst,
  );

  const ink = moved(mix(text, base, dark ? 0.05 : 0.1), text, hardest, 7);
  const key = colour ? moved(colour, text, base, 3.2) : ink;
  const onKey = ratio(key, WHITE) > ratio(key, BLACK) ? WHITE : colour ? BLACK : base;
  const coach = colour ?? rgb("#5a54d9");
  const outer = moved(coach, BLACK, WHITE, 3.6);
  const meaning = Object.entries(MEANING).map(([name, [onDark, onLight]]) => [
    `--${name}`,
    hex(moved(rgb(dark ? onDark : onLight), text, hardest, 4.6)),
  ]);

  return {
    "--scheme": dark ? "dark" : "light",
    "--tone": text.join(" "),
    "--bg": hex(base),
    "--panel": hex(panel),
    "--raised": hex(lift(0.055, 0.75)),
    "--float": hex(float),
    "--well": hex(dark ? mix(base, BLACK, 0.12) : lift(0, 0.8)),
    "--mine": hex(mine),
    "--drop": dark ? "#000" : "rgb(0 0 0 / 0.28)",
    "--ink": hex(ink),
    "--ink-2": hex(moved(mix(ink, base, 0.24), text, hardest, 7)),
    "--mute": hex(moved(mix(ink, base, 0.42), text, hardest, 4.6)),
    "--key": hex(key),
    "--key-2": hex(mix(key, onKey === WHITE ? BLACK : WHITE, 0.16)),
    "--on-key": hex(onKey),
    "--c1": hex(outer),
    "--c2": hex(mix(outer, WHITE, 0.45)),
    "--c3": hex(mix(outer, WHITE, 0.92)),
    "--c4": hex(mix(outer, WHITE, 0.6)),
    "--c5": hex(mix(outer, BLACK, 0.2)),
    ...Object.fromEntries(meaning),
  } as Record<`--${string}`, string>;
}

/** What to set on <html>. Nothing for whatever is as it was at the start. */
export function styleOf(look: Look): string {
  const { round, pill } = CORNERS[look.corners];
  const names: Record<string, string> = {
    ...(look.bg === START.bg && look.accent === START.accent ? {} : paint(look)),
    ...(look.font === START.font
      ? {}
      : { "--font": `${FONTS[look.font].stack}, system-ui, sans-serif` }),
    ...(look.size === START.size ? {} : { "--size": String(look.size) }),
    ...(look.corners === START.corners ? {} : { "--round": String(round), "--pill": pill }),
  };
  return Object.entries(names)
    .map(([name, value]) => `${name}:${value}`)
    .join(";");
}

/** Something new that still goes together. The text size stays: that one is about eyes, not taste. */
export function surprise(size: number, random: () => number = Math.random): Look {
  const one = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const hue = random() * 360;
  const dark = random() < 0.6;
  return {
    bg: dark
      ? hsl(hue, 0.25 + random() * 0.35, 0.05 + random() * 0.07)
      : hsl(hue, 0.35 + random() * 0.4, 0.88 + random() * 0.06),
    accent: hsl(hue + one([0, 30, 150, 180, 210]), 0.65 + random() * 0.3, dark ? 0.7 : 0.38),
    font: one(Object.keys(FONTS) as Font[]),
    size,
    corners: one(Object.keys(CORNERS) as Corners[]),
    backdrop: one(BACKDROPS),
  };
}

function hsl(hue: number, saturation: number, lightness: number): string {
  const part = (n: number) => {
    const k = (n + hue / 30) % 12;
    return (
      255 *
      (lightness -
        saturation * Math.min(lightness, 1 - lightness) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
    );
  };
  return hex([part(0), part(8), part(4)]);
}

// ---------- Kept in this browser ----------

const KEPT = "couched-look";

/** Whatever was kept, made whole: anything missing or unknown is as at the start. */
export function readLook(kept: string | null): Look {
  let from: Partial<Look> = {};
  try {
    const parsed: unknown = JSON.parse(kept ?? "null");
    if (parsed && typeof parsed === "object")
      from = (parsed as { look?: Partial<Look> }).look ?? {};
  } catch {
    // Not ours, or cut short.
  }
  const colour = (value: unknown): value is string =>
    typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  return {
    bg: colour(from.bg) ? from.bg : START.bg,
    accent: colour(from.accent) ? from.accent : START.accent,
    font: from.font && Object.hasOwn(FONTS, from.font) ? from.font : START.font,
    size:
      typeof from.size === "number" && from.size >= SIZES.min && from.size <= SIZES.max
        ? from.size
        : START.size,
    corners: from.corners && Object.hasOwn(CORNERS, from.corners) ? from.corners : START.corners,
    backdrop: from.backdrop && BACKDROPS.includes(from.backdrop) ? from.backdrop : START.backdrop,
  };
}

export function loadLook(): Look {
  try {
    return readLook(localStorage.getItem(KEPT));
  } catch {
    return START;
  }
}

/** Shows it, and keeps it for next time, ready to be set before the page is drawn. */
export function wear(look: Look): void {
  const style = styleOf(look);
  const root = document.documentElement;
  for (const name of Array.from(root.style))
    if (name.startsWith("--")) root.style.removeProperty(name);
  for (const line of style.split(";").filter(Boolean))
    root.style.setProperty(line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1));
  root.dataset.backdrop = look.backdrop;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", getComputedStyle(root).getPropertyValue("--bg"));
  try {
    localStorage.setItem(KEPT, JSON.stringify({ look, style }));
  } catch {
    // Private windows may not keep anything: it still shows until they leave.
  }
}

/** Runs in <head>, so a page never flashes in the look you start with. */
export const LOOK_INIT_SCRIPT = `try{var k=JSON.parse(localStorage.getItem("${KEPT}"));if(k&&k.look){var r=document.documentElement;r.style.cssText+=";"+k.style;r.dataset.backdrop=k.look.backdrop}}catch(e){}`;
