import { MeSchema } from '@wearcircle/shared';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ApiError, createApiClient } from '../src/lib/api-client';
import { API_URL, me, problem } from './helpers/fixtures';
import { server } from './helpers/server';

const client = createApiClient({
  baseUrl: API_URL,
  getToken: () => Promise.resolve('token-1'),
  timeoutMs: 200,
});
const getMe = () => client.request('/me', { schema: MeSchema });

describe('api client', () => {
  it('sends the token, JSON body and idempotency key', async () => {
    let seen: { headers: Headers; body: unknown } | undefined;
    server.use(
      http.patch(`${API_URL}/me`, async ({ request }) => {
        seen = { headers: request.headers, body: await request.json() };
        return HttpResponse.json(me);
      }),
    );
    const result = await client.request('/me', {
      schema: MeSchema,
      method: 'PATCH',
      body: { name: 'Asha' },
      idempotencyKey: 'key-1',
    });
    expect(result).toEqual(me);
    expect(seen?.headers.get('authorization')).toBe('Bearer token-1');
    expect(seen?.headers.get('idempotency-key')).toBe('key-1');
    expect(seen?.body).toEqual({ name: 'Asha' });
  });

  it('gives a slow request as much time as it asks for', async () => {
    server.use(http.get(`${API_URL}/me`, () => delay(400).then(() => HttpResponse.json(me))));
    await expect(getMe()).rejects.toThrow('taking too long');
    const patient = client.request('/me', { schema: MeSchema, timeoutMs: 5000 });
    expect(await patient).toEqual(me);
  });

  it('turns problem+json into a typed error', async () => {
    server.use(
      http.get(`${API_URL}/me`, () =>
        HttpResponse.json(problem(404, 'Your account was not found.'), { status: 404 }),
      ),
    );
    await expect(getMe()).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      message: 'Your account was not found.',
    });
  });

  it('never shows a raw HTML error page', async () => {
    server.use(
      http.get(`${API_URL}/me`, () => HttpResponse.html('<h1>nginx</h1>', { status: 502 })),
    );
    const error = await getMe().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(String(error)).not.toContain('nginx');
  });

  it.each([
    ['a network failure', () => HttpResponse.error(), /could not reach/],
    ['a timeout', async () => (await delay(2000), HttpResponse.json(me)), /too long/],
    ['a wrong response shape', () => HttpResponse.json({ hello: 1 }), /unexpected answer/],
  ])('explains %s', async (_label, resolver, message) => {
    server.use(http.get(`${API_URL}/me`, resolver));
    await expect(getMe()).rejects.toThrow(message);
  });
});
