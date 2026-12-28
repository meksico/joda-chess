import { describe, expect, it } from 'vitest';
import {
  ARROW_COLOR_HEX,
  clientPointToSquare,
  computeArrowGeometry,
  computeCapturedSinceStart,
  computeMoveGuidePaths,
  computeSquareDelta,
  detectCastlingRookMove,
  resolveActiveBoardArrows,
  squareToBoardCenter,
} from './boardGeometry';
import { analyzePosition, STANDARD_START_FEN, validateAndApplyMove } from './tacticalFacts';
import type { PendingBlunderState } from '../state/gameStore';

const ETUDE_1_FEN = '6k1/5ppp/8/4r3/2N5/8/5PPP/6K1 w - - 0 1';
const ETUDE_2_FEN = '6k1/5ppp/2p1p3/3r4/6b1/4N3/3Q1PPP/6K1 w - - 0 1';
const ETUDE_3_FEN = '6k1/5pbp/6p1/8/3Q4/8/5PPP/6K1 w - - 0 1';

describe('boardGeometry', () => {
  it('maps board squares to SVG 0..100 centers and rejects invalid squares', () => {
    expect(squareToBoardCenter('a8')).toEqual({ x: 6.25, y: 6.25 });
    expect(squareToBoardCenter('h1')).toEqual({ x: 93.75, y: 93.75 });
    expect(squareToBoardCenter('e4')).toEqual({ x: 56.25, y: 56.25 });
    expect(squareToBoardCenter('z9')).toBeNull();
    expect(squareToBoardCenter('e')).toBeNull();
  });

  it('computes shortened arrow geometry with color hexes and guards same-square arrows', () => {
    expect(computeArrowGeometry({ from: 'e4', to: 'e4', color: 'green' })).toBeNull();
    expect(computeArrowGeometry({ from: 'z9', to: 'e4', color: 'green' })).toBeNull();

    const geom = computeArrowGeometry({ from: 'e2', to: 'e4', color: 'green' });
    expect(geom).not.toBeNull();
    expect(geom).toMatchObject({
      from: 'e2',
      to: 'e4',
      color: 'green',
      strokeHex: ARROW_COLOR_HEX.green,
      markerId: 'arrow-head-green',
      x1: 56.25,
      x2: 56.25,
    });
    expect(geom!.y1).toBeLessThan(81.25);
    expect(geom!.y2).toBeGreaterThan(56.25);
  });

  it('computes captured pieces relative to scenario start FEN', () => {
    expect(computeCapturedSinceStart(STANDARD_START_FEN, STANDARD_START_FEN)).toEqual({
      capturedByWhite: [],
      capturedByBlack: [],
    });

    const afterCapture = validateAndApplyMove(ETUDE_1_FEN, 'c4e5');
    expect(afterCapture).not.toBeNull();

    expect(computeCapturedSinceStart(ETUDE_1_FEN, ETUDE_1_FEN)).toEqual({
      capturedByWhite: [],
      capturedByBlack: [],
    });
    expect(computeCapturedSinceStart(ETUDE_1_FEN, afterCapture!.afterFen)).toEqual({
      capturedByWhite: ['r'],
      capturedByBlack: [],
    });
  });

  it('resolves arrow precedence across blunder, hint, hanging threats, inspection, and AI move', () => {
    const etude3Summary = analyzePosition(ETUDE_3_FEN);
    const etude3Arrows = resolveActiveBoardArrows({
      pendingBlunder: null,
      hintArrows: [],
      tacticalSummary: etude3Summary,
      lastAiMove: null,
      inspectedControl: null,
      showInspectionArrows: true,
    });
    expect(etude3Arrows).toEqual([{ from: 'g7', to: 'd4', color: 'red' }]);

    const hintOverriding = resolveActiveBoardArrows({
      pendingBlunder: null,
      hintArrows: [{ from: 'd4', to: 'e3', color: 'green' }],
      tacticalSummary: etude3Summary,
      lastAiMove: { from: 'g8', to: 'f8' },
      inspectedControl: etude3Summary.attackerDefenderMap.d4,
      showInspectionArrows: true,
    });
    expect(hintOverriding).toContainEqual({ from: 'd4', to: 'e3', color: 'green' });
    expect(hintOverriding).toContainEqual({ from: 'g7', to: 'd4', color: 'red' });
    expect(hintOverriding).not.toContainEqual({ from: 'g8', to: 'f8', color: 'amber' });

    const pendingBlunder: PendingBlunderState = {
      preBlunderFen: STANDARD_START_FEN,
      blunderFen: STANDARD_START_FEN,
      playedMoveSan: 'Ba6',
      playedMoveUci: 'f1a6',
      bestMoveUci: 'f1c4',
      bestMoveSan: 'Bc4',
      cpDelta: -320,
      reasons: ['hanging_piece'],
      hangingSquares: ['a6'],
      arrows: [
        { from: 'b7', to: 'a6', color: 'red' },
        { from: 'f1', to: 'c4', color: 'green' },
        { from: 'b7', to: 'a6', color: 'amber' },
      ],
    };
    const blunderArrows = resolveActiveBoardArrows({
      pendingBlunder,
      hintArrows: [{ from: 'e2', to: 'e4', color: 'green' }],
      tacticalSummary: etude3Summary,
      lastAiMove: { from: 'e7', to: 'e5' },
      inspectedControl: etude3Summary.attackerDefenderMap.d4,
      showInspectionArrows: true,
    });
    expect(blunderArrows).toEqual([
      { from: 'b7', to: 'a6', color: 'red' },
      { from: 'f1', to: 'c4', color: 'green' },
    ]);

    const etude2Summary = analyzePosition(ETUDE_2_FEN);
    const d5InspectArrows = resolveActiveBoardArrows({
      pendingBlunder: null,
      hintArrows: [],
      tacticalSummary: etude2Summary,
      lastAiMove: null,
      inspectedControl: etude2Summary.attackerDefenderMap.d5,
      showInspectionArrows: true,
    });
    expect(d5InspectArrows).toEqual(
      expect.arrayContaining([
        { from: 'e3', to: 'd5', color: 'green' },
        { from: 'd2', to: 'd5', color: 'green' },
        { from: 'c6', to: 'd5', color: 'red' },
        { from: 'e6', to: 'd5', color: 'red' },
      ]),
    );

    const g4InspectArrows = resolveActiveBoardArrows({
      pendingBlunder: null,
      hintArrows: [],
      tacticalSummary: etude2Summary,
      lastAiMove: { from: 'd5', to: 'd5' },
      inspectedControl: etude2Summary.attackerDefenderMap.g4,
      showInspectionArrows: true,
    });
    expect(g4InspectArrows).toContainEqual({ from: 'e3', to: 'g4', color: 'green' });
  });

  it('maps client pointer coordinates to board squares across 8x8, 6x6, flipped boards, and edges', () => {
    const rect = { left: 100, top: 200, width: 400, height: 400 };
    expect(clientPointToSquare(100, 200, rect)).toBe('a8');
    expect(clientPointToSquare(149.9, 249.9, rect)).toBe('a8');
    expect(clientPointToSquare(499.9, 599.9, rect)).toBe('h1');
    expect(clientPointToSquare(325, 425, rect)).toBe('e4');

    // Off-board edges & zero-size rect
    expect(clientPointToSquare(99.9, 250, rect)).toBeNull();
    expect(clientPointToSquare(500, 250, rect)).toBeNull();
    expect(clientPointToSquare(250, 199.9, rect)).toBeNull();
    expect(clientPointToSquare(250, 600, rect)).toBeNull();
    expect(clientPointToSquare(10, 10, { left: 0, top: 0, width: 0, height: 400 })).toBeNull();

    // 6x6 mini-board
    const files6 = ['a', 'b', 'c', 'd', 'e', 'f'] as const;
    const ranks6 = [6, 5, 4, 3, 2, 1] as const;
    const rect6 = { left: 0, top: 0, width: 300, height: 300 };
    expect(clientPointToSquare(10, 10, rect6, files6, ranks6)).toBe('a6');
    expect(clientPointToSquare(290, 290, rect6, files6, ranks6)).toBe('f1');

    // Flipped orientation
    const flippedFiles = ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'] as const;
    const flippedRanks = [1, 2, 3, 4, 5, 6, 7, 8] as const;
    expect(clientPointToSquare(100, 200, rect, flippedFiles, flippedRanks)).toBe('h1');
    expect(clientPointToSquare(499, 599, rect, flippedFiles, flippedRanks)).toBe('a8');
  });

  it('computes orthogonal 2+1 L-paths for Knight move guides', () => {
    const paths = computeMoveGuidePaths('g1', 'n', ['f3', 'h3', 'e2']);
    expect(paths).toHaveLength(3);
    for (const p of paths) {
      expect(p.kind).toBe('knight_l');
      expect(p.from).toBe('g1');
    }

    const byTarget = new Map(paths.map((p) => [p.to, p]));
    const f3 = byTarget.get('f3');
    const h3 = byTarget.get('h3');
    const e2 = byTarget.get('e2');
    expect(f3?.kind === 'knight_l' && f3.points[1]).toEqual(squareToBoardCenter('g3'));
    expect(h3?.kind === 'knight_l' && h3.points[1]).toEqual(squareToBoardCenter('g3'));
    expect(e2?.kind === 'knight_l' && e2.points[1]).toEqual(squareToBoardCenter('e1'));
    expect(f3?.kind === 'knight_l' && f3.points[2].x).toBeGreaterThan(
      squareToBoardCenter('f3')!.x,
    );
    expect(h3?.kind === 'knight_l' && h3.points[2].x).toBeLessThan(
      squareToBoardCenter('h3')!.x,
    );
    expect(e2?.kind === 'knight_l' && e2.points[2].y).toBeGreaterThan(
      squareToBoardCenter('e2')!.y,
    );
  });

  it('consolidates sliding piece guides to one furthest ray per direction', () => {
    const rookPaths = computeMoveGuidePaths('c2', 'r', ['b2', 'a2', 'c3', 'd2', 'e2', 'f2']);
    expect(rookPaths.map((p) => `${p.kind}:${p.from}->${p.to}`)).toEqual([
      'ray:c2->a2',
      'ray:c2->c3',
      'ray:c2->f2',
    ]);

    const bishopPaths = computeMoveGuidePaths('d4', 'b', ['c5', 'b6', 'e5', 'f6', 'g7', 'e3']);
    expect(bishopPaths.map((p) => `${p.kind}:${p.from}->${p.to}`)).toEqual([
      'ray:d4->b6',
      'ray:d4->g7',
      'ray:d4->e3',
    ]);

    const queenPaths = computeMoveGuidePaths('d1', 'q', [
      'd2',
      'd3',
      'c2',
      'b3',
      'e1',
      'f1',
    ]);
    expect(queenPaths.map((p) => `${p.kind}:${p.from}->${p.to}`)).toEqual([
      'ray:d1->d3',
      'ray:d1->b3',
      'ray:d1->f1',
    ]);
  });

  it('emits direct rays for Pawn/King, skips origin/duplicates, and supports 6x6 boards', () => {
    const pawnPaths = computeMoveGuidePaths('e2', 'p', ['e2', 'e3', 'e4', 'e3', 'd3', 'z9']);
    expect(pawnPaths.map((p) => `${p.kind}:${p.from}->${p.to}`)).toEqual([
      'ray:e2->e3',
      'ray:e2->e4',
      'ray:e2->d3',
    ]);

    const kingPaths = computeMoveGuidePaths('e1', 'k', ['d1', 'f1', 'g1']);
    expect(kingPaths.map((p) => `${p.kind}:${p.from}->${p.to}`)).toEqual([
      'ray:e1->d1',
      'ray:e1->f1',
      'ray:e1->g1',
    ]);

    const files6 = ['a', 'b', 'c', 'd', 'e', 'f'] as const;
    const ranks6 = [6, 5, 4, 3, 2, 1] as const;
    const miniPaths = computeMoveGuidePaths('b1', 'n', ['a3', 'c3', 'd2'], files6, ranks6);
    expect(miniPaths).toHaveLength(3);
    for (const p of miniPaths) {
      expect(p.kind).toBe('knight_l');
      if (p.kind === 'knight_l') {
        for (const pt of p.points) {
          expect(pt.x).toBeGreaterThanOrEqual(0);
          expect(pt.x).toBeLessThanOrEqual(100);
          expect(pt.y).toBeGreaterThanOrEqual(0);
          expect(pt.y).toBeLessThanOrEqual(100);
        }
      }
    }
    expect(computeMoveGuidePaths('z9', 'q', ['a1'])).toEqual([]);
  });

  it('computes FLIP square deltas across standard 8x8, flipped, and 6x6 mini-boards (#201)', () => {
    expect(computeSquareDelta('e7', 'e5')).toEqual({ dxCols: 0, dyRows: -2 });
    expect(computeSquareDelta('h8', 'f8')).toEqual({ dxCols: 2, dyRows: 0 });
    expect(computeSquareDelta('f8', 'c5')).toEqual({ dxCols: 3, dyRows: -3 });

    // Flipped 8x8 orientation
    const flippedFiles = ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'] as const;
    const flippedRanks = [1, 2, 3, 4, 5, 6, 7, 8] as const;
    expect(computeSquareDelta('e7', 'e5', flippedFiles, flippedRanks)).toEqual({
      dxCols: 0,
      dyRows: 2,
    });

    // Partial 6x6 mini-board
    const files6 = ['a', 'b', 'c', 'd', 'e', 'f'] as const;
    const ranks6 = [6, 5, 4, 3, 2, 1] as const;
    expect(computeSquareDelta('b6', 'd4', files6, ranks6)).toEqual({
      dxCols: -2,
      dyRows: -2,
    });
    expect(computeSquareDelta('h8', 'f8', files6, ranks6)).toBeNull();

    // Same-square and invalid inputs
    expect(computeSquareDelta('e4', 'e4')).toBeNull();
    expect(computeSquareDelta('z9', 'e4')).toBeNull();
  });

  it('detects companion castling rook moves only for king castling pairs (#201)', () => {
    expect(detectCastlingRookMove('e1', 'g1', 'k')).toEqual({ from: 'h1', to: 'f1' });
    expect(detectCastlingRookMove('e1', 'c1', 'k')).toEqual({ from: 'a1', to: 'd1' });
    expect(detectCastlingRookMove('e8', 'g8', 'k')).toEqual({ from: 'h8', to: 'f8' });
    expect(detectCastlingRookMove('e8', 'c8', 'k')).toEqual({ from: 'a8', to: 'd8' });

    for (const nonKing of ['q', 'r', 'n', 'b', 'p'] as const) {
      expect(detectCastlingRookMove('e1', 'g1', nonKing)).toBeNull();
      expect(detectCastlingRookMove('e8', 'c8', nonKing)).toBeNull();
    }

    expect(detectCastlingRookMove('e1', 'f1', 'k')).toBeNull();
    expect(detectCastlingRookMove('e1', 'd1', 'k')).toBeNull();
    expect(detectCastlingRookMove('g1', 'e1', 'k')).toBeNull();
    expect(detectCastlingRookMove('d1', 'f1', 'k')).toBeNull();
  });
});
