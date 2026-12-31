/** Texts typed out one after another and wiped again, for as long as nobody writes: how far it is at any moment. */
const LETTER = 52;
const WIPED = 14;
/** Long enough to read it. */
const READ = 2600;
/** The first is the question itself, and the page around it is read meanwhile. */
const READ_FIRST = 12_000;
const BREATH = 400;

const readFor = (turn: number) => (turn === 0 ? READ_FIRST : READ);

export interface Typed {
  /** Which of the texts. */
  turn: number;
  letters: number;
  /** Letters are coming or going, so the cursor doesn't blink. */
  busy: boolean;
}

/** The first one is already there when it begins. */
export function typedAt(texts: readonly string[], ms: number): Typed {
  const long = texts.map((text, turn) => text.length * (LETTER + WIPED) + readFor(turn) + BREATH);
  const round = long.reduce((sum, one) => sum + one, 0);
  let left = (ms + (texts[0]?.length ?? 0) * LETTER) % round;
  let turn = 0;
  while (left >= (long[turn] ?? Infinity)) left -= long[turn++] ?? 0;
  const { length } = texts[turn] ?? "";
  const typing = length * LETTER;
  if (left < typing) return { turn, letters: Math.floor(left / LETTER), busy: true };
  left -= typing;
  if (left < readFor(turn)) return { turn, letters: length, busy: false };
  left -= readFor(turn);
  return { turn, letters: Math.max(0, length - Math.ceil(left / WIPED)), busy: true };
}
