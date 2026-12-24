import type { Server } from 'node:http';
import type { Logger } from './logger.ts';

type ShutdownOptions = {
  server: Server;
  /** Runs after the last request finished, e.g. to close the database. */
  closeResources: () => Promise<void>;
  logger: Logger;
  exit: (code: number) => void;
  timeoutMs?: number;
};

const IDLE_SWEEP_MS = 50;

/**
 * Resolves when every running request has finished. Keep-alive connections stay open after their
 * last response, so they are swept until none are left; otherwise a proxy could hold us up.
 */
async function drain(server: Server): Promise<void> {
  const sweep = setInterval(() => server.closeIdleConnections(), IDLE_SWEEP_MS);
  try {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  } finally {
    clearInterval(sweep);
  }
}

/** Stops accepting connections, lets running requests finish, closes resources, then exits. */
export function createShutdown(options: ShutdownOptions): (signal: string) => Promise<void> {
  const { server, closeResources, logger, exit, timeoutMs = 10_000 } = options;
  let started = false;

  return async (signal) => {
    if (started) return;
    started = true;
    logger.info({ signal }, 'shutting down');

    const forceExit = setTimeout(() => {
      logger.error({ timeoutMs }, 'shutdown timed out, forcing exit');
      exit(1);
    }, timeoutMs);

    try {
      await drain(server);
      await closeResources();
      clearTimeout(forceExit);
      logger.info('shutdown complete');
      exit(0);
    } catch (error) {
      clearTimeout(forceExit);
      logger.error({ err: error }, 'shutdown failed');
      exit(1);
    }
  };
}
