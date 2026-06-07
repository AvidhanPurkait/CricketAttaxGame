import {
  calculateTarget,
  determineMatchResult,
  getInningsEndReason,
} from './inningsRules'
import { getCurrentInnings } from './selectors'
import { calculateTurnResult } from './turnResolution'
import type {
  EngineCard,
  EngineResult,
  InningsState,
  MatchLogEntry,
  MatchState,
  RandomSource,
  TeamId,
  TossDecision,
} from './types'
import {
  failure,
  requirePhase,
  success,
  validateMatchSetup,
} from './validation'

export function createMatch(
  teamIds: readonly [TeamId, TeamId],
  cards: readonly EngineCard[],
): EngineResult<MatchState> {
  const validation = validateMatchSetup(teamIds, cards)

  if (!validation.ok) {
    return validation
  }

  return success({
    teamIds: [...teamIds],
    cards: cards.map((card) => ({ ...card })),
    phase: 'awaitingToss',
    toss: null,
    innings: [],
    result: null,
  })
}

export function resolveToss(
  state: MatchState,
  random: RandomSource,
): EngineResult<MatchState> {
  const phaseValidation = requirePhase(state, ['awaitingToss'])

  if (!phaseValidation.ok) {
    return phaseValidation
  }

  const randomValue = random()

  if (!Number.isFinite(randomValue) || randomValue < 0 || randomValue >= 1) {
    return failure(
      'INVALID_RANDOM_VALUE',
      'The random source must return a finite value from 0 inclusive to 1 exclusive.',
    )
  }

  const winnerTeamId = randomValue < 0.5 ? state.teamIds[0] : state.teamIds[1]

  return success({
    ...state,
    phase: 'awaitingTossDecision',
    toss: {
      winnerTeamId,
      decision: null,
    },
  })
}

export function chooseTossDecision(
  state: MatchState,
  decision: TossDecision,
): EngineResult<MatchState> {
  const phaseValidation = requirePhase(state, ['awaitingTossDecision'])

  if (!phaseValidation.ok) {
    return phaseValidation
  }

  if (!state.toss) {
    return failure('INVALID_TOSS_DECISION', 'A toss winner is required before choosing.')
  }

  const otherTeamId = state.teamIds.find(
    (teamId) => teamId !== state.toss?.winnerTeamId,
  )

  if (!otherTeamId) {
    return failure('INVALID_TEAMS', 'The opposing team could not be determined.')
  }

  const battingTeamId =
    decision === 'bat' ? state.toss.winnerTeamId : otherTeamId
  const bowlingTeamId =
    decision === 'bowl' ? state.toss.winnerTeamId : otherTeamId

  return success({
    ...state,
    phase: 'firstInnings',
    toss: {
      ...state.toss,
      decision,
    },
    innings: [createInnings(1, battingTeamId, bowlingTeamId, null)],
  })
}

