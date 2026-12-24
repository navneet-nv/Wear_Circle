import { z } from 'zod';

const WebEnvSchema = z.object({
  VITE_API_URL: z.url(),
  VITE_CLERK_PUBLISHABLE_KEY: z.string().startsWith('pk_'),
});
export type WebEnv = z.infer<typeof WebEnvSchema>;

type WebEnvResult = { ok: true; env: WebEnv } | { ok: false; invalidKeys: string[] };

export function parseWebEnv(source: Record<string, unknown>): WebEnvResult {
  const result = WebEnvSchema.safeParse(source);
  if (result.success) return { ok: true, env: result.data };
  return { ok: false, invalidKeys: result.error.issues.map((issue) => issue.path.join('.')) };
}
