import { describe, expect, it } from 'vitest'

import {
  chooseTossDecision,
  createMatch,
  getLegalBattingCards,
  getLegalBowlingCards,
  resolveToss,
  resolveTurn,
  startSecondInnings,
} from '../index'
import type { EngineCard, EngineResult, MatchState, TeamId } from '../types'

const TEAM_A = 'team-a'
const TEAM_B = 'team-b'

describe('match setup and toss', () => {
  it('creates a serializable match with team ownership on every card', () => {
    const state = unwrap(createMatch([TEAM_A, TEAM_B], standardCards()))

    expect(state.phase).toBe('awaitingToss')
    expect(state.cards.every((card) => card.teamId === TEAM_A || card.teamId === TEAM_B))
      .toBe(true)
    expect(JSON.parse(JSON.stringify(state))).toEqual(state)
  })

  it('rejects duplicate card IDs', () => {
    const duplicateCards = [
      makeCard('same-id', TEAM_A),
      makeCard('same-id', TEAM_B),
    ]
    const result = createMatch([TEAM_A, TEAM_B], duplicateCards)

    expectError(result, 'DUPLICATE_CARD_ID')
  })

  it('rejects cards owned by a team outside the match', () => {
    const result = createMatch(
      [TEAM_A, TEAM_B],
      [makeCard('a-1', TEAM_A), makeCard('c-1', 'team-c')],
    )

    expectError(result, 'INVALID_CARD')
  })

  it('uses injected randomness for both toss outcomes', () => {
    const initial = createStandardMatch()

    expect(unwrap(resolveToss(initial, () => 0.49)).toss?.winnerTeamId).toBe(TEAM_A)
    expect(unwrap(resolveToss(initial, () => 0.5)).toss?.winnerTeamId).toBe(TEAM_B)
  })

  it('rejects random values outside the required range', () => {
    expectError(resolveToss(createStandardMatch(), () => 1), 'INVALID_RANDOM_VALUE')
  })

  it('assigns the innings teams from the toss winner decision', () => {
    const tossWonByA = unwrap(resolveToss(createStandardMatch(), () => 0))
    const batting = unwrap(chooseTossDecision(tossWonByA, 'bat'))
    const bowling = unwrap(chooseTossDecision(tossWonByA, 'bowl'))

    expect(batting.innings[0]).toMatchObject({
      battingTeamId: TEAM_A,
      bowlingTeamId: TEAM_B,
    })
    expect(bowling.innings[0]).toMatchObject({
      battingTeamId: TEAM_B,
      bowlingTeamId: TEAM_A,
    })
  })
})

describe('turn resolution and validation', () => {
  it('updates score, usage pools, and the exact match log fields immutably', () => {
    const state = startFirstInnings(standardCards())
    const originalSnapshot = structuredClone(state)
    const next = unwrap(resolveTurn(state, 'a-1', 'b-1'))

    expect(state).toEqual(originalSnapshot)
    expect(next.innings[0]).toMatchObject({
      score: 20,
      wickets: 0,
      usedBattingCardIds: ['a-1'],
      usedBowlingCardIds: ['b-1'],
    })
    expect(next.innings[0]?.log[0]).toEqual({
      turnNumber: 1,
      batterCard: makeCard('a-1', TEAM_A, {
        battingRating: 80,
        bowlingRating: 20,
        runs: 20,
      }),
      bowlerCard: makeCard('b-1', TEAM_B, {
        battingRating: 20,
        bowlingRating: 70,
        runs: 10,
      }),
      resultType: 'battingWin',
      runsScored: 20,
      scoreAfterTurn: {
        runs: 20,
        wickets: 0,
      },
    })
  })

  it('rejects an unknown card', () => {
    const result = resolveTurn(startFirstInnings(standardCards()), 'missing', 'b-1')

    expectError(result, 'CARD_NOT_FOUND')
  })

  it('uses teamId to reject a card owned by the wrong side', () => {
    const result = resolveTurn(startFirstInnings(standardCards()), 'b-1', 'b-2')

    expectError(result, 'WRONG_CARD_OWNER')
  })

  it('rejects reuse from the same discipline pool', () => {
    const afterFirstTurn = unwrap(
      resolveTurn(startFirstInnings(standardCards()), 'a-1', 'b-1'),
    )

    expectError(
      resolveTurn(afterFirstTurn, 'a-1', 'b-2'),
      'BATTING_CARD_ALREADY_USED',
    )
    expectError(
      resolveTurn(afterFirstTurn, 'a-2', 'b-1'),
      'BOWLING_CARD_ALREADY_USED',
    )
  })

  it('exposes only legal remaining cards for the current innings', () => {
    const afterFirstTurn = unwrap(
      resolveTurn(startFirstInnings(standardCards()), 'a-1', 'b-1'),
    )

    expect(getLegalBattingCards(afterFirstTurn).map((card) => card.id)).toEqual(['a-2'])
    expect(getLegalBowlingCards(afterFirstTurn).map((card) => card.id)).toEqual(['b-2'])
  })
})

