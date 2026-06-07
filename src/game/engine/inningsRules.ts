import type {
  InningsEndReason,
  InningsState,
  MatchResult,
  TeamId,
} from './types'

interface InningsEndInput {
  innings: InningsState
  battingCardCount: number
}

export function getInningsEndReason({
  innings,
  battingCardCount,
}: InningsEndInput): InningsEndReason | null {
  if (innings.number === 2 && innings.target !== null && innings.score >= innings.target) {
    return 'targetReached'
  }

  if (innings.wickets >= 10) {
    return 'tenWickets'
  }

  if (innings.usedBattingCardIds.length >= battingCardCount) {
    return 'allBattingCardsUsed'
  }

  return null
}

export function calculateTarget(firstInningsScore: number): number {
  return firstInningsScore + 1
}

export function determineMatchResult(
  firstInnings: InningsState,
  secondInnings: InningsState,
): MatchResult {
  if (secondInnings.target !== null && secondInnings.score >= secondInnings.target) {
    return winResult(
      secondInnings.battingTeamId,
      firstInnings.score,
      secondInnings.score,
    )
  }

  if (secondInnings.score === firstInnings.score) {
    return {
      outcome: 'tie',
      winnerTeamId: null,
      firstInningsScore: firstInnings.score,
      secondInningsScore: secondInnings.score,
    }
  }

  return winResult(
    firstInnings.battingTeamId,
    firstInnings.score,
    secondInnings.score,
  )
}

function winResult(
  winnerTeamId: TeamId,
  firstInningsScore: number,
  secondInningsScore: number,
): MatchResult {
  return {
    outcome: 'win',
    winnerTeamId,
    firstInningsScore,
    secondInningsScore,
  }
}
