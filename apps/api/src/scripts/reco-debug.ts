import { parseArgs } from 'node:util';
import {
  ItemParamsSchema,
  RecommendRequestSchema,
  SLOTS,
  type ParsedOccasion,
} from '@wearwise/shared';
import { AiError } from '../ai/ai-error.ts';
import { createOpenAiProvider } from '../ai/openai.ts';
import { parseAiEnv, parseEnv } from '../config/env.ts';
import { loadEnvOrExit } from '../config/load-env.ts';
import { connectDb, disconnectDb } from '../lib/db.ts';
import { createLogger } from '../lib/logger.ts';
import { createOccasionParser } from '../modules/recommendations/occasion-parser.ts';
import { parseWithRules } from '../modules/recommendations/occasion-rules.ts';
import { rankOutfits, type ScoredOutfit } from '../modules/recommendations/outfit-ranking.ts';
import { mainItems } from '../modules/recommendations/outfit.ts';
import { createCandidateFinder } from '../modules/recommendations/retrieval.ts';

// Shows what the app understands from an occasion, with the real AI. Uses a little credit. With a
// user ID it also shows which of their clothes it would try, and the best outfits with their points.
const print = (line: string) => process.stdout.write(`${line}\n`);

const level = ({ occasionType, formalityTarget: { min, max } }: ParsedOccasion) =>
  `${occasionType}, formality ${min} to ${max}`;

const { values, positionals: texts } = parseArgs({
  allowPositionals: true,
  options: { user: { type: 'string' } },
});
const userId = values.user;
if (texts.length === 0 || (userId && !ItemParamsSchema.safeParse({ id: userId }).success)) {
  print('Usage: pnpm --filter api reco:debug "dost ki shaadi hai, evening" [--user <user ID>]');
  process.exit(1);
}

const aiEnv = loadEnvOrExit(parseAiEnv);
// Warnings only: they say why the AI or the search did not answer
const logger = createLogger({ NODE_ENV: 'production', LOG_LEVEL: 'warn' });
const ai = createOpenAiProvider({ env: aiEnv, logger });
const parseOccasion = createOccasionParser({ ai, logger });
const getCandidates = createCandidateFinder({ logger });

function showOccasion(occasion: ParsedOccasion): void {
  print(`  ${level(occasion)}`);
  print(`  ${occasion.timeOfDay} time, ${occasion.setting} setting, season ${occasion.season}`);
  print(`  With: ${occasion.audience}. Comfort: ${occasion.comfortPriority}`);
  print(`  Prefer: ${occasion.preferColors.join(', ') || 'any colour'}`);
  print(`  Avoid: ${occasion.avoidColors.join(', ') || 'nothing'}`);
  if (occasion.culturalContext) print(`  Context: ${occasion.culturalContext}`);
  if (occasion.dressCodeNotes) print(`  Dress code: ${occasion.dressCodeNotes}`);
  print(`  ${occasion.summary}`);
}

/** Null when the AI does not answer: the clothes are then found without it. */
async function embedOccasion({ summary }: ParsedOccasion): Promise<number[] | null> {
  try {
    const [embedding] = await ai.embed([summary], 'query');
    return embedding ?? null;
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    print(`  No embedding: ${error.message}`);
    return null;
  }
}

function showOutfit({ score, accessories, ...outfit }: ScoredOutfit): void {
  const names = [...mainItems({ ...outfit, accessories }), ...accessories].map(
    ({ attributes }) => attributes.name,
  );
  const points = Object.entries(score.breakdown).map(([part, value]) => `${part} ${value}`);
  print(`    ${score.total}: ${names.join(' + ')}`);
  print(`        ${points.join(', ')}`);
}

async function showClothes(user: string, occasion: ParsedOccasion): Promise<void> {
  const embedding = await embedOccasion(occasion);
  const startedAt = performance.now();
  const candidates = await getCandidates(user, occasion, embedding);
  const outfits = rankOutfits(candidates, occasion, {
    now: new Date(),
    wornToSameOccasion: new Set(),
    pairRatings: new Map(),
  });
  const { items, coverage } = candidates;
  print(`  Clothes and outfits found in ${Math.round(performance.now() - startedAt)} ms`);
  for (const slot of SLOTS) {
    print(`    ${slot}: ${coverage[slot]}`);
    for (const { attributes, similarity } of items[slot]) {
      const match = similarity === null ? 'unknown' : similarity.toFixed(2);
      print(`      ${attributes.name} (formality ${attributes.formality}, match ${match})`);
    }
  }
  print(`  Best outfits: ${outfits.length || 'none'}`);
  outfits.forEach(showOutfit);
}

const times: number[] = [];
if (userId) await connectDb(loadEnvOrExit(parseEnv).MONGODB_URI, { autoIndex: false });
try {
  for (const text of texts) {
    const input = RecommendRequestSchema.safeParse({ text });
    if (!input.success) {
      print(`\n${text}\n  Use 3 to 500 characters.`);
      process.exitCode = 1;
      continue;
    }
    const startedAt = performance.now();
    const { occasion, source } = await parseOccasion('reco-debug', input.data);
    const seconds = (performance.now() - startedAt) / 1000;
    times.push(seconds);

    print(`\n${text}  (${source}, ${seconds.toFixed(1)} s)`);
    showOccasion(occasion);
    if (source === 'llm') print(`  Rules alone: ${level(parseWithRules(input.data, new Date()))}`);
    else process.exitCode = 1;
    if (userId) await showClothes(userId, occasion);
  }
} finally {
  if (userId) await disconnectDb();
}
if (times.length > 1) print(`\nSlowest answer: ${Math.max(...times).toFixed(1)} s`);
