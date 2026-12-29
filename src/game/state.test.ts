import { describe, expect, it } from 'vitest'
import { completeActivity, getSeason, INITIAL_GAME_STATE } from './state'

describe('clan game progression', () => {
  it('lets the player build trust and remembers completed milestones once', () => {
    const mentored = completeActivity(INITIAL_GAME_STATE, 'mentor')
    const secured = completeActivity(mentored, 'boundary')

    expect(mentored.mentorTrust).toBe(1)
    expect(completeActivity(mentored, 'mentor')).toBe(mentored)
    expect(secured.mentorTrust).toBe(2)
    expect(completeActivity(secured, 'boundary')).toBe(secured)
    expect(secured.memories).toHaveLength(2)
  })

  it('requires a hunt before delivering prey and starts a fresh day after resting', () => {
    expect(completeActivity(INITIAL_GAME_STATE, 'deliver')).toBe(INITIAL_GAME_STATE)

    const hunted = completeActivity(INITIAL_GAME_STATE, 'hunt')
    const delivered = completeActivity(hunted, 'deliver')
    const rested = completeActivity(delivered, 'rest')

    expect(delivered.preyCaught - delivered.preyDelivered).toBe(0)
    expect(completeActivity(delivered, 'deliver')).toBe(delivered)
    expect(rested.day).toBe(2)
    expect(rested.hasHuntedToday).toBe(false)
    expect(completeActivity(rested, 'hunt').preyCaught).toBe(2)
  })

  it('cycles through the four seasons in seven-day spans', () => {
    expect([1, 8, 15, 22, 29].map(getSeason)).toEqual([
      'Blattfrische',
      'Blattgrüne',
      'Blattfall',
      'Blattleere',
      'Blattfrische',
    ])
  })
})
