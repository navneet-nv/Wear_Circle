import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { SignInPage } from '@/features/auth/SignInPage';
import { SignUpPage } from '@/features/auth/SignUpPage';
import { HistoryPage } from '@/features/history/HistoryPage';
import { HomePage } from '@/features/home/HomePage';
import { LandingPage } from '@/features/landing/LandingPage';
import { RecommendPage } from '@/features/recommend/RecommendPage';
import { ProfilePage } from '@/features/settings/ProfilePage';
import { WardrobePage } from '@/features/wardrobe/WardrobePage';
import { AppLayout } from './AppLayout';
import { ErrorFallback } from './ErrorFallback';
import { RequireAuth } from './RequireAuth';

export const routes: RouteObject[] = [
  {
    errorElement: <ErrorFallback />,
    children: [
      { path: '/', element: <LandingPage /> },
      { path: '/sign-in/*', element: <SignInPage /> },
      { path: '/sign-up/*', element: <SignUpPage /> },
      {
        path: '/app',
        element: <RequireAuth />,
        children: [
          {
            element: <AppLayout />,
            children: [
              { index: true, element: <HomePage /> },
              { path: 'wardrobe', element: <WardrobePage /> },
              { path: 'recommend', element: <RecommendPage /> },
              { path: 'history', element: <HistoryPage /> },
              { path: 'profile', element: <ProfilePage /> },
            ],
          },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes);
