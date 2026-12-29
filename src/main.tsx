import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { createCanvasHost } from './app/canvas-host.ts';
import './ui/base.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');

const host = createCanvasHost(async () => (await import('./game/presentation/stage.ts')).openStage);

createRoot(root).render(
  <StrictMode>
    <App host={host} />
  </StrictMode>,
);
