export type Season = 'Blattfrische' | 'Blattgrüne' | 'Blattfall' | 'Blattleere'
export type Activity = 'mentor' | 'hunt' | 'boundary' | 'deliver' | 'rest'

export type GameState = {
  day: number
  mentorMet: boolean
  mentorTrust: number
  preyCaught: number
  preyDelivered: number
  hasHuntedToday: boolean
  hasDeliveredToday: boolean
  boundarySecured: boolean
  boundaryCheckedToday: boolean
  memories: string[]
}

export const INITIAL_GAME_STATE: GameState = {
  day: 1,
  mentorMet: false,
  mentorTrust: 0,
  preyCaught: 0,
  preyDelivered: 0,
  hasHuntedToday: false,
  hasDeliveredToday: false,
  boundarySecured: false,
  boundaryCheckedToday: false,
  memories: [],
}

const SEASONS: Season[] = ['Blattfrische', 'Blattgrüne', 'Blattfall', 'Blattleere']

export function getSeason(day: number): Season {
  const seasonIndex = Math.floor((Math.max(1, day) - 1) / 7) % SEASONS.length
  return SEASONS[seasonIndex]
}

export function getTutorialProgress(state: GameState) {
  const completed = [
    state.mentorMet,
    state.preyCaught > 0,
    state.boundarySecured,
    state.preyDelivered > 0,
  ].filter(Boolean).length

  return { completed, total: 4 }
}

function remember(state: GameState, memory: string): string[] {
  return [...state.memories, memory].slice(-8)
}

export function completeActivity(state: GameState, activity: Activity): GameState {
  switch (activity) {
    case 'mentor':
      if (state.mentorMet) return state
      return {
        ...state,
        mentorMet: true,
        mentorTrust: Math.min(2, state.mentorTrust + 1),
        memories: remember(state, 'Du hast Eichenblick im Lager kennengelernt.'),
      }
    case 'hunt':
      if (state.hasHuntedToday) return state
      return {
        ...state,
        hasHuntedToday: true,
        preyCaught: state.preyCaught + 1,
        memories: remember(state, 'Mit einer Maus kehrst du von deiner ersten Jagd zurück.'),
      }
    case 'boundary':
      if (state.boundaryCheckedToday) return state
      return {
        ...state,
        boundarySecured: true,
        boundaryCheckedToday: true,
        mentorTrust: state.boundarySecured ? state.mentorTrust : Math.min(2, state.mentorTrust + 1),
        memories: state.boundarySecured
          ? state.memories
          : remember(state, 'Du hast die Clangrenze geprüft und gesichert.'),
      }
    case 'deliver':
      if (!state.hasHuntedToday || state.hasDeliveredToday) return state
      return {
        ...state,
        hasDeliveredToday: true,
        preyDelivered: state.preyDelivered + 1,
        memories: remember(state, 'Deine Beute ist im Frischbeutehaufen.'),
      }
    case 'rest':
      if (!state.hasDeliveredToday) return state
      return {
        ...state,
        day: state.day + 1,
        hasHuntedToday: false,
        hasDeliveredToday: false,
        boundaryCheckedToday: false,
        memories: remember(state, 'Ein neuer Morgen bricht über dem Lager an.'),
      }
  }
}
