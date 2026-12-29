import { text } from '../../game/content/de.ts';
import { Screen } from '../parts.tsx';

const SECTIONS = ['game', 'original', 'notice', 'license'] as const;

export function Credits({ onBack }: { onBack: () => void }) {
  return (
    <Screen
      title={text('credits.title')}
      footer={
        <button type="button" onClick={onBack}>
          {text('common.back')}
        </button>
      }
    >
      {SECTIONS.map((section) => (
        <section key={section}>
          <h2>{text(`credits.${section}Title`)}</h2>
          <p>{text(`credits.${section}`)}</p>
        </section>
      ))}
    </Screen>
  );
}