describe('innings and match flow', () => {
  it('ends an innings when every batting card has been used', () => {
    const afterFirstTurn = unwrap(
      resolveTurn(startFirstInnings(standardCards()), 'a-1', 'b-1'),
    )
    const completed = unwrap(resolveTurn(afterFirstTurn, 'a-2', 'b-2'))

    expect(completed.phase).toBe('inningsBreak')
    expect(completed.innings[0]).toMatchObject({
      status: 'complete',
      endReason: 'allBattingCardsUsed',
    })
  })

  it('ends an innings at ten wickets even when an unused batter remains', () => {
    const cards = wicketScenarioCards(11)
    let state = startFirstInnings(cards)

    for (let index = 1; index <= 10; index += 1) {
      state = unwrap(resolveTurn(state, `a-${index}`, `b-${index}`))
    }

    expect(state.phase).toBe('inningsBreak')
    expect(state.innings[0]).toMatchObject({
      wickets: 10,
      endReason: 'tenWickets',
    })
    expect(state.innings[0]?.usedBattingCardIds).toHaveLength(10)
  })

  it('starts the chase with swapped teams and target equal to first score plus one', () => {
    const firstComplete = completeFirstInnings(standardCards())
    const chase = unwrap(startSecondInnings(firstComplete))

    expect(chase.phase).toBe('secondInnings')
    expect(chase.innings[1]).toMatchObject({
      battingTeamId: TEAM_B,
      bowlingTeamId: TEAM_A,
      target: 36,
    })
  })

  it('keeps batting and bowling usage separate across innings', () => {
    const cards = [
      makeCard('a-1', TEAM_A, { battingRating: 80, bowlingRating: 10, runs: 5 }),
      makeCard('b-1', TEAM_B, { battingRating: 80, bowlingRating: 10, runs: 5 }),
    ]
    const firstComplete = unwrap(resolveTurn(startFirstInnings(cards), 'a-1', 'b-1'))
    const chase = unwrap(startSecondInnings(firstComplete))

    expect(chase.innings[0]?.usedBowlingCardIds).toContain('b-1')
    expect(getLegalBattingCards(chase).map((card) => card.id)).toContain('b-1')
  })

  it('ends immediately with a chase win when the target is reached', () => {
    const cards = [
      makeCard('a-1', TEAM_A, { battingRating: 80, bowlingRating: 10, runs: 5 }),
      makeCard('b-1', TEAM_B, { battingRating: 80, bowlingRating: 10, runs: 6 }),
    ]
    const firstComplete = unwrap(resolveTurn(startFirstInnings(cards), 'a-1', 'b-1'))
    const chase = unwrap(startSecondInnings(firstComplete))
    const completed = unwrap(resolveTurn(chase, 'b-1', 'a-1'))

    expect(completed.phase).toBe('complete')
    expect(completed.innings[1]).toMatchObject({
      score: 6,
      target: 6,
      endReason: 'targetReached',
    })
    expect(completed.result).toMatchObject({
      outcome: 'win',
      winnerTeamId: TEAM_B,
    })
  })

  it('produces a tie only when the completed chase equals the first innings score', () => {
    const cards = [
      makeCard('a-1', TEAM_A, { battingRating: 80, bowlingRating: 10, runs: 4 }),
      makeCard('b-1', TEAM_B, { battingRating: 80, bowlingRating: 10, runs: 4 }),
    ]
    const firstComplete = unwrap(resolveTurn(startFirstInnings(cards), 'a-1', 'b-1'))
    const chase = unwrap(startSecondInnings(firstComplete))
    const completed = unwrap(resolveTurn(chase, 'b-1', 'a-1'))

    expect(completed.innings[1]).toMatchObject({
      score: 4,
      target: 5,
      endReason: 'allBattingCardsUsed',
    })
    expect(completed.result).toEqual({
      outcome: 'tie',
      winnerTeamId: null,
      firstInningsScore: 4,
      secondInningsScore: 4,
    })
  })

  it('declares the first batting side the winner when the chase finishes short', () => {
    const cards = [
      makeCard('a-1', TEAM_A, { battingRating: 80, bowlingRating: 10, runs: 5 }),
      makeCard('b-1', TEAM_B, { battingRating: 80, bowlingRating: 10, runs: 4 }),
    ]
    const firstComplete = unwrap(resolveTurn(startFirstInnings(cards), 'a-1', 'b-1'))
    const chase = unwrap(startSecondInnings(firstComplete))
    const completed = unwrap(resolveTurn(chase, 'b-1', 'a-1'))

    expect(completed.result).toMatchObject({
      outcome: 'win',
      winnerTeamId: TEAM_A,
      firstInningsScore: 5,
      secondInningsScore: 4,
    })
  })

  it('rejects match actions in the wrong phase', () => {
    const initial = createStandardMatch()

    expectError(resolveTurn(initial, 'a-1', 'b-1'), 'INVALID_PHASE')
    expectError(startSecondInnings(initial), 'INVALID_PHASE')
  })
})

