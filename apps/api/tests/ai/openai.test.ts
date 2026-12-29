import { ItemAnalysisSchema } from '@wearcircle/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { FAKE_ANALYSES } from '../../src/ai/fake-fixtures.ts';
import { createOpenAiProvider } from '../../src/ai/openai.ts';
import { parseEnv } from '../../src/config/env.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { validEnv } from '../helpers/test-app.ts';

// The real OpenAI package runs here. Only the network under it is fake.
const network = vi.fn<typeof fetch>();
const lines: string[] = [];
const logger = createLogger(
  { NODE_ENV: 'test', LOG_LEVEL: 'info' },
  { write: (line) => void lines.push(line) },
);
const env = { ...parseEnv(validEnv), EMBEDDING_DIMS: 3 };
const ai = createOpenAiProvider({ env, logger, fetch: network });

const Answer = z.strictObject({ city: z.string(), note: z.string().optional() });
const ask = (options: { timeoutMs?: number; endUser?: string } = {}) =>
  ai.generateJson({
    system: 'Find the city.',
    user: 'a private sentence',
    schema: Answer,
    timeoutMs: 5000,
    ...options,
  });

function reply(content: object, extra: object = {}): Response {
  return Response.json({
    id: 'resp_1',
    object: 'response',
    status: 'completed',
    output: [{ type: 'message', id: 'msg_1', role: 'assistant', content: [content] }],
    usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 },
    ...extra,
  });
}
const says = (text: string) => reply({ type: 'output_text', text, annotations: [] });
const fails = (status: number, code: string, message = 'details') =>
  Response.json({ error: { message, code, type: 'error' } }, { status });

type SentBody = Record<string, unknown> & { input: Record<string, unknown>[] };
const sent = (call: number) =>
  JSON.parse(z.string().parse(network.mock.calls[call]?.[1]?.body)) as SentBody;

beforeEach(() => {
  network.mockReset();
  lines.length = 0;
});

describe('generateJson', () => {
  it('returns the validated answer with its cost', async () => {
    network.mockResolvedValueOnce(says('{"city":"Silchar","note":null}'));
    expect(await ask()).toEqual({
      data: { city: 'Silchar' },
      model: 'text-model',
      tokensIn: 10,
      tokensOut: 5,
      latencyMs: expect.any(Number) as number,
    });
  });

  it('asks for a strict format and tells OpenAI not to keep the request', async () => {
    network.mockResolvedValueOnce(says('{"city":"Silchar","note":null}'));
    await ask({ endUser: 'user-1' });
    const body = sent(0);
    expect(body).toMatchObject({
      model: 'text-model',
      store: false,
      reasoning: { effort: 'none' },
      text: { format: { type: 'json_schema', strict: true } },
    });
    expect(body['safety_identifier']).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(body)).not.toContain('user-1');
  });

  it.each([
    ['broken JSON', '{"city":'],
    ['the wrong shape', '{"town":"Silchar"}'],
  ])('sends %s back once to be corrected', async (_label, text) => {
    network.mockResolvedValueOnce(says(text)).mockResolvedValueOnce(says('{"city":"Silchar"}'));
    const result = await ask();
    expect(result).toMatchObject({ data: { city: 'Silchar' }, tokensIn: 20, tokensOut: 10 });
    expect(sent(1).input.slice(-2)).toEqual([
      { role: 'assistant', content: text },
      { role: 'user', content: expect.stringContaining('breaks these rules') as string },
    ]);
  });

  it('gives up after two unusable answers', async () => {
    network.mockImplementation(() => Promise.resolve(says('{"town":"Silchar"}')));
    await expect(ask()).rejects.toMatchObject({ code: 'invalid_output', retryable: true });
    expect(network).toHaveBeenCalledTimes(2);
  });

  it.each([429, 500, 503])('retries once after %i', async (status) => {
    network
      .mockResolvedValueOnce(fails(status, 'busy'))
      .mockResolvedValueOnce(says('{"city":"Silchar"}'));
    expect((await ask()).data).toEqual({ city: 'Silchar' });
    expect(network).toHaveBeenCalledTimes(2);
  });

  it('stops after that one retry', async () => {
    network.mockImplementation(() => Promise.resolve(fails(503, 'busy')));
    await expect(ask()).rejects.toMatchObject({ code: 'unavailable', retryable: true });
    expect(network).toHaveBeenCalledTimes(2);
  });

  it('counts retries inside the time limit', async () => {
    network.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const startedAt = performance.now();
    await expect(ask({ timeoutMs: 150 })).rejects.toMatchObject({
      code: 'timeout',
      retryable: true,
    });
    expect(performance.now() - startedAt).toBeLessThan(1000);
  });

  it.each([
    [401, 'invalid_api_key', 'misconfigured'],
    [404, 'model_not_found', 'misconfigured'],
    [429, 'insufficient_quota', 'out_of_credit'],
    [400, 'invalid_image', 'rejected'],
  ])('explains %i %s without quoting the message', async (status, code, expected) => {
    network.mockImplementation(() =>
      Promise.resolve(fails(status, code, 'Incorrect API key provided: sk-abc***xyz')),
    );
    const error: unknown = await ask().catch((reason: unknown) => reason);
    expect(error).toMatchObject({ code: expected, retryable: false });
    expect(String(error)).toContain(String(status));
    expect(String(error)).not.toContain('sk-');
  });

  it('reports a refusal and a filtered answer as refused', async () => {
    network.mockResolvedValueOnce(reply({ type: 'refusal', refusal: 'I cannot help' }));
    await expect(ask()).rejects.toMatchObject({ code: 'refused', retryable: false });
    network.mockResolvedValueOnce(
      reply(
        { type: 'output_text', text: '{', annotations: [] },
        { status: 'incomplete', incomplete_details: { reason: 'content_filter' } },
      ),
    );
    await expect(ask()).rejects.toMatchObject({ code: 'refused' });
  });

  it('logs the cost, never the text', async () => {
    network.mockResolvedValueOnce(says('{"city":"Silchar"}'));
    await ask();
    expect(lines.join('')).toContain('"tokensIn":10');
    expect(lines.join('')).not.toMatch(/private sentence|Silchar|sk-fake/);
  });
});

