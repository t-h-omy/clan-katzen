import { balance } from '../game/balance/config.ts';
import { content } from '../game/content/index.ts';
import type { GameState } from '../game/core/state.ts';
import { createFollowing } from '../game/ai/follow.ts';
import { calendarTasks, createBoundary, createClock } from '../game/systems/calendar.ts';
import { createCollecting } from '../game/systems/collecting.ts';
import { firstOf, inOrder } from '../game/systems/compose.ts';
import { createDiscovery } from '../game/systems/discovery.ts';
import { createFood } from '../game/systems/food.ts';
import type { MealForecast } from '../game/systems/forecast.ts';
import { forecastMeal } from '../game/systems/forecast.ts';
import { createHerbs } from '../game/systems/herbs.ts';
import { createMotion, isOpenZone } from '../game/systems/motion.ts';
import { createNeeds } from '../game/systems/needs.ts';
import { beginSupply } from '../game/systems/new-game.ts';
import { createResting } from '../game/systems/rest.ts';
import type { Rules } from '../game/systems/session.ts';
import { createSupply } from '../game/systems/supply.ts';
import { createTracking } from '../game/systems/tracking.ts';
import { createWorld } from '../game/world/world.ts';

export const world = createWorld(content);
export const food = createFood(balance, content, world);
export const collecting = createCollecting(balance, content);
export const forecast = (state: Readonly<GameState>): MealForecast =>
  forecastMeal(state, state.tick, balance, content);
// No lesson can be ready before the quest engine exists, so tutorial nights stay locked.
export const resting = createResting(balance, content.pois);
const supply = createSupply(balance, content);
const herbs = createHerbs(balance, content);
const tracking = createTracking(content, balance.movement.interactionRange);
const discovery = createDiscovery(content.pois, balance.movement.discoveryRange);
const boundary = createBoundary(calendarTasks(balance), supply, herbs.tasks);

/** The rules of the running game, shared with headless tests and simulations. */
export const gameRules: Readonly<Rules> = {
  versions: { catalogVersion: content.version, balanceVersion: balance.version },
  movement: createMotion(world, balance, isOpenZone),
  ai: createFollowing(world, balance),
  interactions: inOrder(discovery, collecting.phase),
  clock: createClock(boundary),
  needs: createNeeds(balance),
  cleanup: tracking.cleanup,
  modal: firstOf(tracking.modal, food.modal, herbs.modal),
  boundary,
  rest: resting.rule,
};

/** Only the food and the herbs of the clan. Everything else of the day has already happened. */
const supplyOnly = createBoundary(supply, herbs.tasks);
export const withSupply = (state: Readonly<GameState>): GameState =>
  beginSupply(state, supplyOnly, balance, content);
