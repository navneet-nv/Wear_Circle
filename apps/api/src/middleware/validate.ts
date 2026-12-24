import type { Request, RequestHandler } from 'express';
import type { z } from 'zod';

type RequestSchemas = { body?: z.ZodType; query?: z.ZodType; params?: z.ZodType };

type Output<T> = T extends z.ZodType ? z.output<T> : undefined;
type ValidatedOutput<S extends RequestSchemas> = {
  body: Output<S['body']>;
  query: Output<S['query']>;
  params: Output<S['params']>;
};

export type ValidatedRequest = {
  schemas: RequestSchemas;
  values: { body: unknown; query: unknown; params: unknown };
};

/** Parses the request with Zod. A ZodError goes to the error handler, which answers 400. */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, _res, next) => {
    req.valid = {
      schemas,
      values: {
        // A missing body is reported as an invalid object rather than "undefined"
        body: schemas.body?.parse(req.body ?? {}),
        query: schemas.query?.parse(req.query),
        params: schemas.params?.parse(req.params),
      },
    };
    next();
  };
}

/** Returns the values parsed by validate(schemas), typed. Throws if the route forgot validate(). */
export function validated<S extends RequestSchemas>(req: Request, schemas: S): ValidatedOutput<S> {
  if (req.valid?.schemas !== schemas) {
    throw new Error('validated() was called without validate() using the same schemas');
  }
  return req.valid.values as ValidatedOutput<S>;
}
