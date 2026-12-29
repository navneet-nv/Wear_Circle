import { startFullStack } from '../helpers/full-stack.ts';

// What the browser tests of apps/web talk to
await startFullStack({ name: 'wearcircle-e2e', port: 4100, webOrigin: 'http://localhost:5273' });
