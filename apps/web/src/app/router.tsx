import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { LandingPage } from '@/features/landing/LandingPage';
import { ErrorFallback } from './ErrorFallback';
import { PageLoading } from './PageLoading';

/** Only the landing page is in the first download. Every other page loads when it is visited. */
export const routes: RouteObject[] = [
  {
    ErrorBoundary: ErrorFallback,
    HydrateFallback: PageLoading,
    children: [
      { path: '/', Component: LandingPage },
      {
        path: '/privacy',
        lazy: async () => ({
          Component: (await import('@/features/legal/pages/PrivacyPage')).PrivacyPage,
        }),
      },
      {
        path: '/terms',
        lazy: async () => ({
          Component: (await import('@/features/legal/pages/TermsPage')).TermsPage,
        }),
      },
      {
        path: '/delete-account',
        lazy: async () => ({
          Component: (await import('@/features/legal/pages/DeleteAccountPage')).DeleteAccountPage,
        }),
      },
      {
        lazy: async () => ({ Component: (await import('./AccountRoot')).AccountRoot }),
        children: [
          {
            path: '/sign-in/*',
            lazy: async () => ({
              Component: (await import('@/features/auth/SignInPage')).SignInPage,
            }),
          },
          {
            path: '/sign-up/*',
            lazy: async () => ({
              Component: (await import('@/features/auth/SignUpPage')).SignUpPage,
            }),
          },
          {
            path: '/app',
            lazy: async () => ({ Component: (await import('./RequireAuth')).RequireAuth }),
            children: [
              {
                lazy: async () => ({ Component: (await import('./AppLayout')).AppLayout }),
                children: [
                  {
                    index: true,
                    lazy: async () => ({
                      Component: (await import('@/features/home/HomePage')).HomePage,
                    }),
                  },
                  {
                    path: 'welcome',
                    lazy: async () => ({
                      Component: (await import('@/features/onboarding/WelcomePage')).WelcomePage,
                    }),
                  },
                  {
                    path: 'wardrobe',
                    lazy: async () => ({
                      Component: (await import('@/features/wardrobe/pages/WardrobePage'))
                        .WardrobePage,
                    }),
                  },
                  {
                    path: 'wardrobe/deleted',
                    lazy: async () => ({
                      Component: (await import('@/features/wardrobe/pages/DeletedItemsPage'))
                        .DeletedItemsPage,
                    }),
                  },
                  {
                    path: 'wardrobe/:itemId',
                    lazy: async () => ({
                      Component: (await import('@/features/wardrobe/pages/ItemPage')).ItemPage,
                    }),
                  },
                  {
                    path: 'recommend',
                    lazy: async () => ({
                      Component: (await import('@/features/recommend/pages/RecommendPage'))
                        .RecommendPage,
                    }),
                  },
                  {
                    path: 'recommend/:recommendationId',
                    lazy: async () => ({
                      Component: (await import('@/features/recommend/pages/AnswerPage')).AnswerPage,
                    }),
                  },
                  {
                    path: 'history',
                    lazy: async () => ({
                      Component: (await import('@/features/history/pages/HistoryPage')).HistoryPage,
                    }),
                  },
                  {
                    path: 'profile',
                    lazy: async () => ({
                      Component: (await import('@/features/settings/pages/ProfilePage'))
                        .ProfilePage,
                    }),
                  },
                ],
              },
            ],
          },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes);
