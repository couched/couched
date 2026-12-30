/** Two versions side by side, the way git shows them. Works on any list: sentences, or the words of one. */
export interface DiffLine {
  is: "same" | "gone" | "new";
  text: string;
}

/** What went and what came, in order, around the longest run both versions share. */
export function diff(before: readonly string[], after: readonly string[]): DiffLine[] {
  // shared[i][j]: how much is still in common from before[i] and after[j] on.
  const shared = Array.from({ length: before.length + 1 }, () =>
    Array.from({ length: after.length + 1 }, () => 0),
  );
  for (let i = before.length - 1; i >= 0; i -= 1)
    for (let j = after.length - 1; j >= 0; j -= 1)
      shared[i]![j] =
        before[i] === after[j]
          ? shared[i + 1]![j + 1]! + 1
          : Math.max(shared[i + 1]![j]!, shared[i]![j + 1]!);

  const lines: DiffLine[] = [];
  let [i, j] = [0, 0];
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      lines.push({ is: "same", text: before[i]! });
      i += 1;
      j += 1;
    } else if (
      j >= after.length ||
      (i < before.length && shared[i + 1]![j]! >= shared[i]![j + 1]!)
    ) {
      lines.push({ is: "gone", text: before[i]! });
      i += 1;
    } else {
      lines.push({ is: "new", text: after[j]! });
      j += 1;
    }
  }
  return lines;
}

export interface Piece {
  text: string;
  changed: boolean;
}
export interface MarkedLine {
  is: DiffLine["is"];
  pieces: Piece[];
}

/** Less in common than this, and it is another sentence, not the same one reworded. */
const ALIKE = 0.4;

/** The same lines, with the very words that differ marked where one sentence was reworded into another. */
export function markWords(lines: readonly DiffLine[]): MarkedLine[] {
  const marked = lines.map(({ is, text }): MarkedLine => ({
    is,
    pieces: [{ text, changed: false }],
  }));
  const taken = new Set<number>();
  lines.forEach((line, at) => {
    if (line.is !== "gone") return;
    const words = wordsOf(line.text);
    let best: { at: number; pairs: DiffLine[]; alike: number } | null = null;
    // Only the lines that came in the same place.
    for (let to = at + 1; to < lines.length && lines[to]!.is !== "same"; to += 1) {
      if (lines[to]!.is !== "new" || taken.has(to)) continue;
      const others = wordsOf(lines[to]!.text);
      const pairs = diff(words, others);
      const same = pairs.filter(({ is, text }) => is === "same" && isWord(text)).length;
      const alike = (2 * same) / (count(words) + count(others));
      if (alike >= ALIKE && alike > (best?.alike ?? 0)) best = { at: to, pairs, alike };
    }
    if (!best) return;
    taken.add(best.at);
    marked[at]!.pieces = piecesOf(best.pairs, "gone");
    marked[best.at]!.pieces = piecesOf(best.pairs, "new");
  });
  return marked;
}

/** Words, with the spaces and the punctuation between them as pieces of their own. */
const wordsOf = (text: string) => text.match(/[\p{L}\p{N}’']+|\s+|[^\p{L}\p{N}’'\s]/gu) ?? [];
const isWord = (piece: string) => /[\p{L}\p{N}]/u.test(piece);
const count = (words: string[]) => words.filter(isWord).length;

/** One side of it, with neighbours that are marked alike joined, and a space between two marked words marked too. */
function piecesOf(pairs: DiffLine[], side: "gone" | "new"): Piece[] {
  const own = pairs.filter(({ is }) => is === "same" || is === side);
  const pieces: Piece[] = [];
  own.forEach(({ is, text }, n) => {
    const between = !text.trim() && own[n - 1]?.is === side && own[n + 1]?.is === side;
    const changed = is === side ? !!text.trim() || between : between;
    const last = pieces.at(-1);
    if (last?.changed === changed) last.text += text;
    else pieces.push({ text, changed });
  });
  return pieces;
}
