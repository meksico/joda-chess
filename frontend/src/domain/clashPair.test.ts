import { describe, expect, it } from 'vitest';
import {
  ALL_CLASH_PAIRS,
  CHESS_PIECE_TYPES,
  selectNextClashPair,
  selectRandomClashPair,
} from './clashPair';

describe('clashPair (#176)', () => {
  it('defines all 6 chess pieces and all 36 unique (whitePiece, blackPiece) matchups', () => {
    expect(CHESS_PIECE_TYPES).toEqual(['king', 'queen', 'rook', 'bishop', 'knight', 'pawn']);
    expect(ALL_CLASH_PAIRS).toHaveLength(36);
    const keys = new Set(ALL_CLASH_PAIRS.map((p) => `${p.whitePiece}-${p.blackPiece}`));
    expect(keys.size).toBe(36);
  });

  it('selects index 0, mid-range, and index 35 and clamps edge RNG values safely', () => {
    expect(selectRandomClashPair(() => 0)).toEqual({ whitePiece: 'king', blackPiece: 'king' });
    expect(selectRandomClashPair(() => 18 / 36)).toEqual({ whitePiece: 'bishop', blackPiece: 'king' });
    expect(selectRandomClashPair(() => 0.999999)).toEqual({ whitePiece: 'pawn', blackPiece: 'pawn' });

    expect(selectRandomClashPair(() => -1)).toEqual({ whitePiece: 'king', blackPiece: 'king' });
    expect(selectRandomClashPair(() => 1)).toEqual({ whitePiece: 'pawn', blackPiece: 'pawn' });
    expect(selectRandomClashPair(() => 2)).toEqual({ whitePiece: 'pawn', blackPiece: 'pawn' });
    expect(selectRandomClashPair(() => Number.NaN)).toEqual({ whitePiece: 'king', blackPiece: 'king' });
  });

  it('guarantees selectNextClashPair always picks a different pair across all 36 starting pairs', () => {
    const edgeRngs = [-0.5, 0, 0.25, 0.5, 0.999999, 1, 2, Number.NaN];
    for (const current of ALL_CLASH_PAIRS) {
      for (const value of edgeRngs) {
        const next = selectNextClashPair(current, () => value);
        expect(
          next.whitePiece !== current.whitePiece || next.blackPiece !== current.blackPiece,
          `Repeated pair ${current.whitePiece}-${current.blackPiece} for rng=${value}`,
        ).toBe(true);
      }
    }
  });
});
