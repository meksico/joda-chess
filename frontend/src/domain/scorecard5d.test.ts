import { describe, expect, it } from 'vitest';
import type { MoveTacticalFacts } from './chessTypes';
import {
  buildPgnFromHistory,
  computeOverallScore,
  computeScores5D,
  extractScorecardFromGame,
  type ScorecardTelemetry,
} from './scorecard5d';
import type { MoveHistoryRecord } from '../state/gameStore';

function makeMoveRecord(
  overrides: Partial<Omit<MoveHistoryRecord, 'facts'>> & { facts?: Partial<MoveTacticalFacts> },
): MoveHistoryRecord {
  const defaultFacts: MoveTacticalFacts = {
    beforeFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    afterFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    moveUci: 'e2e4',
    moveSan: 'e4',
    moverColor: 'w',
    from: 'e2',
    to: 'e4',
    piece: 'p',
    capturedPiece: null,
    capturedValue: 0,
    materialBalance: 0,
    cpDelta: 15,
    hangingSquares: [],
    attackerDefender: { square: 'e4', attackers: 0, defenders: 0 },
    attackerDefenderDetail: {
      square: 'e4',
      occupant: { color: 'w', type: 'p', value: 1 },
      whiteAttackers: [],
      blackAttackers: [],
      attackers: 0,
      defenders: 0,
      attackerSquares: [],
      defenderSquares: [],
      isHanging: false,
      isEnPrise: false,
      netTradeValue: 0,
      tradeOutcome: 'safe',
    },
    bestMove: 'e2e4',
    bestMoveSan: 'e4',
    bestMoveCpGap: 0,
    allowsMateIn1: false,
    motif: 'quiet',
    forkTargets: [],
    hangingPieceMaxValue: 0,
    arrows: [],
  };

  return {
    ply: 1,
    playedBy: 'player',
    beforeFen: defaultFacts.beforeFen,
    afterFen: defaultFacts.afterFen,
    moveUci: 'e2e4',
    moveSan: 'e4',
    from: 'e2',
    to: 'e4',
    ...overrides,
    facts: {
      ...defaultFacts,
      ...overrides.facts,
    },
  };
}

