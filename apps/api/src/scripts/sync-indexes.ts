import mongoose from 'mongoose';
import { loadEnvOrExit } from '../config/load-env.ts';
import { connectDb, disconnectDb } from '../lib/db.ts';
import { createLogger } from '../lib/logger.ts';
// Importing a model registers it with mongoose. Add new models here.
import '../modules/items/item.model.ts';
import '../modules/recommendations/recommendation.model.ts';
import '../modules/users/user.model.ts';
import '../modules/wearlogs/wear-log.model.ts';

// Production never builds indexes on boot; run this after a deploy that changes them.
const env = loadEnvOrExit();
const logger = createLogger(env);

await connectDb(env.MONGODB_URI, { autoIndex: false });
for (const name of mongoose.modelNames()) {
  // Creates missing indexes and leaves others alone: dropping one should be a deliberate act
  await mongoose.model(name).createIndexes();
  logger.info({ model: name }, 'indexes are in place');
}
await disconnectDb();
