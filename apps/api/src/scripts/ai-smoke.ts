import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { ItemAnalysisSchema } from '@wearcircle/shared';
import { createOpenAiProvider } from '../ai/openai.ts';
import { ITEM_ANALYSIS_PROMPT } from '../ai/prompts/item-analysis.v1.ts';
import { parseAiEnv } from '../config/env.ts';
import { loadEnvOrExit } from '../config/load-env.ts';
import { createLogger } from '../lib/logger.ts';

// Tags your own photos with the real AI, to judge how good it is. Uses a little credit.
const TIMEOUT_MS = 40_000;
const TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
const print = (line: string) => process.stdout.write(`${line}\n`);

/** A web address stays as it is, a photo becomes a data URL, a folder becomes all its photos. */
async function toPhotos(argument: string): Promise<{ name: string; url: string }[]> {
  if (/^https?:\/\//.test(argument)) return [{ name: argument, url: argument }];
  // pnpm changes the working folder; INIT_CWD is where the command was typed
  const file = path.resolve(process.env['INIT_CWD'] ?? process.cwd(), argument);
  if ((await stat(file)).isDirectory()) {
    const names = (await readdir(file)).filter((name) => TYPES[path.extname(name).toLowerCase()]);
    return (await Promise.all(names.map((name) => toPhotos(path.join(file, name))))).flat();
  }
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) throw new Error(`Use a JPG, PNG or WebP photo: ${file}`);
  const base64 = (await readFile(file)).toString('base64');
  return [{ name: path.basename(file), url: `data:${type};base64,${base64}` }];
}

const targets = process.argv.slice(2);
if (targets.length === 0) {
  print(
    'Usage: pnpm --filter api ai:smoke "C:\\path\\to\\photo.jpg"   (or a folder, or a web address)',
  );
  process.exit(1);
}

const env = loadEnvOrExit(parseAiEnv);
const ai = createOpenAiProvider({
  env,
  logger: createLogger({ NODE_ENV: 'production', LOG_LEVEL: 'silent' }),
});
const photos = (await Promise.all(targets.map(toPhotos))).flat();
const total = { in: 0, out: 0, failed: 0 };

for (const { name, url } of photos) {
  try {
    const {
      data,
      tokensIn = 0,
      tokensOut = 0,
      latencyMs,
    } = await ai.analyseImage({
      imageUrl: url,
      prompt: ITEM_ANALYSIS_PROMPT,
      schema: ItemAnalysisSchema,
      timeoutMs: TIMEOUT_MS,
    });
    total.in += tokensIn;
    total.out += tokensOut;
    const item = data.attributes;
    print(
      `\n${name}  (${(latencyMs / 1000).toFixed(1)} s, ${Math.round(data.confidence * 100)}% sure)`,
    );
    if (!item) {
      print('  Not clothing');
      continue;
    }
    print(`  ${item.name}: ${item.category} (${item.slot})`);
    print(`  Colours: ${item.colors.map((color) => `${color.name} ${color.hex}`).join(', ')}`);
    print(`  Pattern: ${item.pattern}. Material: ${item.material ?? 'not sure'}.`);
    print(`  Formality ${item.formality} of 5, warmth ${item.warmth} of 5`);
    print(`  Good for: ${item.occasions.join(', ') || 'nothing listed'}`);
  } catch (error) {
    total.failed += 1;
    print(`\n${name}\n  FAILED: ${error instanceof Error ? error.message : 'unknown error'}`);
  }
}

try {
  const [vector] = await ai.embed(['Navy embroidered kurta'], 'document');
  print(`\nEmbeddings work: ${vector?.length ?? 0} numbers from ${env.AI_EMBEDDING_MODEL}`);
} catch (error) {
  total.failed += 1;
  print(`\nEmbeddings FAILED: ${error instanceof Error ? error.message : 'unknown error'}`);
}
print(
  `${photos.length} photos with ${env.AI_VISION_MODEL}: ${total.in} tokens in, ${total.out} out`,
);
process.exitCode = total.failed > 0 ? 1 : 0;
