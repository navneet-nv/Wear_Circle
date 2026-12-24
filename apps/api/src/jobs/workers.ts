import { Worker, type ConnectionOptions, type Job } from 'bullmq';
import type { Logger } from '../lib/logger.ts';
import { JOB_SCHEMAS, QUEUE_NAMES, type JobData, type QueueName } from './job-schemas.ts';
import { DEFAULT_PREFIX, retryDelay } from './queues.ts';

type Processor<Name extends QueueName> = (data: JobData<Name>) => Promise<void>;
export type Processors = { [Name in QueueName]?: Processor<Name> };

type WorkersOptions = {
  connection: ConnectionOptions;
  processors: Processors;
  logger: Logger;
  concurrency: number;
  prefix?: string;
  /** Tests shorten the wait between attempts. */
  retryDelayMs?: (attemptsMade: number) => number;
};

export type Workers = {
  /** Stops taking jobs and resolves when the running ones have finished. */
  close(): Promise<void>;
};

// Error messages can quote signed image URLs, which would let a log reader open private photos
const withoutUrls = (message: string) => message.replace(/https?:\/\/\S+/g, '[url]');

function jobFields(job: Job) {
  const data = job.data as { itemId?: unknown };
  return {
    queue: job.queueName,
    jobId: job.id,
    attempt: job.attemptsMade,
    ...(typeof data.itemId === 'string' && { itemId: data.itemId }),
  };
}

function startWorker<Name extends QueueName>(
  name: Name,
  processor: Processor<Name>,
  options: WorkersOptions,
): Worker {
  const { connection, logger, concurrency, prefix = DEFAULT_PREFIX } = options;
  const backoffStrategy = options.retryDelayMs ?? retryDelay;

  const worker = new Worker(
    name,
    async (job) => {
      await processor(JOB_SCHEMAS[name].parse(job.data) as JobData<Name>);
    },
    { connection, concurrency, prefix, settings: { backoffStrategy } },
  );
  worker.on('active', (job) => logger.info(jobFields(job), 'job started'));
  worker.on('completed', (job) => logger.info(jobFields(job), 'job finished'));
  worker.on('failed', (job, error) => {
    const fields = { ...(job && jobFields(job)), error: withoutUrls(error.message) };
    logger.error(fields, 'job failed');
  });
  worker.on('error', (error) =>
    logger.error({ error: withoutUrls(error.message) }, 'worker error'),
  );
  return worker;
}

/** Starts one worker per queue that has a processor. Jobs on other queues wait untouched. */
export function startWorkers(options: WorkersOptions): Workers {
  const start = <Name extends QueueName>(name: Name): Worker[] => {
    const processor = options.processors[name];
    return processor ? [startWorker(name, processor, options)] : [];
  };
  const workers = QUEUE_NAMES.flatMap((name) => start(name));
  return {
    async close() {
      await Promise.all(workers.map((worker) => worker.close()));
    },
  };
}
