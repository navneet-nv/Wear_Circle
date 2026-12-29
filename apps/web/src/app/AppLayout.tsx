import { UserButton } from '@clerk/react';
import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router';
import { UploadProvider } from '@/features/wardrobe/components/UploadProvider';
import { cn } from '@/lib/utils';
import { ConsentGate } from './ConsentGate';
import { NAV_ITEMS } from './nav-items';
import { OfflineBanner } from './OfflineBanner';
import { UpdateBanner } from './UpdateBanner';

export function AppLayout() {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)] md:grid-rows-[auto_auto_1fr]">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-background focus:p-3"
      >
        Skip to content
      </a>
      <header className="flex h-16 items-center justify-between px-4 md:col-span-2 md:px-6">
        <Link to="/app" viewTransition className="display py-2 text-3xl text-primary">
          WearCircle
        </Link>
        <UserButton />
      </header>

      <div className="md:col-span-2">
        <OfflineBanner />
        <UpdateBanner />
      </div>
      {/* One nav for both layouts: a bar at the bottom on phones, a sidebar from md up */}
      <nav
        aria-label="Main"
        data-main-menu
        className="fixed inset-x-0 bottom-0 z-10 border-t bg-background pb-[env(safe-area-inset-bottom)] md:static md:border-t-0 md:p-3"
      >
        <ul className="flex md:flex-col md:gap-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <li key={to} className="flex-1 md:flex-none">
              <NavLink
                to={to}
                viewTransition
                className={({ isActive }) =>
                  cn(
                    'group flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-medium -outline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-ring md:min-h-12 md:flex-row md:justify-start md:gap-3 md:rounded-full md:px-4 md:text-base',
                    isActive
                      ? 'font-bold text-primary md:bg-accent md:text-accent-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )
                }
              >
                <span className="grid h-8 w-14 place-items-center rounded-full transition-colors group-aria-[current=page]:bg-accent md:w-auto md:group-aria-[current=page]:bg-transparent">
                  <Icon aria-hidden className="size-5" />
                </span>
                <span className="md:pt-1">{label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <main id="content" tabIndex={-1} className="px-4 pt-2 pb-28 outline-none md:px-6 md:pb-8">
        <UploadProvider>
          <ConsentGate>
            <Outlet />
          </ConsentGate>
        </UploadProvider>
      </main>
      {/* A new page starts at the top; "Back" returns to the same place in the wardrobe */}
      <ScrollRestoration />
    </div>
  );
}
