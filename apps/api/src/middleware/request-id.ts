import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import { z } from 'zod';

const UuidSchema = z.uuid();

/** Reuses a valid incoming X-Request-Id, otherwise makes one, and echoes it on the response. */
export const requestId: RequestHandler = (req, res, next) => {
  const incoming = UuidSchema.safeParse(req.get('x-request-id'));
  req.requestId = incoming.success ? incoming.data : randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  next();
};
