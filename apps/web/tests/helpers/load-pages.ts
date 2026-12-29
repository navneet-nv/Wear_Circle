import type { RouteObject } from 'react-router';
import { beforeAll } from 'vitest';
import { routes } from '../../src/app/router';

/** Puts each page straight into its route, in place of the function that loads it. */
async function load(list: RouteObject[]): Promise<void> {
  for (const route of list) {
    if (typeof route.lazy === 'function') {
      Object.assign(route, await route.lazy());
      delete route.lazy;
    }
    if (route.children) await load(route.children);
  }
}

/**
 * For tests of the whole app. Its pages load on demand, and Vitest asks its main process for each of
 * them, every time. On a busy machine that takes longer than a test waits for a page to appear.
 */
export function loadPagesFirst(): void {
  beforeAll(() => load(routes), 60_000);
}
