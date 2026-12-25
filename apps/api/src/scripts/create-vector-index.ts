import { mongo } from 'mongoose';
import { loadEnvOrExit } from '../config/load-env.ts';
import { connectDb, disconnectDb } from '../lib/db.ts';
import { createLogger } from '../lib/logger.ts';
import { ItemModel } from '../modules/items/item.model.ts';
import { ITEM_VECTOR_INDEX, isUpToDate, itemVectorIndex } from '../modules/items/vector-index.ts';

// Creates or updates the Atlas Vector Search index. Run it once per database, and again after
// changing EMBEDDING_DIMS. It is safe to repeat.
const NEEDS_ATLAS = 31_082;

const env = loadEnvOrExit();
const logger = createLogger(env);
const wanted = itemVectorIndex(env.EMBEDDING_DIMS);

await connectDb(env.MONGODB_URI, { autoIndex: false });
try {
  // An index needs a collection, and a new database has none yet
  await ItemModel.createCollection();
  const [existing] = await ItemModel.collection.listSearchIndexes(ITEM_VECTOR_INDEX).toArray();
  if (!existing) {
    await ItemModel.collection.createSearchIndex(wanted);
    logger.info({ index: ITEM_VECTOR_INDEX }, 'index created; Atlas needs a minute to build it');
  } else if (isUpToDate(existing, env.EMBEDDING_DIMS)) {
    logger.info({ index: ITEM_VECTOR_INDEX }, 'index is already in place');
  } else {
    await ItemModel.collection.updateSearchIndex(ITEM_VECTOR_INDEX, wanted.definition);
    logger.info({ index: ITEM_VECTOR_INDEX }, 'index changed; Atlas needs a minute to rebuild it');
  }
} catch (error) {
  if (!(error instanceof mongo.MongoServerError) || error.code !== NEEDS_ATLAS) throw error;
  logger.error('This MongoDB has no vector search. Set MONGODB_URI to your Atlas database.');
  process.exitCode = 1;
} finally {
  await disconnectDb();
}
