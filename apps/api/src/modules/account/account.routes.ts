import { Router, type RequestHandler } from 'express';
import type { RateLimiter } from '../../middleware/rate-limit.ts';
import { currentUser } from '../../middleware/require-user.ts';
import type { AccountService } from './account.service.ts';

const EXPORTS_PER_DAY = 3;

type AccountRouterDependencies = {
  account: AccountService;
  rateLimiter: Pick<RateLimiter, 'dailyQuota'>;
};

/** What people may ask for by law: a copy of their data, and its deletion. */
export function createAccountRouter({ account, rateLimiter }: AccountRouterDependencies): Router {
  const exportData: RequestHandler = async (req, res) => {
    const data = await account.exportData(currentUser(req).id);
    res.setHeader('Cache-Control', 'no-store').json(data);
  };
  const requestDeletion: RequestHandler = async (req, res) => {
    await account.requestDeletion(currentUser(req).id);
    res.status(202).json({});
  };

  const router = Router();
  router.get(
    '/me/export',
    rateLimiter.dailyQuota('export', EXPORTS_PER_DAY, 'downloads of your data'),
    exportData,
  );
  router.delete('/me', requestDeletion);
  return router;
}
