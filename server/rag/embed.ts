/**
 * Embeddings run locally, inside the app, so search works on every engine and
 * nothing leaves the machine. The model (BAAI bge-small-en-v1.5, quantised,
 * about 34 MB) is downloaded once into data/models/ on first use. Passages keep
 * the numbers they have (ingest.ts): another model needs a migration that empties
 * kb_documents first.
 */
import path from "node:path";

export const EMBEDDING_MODEL = "Xenova/bge-small-en-v1.5";
export const EMBEDDING_DIMENSIONS = 384;
/** bge models expect this before a search query; passages are embedded as they are. */
const QUERY_PREFIX = "Represent this sentence for searching relevant passages: ";

type Embedder = (
  texts: string[],
  options: { pooling: "cls"; normalize: boolean },
) => Promise<{ tolist(): number[][] }>;

let loading: Promise<Embedder> | null = null;

async function embedder(): Promise<Embedder> {
  loading ??= (async () => {
    const { pipeline, env } = await import("@huggingface/transformers");
    env.cacheDir = path.join(process.cwd(), "data", "models");
    return await pipeline("feature-extraction", EMBEDDING_MODEL, { dtype: "q8" });
  })();
  try {
    return await loading;
  } catch (error) {
    loading = null; // let the next call try again, e.g. after the network comes back
    throw error;
  }
}

export async function embedPassages(texts: string[], batchSize = 32): Promise<number[][]> {
  const embed = await embedder();
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = await embed(texts.slice(i, i + batchSize), { pooling: "cls", normalize: true });
    out.push(...batch.tolist());
  }
  return out;
}

export async function embedQuery(text: string): Promise<number[]> {
  const embed = await embedder();
  const [vector] = (
    await embed([QUERY_PREFIX + text], { pooling: "cls", normalize: true })
  ).tolist();
  return vector!;
}

/** pgvector's text form. */
export const toVector = (values: number[]) =>
  `[${values.map((v) => (Number.isFinite(v) ? v.toFixed(6) : "0")).join(",")}]`;
