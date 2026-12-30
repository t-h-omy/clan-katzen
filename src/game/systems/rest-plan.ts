import { tickAt, TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/clock.ts';
import type { RestMode } from '../core/commands.ts';
import { REST_MODES } from '../core/commands.ts';
import type { GameState } from '../core/state.ts';
import { calendarIntervals } from '../world/calendar.ts';

export type { RestMode };
export type RestPlan =
  | { ok: false; reason: 'unsafe' | 'tooEarly' | 'lesson' }
  | {
      ok: true;
      mode: RestMode;
      lessonReady: boolean;
      start: number;
      end: number;
      meetingDay?: number;
    };

/**
 * Validates and plans a rest without advancing state. Combat, actions,
 * setpieces and mandatory appointments have no state yet and must join this
 * check together with it. lessonReady must come from current quest state.
 */
export function planRest(
  state: Readonly<GameState>,
  mode: RestMode,
  lessonReady = false,
): RestPlan {
  const { player, tutorial, minuteOfDay, tick } = state;
  if (!REST_MODES.includes(mode) || player.pos.zone !== 'camp' || player.hp <= 0)
    return { ok: false, reason: 'unsafe' };
  // Before the hour counts: a lesson that is not finished never gets its night.
  if (mode === 'night' && tutorial.stage !== 'done') {
    const lesson = tutorial.stage;
    if (!['T03', 'T06'].includes(lesson) || !lessonReady) return { ok: false, reason: 'lesson' };
  }
  const daytime = minuteOfDay >= 360 && minuteOfDay < 1200;
  if (daytime && player.energy > 20) return { ok: false, reason: 'tooEarly' };
  if (mode === 'nap' && !daytime) return { ok: false, reason: 'tooEarly' };
  if (mode === 'gathering' && (state.day % 10 !== 0 || minuteOfDay < 360 || minuteOfDay >= 1290))
    return { ok: false, reason: 'tooEarly' };
  if (mode === 'gathering' && tutorial.stage !== 'done') return { ok: false, reason: 'lesson' };
  const dawn = (Math.floor(tick / TICKS_PER_DAY) + 1) * TICKS_PER_DAY;
  let end =
    mode === 'night' ? dawn : mode === 'nap' ? tick + 2 * TICKS_PER_HOUR : tickAt(state.day, 1290);
  // The tutorial clock cannot cross 20:00 or the day boundary on a nap.
  if (mode === 'nap' && tutorial.stage !== 'done') {
    const evening = Math.floor(tick / TICKS_PER_DAY) * TICKS_PER_DAY + 10_500;
    end = Math.min(end, evening);
  }
  if (end <= tick) return { ok: false, reason: 'lesson' };
  const meeting = [...calendarIntervals(tick, end)].find(({ boundary }) =>
    boundary?.tasks.includes('gatheringOpen'),
  );
  const ongoingMeeting =
    state.day % 10 === 0 && (minuteOfDay >= 1320 || minuteOfDay < 60) ? state.day : undefined;
  const meetingDay = ongoingMeeting ?? meeting?.boundary?.day;
  return {
    ok: true,
    mode,
    lessonReady,
    start: tick,
    end,
    ...(meetingDay === undefined ? {} : { meetingDay }),
  };
}
