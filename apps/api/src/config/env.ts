import { z } from 'zod';

function isAnchoredRegex(value: string): boolean {
  if (!value.startsWith('^') || !value.endsWith('$')) return false;
  try {
    new RegExp(value);
    return true;
  } catch {
    return false;
  }
}

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).max(65_535).default(4000),
  APP_ENV: z.enum(['dev', 'staging', 'prod']).default('dev'),
  WEB_ORIGIN: z.url(),
  WEB_PREVIEW_ORIGIN_PATTERN: z
    .string()
    .refine(isAnchoredRegex, 'Must be a valid regex that starts with ^ and ends with $')
    .optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, 'Must start with mongodb:// or mongodb+srv://'),
  REDIS_URL: z.string().regex(/^rediss?:\/\//, 'Must start with redis:// or rediss://'),
  CLERK_PUBLISHABLE_KEY: z.string().startsWith('pk_'),
  CLERK_SECRET_KEY: z.string().startsWith('sk_'),

  // true = background jobs run inside the API process instead of a separate worker
  RUN_WORKER_IN_PROCESS: z.stringbool().default(false),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(5),

  // Optional until the stage that first uses them; that stage makes them required.
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  AI_VISION_MODEL: z.string().optional(),
  AI_TEXT_MODEL: z.string().optional(),
  AI_EMBEDDING_MODEL: z.string().optional(),
  EMBEDDING_DIMS: z.coerce.number().int().positive().default(768),
  SENTRY_DSN: z.url().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

export class EnvError extends Error {
  override name = 'EnvError';
}

/** Parses environment variables. The error names each bad variable but never prints its value. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  // "KEY=" in a .env file means "not set", not "empty string"
  const present = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
  const result = EnvSchema.safeParse(present);
  if (result.success) return result.data;

  const lines = result.error.issues.map((issue) => {
    const key = issue.path.join('.');
    return present[key] === undefined ? `  - ${key}: missing` : `  - ${key}: ${issue.message}`;
  });
  throw new EnvError(
    `Invalid environment variables:\n${lines.join('\n')}\nSee apps/api/.env.example for every variable.`,
  );
}
