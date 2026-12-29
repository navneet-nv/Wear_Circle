import { Queue, type ConnectionOptions, type JobsOptions } from 'bullmq';
import type { Logger } from '../lib/logger.ts';
import { QUEUE_NAMES, type JobData, type QueueName } from './job-schemas.ts';

export const DEFAULT_PREFIX = 'wearcircle';

const ATTEMPTS = 3;
const FIRST_RETRY_MS = 5000;
const RETRY_GROWTH = 5;

/** 5 s, then 25 s. BullMQ's own exponential backoff only doubles, so this is a custom one. */
export function retryDelay(attemptsMade: number): number {
  return FIRST_RETRY_MS * RETRY_GROWTH ** (attemptsMade - 1);
}

export const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: ATTEMPTS,
  backoff: { type: 'custom' },
  removeOnComplete: 1000,
  removeOnFail: 5000,
};

export type Queues = {
  add<Name extends QueueName>(
    name: Name,
    data: JobData<Name>,
    options?: JobsOptions,
  ): Promise<void>;
  /** Adds a job at a fixed interval. Safe to call from every process: there is one per queue. */
  repeat<Name extends QueueName>(name: Name, data: JobData<Name>, everyMs: number): Promise<void>;
  /** Jobs that no worker has picked up yet. */
  waiting(name: QueueName): Promise<number>;
  close(): Promise<void>;
};

type QueuesOptions = { connection: ConnectionOptions; logger: Logger; prefix?: string };

/** The sending side. Workers live in workers.ts. */
export function createQueues(options: QueuesOptions): Queues {
  const { connection, logger, prefix = DEFAULT_PREFIX } = options;
  const queues = new Map(
    QUEUE_NAMES.map((name) => {
      const queue = new Queue(name, { connection, prefix, defaultJobOptions: DEFAULT_JOB_OPTIONS });
      queue.on('error', (error) => logger.error({ err: error, queue: name }, 'queue error'));
      return [name, queue];
    }),
  );
  const find = (name: QueueName) => {
    const queue = queues.get(name);
    if (!queue) throw new Error(`Unknown queue: ${name}`);
    return queue;
  };
  return {
    async add(name, data, jobOptions) {
      await find(name).add(name, data, jobOptions);
    },
    async repeat(name, data, everyMs) {
      // The next one comes anyway, so a failed one is not tried again
      const opts = { attempts: 1, removeOnComplete: 10, removeOnFail: 100 };
      await find(name).upsertJobScheduler(name, { every: everyMs }, { name, data, opts });
    },
    waiting(name) {
      return find(name).getWaitingCount();
    },
    async close() {
      await Promise.all([...queues.values()].map((queue) => queue.close()));
    },
  };
}
