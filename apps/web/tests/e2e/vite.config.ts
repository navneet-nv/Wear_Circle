import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import base from '../../vite.config.ts';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** The website as it is built for production, with a stand-in for sign-in. */
export default mergeConfig(
  base,
  defineConfig({
    root: here('../..'),
    // Away from the .env file with the settings of the real app. These come from Playwright.
    envDir: here('.'),
    resolve: { alias: { '@clerk/react': here('./clerk-stand-in.tsx') } },
    build: { outDir: here('../../dist/e2e'), emptyOutDir: true },
    preview: { port: 5273, strictPort: true },
  }),
);
