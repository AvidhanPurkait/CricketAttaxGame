export {
  chooseTossDecision,
  createMatch,
  resolveToss,
  resolveTurn,
  startSecondInnings,
} from './matchEngine'
export {
  getCurrentInnings,
  getLegalBattingCards,
  getLegalBowlingCards,
  getMatchResult,
} from './selectors'
export { calculateTarget, determineMatchResult } from './inningsRules'
export { calculateTurnResult } from './turnResolution'
export type {
  EngineCard,
  EngineError,
  EngineErrorCode,
  EngineResult,
  InningsEndReason,
  InningsState,
  MatchLogEntry,
  MatchOutcome,
  MatchPhase,
  MatchResult,
  MatchState,
  RandomSource,
  ResolvedTurn,
  Score,
  TeamId,
  TossDecision,
  TossState,
  TurnResultType,
} from './types'
