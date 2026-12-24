import { Queue, type ConnectionOptions, type JobsOptions } from 'bullmq';
import { QUEUE_NAMES, type JobData, type QueueName } from './job-schemas.ts';

export const DEFAULT_PREFIX = 'wearwise';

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
  close(): Promise<void>;
};

/** The sending side. Workers live in workers.ts. */
export function createQueues(connection: ConnectionOptions, prefix = DEFAULT_PREFIX): Queues {
  const queues = new Map(
    QUEUE_NAMES.map((name) => [
      name,
      new Queue(name, { connection, prefix, defaultJobOptions: DEFAULT_JOB_OPTIONS }),
    ]),
  );
  return {
    async add(name, data, options) {
      const queue = queues.get(name);
      if (!queue) throw new Error(`Unknown queue: ${name}`);
      await queue.add(name, data, options);
    },
    async close() {
      await Promise.all([...queues.values()].map((queue) => queue.close()));
    },
  };
}
