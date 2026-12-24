import { z } from 'zod';

const IdSchema = z.string().regex(/^[0-9a-f]{24}$/);
const ItemJobSchema = z.strictObject({ userId: IdSchema, itemId: IdSchema });

/** Every queue and the data its jobs carry. IDs only: workers load the rest from the database. */
export const JOB_SCHEMAS = {
  'item-analysis': ItemJobSchema,
  'item-embed': ItemJobSchema,
  'asset-cleanup': ItemJobSchema,
  'account-purge': z.strictObject({ userId: IdSchema }),
} as const;

export type QueueName = keyof typeof JOB_SCHEMAS;
export type JobData<Name extends QueueName> = z.infer<(typeof JOB_SCHEMAS)[Name]>;

export const QUEUE_NAMES = Object.keys(JOB_SCHEMAS) as QueueName[];
