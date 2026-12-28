import { RecommendRequestSchema, type ParsedOccasion } from '@wearwise/shared';
import { createOpenAiProvider } from '../ai/openai.ts';
import { parseAiEnv } from '../config/env.ts';
import { loadEnvOrExit } from '../config/load-env.ts';
import { createLogger } from '../lib/logger.ts';
import { createOccasionParser } from '../modules/recommendations/occasion-parser.ts';
import { parseWithRules } from '../modules/recommendations/occasion-rules.ts';

// Shows what the app understands from an occasion, with the real AI. Uses a little credit.
const print = (line: string) => process.stdout.write(`${line}\n`);

const level = ({ occasionType, formalityTarget: { min, max } }: ParsedOccasion) =>
  `${occasionType}, formality ${min} to ${max}`;

const texts = process.argv.slice(2);
if (texts.length === 0) {
  print('Usage: pnpm --filter api reco:debug "dost ki shaadi hai, evening"   (one or more)');
  process.exit(1);
}

const env = loadEnvOrExit(parseAiEnv);
// Warnings only: they say why the AI did not answer
const logger = createLogger({ NODE_ENV: 'production', LOG_LEVEL: 'warn' });
const parseOccasion = createOccasionParser({ ai: createOpenAiProvider({ env, logger }), logger });
const times: number[] = [];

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
  print(`  ${level(occasion)}`);
  print(`  ${occasion.timeOfDay} time, ${occasion.setting} setting, season ${occasion.season}`);
  print(`  With: ${occasion.audience}. Comfort: ${occasion.comfortPriority}`);
  print(`  Prefer: ${occasion.preferColors.join(', ') || 'any colour'}`);
  print(`  Avoid: ${occasion.avoidColors.join(', ') || 'nothing'}`);
  if (occasion.culturalContext) print(`  Context: ${occasion.culturalContext}`);
  if (occasion.dressCodeNotes) print(`  Dress code: ${occasion.dressCodeNotes}`);
  print(`  ${occasion.summary}`);
  if (source === 'llm') print(`  Rules alone: ${level(parseWithRules(input.data, new Date()))}`);
  else process.exitCode = 1;
}
if (times.length > 1) print(`\nSlowest answer: ${Math.max(...times).toFixed(1)} s`);
