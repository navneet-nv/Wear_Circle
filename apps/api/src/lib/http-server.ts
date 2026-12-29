import { createServer, type RequestListener, type Server } from 'node:http';

const REQUEST_TIMEOUT_MS = 30_000;
/** Longer than any proxy keeps an unused connection. Node's own 5 seconds are far too short. */
const KEEP_ALIVE_MS = 120_000;

/**
 * The proxy of our host keeps connections open and uses them again. Whoever closes one first has to
 * be the proxy: a request that arrives while we are closing it gets no answer, and we never know.
 */
export function createHttpServer(app: RequestListener): Server {
  const server = createServer(app);
  server.requestTimeout = REQUEST_TIMEOUT_MS;
  server.keepAliveTimeout = KEEP_ALIVE_MS;
  return server;
}
