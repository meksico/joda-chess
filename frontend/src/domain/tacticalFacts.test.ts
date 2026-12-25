import { describe, expect, it } from 'vitest';
import type { EngineAnalysisResult } from './chessTypes';

const ETUDE_1_FEN = '6k1/5ppp/8/4r3/2N5/8/5PPP/6K1 w - - 0 1';
const ETUDE_2_FEN = '6k1/5ppp/2p1p3/3r4/6b1/4N3/3Q1PPP/6K1 w - - 0 1';
const ETUDE_3_FEN = '6k1/5pbp/6p1/8/3Q4/8/5PPP/6K1 w - - 0 1';
const ETUDE_4_FEN = '6k1/r4ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1';
const ETUDE_5_FEN = 'r3k3/5pp1/8/3N4/8/8/5PPP/6K1 w - - 0 1';
import {
  analyzeMoveTacticalFacts,
  analyzePosition,
  computeSeeGain,
  getLegalMovesForSquare,
  positionSummaryToBackendFacts,
  STANDARD_START_FEN,
  toBackendTacticalFacts,
  uciToSan,
  validateAndApplyMove,
} from './tacticalFacts';

function makeEngineResult(
  fen: string,
  bestMove: string,
  scoreCp: number,
  sideToMove: 'w' | 'b' = 'w',
): EngineAnalysisResult {
  return {
    fen,
    depth: 6,
    bestMove,
    ponderMove: null,
    elapsedMs: 12,
    lines: [
      {
        multipv: 1,
        depth: 6,
        scoreCp,
        whiteScoreCp: sideToMove === 'w' ? scoreCp : -scoreCp,
        mateIn: null,
        pv: [bestMove],
        bestMove,
      },
    ],
  };
}

