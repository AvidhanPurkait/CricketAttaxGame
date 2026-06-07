export type TeamId = string

export type MatchPhase =
  | 'awaitingToss'
  | 'awaitingTossDecision'
  | 'firstInnings'
  | 'inningsBreak'
  | 'secondInnings'
  | 'complete'

export type TossDecision = 'bat' | 'bowl'

export type TurnResultType = 'battingWin' | 'bowlingWin' | 'equal'

export type InningsEndReason =
  | 'allBattingCardsUsed'
  | 'tenWickets'
  | 'targetReached'

export type MatchOutcome = 'win' | 'tie'

export interface EngineCard {
  id: string
  teamId: TeamId
  battingRating: number
  bowlingRating: number
  runs: number
}

export interface Score {
  runs: number
  wickets: number
}

export interface MatchLogEntry {
  turnNumber: number
  batterCard: EngineCard
  bowlerCard: EngineCard
  resultType: TurnResultType
  runsScored: number
  scoreAfterTurn: Score
}

export interface InningsState {
  number: 1 | 2
  battingTeamId: TeamId
  bowlingTeamId: TeamId
  score: number
  wickets: number
  target: number | null
  usedBattingCardIds: readonly string[]
  usedBowlingCardIds: readonly string[]
  log: readonly MatchLogEntry[]
  status: 'inProgress' | 'complete'
  endReason: InningsEndReason | null
}

export interface TossState {
  winnerTeamId: TeamId
  decision: TossDecision | null
}

export interface MatchResult {
  outcome: MatchOutcome
  winnerTeamId: TeamId | null
  firstInningsScore: number
  secondInningsScore: number
}

export interface MatchState {
  teamIds: readonly [TeamId, TeamId]
  cards: readonly EngineCard[]
  phase: MatchPhase
  toss: TossState | null
  innings: readonly InningsState[]
  result: MatchResult | null
}

export type EngineErrorCode =
  | 'INVALID_TEAMS'
  | 'INVALID_CARD'
  | 'DUPLICATE_CARD_ID'
  | 'INVALID_RANDOM_VALUE'
  | 'INVALID_PHASE'
  | 'INVALID_TOSS_DECISION'
  | 'NO_ACTIVE_INNINGS'
  | 'CARD_NOT_FOUND'
  | 'WRONG_CARD_OWNER'
  | 'BATTING_CARD_ALREADY_USED'
  | 'BOWLING_CARD_ALREADY_USED'

export interface EngineError {
  code: EngineErrorCode
  message: string
}

export type EngineResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: EngineError }

export type RandomSource = () => number

export interface ResolvedTurn {
  resultType: TurnResultType
  runsScored: number
  wicketFell: boolean
}
