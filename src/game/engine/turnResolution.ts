import type { EngineCard, ResolvedTurn } from './types'

export function calculateTurnResult(
  batterCard: EngineCard,
  bowlerCard: EngineCard,
): ResolvedTurn {
  if (batterCard.battingRating > bowlerCard.bowlingRating) {
    return {
      resultType: 'battingWin',
      runsScored: batterCard.runs,
      wicketFell: false,
    }
  }

  if (batterCard.battingRating < bowlerCard.bowlingRating) {
    return {
      resultType: 'bowlingWin',
      runsScored: 0,
      wicketFell: true,
    }
  }

  return {
    resultType: 'equal',
    runsScored: Math.floor(batterCard.runs / 2),
    wicketFell: true,
  }
}
