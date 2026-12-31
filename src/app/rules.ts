import { balance } from '../game/balance/config.ts';
import { content } from '../game/content/index.ts';
import type { GameState } from '../game/core/state.ts';
import { createCampLife, settleCats } from '../game/ai/camp.ts';
import { createFollowing } from '../game/ai/follow.ts';
import { calendarTasks, createBoundary, createClock } from '../game/systems/calendar.ts';
import { createAchievements } from '../game/systems/achievements.ts';
import { createBonds } from '../game/systems/bonds.ts';
import { createCollecting } from '../game/systems/collecting.ts';
import { firstOf, inOrder, onlyNew } from '../game/systems/compose.ts';
import { createDiscovery } from '../game/systems/discovery.ts';
import { createFood } from '../game/systems/food.ts';
import type { MealForecast } from '../game/systems/forecast.ts';
import { forecastMeal } from '../game/systems/forecast.ts';
import { createHerbs } from '../game/systems/herbs.ts';
import { huntingGrounds } from '../game/systems/hunters.ts';
import { createMotion, isOpenZone } from '../game/systems/motion.ts';
import { createNeeds } from '../game/systems/needs.ts';
import { beginSupply } from '../game/systems/new-game.ts';
import { createQuests } from '../game/systems/quests.ts';
import { createResting } from '../game/systems/rest.ts';
import type { Rules } from '../game/systems/session.ts';
import { createSupply } from '../game/systems/supply.ts';
import { createTalks } from '../game/systems/talk.ts';
import { createTracking } from '../game/systems/tracking.ts';
import { createWorld } from '../game/world/world.ts';

export const world = createWorld(content);
export const food = createFood(balance, content, world);
export const collecting = createCollecting(balance, content);
export const forecast = (state: Readonly<GameState>): MealForecast =>
  forecastMeal(state, state.tick, balance, content);
// The third lesson brings the first night of the training. Until then it stays locked.
export const resting = createResting(balance, content.pois);
export const quests = createQuests(content, balance);
export const talks = createTalks(content, balance, quests.lineOf);
export const campLife = createCampLife(content, world, balance, {
  speaker: talks.speaker,
  huntingGrounds: (day) => huntingGrounds(day, content),
});
const supply = createSupply(balance, content);
const herbs = createHerbs(balance, content);
const tracking = createTracking(content, balance.movement.interactionRange);
const discovery = createDiscovery(content.pois, balance.movement.discoveryRange);
const boundary = createBoundary(calendarTasks(balance), supply, herbs.tasks);

/** The rules of the running game, shared with headless tests and simulations. */
export const gameRules: Readonly<Rules> = {
  versions: { catalogVersion: content.version, balanceVersion: balance.version },
  movement: createMotion(world, balance, isOpenZone),
  ai: createFollowing(world, balance, campLife),
  interactions: inOrder(discovery, collecting.phase),
  clock: createClock(boundary),
  needs: createNeeds(balance),
  cleanup: tracking.cleanup,
  quests: onlyNew(
    inOrder(quests.rule, createBonds(balance), createAchievements(content.achievements)),
  ),
  modal: firstOf(tracking.modal, food.modal, herbs.modal, talks.modal, quests.modal),
  boundary,
  rest(state, mode, handlers) {
    const result = resting.rule(state, mode, handlers);
    if (!result || result.state.player.hp <= 0) return result;
    return { ...result, state: settleCats(result.state, campLife) };
  },
};

/** Only the food and the herbs of the clan. Everything else of the day has already happened. */
const supplyOnly = createBoundary(supply, herbs.tasks);
export const withSupply = (state: Readonly<GameState>): GameState =>
  beginSupply(state, supplyOnly, balance, content);
