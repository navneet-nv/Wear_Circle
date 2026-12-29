import { CURRENT_POLICY, type Me, type ProblemDetails } from '@wearcircle/shared';

export const API_URL = 'http://api.test/api/v1';

export const me: Me = {
  id: '665000000000000000000001',
  email: 'asha@example.test',
  name: 'Asha',
  profile: { wardrobeSection: 'both', stylePrefs: [], avoidColors: [] },
  onboardingCompletedAt: '2026-12-25T00:05:00.000Z',
  consent: { acceptedAt: '2026-12-25T10:00:00.000Z', policyVersion: CURRENT_POLICY },
  createdAt: '2026-12-25T00:00:00.000Z',
};

export const problem = (status: number, detail: string): ProblemDetails => ({
  type: 'urn:wearcircle:problem:test',
  title: 'Test problem',
  status,
  detail,
  instance: '/api/v1/me',
});
