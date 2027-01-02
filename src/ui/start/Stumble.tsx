import type { ReactNode } from 'react';
import { Component } from 'react';
import { text } from '../../game/content/de.ts';

/** In the words of the browser, for whoever looks into it. */
export const wordsOf = (error: unknown): string =>
  error instanceof Error ? `${error.name}: ${error.message}` : String(error);

/** What is shown instead of a frozen picture after an error, with a way on. */
export function Stumble({ detail, children }: { detail: string; children: ReactNode }) {
  return (
    <main className="screen stumble">
      <div className="content" role="alert">
        <h1>{text('stumble.title')}</h1>
        {children}
        <p className="note">{text('stumble.detail', { detail })}</p>
      </div>
    </main>
  );
}

export const ReloadButton = () => (
  <button
    type="button"
    className="primary"
    onClick={() => {
      // Back to the menu, since what has just failed might fail again.
      window.history.replaceState(window.history.state, '', '#/');
      window.location.reload();
    }}
  >
    {text('stumble.reload')}
  </button>
);

/** Nothing of the page is left to go on with. A new start of it helps. */
export function FreshStart({ detail }: { detail: string }) {
  return (
    <Stumble detail={detail}>
      <p>{text('stumble.fresh')}</p>
      <div className="actions">
        <ReloadButton />
      </div>
    </Stumble>
  );
}

/** Catches errors of the screens themselves. React would leave an empty page. */
export class Boundary extends Component<{ children: ReactNode }, { detail?: string }> {
  override state: { detail?: string } = {};
  static getDerivedStateFromError(error: unknown) {
    return { detail: wordsOf(error) };
  }
  override render() {
    const { detail } = this.state;
    return detail === undefined ? this.props.children : <FreshStart detail={detail} />;
  }
}
