import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: './tests/helpers/global-setup.ts',
    // The first run downloads a MongoDB binary
    hookTimeout: 30_000,
    // Using up a daily limit takes many requests, which are slow on a busy machine
    testTimeout: 15_000,
  },
});
