import { describe, expect, it } from 'vitest'

import { calculateTarget, determineMatchResult } from '../inningsRules'
import type { InningsState } from '../types'

describe('innings rules', () => {
  it('sets the target to one more than the first innings score', () => {
    expect(calculateTarget(191)).toBe(192)
  })

  it('declares the chasing side the winner after reaching the target', () => {
    const first = innings({ number: 1, score: 10, battingTeamId: 'team-a' })
    const second = innings({
      number: 2,
      score: 11,
      target: 11,
      battingTeamId: 'team-b',
      bowlingTeamId: 'team-a',
    })

    expect(determineMatchResult(first, second)).toEqual({
      outcome: 'win',
      winnerTeamId: 'team-b',
      firstInningsScore: 10,
      secondInningsScore: 11,
    })
  })

  it('declares a tie only when the completed chase is exactly level', () => {
    const first = innings({ number: 1, score: 10, battingTeamId: 'team-a' })
    const second = innings({
      number: 2,
      score: 10,
      target: 11,
      battingTeamId: 'team-b',
      bowlingTeamId: 'team-a',
    })

    expect(determineMatchResult(first, second)).toEqual({
      outcome: 'tie',
      winnerTeamId: null,
      firstInningsScore: 10,
      secondInningsScore: 10,
    })
  })

  it('declares the first batting side the winner when the chase falls short', () => {
    const first = innings({ number: 1, score: 10, battingTeamId: 'team-a' })
    const second = innings({
      number: 2,
      score: 9,
      target: 11,
      battingTeamId: 'team-b',
      bowlingTeamId: 'team-a',
    })

    expect(determineMatchResult(first, second).winnerTeamId).toBe('team-a')
  })
})

function innings(overrides: Partial<InningsState>): InningsState {
  return {
    number: 1,
    battingTeamId: 'team-a',
    bowlingTeamId: 'team-b',
    score: 0,
    wickets: 0,
    target: null,
    usedBattingCardIds: [],
    usedBowlingCardIds: [],
    log: [],
    status: 'complete',
    endReason: 'allBattingCardsUsed',
    ...overrides,
  }
}
