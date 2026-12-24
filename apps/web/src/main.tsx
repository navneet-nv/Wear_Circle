import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { ConfigError } from './app/ConfigError';
import { ErrorBoundary } from './app/ErrorBoundary';
import './index.css';
import { parseWebEnv } from './lib/env';

const container = document.getElementById('root');
if (!container) throw new Error('index.html has no #root element');

const config = parseWebEnv(import.meta.env);

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      {config.ok ? <App env={config.env} /> : <ConfigError invalidKeys={config.invalidKeys} />}
    </ErrorBoundary>
  </StrictMode>,
);
