import { beforeEach, expect, it, vi } from 'vitest';
import { createClerkAuth } from '../src/auth/clerk-auth.ts';

const users = vi.hoisted(() => ({ getUser: vi.fn(), deleteUser: vi.fn() }));
vi.mock('@clerk/express', () => ({
  createClerkClient: () => ({ users }),
  clerkMiddleware: () => vi.fn(),
  getAuth: vi.fn(),
}));

const auth = createClerkAuth({ CLERK_PUBLISHABLE_KEY: 'pk_test_x', CLERK_SECRET_KEY: 'sk_test_x' });
/** Clerk throws errors that carry the status of its answer. */
const answer = (status: number) => Object.assign(new Error('Clerk'), { status });

beforeEach(() => {
  users.getUser.mockReset();
  users.deleteUser.mockReset();
});

it('answers 401 for a session whose account was deleted, and makes no new user', async () => {
  users.getUser.mockRejectedValue(answer(404));
  await expect(auth.fetchProfile('user_gone')).rejects.toMatchObject({ status: 401 });
  users.getUser.mockRejectedValue(answer(500));
  await expect(auth.fetchProfile('user_a')).rejects.toMatchObject({ status: 500 });
});

it('deletes a sign-in, also when it is gone already, and reports real failures', async () => {
  users.deleteUser.mockResolvedValueOnce({});
  await auth.deleteUser('user_a');
  expect(users.deleteUser).toHaveBeenCalledExactlyOnceWith('user_a');
  users.deleteUser.mockRejectedValueOnce(answer(404));
  await expect(auth.deleteUser('user_a')).resolves.toBeUndefined();
  users.deleteUser.mockRejectedValueOnce(answer(500));
  await expect(auth.deleteUser('user_a')).rejects.toThrow('Clerk');
});
