/**
 * Building the knowledge base: fetch what isn't here yet, read each source,
 * chunk it, embed it and store it. Re-running skips sources whose file and
 * chunker haven't changed, so it is cheap to run after every pull.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { eq } from "drizzle-orm";

import { getDb, schema } from "../db/index.js";
import {
  annomiUtterances,
  chunkAnnomi,
  chunkMarkdown,
  chunkPages,
  type Chunk,
  parseCsv,
  plainText,
} from "./chunk.js";
import { embedPassages } from "./embed.js";
import { type Source, SOURCES } from "./sources.js";

const { kbDocuments, kbChunks } = schema;

/** Bump when chunking changes, so every source is rebuilt once. */
export const CHUNKER_VERSION = "3";
export const DOWNLOAD_DIR = path.join(process.cwd(), "data", "knowledge");

export interface IngestReport {
  id: string;
  status: "added" | "updated" | "unchanged" | "missing";
  chunks: number;
  note?: string;
}

export async function ingestAll(
  options: { only?: string[]; log?: (line: string) => void } = {},
): Promise<IngestReport[]> {
  const log = options.log ?? (() => {});
  const reports: IngestReport[] = [];
  for (const source of SOURCES) {
    if (options.only?.length && !options.only.includes(source.id)) continue;
    const report = await ingestSource(source, log).catch((error: unknown) => ({
      id: source.id,
      status: "missing" as const,
      chunks: 0,
      // A database error repeats the whole passage and its numbers: the start says enough.
      note: (error instanceof Error ? error.message : String(error)).slice(0, 300),
    }));
    log(
      `${report.id}: ${report.status}${report.chunks ? `, ${report.chunks} chunks` : ""}${report.note ? ` (${report.note})` : ""}`,
    );
    reports.push(report);
  }
  return reports;
}

async function ingestSource(source: Source, log: (line: string) => void): Promise<IngestReport> {
  const file = await ensureFile(source, log);
  const bytes = await readFile(file);
  // The file, how it is chunked and how the source is described (title, link, pages…): any change rebuilds it.
  const settings = JSON.stringify({
    chunker: CHUNKER_VERSION,
    title: source.title,
    kind: source.kind,
    approach: source.approach,
    citation: source.citation,
    url: source.url,
    licence: source.licence,
    pages: source.pages ?? null,
    format: source.format,
  });
  const hash = createHash("sha256").update(bytes).update(settings).digest("hex");

  const [existing] = await getDb()
    .select({ hash: kbDocuments.hash })
    .from(kbDocuments)
    .where(eq(kbDocuments.id, source.id))
    .limit(1);
  if (existing?.hash === hash) return { id: source.id, status: "unchanged", chunks: 0 };

  const chunks = await read(source, bytes);
  if (!chunks.length) throw new Error("no text found");
  const vectors = await embeddingsFor(source.id, chunks, log);

  await getDb().transaction(async (tx) => {
    // Replacing a document's chunks wholesale keeps ids and order simple.
    await tx.delete(kbChunks).where(eq(kbChunks.documentId, source.id));
    const document = {
      id: source.id,
      title: source.title,
      kind: source.kind,
      approach: source.approach,
      citation: source.citation,
      url: source.url,
      licence: source.licence,
      hash,
      chunks: chunks.length,
      updatedAt: new Date(),
    };
    await tx
      .insert(kbDocuments)
      .values(document)
      .onConflictDoUpdate({ target: kbDocuments.id, set: document });
    for (let i = 0; i < chunks.length; i += 200) {
      await tx.insert(kbChunks).values(
        chunks.slice(i, i + 200).map((chunk, j) => ({
          id: `${source.id}#${i + j}`,
          documentId: source.id,
          ord: i + j,
          headingPath: chunk.headingPath,
          text: chunk.text,
          meta: chunk.meta,
          embedding: vectors[i + j]!,
        })),
      );
    }
  });
  return { id: source.id, status: existing ? "updated" : "added", chunks: chunks.length };
}

/** What the numbers of a passage stand for: where it is from, and its words. */
const embedded = (chunk: { headingPath: string; text: string }) =>
  `${chunk.headingPath}\n${chunk.text}`;

/** Embedding is the slow part, so a passage that hasn't changed keeps the numbers it has. */
async function embeddingsFor(
  sourceId: string,
  chunks: Chunk[],
  log: (line: string) => void,
): Promise<number[][]> {
  const rows = await getDb()
    .select({
      headingPath: kbChunks.headingPath,
      text: kbChunks.text,
      embedding: kbChunks.embedding,
    })
    .from(kbChunks)
    .where(eq(kbChunks.documentId, sourceId));
  const known = new Map(rows.map((row) => [embedded(row), row.embedding]));
  const fresh = [...new Set(chunks.map(embedded))].filter((text) => !known.has(text));
  if (fresh.length) {
    log(`${sourceId}: embedding ${fresh.length} of ${chunks.length} chunks…`);
    const vectors = await embedPassages(fresh);
    fresh.forEach((text, index) => known.set(text, vectors[index]!));
  }
  return chunks.map((chunk) => known.get(embedded(chunk))!);
}

async function read(source: Source, bytes: Buffer): Promise<Chunk[]> {
  if (source.format === "markdown") return chunkMarkdown(bytes.toString("utf8"));
  if (source.format === "annomi")
    return chunkAnnomi(annomiUtterances(parseCsv(bytes.toString("utf8"))));
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: false });
  const [first, last] = source.pages ?? [1, text.length];
  return chunkPages(source.title, text.slice(first - 1, last).map(plainText), first);
}

/** The source's file: in the repo if committed, otherwise downloaded once into data/knowledge/. */
async function ensureFile(source: Source, log: (line: string) => void): Promise<string> {
  if (source.committed) return path.join(process.cwd(), source.file);
  const file = path.join(DOWNLOAD_DIR, source.file);
  if (
    await stat(file)
      .then((s) => s.size > 0)
      .catch(() => false)
  )
    return file;
  if (!source.url) throw new Error(`put the file at data/knowledge/${source.file}`);
  log(`${source.id}: downloading…`);
  const response = await fetch(source.url, {
    headers: { "user-agent": "knowledge-fetch" },
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok)
    throw new Error(
      `download failed (${response.status}); put the file at data/knowledge/${source.file}`,
    );
  const body = Buffer.from(await response.arrayBuffer());
  const sha256 = createHash("sha256").update(body).digest("hex");
  if (sha256 !== source.sha256)
    throw new Error(
      `the file at ${source.url} isn't the one we know (${sha256}). Read it, then put it at data/knowledge/${source.file}`,
    );
  await mkdir(DOWNLOAD_DIR, { recursive: true });
  // Into place in one step, so a download cut short never looks finished.
  await writeFile(`${file}.part`, body);
  await rename(`${file}.part`, file);
  return file;
}
