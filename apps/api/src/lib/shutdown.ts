import type { Server } from 'node:http';
import type { Logger } from './logger.ts';

type ShutdownOptions = {
  /** Stops taking new work and resolves when the running work has finished. */
  finishWork: () => Promise<unknown>;
  /** Runs after the work finished, e.g. to close the database. */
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
export async function drain(server: Server): Promise<void> {
  const sweep = setInterval(() => server.closeIdleConnections(), IDLE_SWEEP_MS);
  try {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  } finally {
    clearInterval(sweep);
  }
}

/** Lets running work finish, closes resources, then exits. Forces the exit after a timeout. */
export function createShutdown(options: ShutdownOptions): (signal: string) => Promise<void> {
  const { finishWork, closeResources, logger, exit, timeoutMs = 10_000 } = options;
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
      await finishWork();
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