export function resolveTurn(
  state: MatchState,
  batterCardId: string,
  bowlerCardId: string,
): EngineResult<MatchState> {
  const phaseValidation = requirePhase(state, ['firstInnings', 'secondInnings'])

  if (!phaseValidation.ok) {
    return phaseValidation
  }

  const innings = getCurrentInnings(state)

  if (!innings || innings.status !== 'inProgress') {
    return failure('NO_ACTIVE_INNINGS', 'There is no active innings.')
  }

  const batterValidation = validateTurnCard(
    state,
    batterCardId,
    innings.battingTeamId,
    innings.usedBattingCardIds,
    'batting',
  )

  if (!batterValidation.ok) {
    return batterValidation
  }

  const bowlerValidation = validateTurnCard(
    state,
    bowlerCardId,
    innings.bowlingTeamId,
    innings.usedBowlingCardIds,
    'bowling',
  )

  if (!bowlerValidation.ok) {
    return bowlerValidation
  }

  const batterCard = batterValidation.value
  const bowlerCard = bowlerValidation.value
  const turnResult = calculateTurnResult(batterCard, bowlerCard)
  const updatedScore = innings.score + turnResult.runsScored
  const updatedWickets = innings.wickets + Number(turnResult.wicketFell)

  const logEntry: MatchLogEntry = {
    turnNumber: innings.log.length + 1,
    batterCard: { ...batterCard },
    bowlerCard: { ...bowlerCard },
    resultType: turnResult.resultType,
    runsScored: turnResult.runsScored,
    scoreAfterTurn: {
      runs: updatedScore,
      wickets: updatedWickets,
    },
  }

  const updatedInnings: InningsState = {
    ...innings,
    score: updatedScore,
    wickets: updatedWickets,
    usedBattingCardIds: [...innings.usedBattingCardIds, batterCard.id],
    usedBowlingCardIds: [...innings.usedBowlingCardIds, bowlerCard.id],
    log: [...innings.log, logEntry],
  }

  const battingCardCount = state.cards.filter(
    (card) => card.teamId === innings.battingTeamId,
  ).length
  const endReason = getInningsEndReason({
    innings: updatedInnings,
    battingCardCount,
  })
  const completedInnings = endReason
    ? {
        ...updatedInnings,
        status: 'complete' as const,
        endReason,
      }
    : updatedInnings
  const inningsList = replaceCurrentInnings(state.innings, completedInnings)

  if (!endReason) {
    return success({
      ...state,
      innings: inningsList,
    })
  }

  if (completedInnings.number === 1) {
    return success({
      ...state,
      phase: 'inningsBreak',
      innings: inningsList,
    })
  }

  const firstInnings = inningsList[0]

  if (!firstInnings) {
    return failure('NO_ACTIVE_INNINGS', 'The first innings is missing.')
  }

  return success({
    ...state,
    phase: 'complete',
    innings: inningsList,
    result: determineMatchResult(firstInnings, completedInnings),
  })
}

export function startSecondInnings(state: MatchState): EngineResult<MatchState> {
  const phaseValidation = requirePhase(state, ['inningsBreak'])

  if (!phaseValidation.ok) {
    return phaseValidation
  }

  const firstInnings = state.innings[0]

  if (!firstInnings || firstInnings.status !== 'complete') {
    return failure('NO_ACTIVE_INNINGS', 'A completed first innings is required.')
  }

  return success({
    ...state,
    phase: 'secondInnings',
    innings: [
      ...state.innings,
      createInnings(
        2,
        firstInnings.bowlingTeamId,
        firstInnings.battingTeamId,
        calculateTarget(firstInnings.score),
      ),
    ],
  })
}

function createInnings(
  number: 1 | 2,
  battingTeamId: TeamId,
  bowlingTeamId: TeamId,
  target: number | null,
): InningsState {
  return {
    number,
    battingTeamId,
    bowlingTeamId,
    score: 0,
    wickets: 0,
    target,
    usedBattingCardIds: [],
    usedBowlingCardIds: [],
    log: [],
    status: 'inProgress',
    endReason: null,
  }
}

function replaceCurrentInnings(
  innings: readonly InningsState[],
  currentInnings: InningsState,
): readonly InningsState[] {
  return [...innings.slice(0, -1), currentInnings]
}

function validateTurnCard(
  state: MatchState,
  cardId: string,
  expectedTeamId: TeamId,
  usedCardIds: readonly string[],
  discipline: 'batting' | 'bowling',
): EngineResult<EngineCard> {
  const card = state.cards.find((candidate) => candidate.id === cardId)

  if (!card) {
    return failure('CARD_NOT_FOUND', `Card "${cardId}" does not exist.`)
  }

  if (card.teamId !== expectedTeamId) {
    return failure(
      'WRONG_CARD_OWNER',
      `Card "${cardId}" does not belong to the ${discipline} team.`,
    )
  }

  if (usedCardIds.includes(card.id)) {
    return failure(
      discipline === 'batting'
        ? 'BATTING_CARD_ALREADY_USED'
        : 'BOWLING_CARD_ALREADY_USED',
      `Card "${cardId}" has already been used for ${discipline}.`,
    )
  }

  return success(card)
}
