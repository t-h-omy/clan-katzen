import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { createCanvasHost } from './app/canvas-host.ts';
import { WebSound } from './game/presentation/sound/player.ts';
import { Boundary } from './ui/start/Stumble.tsx';
import './ui/base.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');

const host = createCanvasHost(async () => (await import('./game/presentation/stage.ts')).openStage);
/** It stays for as long as the page does. */
const sound = new WebSound();

createRoot(root).render(
  <StrictMode>
    <Boundary>
      <App host={host} sound={sound} />
    </Boundary>
  </StrictMode>,
);
