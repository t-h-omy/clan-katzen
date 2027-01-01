import type { Balance } from '../core/balance.ts';
import { quantize, STEP_MS } from '../core/clock.ts';
import type { Place } from '../core/content.ts';
import type { GameState } from '../core/state.ts';
import { inOrder } from './compose.ts';
import { isNear } from './interaction.ts';
import { maxStamina } from './motion.ts';
import type { Phase, StepInput } from './session.ts';

type State = Readonly<GameState>;

export interface Drinking {
  phase: Phase;
  /** Why the cat cannot drink now. */
  refusal: (state: State) => 'busy' | 'tooFar' | undefined;
}

/** Two quiet seconds at the water. Whoever moves on has not drunk. */
export function createDrinking(balance: Balance, waters: readonly Place[]): Drinking {
  const { needs, movement } = balance;
  const isAtWater = (state: State) =>
    waters.some((water) => isNear(state, water, movement.interactionRange));
  const refusal: Drinking['refusal'] = (state) => {
    if (state.player.action) return 'busy';
    return isAtWater(state) ? undefined : 'tooFar';
  };

  const start: Phase = (state, { commands }) => {
    if (!commands.some(({ type }) => type === 'Drink') || refusal(state)) return undefined;
    const action = { kind: 'drink' as const, startStep: state.world.activeStep };
    return { patch: { player: { ...state.player, action } } };
  };
  const goOn: Phase = (state, { held: { move } }) => {
    const { action, ...player } = state.player;
    if (action?.kind !== 'drink') return undefined;
    const now = state.world.activeStep;
    const isMoving = move.x * move.x + move.y * move.y >= movement.deadzone * movement.deadzone;
    if (isMoving || !isAtWater(state)) return { patch: { player } };
    if (now + 1 - action.startStep < needs.drinkMs / STEP_MS) return undefined;
    const isTooSoon = now < player.drinkAtStep;
    const missing = Math.max(0, maxStamina(player, balance) - player.stamina);
    const gained = isTooSoon ? 0 : Math.min(needs.drinkStamina, missing);
    return {
      patch: {
        player: {
          ...player,
          stamina: quantize(player.stamina + gained),
          drinkAtStep: isTooSoon ? player.drinkAtStep : now + needs.drinkCooldownMs / STEP_MS,
        },
      },
      facts: [{ type: 'drank', actor: 'player', payload: { stamina: quantize(gained) } }],
    };
  };
  // In this order a drink has begun even for a cat that walks on in the same moment, so the
  // player hears that nothing has come of it.
  return { refusal, phase: inOrder<StepInput>(goOn, start) };
}
