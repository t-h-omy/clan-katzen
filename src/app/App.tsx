import { useEffect, useRef, useState } from 'react';
import { de } from '../game/content/de.ts';
import type { CanvasHost } from './canvas-host.ts';

export function App({ host }: { host: CanvasHost }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const parent = stageRef.current;
    if (!parent) return;
    let active = true;
    const mount = host.mount(parent, () => undefined);
    mount.opened.catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      void mount.release();
    };
  }, [host]);

  return (
    <>
      <div ref={stageRef} className="stage" />
      <main className="title">
        <h1>{de['app.title']}</h1>
        <p>{de['app.tagline']}</p>
        {failed && <p role="alert">{de['app.stageFailed']}</p>}
      </main>
    </>
  );
}
