import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ProblemDetails } from '@wearcircle/shared';
import { z } from 'zod';
import { AppError, badRequest, notFound } from '../lib/errors.ts';
import type { Logger } from '../lib/logger.ts';

export const notFoundHandler: RequestHandler = () => {
  throw notFound('This endpoint does not exist.');
};

// Errors that Express and its body parser throw for bad requests carry a 4xx status
const HttpErrorSchema = z.object({
  status: z.number().int().min(400).max(499),
  type: z.string().optional(),
});

function fromHttpError(error: unknown): AppError | undefined {
  const parsed = HttpErrorSchema.safeParse(error);
  if (!parsed.success) return undefined;
  const { status, type } = parsed.data;
  if (type === 'entity.parse.failed') return badRequest('The request body is not valid JSON.');
  if (status === 413) {
    return new AppError({
      status,
      code: 'payload-too-large',
      title: 'Payload too large',
      detail: 'The request body is larger than 100 kB.',
    });
  }
  return new AppError({
    status,
    code: 'invalid-request',
    title: 'Invalid request',
    detail: 'The request could not be processed.',
  });
}

function toAppError(error: unknown): AppError | undefined {
  if (error instanceof AppError) return error;
  if (error instanceof z.ZodError) {
    return badRequest(
      'Some fields are invalid.',
      error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
  return fromHttpError(error);
}

const internalError = new AppError({
  status: 500,
  code: 'internal-error',
  title: 'Internal server error',
  detail: 'Something went wrong on our side. Please try again.',
});

/** Turns every error into RFC 9457 problem+json. Unknown errors are logged, never shown. */
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const known = toAppError(error);
    if (!known) logger.error({ err: error, requestId: req.requestId }, 'unhandled error');

    const appError = known ?? internalError;
    const problem: ProblemDetails = {
      type: `urn:wearcircle:problem:${appError.code}`,
      title: appError.title,
      status: appError.status,
      detail: appError.detail,
      // The path only: query strings can contain what a user typed
      instance: req.originalUrl.split('?')[0] ?? '/',
      ...(appError.errors && { errors: appError.errors }),
    };
    if (appError.retryAfterSeconds !== undefined) {
      res.setHeader('Retry-After', String(appError.retryAfterSeconds));
    }
    res.status(appError.status).type('application/problem+json').send(JSON.stringify(problem));
  };
}
