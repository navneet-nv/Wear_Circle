import { Router } from 'express';
import packageJson from '../../../package.json' with { type: 'json' };
import { AppError } from '../../lib/errors.ts';

export function createHealthRouter(isReady: () => boolean): Router {
  const router = Router();

  // Liveness: the process is up. Never checks dependencies.
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', version: packageJson.version, uptime: process.uptime() });
  });

  // Readiness: this instance can serve traffic right now.
  router.get('/ready', (_req, res) => {
    if (!isReady()) {
      throw new AppError({
        status: 503,
        code: 'not-ready',
        title: 'Service unavailable',
        detail: 'The service is not ready yet.',
      });
    }
    res.json({ status: 'ready' });
  });

  return router;
}
