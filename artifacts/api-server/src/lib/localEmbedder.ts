import { EMBEDDING_DIM } from "@workspace/db";
import { logger } from "./logger";

export const LOCAL_EMBEDDING_MODEL = "local-minilm-l6-v2-1536";

const SOURCE_DIM = 384;
const TILE = EMBEDDING_DIM / SOURCE_DIM;

type FeatureExtractor = (
  text: string,
  opts: { pooling: "mean"; normalize: boolean },
) => Promise<{ data: Float32Array | number[] }>;

let extractorPromise: Promise<FeatureExtractor> | null = null;
let unavailable = false;

async function getExtractor(): Promise<FeatureExtractor> {
  if (extractorPromise) return extractorPromise;
  extractorPromise = (async () => {
    const transformers = await import("@xenova/transformers").catch(
      (err: unknown) => {
        logger.warn(
          { err: String(err) },
          "Failed to import @xenova/transformers; local embedder disabled",
        );
        unavailable = true;
        throw err;
      },
    );
    const env = (transformers as { env: { allowLocalModels?: boolean; cacheDir?: string } }).env;
    if (env) {
      env.allowLocalModels = false;
    }
    const pipeline = (transformers as {
      pipeline: (
        task: string,
        model: string,
        opts?: Record<string, unknown>,
      ) => Promise<FeatureExtractor>;
    }).pipeline;
    return pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
      quantized: true,
    });
  })();
  return extractorPromise;
}

export function isLocalEmbedderUnavailable(): boolean {
  return unavailable;
}

/**
 * Generate an embedding using a local sentence-transformer
 * (`Xenova/all-MiniLM-L6-v2`, 384 dims) and project it to 1536 dims by
 * deterministically tiling the vector 4x and re-normalizing. Cosine
 * similarity between two tiled vectors equals cosine similarity between
 * the original 384-dim vectors, so search within a business that
 * consistently uses this model behaves correctly.
 *
 * Throws if the model cannot be loaded; callers should fall back further.
 */
export async function localEmbed(text: string): Promise<number[]> {
  const extractor = await getExtractor();
  const out = await extractor(text.slice(0, 4000), {
    pooling: "mean",
    normalize: true,
  });
  const src = Array.from(out.data) as number[];
  if (src.length !== SOURCE_DIM) {
    throw new Error(
      `Local embedder returned ${src.length} dims, expected ${SOURCE_DIM}`,
    );
  }
  const tiled = new Float32Array(EMBEDDING_DIM);
  for (let t = 0; t < TILE; t++) {
    for (let i = 0; i < SOURCE_DIM; i++) {
      tiled[t * SOURCE_DIM + i] = src[i];
    }
  }
  let norm = 0;
  for (let i = 0; i < EMBEDDING_DIM; i++) norm += tiled[i] * tiled[i];
  norm = Math.sqrt(norm) || 1;
  const result = new Array<number>(EMBEDDING_DIM);
  for (let i = 0; i < EMBEDDING_DIM; i++) result[i] = tiled[i] / norm;
  return result;
}

/**
 * Pre-warm the local embedder on startup so the first user request
 * isn't penalized by the model download. Best-effort; failures just
 * mark the embedder unavailable and we fall through to the hash
 * fallback at runtime.
 */
export async function warmLocalEmbedder(): Promise<void> {
  try {
    await localEmbed("warmup");
    logger.info("Local transformer embedder ready");
  } catch (err) {
    unavailable = true;
    logger.warn(
      { err: String(err) },
      "Local transformer embedder unavailable; will use hash fallback",
    );
  }
}
