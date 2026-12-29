import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { ErrorBoundary } from './app/ErrorBoundary';
import { createRouter } from './app/router';
import { listenForInstallOffer } from './features/install/install-offer';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('index.html has no #root element');

listenForInstallOffer();

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      <RouterProvider router={createRouter()} />
    </ErrorBoundary>
  </StrictMode>,
);
