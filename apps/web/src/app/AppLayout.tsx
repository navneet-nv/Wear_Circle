import { UserButton } from '@clerk/react';
import { Link, NavLink, Outlet } from 'react-router';
import { cn } from '@/lib/utils';
import { NAV_ITEMS } from './nav-items';

export function AppLayout() {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[14rem_1fr] md:grid-rows-[auto_1fr]">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-background focus:p-3"
      >
        Skip to content
      </a>
      <header className="flex h-14 items-center justify-between border-b px-4 md:col-span-2">
        <Link to="/app" className="text-lg font-semibold text-primary">
          WearWise
        </Link>
        <UserButton />
      </header>

      {/* One nav for both layouts: a bar at the bottom on phones, a sidebar from md up */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-10 border-t bg-background pb-[env(safe-area-inset-bottom)] md:static md:border-t-0 md:border-r md:p-3"
      >
        <ul className="flex md:flex-col md:gap-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <li key={to} className="flex-1 md:flex-none">
              <NavLink
                to={to}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-14 flex-col items-center justify-center gap-1 text-xs outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-ring md:min-h-11 md:flex-row md:justify-start md:gap-3 md:rounded-md md:px-3 md:text-sm',
                    isActive
                      ? 'font-semibold text-primary md:bg-accent md:text-accent-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )
                }
              >
                <Icon aria-hidden className="size-5" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <main id="content" tabIndex={-1} className="px-4 pt-6 pb-24 outline-none md:px-8 md:pb-8">
        <Outlet />
      </main>
    </div>
  );
}
