import type {
  EngineCard,
  EngineError,
  EngineResult,
  MatchState,
  TeamId,
} from './types'

export function failure(code: EngineError['code'], message: string): EngineResult<never> {
  return {
    ok: false,
    error: { code, message },
  }
}

export function success<T>(value: T): EngineResult<T> {
  return { ok: true, value }
}

export function validateMatchSetup(
  teamIds: readonly [TeamId, TeamId],
  cards: readonly EngineCard[],
): EngineResult<true> {
  const [firstTeamId, secondTeamId] = teamIds

  if (!firstTeamId || !secondTeamId || firstTeamId === secondTeamId) {
    return failure('INVALID_TEAMS', 'A match requires two distinct non-empty team IDs.')
  }

  const knownTeams = new Set(teamIds)
  const cardIds = new Set<string>()
  const teamCardCounts = new Map<TeamId, number>(teamIds.map((teamId) => [teamId, 0]))

  for (const card of cards) {
    if (
      !card.id ||
      !knownTeams.has(card.teamId) ||
      !isNonNegativeInteger(card.battingRating) ||
      !isNonNegativeInteger(card.bowlingRating) ||
      !isNonNegativeInteger(card.runs)
    ) {
      return failure(
        'INVALID_CARD',
        `Card "${card.id || '<empty>'}" has invalid ownership or numeric values.`,
      )
    }

    if (cardIds.has(card.id)) {
      return failure('DUPLICATE_CARD_ID', `Card ID "${card.id}" is duplicated.`)
    }

    cardIds.add(card.id)
    teamCardCounts.set(card.teamId, (teamCardCounts.get(card.teamId) ?? 0) + 1)
  }

  if (teamIds.some((teamId) => (teamCardCounts.get(teamId) ?? 0) === 0)) {
    return failure('INVALID_CARD', 'Each team must own at least one card.')
  }

  return success(true)
}

export function requirePhase(
  state: MatchState,
  allowedPhases: readonly MatchState['phase'][],
): EngineResult<true> {
  if (!allowedPhases.includes(state.phase)) {
    return failure(
      'INVALID_PHASE',
      `Action is not allowed during the "${state.phase}" phase.`,
    )
  }

  return success(true)
}

function isNonNegativeInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 0
}
