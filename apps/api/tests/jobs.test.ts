import { Queue, UnrecoverableError } from 'bullmq';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQueues, retryDelay, type Queues } from '../src/jobs/queues.ts';
import { startWorkers, type JobRun, type Processors, type Workers } from '../src/jobs/workers.ts';
import { createLogger } from '../src/lib/logger.ts';
import { useTestRedis } from './helpers/test-redis.ts';

const { redis, prefix: testPrefix } = useTestRedis();
const job = { userId: '665000000000000000000001', itemId: '665000000000000000000002' };

let open: { queues: Queues; workers: Workers; inspect: Queue }[] = [];
let scope = 0;
afterEach(async () => {
  for (const { queues, workers, inspect } of open) {
    await Promise.all([queues.close(), workers.close(), inspect.close()]);
  }
  open = [];
});

function start(processors: Processors) {
  scope += 1;
  const prefix = `${testPrefix}:${scope}`;
  const lines: string[] = [];
  const logger = createLogger(
    { NODE_ENV: 'test', LOG_LEVEL: 'info' },
    { write: (line) => void lines.push(line) },
  );
  const context = {
    queues: createQueues({ connection: redis, logger, prefix }),
    workers: startWorkers({
      connection: redis,
      processors,
      logger,
      concurrency: 5,
      prefix,
      retryDelayMs: () => 20,
    }),
    inspect: new Queue('item-analysis', { connection: redis, prefix }),
    lines,
  };
  open.push(context);
  return context;
}

const eventually = (check: () => unknown) => vi.waitFor(check, { timeout: 5000, interval: 20 });

describe('retry timing', () => {
  it('waits 5 s, then 25 s', () => {
    expect([1, 2].map(retryDelay)).toEqual([5000, 25_000]);
  });
});

describe('jobs', () => {
  it('delivers the data and logs start and finish with the IDs', async () => {
    const processor = vi.fn(() => Promise.resolve());
    const { queues, lines } = start({ 'item-analysis': processor });
    await queues.add('item-analysis', job);
    await eventually(() => expect(lines.join('')).toContain('job finished'));
    expect(processor).toHaveBeenCalledExactlyOnceWith(job, { isLastAttempt: false });
    expect(lines.join('')).toContain('job started');
    expect(lines.join('')).toContain(job.itemId);
  });

  it('retries a job that fails once', async () => {
    const processor = vi.fn(() => Promise.resolve());
    processor.mockRejectedValueOnce(new Error('temporary'));
    const { queues, inspect } = start({ 'item-analysis': processor });
    await queues.add('item-analysis', job);
    await eventually(async () => expect(await inspect.getCompletedCount()).toBe(1));
    expect(processor).toHaveBeenCalledTimes(2);
  });

  it('gives up after 3 attempts and keeps URLs out of the logs', async () => {
    const url = 'https://images.test/private.jpg?signature=abc';
    const processor = vi.fn<(data: object, run: JobRun) => Promise<void>>(() =>
      Promise.reject(new Error(`could not load ${url}`)),
    );
    const { queues, inspect, lines } = start({ 'item-analysis': processor });
    await queues.add('item-analysis', job);
    await eventually(async () => expect(await inspect.getFailedCount()).toBe(1));
    expect(processor).toHaveBeenCalledTimes(3);
    const isLastAttempt = processor.mock.calls.map(([, run]) => run.isLastAttempt);
    expect(isLastAttempt).toEqual([false, false, true]);
    await eventually(() => expect(lines.filter((l) => l.includes('job failed'))).toHaveLength(3));
    expect(lines.join('')).toContain('could not load [url]');
    expect(lines.join('')).not.toContain('images.test');
  });

  it('does not retry when a processor says it is pointless', async () => {
    const processor = vi.fn(() => Promise.reject(new UnrecoverableError('no credit')));
    const { queues, inspect } = start({ 'item-analysis': processor });
    await queues.add('item-analysis', job);
    await eventually(async () => expect(await inspect.getFailedCount()).toBe(1));
    expect(processor).toHaveBeenCalledTimes(1);
  });

  it('repeats a job on a schedule, once per queue however many processes ask', async () => {
    const processor = vi.fn(() => Promise.resolve());
    const { queues } = start({ 'item-sweep': processor });
    await Promise.all([
      queues.repeat('item-sweep', {}, 60_000),
      queues.repeat('item-sweep', {}, 60_000),
    ]);
    await eventually(() => expect(processor).toHaveBeenCalled());
    expect(processor).toHaveBeenCalledTimes(1);
  });

  it('never hands malformed data to a processor', async () => {
    const processor = vi.fn(() => Promise.resolve());
    const { inspect } = start({ 'item-analysis': processor });
    await inspect.add('item-analysis', { itemId: { $ne: null } }, { attempts: 1 });
    await eventually(async () => expect(await inspect.getFailedCount()).toBe(1));
    expect(processor).not.toHaveBeenCalled();
  });

  it('keeps jobs waiting on a queue that has no processor yet', async () => {
    const { queues, inspect } = start({});
    await queues.add('item-analysis', job);
    expect(await inspect.getWaitingCount()).toBe(1);
    expect(await queues.waiting('item-analysis')).toBe(1);
  });

  it('finishes the running job before closing', async () => {
    const events: string[] = [];
    const { queues, workers, inspect } = start({
      'item-analysis': async () => {
        events.push('started');
        await new Promise((resolve) => setTimeout(resolve, 300));
        events.push('finished');
      },
    });
    await queues.add('item-analysis', job);
    await eventually(() => expect(events).toEqual(['started']));
    await workers.close();
    expect(events).toEqual(['started', 'finished']);
    expect(await inspect.getCompletedCount()).toBe(1);
  });
});
