import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '../src/lib/logger.ts';
import { createShutdown, drain } from '../src/lib/shutdown.ts';

const logger = createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
let server: Server;

async function slowServer(delayMs: number): Promise<string> {
  server = createServer((_req, res) => {
    setTimeout(() => res.end('done'), delayMs);
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

afterEach(() => server.closeAllConnections());

describe('graceful shutdown', () => {
  it('finishes the running request, then closes resources, then exits 0', async () => {
    const url = await slowServer(150);
    const events: string[] = [];
    const shutdown = createShutdown({
      finishWork: () => drain(server),
      logger,
      closeResources: () => Promise.resolve(void events.push('resources closed')),
      exit: (code) => void events.push(`exit ${code}`),
    });

    const received = once(server, 'request');
    const running = fetch(url).then(async (res) => events.push(await res.text()));
    await received;
    const startedAt = performance.now();
    // A second signal must not start a second shutdown
    await Promise.all([shutdown('SIGTERM'), shutdown('SIGINT')]);
    await running;
    // The client keeps its connection alive for seconds; that must not delay the exit
    expect(performance.now() - startedAt).toBeLessThan(2000);

    expect(events.sort()).toEqual(['done', 'exit 0', 'resources closed']);
    await expect(fetch(url)).rejects.toThrow();
  });

  it('forces exit 1 when a request never finishes', async () => {
    const url = await slowServer(60_000);
    const exit = vi.fn();
    const closeResources = vi.fn(() => Promise.resolve());
    const shutdown = createShutdown({
      finishWork: () => drain(server),
      logger,
      exit,
      closeResources,
      timeoutMs: 100,
    });
    const received = once(server, 'request');
    fetch(url).catch(() => undefined);
    await received;
    void shutdown('SIGTERM');
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));
    expect(closeResources).not.toHaveBeenCalled();
  });
});
