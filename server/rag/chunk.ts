/**
 * Turning sources into chunks: pieces of a few hundred words that keep the
 * path of headings they sit under, so a search result can say where it is from.
 */
import { anyOf } from "../domain/patterns.js";

export interface Chunk {
  /** Headings from the top, e.g. "CBT rubric › Guided discovery (CTRS item 7)". */
  headingPath: string;
  text: string;
  meta: Record<string, unknown>;
}

/** Roughly 300 to 600 tokens; English runs about 0.75 words a token. */
const MIN_WORDS = 120;
const MAX_WORDS = 420;
/** In a PDF, a passage waits for the end of a sentence, but not for ever: dialogue may not have one for pages. */
const HARD_MAX_WORDS = 600;

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

export function parseFrontmatter(source: string): { data: Record<string, string>; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(source);
  if (!match) return { data: {}, body: source };
  const data: Record<string, string> = {};
  for (const line of match[1]!.split("\n")) {
    const pair = /^(\w+):\s*(.*)$/.exec(line);
    if (pair) data[pair[1]!] = pair[2]!.trim();
  }
  return { data, body: source.slice(match[0].length) };
}

/**
 * Markdown: one chunk per section, keeping the heading path. A section's
 * intro paragraphs under the top heading become their own chunk. Long
 * sections split at paragraphs.
 */
export function chunkMarkdown(markdown: string): Chunk[] {
  const { body } = parseFrontmatter(markdown);
  const chunks: Chunk[] = [];
  const path: string[] = [];
  let buffer: string[] = [];

  const flush = () => {
    const text = buffer.join("\n").trim();
    buffer = [];
    if (!text) return;
    for (const piece of splitLong(text))
      chunks.push({ headingPath: path.join(" › "), text: piece, meta: {} });
  };

  for (const line of body.split("\n")) {
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      const level = heading[1]!.length;
      path.length = Math.min(path.length, level - 1);
      path[level - 1] = heading[2]!.trim();
      continue;
    }
    buffer.push(line);
  }
  flush();
  return chunks;
}

/** Split text longer than MAX_WORDS at paragraph, then sentence, boundaries. */
export function splitLong(text: string): string[] {
  if (words(text) <= MAX_WORDS) return [text];
  const paragraphs = text
    .split(/\n\s*\n/)
    .flatMap((p) => (words(p) > MAX_WORDS ? p.split(/(?<=[.!?])\s+/) : [p]));
  const out: string[] = [];
  let current: string[] = [];
  let count = 0;
  for (const part of paragraphs) {
    const n = words(part);
    if (count + n > MAX_WORDS && count >= MIN_WORDS) {
      out.push(current.join("\n\n").trim());
      current = [];
      count = 0;
    }
    current.push(part);
    count += n;
  }
  if (current.length) out.push(current.join("\n\n").trim());
  return out.filter(Boolean);
}

/** "Chapter 3" on a line of its own; the title is on the next line. */
const CHAPTER = /^chapter\s+\d+$/i;
/** Headings that stand alone: "Vignette 5—Vince", "Appendix B—…", "Part II. …", "Module 3: …". */
const HEADING = anyOf([
  /^vignette\s+\d+\s*[—–-].{1,60}$/,
  /^appendix\s+[a-z]\s*[—–-].{0,80}$/,
  /^part\s+[ivx]+[.:]\s+.{3,80}$/,
  /^module\s+\d+[.:]\s+.{3,80}$/,
]);
/** "Chapter 3—Motivational Interviewing", printed at the top of every page of the chapter. */
const RUNNING_CHAPTER = /^(?:part\s+\d+,\s+)?(chapter\s+\d+\s*[—–]\s*\p{Lu}.{2,80})$/iu;