describe('analyseImage', () => {
  const imageUrl = 'https://res.cloudinary.com/test/private-photo.jpg';
  const analyse = () =>
    ai.analyseImage({ imageUrl, prompt: 'Describe.', schema: ItemAnalysisSchema, timeoutMs: 5000 });
  const photo = (type = 'image/jpeg', bytes = 'photo-bytes') =>
    new Response(bytes, { headers: { 'content-type': type } });

  it('sends the photo itself, not its address', async () => {
    network
      .mockResolvedValueOnce(photo())
      .mockResolvedValueOnce(says(JSON.stringify(FAKE_ANALYSES.kurta)));
    const { data, model } = await analyse();
    expect(data.attributes?.category).toBe('kurta');
    expect(model).toBe('vision-model');

    const text = JSON.stringify(sent(1));
    expect(text).toContain(
      `data:image/jpeg;base64,${Buffer.from('photo-bytes').toString('base64')}`,
    );
    expect(text).not.toContain('private-photo');
  });

  it('catches a category from the wrong slot and has it corrected', async () => {
    const wrong = structuredClone(FAKE_ANALYSES.kurta);
    if (wrong.attributes) wrong.attributes.slot = 'footwear';
    network
      .mockResolvedValueOnce(photo())
      .mockResolvedValueOnce(says(JSON.stringify(wrong)))
      .mockResolvedValueOnce(says(JSON.stringify(FAKE_ANALYSES.kurta)));
    expect((await analyse()).data.attributes?.slot).toBe('top');
    expect(JSON.stringify(sent(2).input.at(-1))).toContain('does not belong to the chosen slot');
  });

  it.each([
    ['a missing photo', () => new Response('', { status: 404 }), 'image_unavailable'],
    ['a type the AI cannot read', () => photo('image/heic'), 'rejected'],
    ['an empty file', () => photo('image/jpeg', ''), 'rejected'],
  ])('does not call the AI for %s', async (_label, response, code) => {
    network.mockImplementation(() => Promise.resolve(response()));
    await expect(analyse()).rejects.toMatchObject({ code });
    expect(network).toHaveBeenCalledTimes(1);
  });
});

describe('embed', () => {
  const vectors = (...rows: { index: number; embedding: number[] }[]) =>
    Response.json({
      object: 'list',
      data: rows.map((row) => ({ object: 'embedding', ...row })),
      model: 'embedding-model',
      usage: { prompt_tokens: 4, total_tokens: 4 },
    });

  it('returns vectors in the order of the texts', async () => {
    network.mockResolvedValueOnce(
      vectors({ index: 1, embedding: [0, 1, 0] }, { index: 0, embedding: [1, 0, 0] }),
    );
    expect(await ai.embed(['first', 'second'], 'document')).toEqual([
      [1, 0, 0],
      [0, 1, 0],
    ]);
    expect(sent(0)).toMatchObject({ dimensions: 3, input: ['first', 'second'] });
  });

  it('refuses vectors of the wrong length, which would break the search index', async () => {
    network.mockResolvedValueOnce(vectors({ index: 0, embedding: [1, 0] }));
    await expect(ai.embed(['first'], 'query')).rejects.toMatchObject({ code: 'invalid_output' });
  });

  it('gives up after the time that the caller allows', async () => {
    network.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const call = ai.embed(['first'], 'query', { timeoutMs: 50 });
    await expect(call).rejects.toMatchObject({ code: 'timeout' });
  });

  it('makes no call for an empty list', async () => {
    expect(await ai.embed([], 'document')).toEqual([]);
    expect(network).not.toHaveBeenCalled();
  });
});
