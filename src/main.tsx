import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { createCanvasHost } from './app/canvas-host.ts';
import { createVisits } from './app/visits.ts';
import { WebSound } from './game/presentation/sound/player.ts';
import { Boundary } from './ui/start/Stumble.tsx';
import './ui/base.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');

const host = createCanvasHost(async () => (await import('./game/presentation/stage.ts')).openStage);
/** These stay for as long as the page does. */
const sound = new WebSound();
const visits = createVisits(window);

createRoot(root).render(
  <StrictMode>
    <Boundary>
      <App host={host} sound={sound} visits={visits} />
    </Boundary>
  </StrictMode>,
);
