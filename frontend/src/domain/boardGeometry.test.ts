import { describe, expect, it } from 'vitest';
import {
  ARROW_COLOR_HEX,
  computeArrowGeometry,
  computeCapturedSinceStart,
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
});
