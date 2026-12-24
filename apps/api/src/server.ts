import { createServer } from 'node:http';
import { createApp } from './app.ts';
import { createAuth } from './auth/index.ts';
import { loadEnvOrExit } from './config/load-env.ts';
import { connectDb, disconnectDb, isDbReady } from './lib/db.ts';
import { createLogger } from './lib/logger.ts';
import { createShutdown } from './lib/shutdown.ts';

const env = loadEnvOrExit();
const logger = createLogger(env);

try {
  await connectDb(env.MONGODB_URI, { autoIndex: env.NODE_ENV !== 'production' });
} catch (error) {
  logger.fatal({ err: error }, 'could not connect to MongoDB');
  process.exit(1);
}

const app = createApp({ env, logger, auth: createAuth(env), isReady: isDbReady });
const server = createServer(app);
server.requestTimeout = 30_000;
server.listen(env.PORT, () => logger.info({ port: env.PORT }, 'api listening'));

const shutdown = createShutdown({
  server,
  closeResources: disconnectDb,
  logger,
  exit: (code) => process.exit(code),
});
process.on('SIGTERM', (signal) => void shutdown(signal));
process.on('SIGINT', (signal) => void shutdown(signal));
