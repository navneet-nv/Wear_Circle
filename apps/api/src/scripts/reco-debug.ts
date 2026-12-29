import { parseArgs } from 'node:util';
import {
  ItemParamsSchema,
  RecommendRequestSchema,
  SLOTS,
  type ParsedOccasion,
} from '@wearcircle/shared';
import { AiError } from '../ai/ai-error.ts';
import { createOpenAiProvider } from '../ai/openai.ts';
import { parseAiEnv, parseEnv } from '../config/env.ts';
import { loadEnvOrExit } from '../config/load-env.ts';
import { connectDb, disconnectDb } from '../lib/db.ts';
import { createLogger } from '../lib/logger.ts';
import { createEngine, type Suggestion } from '../modules/recommendations/engine.ts';
import { createOccasionParser } from '../modules/recommendations/occasion-parser.ts';
import { parseWithRules } from '../modules/recommendations/occasion-rules.ts';
import type { ScoredOutfit } from '../modules/recommendations/outfit-ranking.ts';
import { mainItems } from '../modules/recommendations/outfit.ts';
import { createCandidateFinder } from '../modules/recommendations/retrieval.ts';
import { findById } from '../modules/users/user.repo.ts';

// Shows what the app understands from an occasion, with the real AI. Uses a little credit. With a
// user ID it shows the whole answer for that wardrobe, and with --clothes what it chose from. Nothing
// is saved.
const print = (line: string) => process.stdout.write(`${line}\n`);

const level = ({ occasionType, formalityTarget: { min, max } }: ParsedOccasion) =>
  `${occasionType}, formality ${min} to ${max}`;

const { values, positionals: texts } = parseArgs({
  allowPositionals: true,
  options: { user: { type: 'string' }, clothes: { type: 'boolean', default: false } },
});
const userId = values.user;
if (texts.length === 0 || (userId && !ItemParamsSchema.safeParse({ id: userId }).success)) {
  print(
    'Usage: pnpm --filter api reco:debug "dost ki shaadi hai, evening" [--user <user ID>] [--clothes]',
  );
  process.exit(1);
}

const aiEnv = loadEnvOrExit(parseAiEnv);
// Warnings only: they say why the AI or the search did not answer
const logger = createLogger({ NODE_ENV: 'production', LOG_LEVEL: 'warn' });
const ai = createOpenAiProvider({ env: aiEnv, logger });
const parseOccasion = createOccasionParser({ ai, logger });
const getCandidates = createCandidateFinder({ logger });
const suggest = createEngine({ ai, logger });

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

const namesOf = ({ accessories, ...outfit }: ScoredOutfit) =>
  [...mainItems({ ...outfit, accessories }), ...accessories]
    .map(({ attributes }) => attributes.name)
    .join(' + ');

async function showClothes(user: string, occasion: ParsedOccasion): Promise<void> {
  const embedding = await embedOccasion(occasion);
  const candidates = await getCandidates(user, occasion, embedding);
  print('  Clothes to try:');
  for (const slot of SLOTS) {
    print(`    ${slot}: ${candidates.coverage[slot]}`);
    for (const { attributes, similarity } of candidates.items[slot]) {
      const match = similarity === null ? 'unknown' : similarity.toFixed(2);
      print(`      ${attributes.name} (formality ${attributes.formality}, match ${match})`);
    }
  }
}

function showAnswer({ outfits, missingAdvice, engine }: Suggestion): void {
  const seconds = (engine.latencyMs / 1000).toFixed(1);
  print(`  Answer by ${engine.mode === 'llm' ? 'the AI' : 'our own code'} after ${seconds} s:`);
  for (const outfit of outfits) {
    const { total, breakdown } = outfit.score;
    const points = Object.entries(breakdown).map(([part, value]) => `${part} ${value}`);
    print(`    ${outfit.title}: ${namesOf(outfit)}`);
    print(`        "${outfit.reason}"`);
    print(`        ${total} points: ${points.join(', ')}`);
  }
  if (missingAdvice) print(`    Advice: ${missingAdvice}`);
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
    if (userId) {
      const user = await findById(userId);
      if (!user) throw new Error('There is no user with this ID');
      const suggestion = await suggest(userId, input.data, user.profile);
      print(`\n${text}  (understood by ${suggestion.engine.occasionSource})`);
      showOccasion(suggestion.occasion);
      if (values.clothes) await showClothes(userId, suggestion.occasion);
      showAnswer(suggestion);
    } else {
      const { occasion, source } = await parseOccasion('reco-debug', input.data);
      print(`\n${text}  (understood by ${source})`);
      showOccasion(occasion);
      if (source === 'llm')
        print(`  Rules alone: ${level(parseWithRules(input.data, new Date()))}`);
    }
    times.push((performance.now() - startedAt) / 1000);
  }
} finally {
  if (userId) await disconnectDb();
}
if (times.length > 1) print(`\nSlowest answer: ${Math.max(...times).toFixed(1)} s`);