describe('scorecard5d deterministic SRS formulas (REQ-SCORE-001..002)', () => {
  it('computes exact baseline scores for zero-event telemetry', () => {
    const empty: ScorecardTelemetry = {
      blundersNotRewound: 0,
      blundersRewound: 0,
      safeCaptures: 0,
      tacticsFound: 0,
      tacticsMissed: 0,
      multiStepSequencesSolved: 0,
      twoMoveTrapsFellInto: 0,
      castledBeforeMove12: false,
      backRankOrMateBlunders: 0,
      kingExposureWarnings: 0,
      developingOrForcingMoves: 0,
      passiveRepeatedPieceMoves: 0,
    };

    expect(computeScores5D(empty)).toEqual({
      material: 100,
      tactics: 65,
      calculation: 50,
      kingSafety: 80,
      tempo: 60,
    });
    expect(computeOverallScore(computeScores5D(empty))).toBe(71);
  });

  it('implements exact SRS Section 2.9 formulas with clamping', () => {
    const telemetry: ScorecardTelemetry = {
      blundersNotRewound: 2, // 100 - 36 - 6 + 12 = 70
      blundersRewound: 1,
      safeCaptures: 3,
      tacticsFound: 3, // round(100 * 3 / 4) = 75
      tacticsMissed: 1,
      multiStepSequencesSolved: 2, // 50 + 20 - 10 = 60
      twoMoveTrapsFellInto: 1,
      castledBeforeMove12: true, // 80 + 15 - 25 - 10 = 60
      backRankOrMateBlunders: 1,
      kingExposureWarnings: 1,
      developingOrForcingMoves: 4, // 60 + 20 - 16 = 64
      passiveRepeatedPieceMoves: 2,
    };

    expect(computeScores5D(telemetry)).toEqual({
      material: 70,
      tactics: 75,
      calculation: 60,
      kingSafety: 60,
      tempo: 64,
    });
  });

  it('clamps extreme values cleanly to [0, 100] and tactics floor to 20', () => {
    const extremeLow: ScorecardTelemetry = {
      blundersNotRewound: 10,
      blundersRewound: 5,
      safeCaptures: 0,
      tacticsFound: 0,
      tacticsMissed: 5,
      multiStepSequencesSolved: 0,
      twoMoveTrapsFellInto: 9,
      castledBeforeMove12: false,
      backRankOrMateBlunders: 5,
      kingExposureWarnings: 4,
      developingOrForcingMoves: 0,
      passiveRepeatedPieceMoves: 12,
    };
    expect(computeScores5D(extremeLow)).toEqual({
      material: 0,
      tactics: 20,
      calculation: 0,
      kingSafety: 0,
      tempo: 0,
    });

    const extremeHigh: ScorecardTelemetry = {
      blundersNotRewound: 0,
      blundersRewound: 0,
      safeCaptures: 10,
      tacticsFound: 8,
      tacticsMissed: 0,
      multiStepSequencesSolved: 10,
      twoMoveTrapsFellInto: 0,
      castledBeforeMove12: true,
      backRankOrMateBlunders: 0,
      kingExposureWarnings: 0,
      developingOrForcingMoves: 15,
      passiveRepeatedPieceMoves: 0,
    };
    expect(computeScores5D(extremeHigh)).toEqual({
      material: 100,
      tactics: 100,
      calculation: 100,
      kingSafety: 95,
      tempo: 100,
    });
  });

  it('extracts 5D scores, highlight move, turning point, and PGN from a sparring match', () => {
    const history: MoveHistoryRecord[] = [
      makeMoveRecord({
        ply: 1,
        moveSan: 'e4',
        moveUci: 'e2e4',
        from: 'e2',
        to: 'e4',
        facts: { piece: 'p', cpDelta: 25 },
      }),
      makeMoveRecord({
        ply: 2,
        playedBy: 'ai',
        moveSan: 'e5',
        moveUci: 'e7e5',
        from: 'e7',
        to: 'e5',
        facts: { moverColor: 'b', piece: 'p', cpDelta: 0 },
      }),
      makeMoveRecord({
        ply: 3,
        moveSan: 'Nf3',
        moveUci: 'g1f3',
        from: 'g1',
        to: 'f3',
        facts: { piece: 'n', cpDelta: 20 },
      }),
      makeMoveRecord({
        ply: 4,
        playedBy: 'ai',
        moveSan: 'Nc6',
        moveUci: 'b8c6',
        from: 'b8',
        to: 'c6',
        facts: { moverColor: 'b', piece: 'n', cpDelta: 0 },
      }),
      makeMoveRecord({
        ply: 5,
        moveSan: 'O-O',
        moveUci: 'e1g1',
        from: 'e1',
        to: 'g1',
        facts: { piece: 'k', cpDelta: 30 },
      }),
      makeMoveRecord({
        ply: 6,
        playedBy: 'ai',
        moveSan: 'Re5',
        moveUci: 'e8e5',
        from: 'e8',
        to: 'e5',
        facts: { moverColor: 'b', piece: 'r', cpDelta: 0 },
      }),
      makeMoveRecord({
        ply: 7,
        moveSan: 'Nxe5',
        moveUci: 'f3e5',
        from: 'f3',
        to: 'e5',
        facts: {
          piece: 'n',
          capturedPiece: 'r',
          capturedValue: 5,
          cpDelta: 460,
          motif: 'free_capture',
        },
      }),
      makeMoveRecord({
        ply: 8,
        playedBy: 'ai',
        moveSan: 'd6',
        moveUci: 'd7d6',
        from: 'd7',
        to: 'd6',
        facts: { moverColor: 'b', piece: 'p', cpDelta: 0 },
      }),
      makeMoveRecord({
        ply: 9,
        moveSan: 'Qh5',
        moveUci: 'd1h5',
        from: 'd1',
        to: 'h5',
        facts: {
          piece: 'q',
          cpDelta: -260,
          motif: 'blunder',
          bestMove: 'd2d4',
          bestMoveSan: 'd4',
        },
      }),
    ];

    const computed = extractScorecardFromGame({
      mode: 'sparring',
      level: 1,
      history,
      blundersRewound: 1,
      blundersNotRewound: 1,
      lang: 'en',
    });

    expect(computed.telemetry.castledBeforeMove12).toBe(true);
    expect(computed.telemetry.safeCaptures).toBe(1);
    expect(computed.telemetry.tacticsFound).toBe(1);
    expect(computed.scores5d).toEqual({
      material: 80, // 100 - 18 - 6 + 4
      tactics: 100, // 1 found, 0 missed
      calculation: 50, // 50 + 10 (Nxe5 +460 & cap) - 10 (Qh5 blunder)
      kingSafety: 95, // 80 + 15 castled before move 12
      tempo: 75, // 60 + 5*3 (e4, Nf3, Nxe5)
    });
    expect(computed.highlightMove).toContain('4. Nxe5 (+5)');
    expect(computed.turningPoint).toContain('5. Qh5');
    expect(computed.turningPoint).toContain('d4');
    expect(computed.pgn).toBe('1. e4 e5 2. Nf3 Nc6 3. O-O Re5 4. Nxe5 d6 5. Qh5');
    expect(computed.totalMoves).toBe(9);
  });

  it('builds PGN cleanly for empty games', () => {
    expect(buildPgnFromHistory([])).toBe('*');
  });
});
