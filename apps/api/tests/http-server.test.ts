import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it } from 'vitest';
import { createHttpServer } from '../src/lib/http-server.ts';

const server = createHttpServer((_req, res) => res.end('ok'));
afterEach(() => server.close());

it('tells the proxy that it keeps unused connections for two minutes', async () => {
  server.listen(0);
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const res = await fetch(`http://127.0.0.1:${port}`);
  expect(await res.text()).toBe('ok');
  expect(res.headers.get('keep-alive')).toBe('timeout=120');
});