function standardCards(): EngineCard[] {
  return [
    makeCard('a-1', TEAM_A, {
      battingRating: 80,
      bowlingRating: 20,
      runs: 20,
    }),
    makeCard('a-2', TEAM_A, {
      battingRating: 75,
      bowlingRating: 20,
      runs: 15,
    }),
    makeCard('b-1', TEAM_B, {
      battingRating: 20,
      bowlingRating: 70,
      runs: 10,
    }),
    makeCard('b-2', TEAM_B, {
      battingRating: 20,
      bowlingRating: 65,
      runs: 10,
    }),
  ]
}

function wicketScenarioCards(count: number): EngineCard[] {
  return Array.from({ length: count }, (_, index) => {
    const cardNumber = index + 1

    return [
      makeCard(`a-${cardNumber}`, TEAM_A, {
        battingRating: 10,
        bowlingRating: 10,
        runs: 1,
      }),
      makeCard(`b-${cardNumber}`, TEAM_B, {
        battingRating: 10,
        bowlingRating: 100,
        runs: 1,
      }),
    ]
  }).flat()
}

function makeCard(
  id: string,
  teamId: TeamId,
  overrides: Partial<EngineCard> = {},
): EngineCard {
  return {
    id,
    teamId,
    battingRating: 50,
    bowlingRating: 50,
    runs: 10,
    ...overrides,
  }
}

function createStandardMatch(cards = standardCards()): MatchState {
  return unwrap(createMatch([TEAM_A, TEAM_B], cards))
}

function startFirstInnings(cards: EngineCard[]): MatchState {
  const toss = unwrap(resolveToss(createStandardMatch(cards), () => 0))
  return unwrap(chooseTossDecision(toss, 'bat'))
}

function completeFirstInnings(cards: EngineCard[]): MatchState {
  const afterFirstTurn = unwrap(resolveTurn(startFirstInnings(cards), 'a-1', 'b-1'))
  return unwrap(resolveTurn(afterFirstTurn, 'a-2', 'b-2'))
}

function unwrap<T>(result: EngineResult<T>): T {
  if (!result.ok) {
    throw new Error(`${result.error.code}: ${result.error.message}`)
  }

  return result.value
}

function expectError<T>(
  result: EngineResult<T>,
  expectedCode: Extract<EngineResult<T>, { ok: false }>['error']['code'],
): void {
  expect(result.ok).toBe(false)

  if (!result.ok) {
    expect(result.error.code).toBe(expectedCode)
  }
}
