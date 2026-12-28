/**
 * Pure domain selector for the SkillIndexClashCard hero matchup (#176, REQ-UX-016).
 */

export const CHESS_PIECE_TYPES = [
  'king',
  'queen',
  'rook',
  'bishop',
  'knight',
  'pawn',
] as const;

export type ChessPieceType = (typeof CHESS_PIECE_TYPES)[number];

export interface ClashPiecePair {
  whitePiece: ChessPieceType;
  blackPiece: ChessPieceType;
}

export const ALL_CLASH_PAIRS: readonly ClashPiecePair[] = CHESS_PIECE_TYPES.flatMap((whitePiece) =>
  CHESS_PIECE_TYPES.map((blackPiece) => ({ whitePiece, blackPiece })),
);

function pickFromList<T>(items: readonly T[], rng: () => number): T {
  const raw = rng();
  const normalized = Number.isFinite(raw) ? raw : 0;
  const clamped = Math.min(1 - Number.EPSILON, Math.max(0, normalized));
  const index = Math.min(items.length - 1, Math.floor(clamped * items.length));
  return items[index];
}

export function selectRandomClashPair(rng: () => number = Math.random): ClashPiecePair {
  return pickFromList(ALL_CLASH_PAIRS, rng);
}

export function selectNextClashPair(
  current: ClashPiecePair,
  rng: () => number = Math.random,
): ClashPiecePair {
  const alternatives = ALL_CLASH_PAIRS.filter(
    (pair) => pair.whitePiece !== current.whitePiece || pair.blackPiece !== current.blackPiece,
  );
  return pickFromList(alternatives, rng);
}
