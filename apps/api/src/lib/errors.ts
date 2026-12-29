import type { ProblemFieldError } from '@wearcircle/shared';

type AppErrorOptions = {
  status: number;
  code: string;
  title: string;
  detail: string;
  errors?: ProblemFieldError[];
  /** Sent as the Retry-After header. */
  retryAfterSeconds?: number;
};

/** An expected error whose message is safe to show to the client. */
export class AppError extends Error {
  override name = 'AppError';
  readonly status: number;
  readonly code: string;
  readonly title: string;
  readonly detail: string;
  readonly errors: ProblemFieldError[] | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(options: AppErrorOptions) {
    super(options.detail);
    this.status = options.status;
    this.code = options.code;
    this.title = options.title;
    this.detail = options.detail;
    this.errors = options.errors;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export const badRequest = (detail: string, errors?: ProblemFieldError[]) =>
  new AppError({
    status: 400,
    code: 'bad-request',
    title: 'Bad request',
    detail,
    ...(errors && { errors }),
  });

export const unauthorized = (detail = 'Sign in to continue.') =>
  new AppError({ status: 401, code: 'unauthorized', title: 'Unauthorized', detail });

export const forbidden = (detail = 'You are not allowed to do this.') =>
  new AppError({ status: 403, code: 'forbidden', title: 'Forbidden', detail });

export const accountDeleted = () =>
  new AppError({
    status: 403,
    code: 'account-deleted',
    title: 'Account deleted',
    detail: 'This account is being deleted. You can make a new one in a few minutes.',
  });

export const notFound = (detail = 'The requested resource was not found.') =>
  new AppError({ status: 404, code: 'not-found', title: 'Not found', detail });

export const conflict = (code: string, detail: string, retryAfterSeconds?: number) =>
  new AppError({
    status: 409,
    code,
    title: 'Conflict',
    detail,
    ...(retryAfterSeconds !== undefined && { retryAfterSeconds }),
  });

export const tooMany = (
  detail = 'That was very fast. Please wait a minute and try again.',
  retryAfterSeconds?: number,
) =>
  new AppError({
    status: 429,
    code: 'too-many-requests',
    title: 'Too many requests',
    detail,
    ...(retryAfterSeconds !== undefined && { retryAfterSeconds }),
  });

export const unavailable = (detail: string) =>
  new AppError({ status: 503, code: 'unavailable', title: 'Service unavailable', detail });
