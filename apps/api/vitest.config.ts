import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: './tests/helpers/global-setup.ts',
    // The first run downloads a MongoDB binary
    hookTimeout: 30_000,
  },
});
