import type { Balance } from '../core/balance.ts';
import { quantize, STEP_MS } from '../core/clock.ts';
import type { FactDraft } from '../core/commands.ts';
import type { PortalDef } from '../core/content.ts';
import { reached } from '../core/levels.ts';
import type { GameState, NpcState, PlayerState, Vec2, ZoneId } from '../core/state.ts';
import { fits, tileAt } from '../world/grid.ts';
import { isInTrigger, isLeaving, NORMALS, seatsOf } from '../world/portals.ts';
import { slide } from '../world/slide.ts';
import type { World } from '../world/world.ts';
import type { HeldInput, Phase } from './session.ts';

export const MAX_COMPANIONS = 2;
const SECONDS = STEP_MS / 1000;

/** False while a zone is locked or its data is missing. */
export type IsOpen = (state: Readonly<GameState>, zone: ZoneId) => boolean;

export { isOpenZone } from '../core/tracking.ts';

export function maxStamina({ skills }: PlayerState, { needs, progress }: Balance): number {
  const level = reached(skills.combat.xp, progress.xpLevels);
  return needs.maxStamina + needs.staminaPerCombatLevel * (level - 1);
}

export function companionsOf({ npcs }: Readonly<GameState>): NpcState[] {
  return Object.values(npcs)
    .filter(({ binding }) => binding?.kind === 'companion')
    .sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** The zone that is still closed, behind the passage in which the player stands. */
export function closedZone(
  state: Readonly<GameState>,
  world: World,
  isOpen: IsOpen,
): ZoneId | undefined {
  const { pos } = state.player;
  const portal = world.portals.find(
    (def) => def.zone === pos.zone && isInTrigger(def, world.grids[pos.zone], pos),
  );
  const zone = world.portals.find(({ id }) => id === portal?.to)?.zone;
  return zone && !isOpen(state, zone) ? zone : undefined;
}

/** The whole party on the other side, or undefined. Changes nothing itself. */
function cross(
  state: Readonly<GameState>,
  portal: PortalDef,
  world: World,
  isOpen: IsOpen,
  radius: number,
): Pick<GameState, 'player' | 'npcs' | 'world'> | undefined {
  const landing = world.portals.find(({ id }) => id === portal.to);
  if (landing?.to !== portal.id || !isOpen(state, landing.zone)) return undefined;
  const { zone } = landing;
  // Whoever has been left behind elsewhere waits there, so the player can fetch them.
  const party = companionsOf(state).filter(({ pos }) => pos.zone === portal.zone);
  if (party.length > MAX_COMPANIONS || party.some(({ hp }) => hp <= 0)) return undefined;
  const grid = world.grids[zone];
  const [seat, ...others] = seatsOf(landing, grid);
  if ([seat, ...others].some((point) => !fits(grid, point, radius))) return undefined;

  const outward = NORMALS[landing.side];
  // Zero minus zero avoids a negative zero, which a saved game would not keep.
  const facing = { x: 0 - outward.x, y: 0 - outward.y };
  const npcs = { ...state.npcs };
  party.forEach((npc, index) => {
    const pos = { zone, ...(others[index] ?? seat) };
    const arrived: NpcState = { ...npc, facing, gait: 'idle', pos };
    delete arrived.follow;
    npcs[npc.id] = arrived;
  });
  const zones = { ...state.world.zones, [zone]: { ...state.world.zones[zone], visited: true } };
  const updatedWorld = { ...state.world, zones };
  if (portal.zone === 'camp' && zone !== 'camp') {
    updatedWorld.outsideSinceStep = state.world.activeStep + 1;
  } else if (zone === 'camp') {
    delete updatedWorld.outsideSinceStep;
  }
  return {
    player: { ...state.player, facing, pos: { zone, ...seat } },
    npcs,
    world: updatedWorld,
  };
}

/** Speed, stamina, collision and passages of the player. */
export function createMotion(world: World, balance: Balance, isOpen: IsOpen): Phase {
  const { movement, needs } = balance;

  const gaitOf = (player: PlayerState, { move, sprint, crouch }: HeldInput) => {
    const length = Math.sqrt(move.x * move.x + move.y * move.y);
    const winded = sprint && player.winded;
    const isExhausted = player.energy <= 0;
    if (length < movement.deadzone) {
      return { gait: crouch && !isExhausted ? ('crouch' as const) : ('idle' as const), winded };
    }
    const direction: Vec2 = { x: quantize(move.x / length), y: quantize(move.y / length) };
    if (isExhausted) return { gait: 'walk' as const, winded, direction, speed: movement.exhausted };
    if (crouch) return { gait: 'crouch' as const, winded, direction, speed: movement.crouch };
    if (sprint && !winded && player.stamina > 0) {
      return { gait: 'sprint' as const, winded, direction, speed: movement.sprint };
    }
    return { gait: 'walk' as const, winded, direction, speed: movement.walk };
  };

  return (state, { held: input }) => {
    const { player } = state;
    const grid = world.grids[player.pos.zone];
    // In the middle of a jump the paws do not answer.
    const held = player.action?.kind === 'pounce' ? { ...input, move: { x: 0, y: 0 } } : input;
    const { gait, direction, speed = 0, ...mode } = gaitOf(player, held);
    let { winded } = mode;

    let to: Vec2 = player.pos;
    if (direction) {
      const carried = Math.min(movement.maxCarryPenalty, movement.perPiece * player.prey.length);
      const water = grid.shallow[tileAt(grid, player.pos)] === 1 ? movement.shallowWater : 1;
      const nose = player.scent.isOn ? movement.scent : 1;
      const length =
        speed * (1 - carried) * movement.injury[player.injury] * water * nose * SECONDS;
      const move = { x: direction.x * length, y: direction.y * length };
      to = slide(grid, player.pos, move, movement.radius);
    }
    const [dx, dy] = [to.x - player.pos.x, to.y - player.pos.y];
    const distance = quantize(Math.sqrt(dx * dx + dy * dy));

    let { stamina, regenAtStep } = player;
    if (gait === 'sprint' && distance > 0) {
      stamina = Math.max(0, quantize(stamina - needs.sprintPerSecond * SECONDS));
      regenAtStep = state.world.activeStep + needs.regenDelayMs / STEP_MS;
      // An empty sprint needs a new press, otherwise it would stutter.
      winded = stamina === 0;
    } else if (state.world.activeStep >= regenAtStep) {
      const tired = player.energy < needs.tiredEnergy ? needs.tiredRegen : 1;
      const gained = stamina + needs.staminaRegen * tired * SECONDS;
      stamina = Math.max(stamina, Math.min(maxStamina(player, balance), quantize(gained)));
    }

    const moved: PlayerState = {
      ...player,
      pos: { ...player.pos, x: to.x, y: to.y },
      facing: direction ?? player.facing,
      gait,
      stamina,
      regenAtStep,
      winded,
    };
    const facts: FactDraft[] =
      distance > 0 ? [{ type: 'moved', actor: 'player', payload: { distance } }] : [];
    const portal =
      direction &&
      world.portals.find(
        (def) => def.zone === player.pos.zone && isLeaving(def, grid, to, direction),
      );
    const crossed =
      portal && cross({ ...state, player: moved }, portal, world, isOpen, movement.radius);
    if (!portal || !crossed) return { patch: { player: moved }, facts };
    facts.push({
      type: 'zoneEntered',
      actor: 'player',
      payload: { zone: crossed.player.pos.zone, portalId: portal.id },
    });
    return { patch: crossed, facts };
  };
}
