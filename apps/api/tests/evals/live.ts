import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import mongoose from 'mongoose';
import { createOpenAiProvider } from '../../src/ai/openai.ts';
import { PROMPT_VERSION as PARSE_PROMPT } from '../../src/ai/prompts/occasion-parse.v1.ts';
import { PROMPT_VERSION as RERANK_PROMPT } from '../../src/ai/prompts/outfit-rerank.v1.ts';
import { parseAiEnv } from '../../src/config/env.ts';
import { loadEnvOrExit } from '../../src/config/load-env.ts';
import { connectDb, disconnectDb } from '../../src/lib/db.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createEngine, type Suggestion } from '../../src/modules/recommendations/engine.ts';
import { embeddingText } from '../../src/modules/items/embedding-text.ts';
import { seedWardrobe } from '../helpers/test-items.ts';
import { findProblems } from './checks.ts';
import { SCENARIOS, type Scenario } from './scenarios.ts';
import { WARDROBES, type WardrobeName } from './wardrobes.ts';

// Asks the real AI about every occasion and writes a report for a person to read and rate. Costs a
// little: three requests for each occasion, and one for the wardrobe. Run it before a launch and
// after every change of a prompt.
const print = (line: string) => process.stdout.write(`${line}\n`);

const names = Object.keys(WARDROBES) as WardrobeName[];
const { values } = parseArgs({
  options: {
    wardrobe: { type: 'string', default: 'menswear' },
    only: { type: 'string' },
    yes: { type: 'boolean', default: false },
  },
});
const wardrobe = names.find((name) => name === values.wardrobe);
const scenarios = SCENARIOS.filter(({ name }) => !values.only || name === values.only);
if (!wardrobe || scenarios.length === 0 || !values.yes) {
  print(`Asks the real AI ${scenarios.length * 3 + 1} times. Add --yes to start.`);
  print(`  --wardrobe ${names.join(' | ')}   --only "wedding reception"`);
  process.exit(wardrobe && scenarios.length > 0 ? 0 : 1);
}

const env = loadEnvOrExit(parseAiEnv);
const logger = createLogger({ NODE_ENV: 'production', LOG_LEVEL: 'warn' });
const ai = createOpenAiProvider({ env, logger });
const suggest = createEngine({ ai, logger });
const items = WARDROBES[wardrobe];
type Result = { scenario: Scenario; suggestion: Suggestion; problems: string[] };

function describeResult({ scenario, suggestion, problems }: Result): string {
  const { occasion, outfits, missingAdvice, engine } = suggestion;
  const { min, max } = occasion.formalityTarget;
  return [
    `## ${scenario.name}`,
    '',
    `“${scenario.input.text}” (${scenario.input.date ?? 'today'})`,
    '',
    `Understood: ${occasion.occasionType}, formality ${min}–${max}, ${occasion.season}. Chosen by: ${engine.mode}, ${(engine.latencyMs / 1000).toFixed(1)} s.`,
    '',
    ...outfits.flatMap(({ title, reason, score, core, layer, accessories }, index) => [
      `${index + 1}. **${title}** (${score.total}): ${[...core, ...(layer ? [layer] : []), ...accessories].map(({ attributes }) => attributes.name).join(' + ')}`,
      `   ${reason}`,
    ]),
    ...(missingAdvice ? ['', `Advice: ${missingAdvice}`] : []),
    ...(problems.length > 0 ? ['', ...problems.map((problem) => `- ⚠ ${problem}`)] : []),
    '',
    'Rating: ☐ good ☐ not good. Why:',
    '',
  ].join('\n');
}

const server = process.env['TEST_MONGODB_URI'] ?? 'mongodb://localhost:27017';
const url = new URL(server);
// A database of its own, which is dropped at the end. Never the one with real wardrobes.
url.pathname = `/test-eval-${randomUUID()}`;
await connectDb(url.toString(), { autoIndex: false });
const results: Result[] = [];
try {
  const user = new mongoose.Types.ObjectId().toString();
  const complete = items.map((item) => ({ ...item, pattern: 'solid' as const }));
  const embeddings = await ai.embed(
    complete.map((item) => embeddingText({ ...item, seasons: ['all'], styleTags: [] })),
    'document',
  );
  await seedWardrobe(
    user,
    complete.map((item, index) => ({ ...item, embedding: embeddings[index] ?? [] })),
  );
  // One after the other, so that the times are those of a single user
  for (const scenario of scenarios) {
    const suggestion = await suggest(user, scenario.input, { avoidColors: [], stylePrefs: [] });
    const problems = findProblems(scenario, suggestion, items);
    results.push({ scenario, suggestion, problems });
    print(`${problems.length === 0 ? 'ok ' : 'NOT'} ${scenario.name}`);
  }
} finally {
  await mongoose.connection.dropDatabase();
  await disconnectDb();
}

const seconds = results
  .map(({ suggestion }) => suggestion.engine.latencyMs / 1000)
  .toSorted((a, b) => a - b);
const p95 = seconds[Math.ceil(seconds.length * 0.95) - 1] ?? 0;
const passed = results.filter(({ problems }) => problems.length === 0).length;
const today = new Date().toISOString().slice(0, 10);
const report = [
  `# Outfit report, ${today}, ${wardrobe} wardrobe`,
  '',
  `Prompts: ${PARSE_PROMPT}, ${RERANK_PROMPT}. Model: ${env.AI_TEXT_MODEL}.`,
  `Automatic checks: ${passed} of ${results.length} passed. 95% of the answers took at most ${p95.toFixed(1)} s (limit 12 s).`,
  'Read every answer and rate it. At least 16 of 20 should be good.',
  '',
  ...results.map(describeResult),
].join('\n');
const folder = path.resolve(import.meta.dirname, '../../evals');
await mkdir(folder, { recursive: true });
const file = path.join(folder, `report-${today}-${wardrobe}.md`);
await writeFile(file, report);
print(`\n${passed} of ${results.length} passed. Now read and rate: ${file}`);
