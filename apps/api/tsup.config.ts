import { defineConfig } from 'tsup';

export default defineConfig({
  entry: [
    'src/server.ts',
    'src/worker.ts',
    'src/scripts/sync-indexes.ts',
    'src/scripts/create-vector-index.ts',
  ],
  format: ['esm'],
  target: 'node26',
  sourcemap: true,
  clean: true,
  // packages/shared is TypeScript source, so it is compiled into the bundle
  noExternal: ['@wearcircle/shared'],
});
