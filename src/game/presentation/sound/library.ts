import type { Ambience, Cue, Material, Music, Tread } from '../../core/sound.ts';
import { AMBIENT } from './ambience.ts';
import { RECIPES, stepRecipe } from './effects.ts';
import type { SoundKey } from './keys.ts';
import { hertzOf, PIECES, read, secondsOf } from './score.ts';
import type { Take } from './tape.ts';
import { addRoom, createNoise, fadeOut, setPeak, Tape } from './tape.ts';

/** As loud as the loudest moment of a piece may be. */
const MUSIC_PEAK = 0.5;

function renderMusic(name: Music): Take {
  const piece = PIECES[name];
  const perBeat = 60 / piece.tempo;
  const tape = new Tape(secondsOf(piece), { isLoop: true });
  piece.parts.forEach(({ play, notes, gain, pan = 0 }, index) => {
    // Nobody plays exactly in time and equally loud.
    const human = createNoise(index + 1);
    read(notes, piece.beats).forEach(({ pitch, beat, beats }, number) => {
      const [early, loud] = [human(), human()];
      if (pitch === undefined) return;
      const bar = Math.floor(beat / piece.beats);
      play(tape, {
        at: Math.max(0, beat * perBeat + early * 0.008),
        seconds: beats * perBeat,
        hz: hertzOf(pitch),
        gain: gain * (1 + loud * 0.08) * (beat === bar * piece.beats ? 1.08 : 1),
        pan,
        seed: index * 1000 + number,
        damp: (bar + 1) * piece.beats * perBeat,
      });
    });
  });
  addRoom(tape, { wet: 0.3, isLoop: true });
  return setPeak(tape, MUSIC_PEAK);
}

function renderCue(cue: Cue, variant: number): Take {
  const [material, gait] = cue.split('.') as [Material, Tread | undefined];
  const { seconds, peak, wet, play } = gait
    ? stepRecipe(material, gait)
    : RECIPES[cue as keyof typeof RECIPES];
  const tape = new Tape(seconds);
  play(tape, variant);
  if (wet !== undefined) addRoom(tape, { wet, fade: 0.72 });
  fadeOut(tape, Math.min(0.08, seconds / 4));
  return setPeak(tape, peak);
}

/** Renders one sound. The same key always gives the same samples. */
export function render(key: SoundKey): Take {
  const [family, name = '', variant] = key.split('/');
  if (family === 'music') return renderMusic(name as Music);
  if (family === 'ambience') {
    const { peak, render: draw } = AMBIENT[name as Ambience];
    return setPeak(draw(), peak);
  }
  return renderCue(name as Cue, Number(variant));
}
