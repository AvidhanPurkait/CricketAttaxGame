import { describe, expect, it } from 'vitest'

import { calculateTurnResult } from '../turnResolution'
import type { EngineCard } from '../types'

const batter: EngineCard = {
  id: 'batter',
  teamId: 'team-a',
  battingRating: 80,
  bowlingRating: 10,
  runs: 31,
}

describe('calculateTurnResult', () => {
  it('awards full runs without a wicket when batting wins', () => {
    const bowler = card({ bowlingRating: 79 })

    expect(calculateTurnResult(batter, bowler)).toEqual({
      resultType: 'battingWin',
      runsScored: 31,
      wicketFell: false,
    })
  })

  it('awards zero runs and a wicket when bowling wins', () => {
    const bowler = card({ bowlingRating: 81 })

    expect(calculateTurnResult(batter, bowler)).toEqual({
      resultType: 'bowlingWin',
      runsScored: 0,
      wicketFell: true,
    })
  })

  it('floors half of an odd runs value and takes a wicket on equal ratings', () => {
    const bowler = card({ bowlingRating: 80 })

    expect(calculateTurnResult(batter, bowler)).toEqual({
      resultType: 'equal',
      runsScored: 15,
      wicketFell: true,
    })
  })
})

function card(overrides: Partial<EngineCard>): EngineCard {
  return {
    id: 'bowler',
    teamId: 'team-b',
    battingRating: 10,
    bowlingRating: 10,
    runs: 10,
    ...overrides,
  }
}
