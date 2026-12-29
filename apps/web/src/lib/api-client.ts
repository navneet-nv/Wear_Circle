import { ProblemDetailsSchema, type ProblemDetails } from '@wearcircle/shared';
import type { z } from 'zod';

const TIMEOUT_MS = 15_000;

/** Any failed API call. `message` is safe to show; `status` is 0 when no response arrived. */
export class ApiError extends Error {
  override name = 'ApiError';
  readonly status: number;
  readonly problem: ProblemDetails | undefined;

  constructor(message: string, status: number, problem?: ProblemDetails) {
    super(message);
    this.status = status;
    this.problem = problem;
  }
}

type RequestOptions<T extends z.ZodType> = {
  schema: T;
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Send the same key again when retrying a create, so it only happens once. */
  idempotencyKey?: string;
  signal?: AbortSignal;
  /** For a request that takes longer than others by nature. */
  timeoutMs?: number;
};

export type ApiClient = {
  request<T extends z.ZodType>(path: string, options: RequestOptions<T>): Promise<z.output<T>>;
};

type ApiClientConfig = {
  baseUrl: string;
  getToken: () => Promise<string | null>;
  timeoutMs?: number;
};

async function toApiError(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => null);
  const problem = ProblemDetailsSchema.safeParse(body);
  if (problem.success) return new ApiError(problem.data.detail, response.status, problem.data);
  return new ApiError('Something went wrong on our side. Please try again.', response.status);
}

export function createApiClient(config: ApiClientConfig): ApiClient {
  const { baseUrl, getToken, timeoutMs: usualTimeoutMs = TIMEOUT_MS } = config;

  return {
    async request(path, options) {
      const { schema, method = 'GET', body, idempotencyKey, signal } = options;
      const { timeoutMs = usualTimeoutMs } = options;
      const token = await getToken();
      const timeout = AbortSignal.timeout(timeoutMs);

      let response: Response;
      try {
        response = await fetch(`${baseUrl}${path}`, {
          method,
          headers: {
            ...(token && { Authorization: `Bearer ${token}` }),
            ...(body !== undefined && { 'Content-Type': 'application/json' }),
            ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
          },
          ...(body !== undefined && { body: JSON.stringify(body) }),
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });
      } catch (error) {
        // The caller cancelled on purpose (e.g. left the page): not a failure to report
        if (signal?.aborted) throw error;
        if (timeout.aborted) throw new ApiError('This is taking too long. Please try again.', 0);
        throw new ApiError(
          'We could not reach WearCircle. Check your connection and try again.',
          0,
        );
      }

      if (!response.ok) throw await toApiError(response);
      const parsed = schema.safeParse(await response.json().catch(() => null));
      if (!parsed.success) {
        throw new ApiError('We got an unexpected answer. Please try again.', response.status);
      }
      return parsed.data;
    },
  };
}