describe('tacticalFacts', () => {
  it('verifies starting position has balanced material and zero hanging pieces', () => {
    const summary = analyzePosition(STANDARD_START_FEN);
    expect(summary.materialBalance).toBe(0);
    expect(summary.whiteMaterial).toBe(39);
    expect(summary.blackMaterial).toBe(39);
    expect(summary.hangingSquares).toEqual([]);
    expect(summary.attackerDefenderMap.e2.defenders).toBe(4);
    expect(summary.attackerDefenderMap.e2.attackers).toBe(0);
    expect(summary.attackerDefenderMap.e2.isHanging).toBe(false);
    expect(getLegalMovesForSquare(STANDARD_START_FEN, 'e2').map((m) => m.uci)).toEqual([
      'e2e3',
      'e2e4',
    ]);
  });

  it('Etude 1 (Free Lunch): flags undefended Black Rook on e5 and evaluates Nc4xe5', () => {
    const fen = ETUDE_1_FEN;
    const summary = analyzePosition(fen);

    expect(summary.materialBalance).toBe(-2);
    expect(summary.hangingSquares).toContain('e5');

    const e5 = summary.attackerDefenderMap.e5;
    expect(e5.attackers).toBe(1);
    expect(e5.defenders).toBe(0);
    expect(e5.attackerSquares).toEqual(['c4']);
    expect(e5.tradeOutcome).toBe('free_capture');
    expect(e5.netTradeValue).toBe(5);
    expect(e5.isHanging).toBe(true);

    const facts = analyzeMoveTacticalFacts({
      beforeFen: fen,
      move: 'c4e5',
    });
    expect(facts.moveSan).toBe('Nxe5');
    expect(facts.capturedPiece).toBe('r');
    expect(facts.capturedValue).toBe(5);
    expect(facts.materialBalance).toBe(3);
    expect(facts.motif).toBe('free_capture');
  });

  it('Etude 2 (Count Before You Bite): distinguishes defended d5 from hanging g4', () => {
    const fen = ETUDE_2_FEN;
    const summary = analyzePosition(fen);

    const d5 = summary.attackerDefenderMap.d5;
    expect(d5.attackers).toBe(2);
    expect(d5.defenders).toBe(2);
    expect(d5.attackerSquares).toEqual(['e3', 'd2']);
    expect(d5.defenderSquares).toEqual(['c6', 'e6']);
    expect(d5.isHanging).toBe(false);
    expect(d5.netTradeValue).toBe(2);
    expect(d5.tradeOutcome).toBe('winning_capture');

    const g4 = summary.attackerDefenderMap.g4;
    expect(g4.attackers).toBe(1);
    expect(g4.defenders).toBe(0);
    expect(g4.isHanging).toBe(true);
    expect(g4.tradeOutcome).toBe('free_capture');
    expect(summary.hangingSquares).toContain('g4');
    expect(summary.hangingSquares).not.toContain('d5');

    const captureBishop = analyzeMoveTacticalFacts({
      beforeFen: fen,
      move: 'Ne3xg4',
    });
    expect(captureBishop.moveUci).toBe('e3g4');
    expect(captureBishop.capturedValue).toBe(3);
    expect(captureBishop.motif).toBe('free_capture');
  });

  it('Etude 3 (Save Your Queen): spots hanging Queen on d4 and clears danger on Qd4-e3', () => {
    const fen = ETUDE_3_FEN;
    const summary = analyzePosition(fen);

    const d4 = summary.attackerDefenderMap.d4;
    expect(d4.attackers).toBe(1);
    expect(d4.defenders).toBe(0);
    expect(d4.attackerSquares).toEqual(['g7']);
    expect(d4.isHanging).toBe(true);
    expect(summary.hangingSquares).toContain('d4');

    const g7 = summary.attackerDefenderMap.g7;
    expect(g7.defenders).toBe(1);
    expect(g7.defenderSquares).toEqual(['g8']);
    expect(g7.isHanging).toBe(false);

    const escapeMove = analyzeMoveTacticalFacts({
      beforeFen: fen,
      move: 'd4e3',
    });
    expect(escapeMove.hangingSquares).not.toContain('e3');
    expect(escapeMove.attackerDefender.defenders).toBeGreaterThanOrEqual(1);

    const trapMove = analyzeMoveTacticalFacts({
      beforeFen: fen,
      move: 'd4f6',
    });
    expect(trapMove.motif).toBe('blunder');
    expect(trapMove.hangingSquares).toContain('f6');
  });

  it('Etude 4 (Back-Rank Rescue): detects back_rank_mate on Re1-e8#', () => {
    const fen = ETUDE_4_FEN;
    const facts = analyzeMoveTacticalFacts({
      beforeFen: fen,
      move: 'e1e8',
    });
    expect(facts.moveSan).toBe('Re8#');
    expect(facts.motif).toBe('back_rank_mate');

    const afterSummary = analyzePosition(facts.afterFen);
    expect(afterSummary.isCheckmate).toBe(true);
    expect(afterSummary.isGameOver).toBe(true);
  });

  it('Etude 5 (Your First Fork): detects knight fork on King e8 and Rook a8', () => {
    const fen = ETUDE_5_FEN;
    const facts = analyzeMoveTacticalFacts({
      beforeFen: fen,
      move: 'd5c7',
    });
    expect(facts.moveSan).toBe('Nc7+');
    expect(facts.motif).toBe('fork');
    expect(facts.forkTargets.sort()).toEqual(['a8', 'e8']);
    expect(facts.arrows).toEqual(
      expect.arrayContaining([
        { from: 'c7', to: 'a8', color: 'green' },
        { from: 'c7', to: 'e8', color: 'green' },
      ]),
    );
  });

  it('computes SEE accurately for even trades and losing captures', () => {
    expect(computeSeeGain(3, [3], [1])).toBe(0);
    expect(computeSeeGain(1, [9], [1])).toBe(-8);
    expect(computeSeeGain(5, [3, 9], [1, 1])).toBe(2);
  });

  it('computes negative cpDelta symmetrically for both White and Black blunders', () => {
    const whiteBefore = STANDARD_START_FEN;
    const appliedWhite = validateAndApplyMove(whiteBefore, 'e2e4');
    expect(appliedWhite).not.toBeNull();

    const whiteBlunder = analyzeMoveTacticalFacts({
      beforeFen: whiteBefore,
      move: 'e2e4',
      engineBefore: makeEngineResult(whiteBefore, 'e2e4', 30, 'w'),
      engineAfter: makeEngineResult(appliedWhite!.afterFen, 'd7d5', 310, 'b'),
    });
    expect(whiteBlunder.cpDelta).toBe(-340);
    expect(whiteBlunder.motif).toBe('blunder');

    const blackBefore = appliedWhite!.afterFen;
    const appliedBlack = validateAndApplyMove(blackBefore, 'f7f6');
    expect(appliedBlack).not.toBeNull();

    const blackBlunder = analyzeMoveTacticalFacts({
      beforeFen: blackBefore,
      move: 'f7f6',
      engineBefore: makeEngineResult(blackBefore, 'e7e5', -20, 'b'),
      engineAfter: makeEngineResult(appliedBlack!.afterFen, 'd1h5', 260, 'w'),
    });
    expect(blackBlunder.cpDelta).toBe(-240);
    expect(blackBlunder.motif).toBe('blunder');

    const payload = toBackendTacticalFacts(blackBlunder);
    expect(payload).toEqual({
      materialBalance: blackBlunder.materialBalance,
      cpDelta: -240,
      hangingSquares: blackBlunder.hangingSquares,
      attackerDefender: blackBlunder.attackerDefender,
      bestMove: blackBlunder.bestMove,
      arrows: blackBlunder.arrows,
      motif: blackBlunder.motif,
      capturedValue: blackBlunder.capturedValue,
      bestMoveSan: blackBlunder.bestMoveSan,
      bestMoveCpGap: blackBlunder.bestMoveCpGap,
      allowsMateIn1: blackBlunder.allowsMateIn1,
      forkTargets: blackBlunder.forkTargets,
      hangingPieceMaxValue: blackBlunder.hangingPieceMaxValue,
    });
  });

  it('builds BackendTacticalFactsPayload from a static position summary', () => {
    const fen = ETUDE_1_FEN;
    const summary = analyzePosition(fen);
    const payload = positionSummaryToBackendFacts(summary, 'e5', [
      { from: 'c4', to: 'e5', color: 'green' },
    ]);
    expect(payload.hangingSquares).toContain('e5');
    expect(payload.attackerDefender).toEqual({ square: 'e5', attackers: 1, defenders: 0 });
    expect(payload.arrows).toEqual(
      expect.arrayContaining([{ from: 'c4', to: 'e5', color: 'green' }]),
    );
    expect(payload.hangingPieceMaxValue).toBe(0);
  });

  it('rejects illegal moves cleanly and converts UCI to SAN', () => {
    expect(validateAndApplyMove(STANDARD_START_FEN, 'e2e5')).toBeNull();
    expect(uciToSan(ETUDE_1_FEN, 'c4e5')).toBe('Nxe5');
    expect(uciToSan(STANDARD_START_FEN, 'invalid')).toBeNull();
  });
});
