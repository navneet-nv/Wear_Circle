import { parseArgs } from 'node:util';
import { loadEnvOrExit } from '../config/load-env.ts';
import { connectDb, disconnectDb } from '../lib/db.ts';
import { collectStats } from '../modules/stats/stats.ts';

// Numbers for the owner: how many people use WearCircle, and how good the answers are. Only reads.
const print = (line = '') => process.stdout.write(`${line}\n`);

const { values } = parseArgs({ options: { days: { type: 'string', default: '14' } } });
const days = Number(values.days);
if (!Number.isInteger(days) || days < 1 || days > 365) {
  print('Usage: pnpm --filter api stats [--days 14]');
  process.exit(1);
}

const env = loadEnvOrExit();
const percent = (share: number | null) => (share === null ? '-' : `${Math.round(share * 100)}%`);
const row = (label: string, value: string | number) => print(`  ${label.padEnd(30)}${value}`);

await connectDb(env.MONGODB_URI, { autoIndex: false });
const { users, items, recommendations, ratings, worn } = await collectStats(
  new Date(Date.now() - days * 24 * 60 * 60 * 1000),
);
await disconnectDb();

print(`\nWearCircle, ${env.APP_ENV}: the last ${days} days\n`);
row('Users', `${users.all} (${users.new} new)`);
row('Asked for outfits', users.active);
if (users.closing > 0) row('Accounts being deleted', users.closing);
row('Clothes', `${items.all} (${items.new} new, ${items.failed} failed now)`);
print();
row(
  'Answers',
  recommendations.perDay.reduce((sum, { count }) => sum + count, 0),
);
row('  without the AI', percent(recommendations.fallbackShare));
row('  without an outfit', percent(recommendations.emptyShare));
const seconds = recommendations.averageLatencyMs;
row('  average time', seconds === null ? '-' : `${(seconds / 1000).toFixed(1)} s`);
row(
  '  tokens to choose outfits',
  `${recommendations.tokensIn} in, ${recommendations.tokensOut} out`,
);
row('Thumbs up', `${percent(ratings.upShare)} (${ratings.up} up, ${ratings.down} down)`);
row('"I’ll wear this"', worn);
print();
for (const { day, count } of recommendations.perDay) row(day, count);
