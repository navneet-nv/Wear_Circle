import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ProblemDetailsSchema } from '@wearcircle/shared';
import { createLogger } from '../src/lib/logger.ts';
import { createErrorHandler } from '../src/middleware/error-handler.ts';
import { requestId } from '../src/middleware/request-id.ts';
import { validate, validated } from '../src/middleware/validate.ts';
import { testApp } from './helpers/test-app.ts';

function appWithRoute(register: (app: express.Express) => void, lines: string[] = []) {
  const app = express();
  app.use(requestId, express.json());
  register(app);
  const logger = createLogger(
    { NODE_ENV: 'test', LOG_LEVEL: 'info' },
    { write: (line) => void lines.push(line) },
  );
  app.use(createErrorHandler(logger));
  return app;
}

describe('health and readiness', () => {
  it('GET /health is always 200', async () => {
    const res = await request(testApp({}, { isReady: () => false })).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', version: '0.1.0' });
  });

  it('GET /ready follows the readiness check', async () => {
    expect((await request(testApp()).get('/ready')).status).toBe(200);
    const res = await request(testApp({}, { isReady: () => false })).get('/ready');
    expect(res.status).toBe(503);
    expect(res.type).toBe('application/problem+json');
  });
});

describe('errors', () => {
  it('answers unknown routes with a 404 problem', async () => {
    const res = await request(testApp()).get('/nope?secret=1');
    expect(res.status).toBe(404);
    expect(res.type).toBe('application/problem+json');
    expect(ProblemDetailsSchema.parse(JSON.parse(res.text))).toMatchObject({
      status: 404,
      instance: '/nope',
    });
  });

  it('lists the invalid fields on a 400', async () => {
    const schemas = { body: z.strictObject({ user: z.strictObject({ age: z.number() }) }) };
    const app = appWithRoute((a) => a.post('/x', validate(schemas), (_req, res) => res.json({})));
    const res = await request(app)
      .post('/x')
      .send({ user: { age: 'old' } });
    expect(res.status).toBe(400);
    expect(ProblemDetailsSchema.parse(JSON.parse(res.text)).errors).toEqual([
      expect.objectContaining({ path: 'user.age' }),
    ]);
  });

  it('hides unexpected errors from the client but logs them', async () => {
    const lines: string[] = [];
    const app = appWithRoute((a) => {
      a.get('/boom', () => {
        throw new Error('db password is hunter2');
      });
    }, lines);
    const res = await request(app).get('/boom');
    expect(res.status).toBe(500);
    expect(res.text).not.toMatch(/hunter2|\.ts|stack/);
    expect(lines.join('')).toContain('hunter2');
  });

  it('refuses validated() on a route without validate()', async () => {
    const app = appWithRoute((a) =>
      a.get('/x', (req, res) => res.json(validated(req, { body: z.object({}) }))),
    );
    expect((await request(app).get('/x')).status).toBe(500);
  });
});

describe('request ID', () => {
  it('reuses a valid incoming ID', async () => {
    const id = randomUUID();
    const res = await request(testApp()).get('/health').set('X-Request-Id', id);
    expect(res.headers['x-request-id']).toBe(id);
  });

  it('replaces an invalid one', async () => {
    const res = await request(testApp()).get('/health').set('X-Request-Id', 'evil');
    expect(z.uuid().safeParse(res.headers['x-request-id']).success).toBe(true);
  });
});

describe('browser security', () => {
  const app = testApp({
    WEB_PREVIEW_ORIGIN_PATTERN: String.raw`^https://wearcircle-[a-z0-9-]+\.vercel\.app$`,
  });

  it.each(['http://localhost:5173', 'https://wearcircle-git-main.vercel.app'])(
    'allows %s',
    async (origin) => {
      const res = await request(app).get('/health').set('Origin', origin);
      expect(res.headers['access-control-allow-origin']).toBe(origin);
    },
  );

  it.each(['https://evil.example', 'https://wearcircle-x.vercel.app.evil.example'])(
    'does not allow %s',
    async (origin) => {
      const res = await request(app).get('/health').set('Origin', origin);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    },
  );

  it('sends security headers', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('request logging', () => {
  it('never logs tokens, cookies or query strings', async () => {
    const lines: string[] = [];
    const logger = createLogger(
      { NODE_ENV: 'test', LOG_LEVEL: 'info' },
      { write: (line) => void lines.push(line) },
    );
    await request(testApp({}, { logger }))
      .get('/nope?q=private-text')
      .set('Authorization', 'Bearer secret-token')
      .set('Cookie', 'session=secret-cookie');
    expect(lines.join('')).toContain('/nope');
    expect(lines.join('')).not.toMatch(/secret-token|secret-cookie|private-text/);
  });
});
