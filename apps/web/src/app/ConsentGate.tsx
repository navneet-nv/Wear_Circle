import { hasAgreed } from '@wearcircle/shared';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { useMe } from '@/features/home/use-me';
import { ConsentPage } from '@/features/legal/pages/ConsentPage';

/** The welcome steps ask themselves, and nobody has to agree to get or delete their data. */
const OPEN = ['/app/welcome', '/app/profile'];

/** Nobody uses WearCircle without having agreed to the current text. Links work again afterwards. */
export function ConsentGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  // The page loads at the same time, because nearly everybody has agreed
  const { data: me } = useMe();
  if (!me || hasAgreed(me) || OPEN.includes(pathname)) return children;
  // The home page sends new users to the welcome steps
  if (pathname === '/app' && !me.onboardingCompletedAt) return children;
  return <ConsentPage me={me} />;
}
