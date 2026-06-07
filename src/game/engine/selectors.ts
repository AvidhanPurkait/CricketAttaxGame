import type { EngineCard, InningsState, MatchState } from './types'

export function getCurrentInnings(state: MatchState): InningsState | null {
  return state.innings[state.innings.length - 1] ?? null
}

export function getLegalBattingCards(state: MatchState): readonly EngineCard[] {
  const innings = getCurrentInnings(state)

  if (!innings || innings.status !== 'inProgress') {
    return []
  }

  const usedCards = new Set(innings.usedBattingCardIds)

  return state.cards.filter(
    (card) => card.teamId === innings.battingTeamId && !usedCards.has(card.id),
  )
}

export function getLegalBowlingCards(state: MatchState): readonly EngineCard[] {
  const innings = getCurrentInnings(state)

  if (!innings || innings.status !== 'inProgress') {
    return []
  }

  const usedCards = new Set(innings.usedBowlingCardIds)

  return state.cards.filter(
    (card) => card.teamId === innings.bowlingTeamId && !usedCards.has(card.id),
  )
}

export function getMatchResult(state: MatchState) {
  return state.result
}