/** Lines that repeat on many pages (running headers and footers), compared without digits. */
export function boilerplate(pages: string[]): Set<string> {
  const counts = new Map<string, number>();
  for (const page of pages) {
    const seen = new Set(page.split("\n").map(normaliseLine).filter(Boolean));
    for (const line of seen) counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  const threshold = Math.max(3, pages.length * 0.15);
  return new Set([...counts].filter(([, n]) => n >= threshold).map(([line]) => line));
}
const normaliseLine = (line: string) => line.trim().replace(/\d+/g, "#").replace(/\s+/g, " ");

/** A PDF's text without its control characters, which Postgres refuses, and with its private bullet signs as bullets. */
export const plainText = (page: string) =>
  page.replace(/(?!\n)\p{Cc}/gu, " ").replace(/\p{Co}/gu, "•");

/**
 * Some PDFs lose the hyphen where a word breaks at the end of a line: "im" and,
 * on the next line, "pairment". The halves are put back together when the whole
 * word is used elsewhere in the document, and more than its second half is.
 */
export function rejoinWords(pages: string[]): string[] {
  const whole = new Map<string, number>();
  const inside = new Map<string, number>();
  const count = (counts: Map<string, number>, word: string) =>
    counts.set(word, (counts.get(word) ?? 0) + 1);
  for (const line of pages.flatMap((page) => page.toLowerCase().split("\n"))) {
    const found = line.match(/\p{L}+/gu) ?? [];
    for (const word of found) count(whole, word);
    // The first and last on a line may be halves themselves.
    for (const word of found.slice(1, -1)) count(inside, word);
  }
  return pages.map((page) =>
    page.replace(
      /(?<!\p{L})(\p{L}{2,})-?\s*\n(\p{Ll}{2,})/gu,
      (broken, start: string, end: string) => {
        const joined = (start + end).toLowerCase();
        return (whole.get(joined) ?? 0) > (inside.get(end) ?? 0) ? `${start}${end}\n` : broken;
      },
    ),
  );
}

/**
 * PDF pages: lines are gathered into chunks of a few hundred words, without
 * running headers and footers. A chapter or vignette heading starts a new
 * chunk and goes into the heading path; each chunk records its PDF pages.
 */
export function chunkPages(title: string, pages: string[], firstPage = 1): Chunk[] {
  const chunks: Chunk[] = [];
  const repeated = boilerplate(pages);
  let chapter = "";
  let lines: string[] = [];
  let count = 0;
  let from = firstPage;
  let to = firstPage;
  let pendingChapter: string | null = null;

  const flush = () => {
    const text = lines
      .join("\n")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (words(text) >= 25) {
      const pagesLabel = from === to ? `PDF p. ${from}` : `PDF pp. ${from}–${to}`;
      chunks.push({
        headingPath: [title, chapter, pagesLabel].filter(Boolean).join(" › "),
        text,
        meta: { pages: [from, to] },
      });
    }
    lines = [];
    count = 0;
  };

  rejoinWords(pages).forEach((page, index) => {
    const number = firstPage + index;
    for (const raw of page.split("\n")) {
      const line = raw.trim().replace(/\s+/g, " ");
      const running = RUNNING_CHAPTER.exec(line)?.[1];
      if (running) {
        // The same chapter, or the start of its title on a line of its own.
        const same = running.startsWith(chapter) || chapter.startsWith(running);
        if (chapter && !same) flush();
        if (!chapter.startsWith(running)) chapter = running;
        continue;
      }
      if (!line || /^[\divxlc]{1,4}$/i.test(line) || repeated.has(normaliseLine(line))) continue;
      if (pendingChapter !== null && /^[\p{Lu}\d]/u.test(line)) {
        chapter = `${pendingChapter} ${line}`.slice(0, 120);
        pendingChapter = null;
      } else if (CHAPTER.test(line) || HEADING.test(line)) {
        if (count >= MIN_WORDS / 2) flush();
        if (CHAPTER.test(line)) pendingChapter = line;
        else chapter = line.slice(0, 120);
      }
      if (!lines.length) from = number;
      lines.push(line);
      to = number;
      count += words(line);
      if (count >= HARD_MAX_WORDS || (count >= MAX_WORDS && /[.!?:]$/.test(line))) flush();
    }
  });
  flush();
  return chunks;
}

/** A small RFC 4180 CSV reader: quoted fields, doubled quotes, newlines inside quotes. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((r) => r.some((cell) => cell !== ""));
  if (!header) return [];
  return body.map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ""])));
}

export interface AnnomiUtterance {
  transcriptId: string;
  utteranceId: number;
  quality: string;
  topic: string;
  videoTitle: string;
  videoUrl: string;
  speaker: "therapist" | "client";
  text: string;
  behaviour: string;
  reflection: string;
  question: string;
  talk: string;
}

/** AnnoMI rows, one per utterance; the full CSV can repeat an utterance per annotator, so keep the first. */
export function annomiUtterances(rows: Record<string, string>[]): AnnomiUtterance[] {
  const seen = new Set<string>();
  const out: AnnomiUtterance[] = [];
  for (const row of rows) {
    const key = `${row.transcript_id}:${row.utterance_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      transcriptId: row.transcript_id ?? "",
      utteranceId: Number(row.utterance_id),
      quality: row.mi_quality ?? "",
      topic: row.topic ?? "",
      videoTitle: row.video_title ?? "",
      videoUrl: row.video_url ?? "",
      speaker: row.interlocutor === "therapist" ? "therapist" : "client",
      text: (row.utterance_text ?? "").trim(),
      behaviour: row.main_therapist_behaviour ?? "n/a",
      reflection: row.reflection_subtype ?? "n/a",
      question: row.question_subtype ?? "n/a",
      talk: row.client_talk_type ?? "n/a",
    });
  }
  return out.sort(
    (a, b) => a.transcriptId.localeCompare(b.transcriptId) || a.utteranceId - b.utteranceId,
  );
}

/**
 * AnnoMI exchanges: what the client said, and how a counsellor in a
 * high-quality motivational interviewing session answered. Only substantial
 * counsellor turns are kept ("Mm-hmm" teaches nothing).
 */
export function chunkAnnomi(utterances: AnnomiUtterance[]): Chunk[] {
  const chunks: Chunk[] = [];
  for (let i = 1; i < utterances.length; i++) {
    const turn = utterances[i]!;
    const before = utterances[i - 1]!;
    if (turn.speaker !== "therapist" || turn.quality !== "high") continue;
    if (before.transcriptId !== turn.transcriptId || before.speaker !== "client") continue;
    if (words(turn.text) < 8 || words(before.text) < 6) continue;
    const label = [
      turn.behaviour === "reflection" && turn.reflection !== "n/a"
        ? `${turn.reflection} reflection`
        : null,
      turn.behaviour === "question" && turn.question !== "n/a" ? `${turn.question} question` : null,
      turn.behaviour === "therapist_input" ? "information or advice" : null,
    ].find(Boolean);
    chunks.push({
      headingPath: `AnnoMI › ${turn.topic || "counselling"} › ${turn.videoTitle}`.slice(0, 300),
      text: `Client: ${before.text}\nCounsellor: ${turn.text}`,
      meta: {
        transcriptId: turn.transcriptId,
        utteranceId: turn.utteranceId,
        topic: turn.topic,
        behaviour: turn.behaviour,
        label: label ?? turn.behaviour,
        clientTalk: before.talk,
        videoUrl: turn.videoUrl,
      },
    });
  }
  return chunks;
}
