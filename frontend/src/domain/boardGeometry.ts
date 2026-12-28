import { Chess, SQUARES } from 'chess.js';
import type {
  ArrowColor,
  ArrowHint,
  PieceType,
  PositionTacticalSummary,
  SquareControlInfo,
  SquareCoord,
} from './chessTypes';
import type { PendingBlunderState } from '../state/gameStore';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = [8, 7, 6, 5, 4, 3, 2, 1] as const;

export const BOARD_COORDS: readonly SquareCoord[] = RANKS.flatMap((rank) =>
  FILES.map((file) => `${file}${rank}`),
);

export const PIECE_GLYPHS: Record<string, string> = {
  K: '♔',
  Q: '♕',
  R: '♖',
  B: '♗',
  N: '♘',
  P: '♙',
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
};

export const CAPTURE_GLYPHS_BLACK: Record<Exclude<PieceType, 'k'>, string> = {
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
};

export const ARROW_COLOR_HEX: Record<ArrowColor, string> = {
  green: '#22c55e',
  amber: '#f59e0b',
  red: '#ef4444',
  blue: '#38bdf8',
};

export interface BoardPoint {
  x: number;
  y: number;
}

export interface RenderedArrowGeometry {
  id: string;
  from: SquareCoord;
  to: SquareCoord;
  color: ArrowColor;
  strokeHex: string;
  markerId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type MoveGuidePath =
  | {
      kind: 'ray';
      id: string;
      from: SquareCoord;
      to: SquareCoord;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }
  | {
      kind: 'knight_l';
      id: string;
      from: SquareCoord;
      to: SquareCoord;
      points: readonly BoardPoint[];
    };

export interface SquareGridDelta {
  dxCols: number;
  dyRows: number;
}

export interface CapturedPiecesSummary {
  capturedByWhite: Exclude<PieceType, 'k'>[];
  capturedByBlack: Exclude<PieceType, 'k'>[];
}

export interface ResolveArrowsInput {
  pendingBlunder: PendingBlunderState | null;
  coachArrows?: readonly ArrowHint[];
  hintArrows: readonly ArrowHint[];
  tacticalSummary: PositionTacticalSummary;
  lastAiMove: { from: SquareCoord; to: SquareCoord } | null;
  inspectedControl: SquareControlInfo | null;
  showInspectionArrows: boolean;
}

const CAPTURE_ORDER: readonly Exclude<PieceType, 'k'>[] = ['q', 'r', 'b', 'n', 'p'];
const ARROW_START_TRIM = 2.0;
const ARROW_END_TRIM = 3.4;

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const tmp = x % y;
    x = y;
    y = tmp;
  }
  return x || 1;
}

export function squareToGridCell(
  square: SquareCoord,
  visibleFiles: readonly string[] = FILES,
  visibleRanks: readonly number[] = RANKS,
): { col: number; row: number } | null {
  if (square.length !== 2 || visibleFiles.length === 0 || visibleRanks.length === 0) {
    return null;
  }
  const col = visibleFiles.indexOf(square[0].toLowerCase());
  const rankNum = Number.parseInt(square[1], 10);
  const row = visibleRanks.indexOf(rankNum);
  if (col < 0 || row < 0) {
    return null;
  }
  return { col, row };
}

const CASTLING_ROOK_MOVES: Record<string, { from: SquareCoord; to: SquareCoord }> = {
  'e1->g1': { from: 'h1', to: 'f1' },
  'e1->c1': { from: 'a1', to: 'd1' },
  'e8->g8': { from: 'h8', to: 'f8' },
  'e8->c8': { from: 'a8', to: 'd8' },
};

/**
 * Returns the FLIP start offset (fromCell - toCell) in visible grid columns/rows
 * so animating translate(dxCols * sq, dyRows * sq) -> translate(0, 0) glides from -> to.
 */
export function computeSquareDelta(
  from: SquareCoord,
  to: SquareCoord,
  visibleFiles: readonly string[] = FILES,
  visibleRanks: readonly number[] = RANKS,
): SquareGridDelta | null {
  const fromCell = squareToGridCell(from, visibleFiles, visibleRanks);
  const toCell = squareToGridCell(to, visibleFiles, visibleRanks);
  if (!fromCell || !toCell) {
    return null;
  }
  const dxCols = fromCell.col - toCell.col;
  const dyRows = fromCell.row - toCell.row;
  if (dxCols === 0 && dyRows === 0) {
    return null;
  }
  return { dxCols, dyRows };
}

export function detectCastlingRookMove(
  from: SquareCoord,
  to: SquareCoord,
  movedPieceType: PieceType,
): { from: SquareCoord; to: SquareCoord } | null {
  if (movedPieceType !== 'k') {
    return null;
  }
  return CASTLING_ROOK_MOVES[`${from.toLowerCase()}->${to.toLowerCase()}`] ?? null;
}

export function clientPointToSquare(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>,
  visibleFiles: readonly string[] = FILES,
  visibleRanks: readonly number[] = RANKS,
): SquareCoord | null {
  if (
    rect.width <= 0 ||
    rect.height <= 0 ||
    visibleFiles.length === 0 ||
    visibleRanks.length === 0
  ) {
    return null;
  }
  const relX = clientX - rect.left;
  const relY = clientY - rect.top;
  if (relX < 0 || relY < 0 || relX >= rect.width || relY >= rect.height) {
    return null;
  }
  const col = Math.floor((relX / rect.width) * visibleFiles.length);
  const row = Math.floor((relY / rect.height) * visibleRanks.length);
  if (col < 0 || col >= visibleFiles.length || row < 0 || row >= visibleRanks.length) {
    return null;
  }
  return `${visibleFiles[col]}${visibleRanks[row]}`;
}

export function computeMoveGuidePaths(
  origin: SquareCoord,
  pieceType: PieceType,
  legalTargets: readonly SquareCoord[],
  visibleFiles: readonly string[] = FILES,
  visibleRanks: readonly number[] = RANKS,
): MoveGuidePath[] {
  const originCell = squareToGridCell(origin, visibleFiles, visibleRanks);
  if (!originCell) {
    return [];
  }

  const seen = new Set<SquareCoord>();
  const validTargets: Array<{ square: SquareCoord; cell: { col: number; row: number } }> = [];
  for (const target of legalTargets) {
    if (target === origin || seen.has(target)) {
      continue;
    }
    const cell = squareToGridCell(target, visibleFiles, visibleRanks);
    if (!cell) {
      continue;
    }
    seen.add(target);
    validTargets.push({ square: target, cell });
  }

  if (validTargets.length === 0) {
    return [];
  }

  const cellW = 100 / visibleFiles.length;
  const cellH = 100 / visibleRanks.length;
  const unit = Math.min(cellW, cellH);

  const cellCenter = (col: number, row: number): BoardPoint => ({
    x: ((col + 0.5) * 100) / visibleFiles.length,
    y: ((row + 0.5) * 100) / visibleRanks.length,
  });

  const pOrigin = cellCenter(originCell.col, originCell.row);

  const buildRayPath = (
    targetSq: SquareCoord,
    targetCell: { col: number; row: number },
  ): MoveGuidePath | null => {
    const p2 = cellCenter(targetCell.col, targetCell.row);
    const dx = p2.x - pOrigin.x;
    const dy = p2.y - pOrigin.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 0.01) {
      return null;
    }
    const startTrim = Math.min(unit * 0.16, dist * 0.25);
    const endTrim = Math.min(unit * 0.26, dist * 0.35);
    const ux = dx / dist;
    const uy = dy / dist;
    return {
      kind: 'ray',
      id: `guide-ray-${origin}-${targetSq}`,
      from: origin,
      to: targetSq,
      x1: round2(pOrigin.x + ux * startTrim),
      y1: round2(pOrigin.y + uy * startTrim),
      x2: round2(p2.x - ux * endTrim),
      y2: round2(p2.y - uy * endTrim),
    };
  };

  if (pieceType === 'n') {
    const paths: MoveGuidePath[] = [];
    for (const { square: targetSq, cell: targetCell } of validTargets) {
      const dCol = targetCell.col - originCell.col;
      const dRow = targetCell.row - originCell.row;
      const isKnightJump =
        (Math.abs(dCol) === 2 && Math.abs(dRow) === 1) ||
        (Math.abs(dCol) === 1 && Math.abs(dRow) === 2);
      if (!isKnightJump) {
        const ray = buildRayPath(targetSq, targetCell);
        if (ray) {
          paths.push(ray);
        }
        continue;
      }
      const elbowCell =
        Math.abs(dCol) === 2
          ? { col: targetCell.col, row: originCell.row }
          : { col: originCell.col, row: targetCell.row };
      const pElbow = cellCenter(elbowCell.col, elbowCell.row);
      const pTarget = cellCenter(targetCell.col, targetCell.row);
      const leg1Dx = pElbow.x - pOrigin.x;
      const leg1Dy = pElbow.y - pOrigin.y;
      const leg1Dist = Math.hypot(leg1Dx, leg1Dy);
      const leg2Dx = pTarget.x - pElbow.x;
      const leg2Dy = pTarget.y - pElbow.y;
      const leg2Dist = Math.hypot(leg2Dx, leg2Dy);
      const startTrim = Math.min(unit * 0.16, leg1Dist * 0.25);
      const endTrim = Math.min(unit * 0.26, leg2Dist * 0.35);
      const startPt: BoardPoint = {
        x: round2(pOrigin.x + (leg1Dx / leg1Dist) * startTrim),
        y: round2(pOrigin.y + (leg1Dy / leg1Dist) * startTrim),
      };
      const elbowPt: BoardPoint = {
        x: round2(pElbow.x),
        y: round2(pElbow.y),
      };
      const endPt: BoardPoint = {
        x: round2(pTarget.x - (leg2Dx / leg2Dist) * endTrim),
        y: round2(pTarget.y - (leg2Dy / leg2Dist) * endTrim),
      };
      paths.push({
        kind: 'knight_l',
        id: `guide-knight-${origin}-${targetSq}`,
        from: origin,
        to: targetSq,
        points: [startPt, elbowPt, endPt],
      });
    }
    return paths;
  }

  if (pieceType === 'r' || pieceType === 'b' || pieceType === 'q') {
    const dirOrder: string[] = [];
    const furthestByDir = new Map<
      string,
      { square: SquareCoord; cell: { col: number; row: number }; distSq: number }
    >();
    for (const { square: targetSq, cell: targetCell } of validTargets) {
      const dCol = targetCell.col - originCell.col;
      const dRow = targetCell.row - originCell.row;
      const g = gcd(dCol, dRow);
      const dirKey = `${dCol / g},${dRow / g}`;
      const distSq = dCol * dCol + dRow * dRow;
      const existing = furthestByDir.get(dirKey);
      if (!existing) {
        dirOrder.push(dirKey);
        furthestByDir.set(dirKey, { square: targetSq, cell: targetCell, distSq });
      } else if (distSq > existing.distSq) {
        furthestByDir.set(dirKey, { square: targetSq, cell: targetCell, distSq });
      }
    }
    const paths: MoveGuidePath[] = [];
    for (const dirKey of dirOrder) {
      const entry = furthestByDir.get(dirKey);
      if (!entry) {
        continue;
      }
      const ray = buildRayPath(entry.square, entry.cell);
      if (ray) {
        paths.push(ray);
      }
    }
    return paths;
  }

  const paths: MoveGuidePath[] = [];
  for (const { square: targetSq, cell: targetCell } of validTargets) {
    const ray = buildRayPath(targetSq, targetCell);
    if (ray) {
      paths.push(ray);
    }
  }
  return paths;
}

export function squareToBoardCenter(
  square: SquareCoord,
  visibleFiles: readonly string[] = FILES,
  visibleRanks: readonly number[] = RANKS,
): BoardPoint | null {
  if (square.length !== 2) {
    return null;
  }
  const fileIdx = visibleFiles.indexOf(square[0].toLowerCase());
  const rankNum = Number.parseInt(square[1], 10);
  const rankIdx = visibleRanks.indexOf(rankNum);
  if (fileIdx < 0 || rankIdx < 0 || visibleFiles.length === 0 || visibleRanks.length === 0) {
    return null;
  }
  return {
    x: ((fileIdx + 0.5) * 100) / visibleFiles.length,
    y: ((rankIdx + 0.5) * 100) / visibleRanks.length,
  };
}

export function computeArrowGeometry(
  arrow: ArrowHint,
  visibleFiles: readonly string[] = FILES,
  visibleRanks: readonly number[] = RANKS,
): RenderedArrowGeometry | null {
  if (arrow.from === arrow.to) {
    return null;
  }
  const p1 = squareToBoardCenter(arrow.from, visibleFiles, visibleRanks);
  const p2 = squareToBoardCenter(arrow.to, visibleFiles, visibleRanks);
  if (!p1 || !p2) {
    return null;
  }

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= ARROW_START_TRIM + ARROW_END_TRIM) {
    return null;
  }

  const ux = dx / dist;
  const uy = dy / dist;

  return {
    id: `${arrow.from}-${arrow.to}-${arrow.color}`,
    from: arrow.from,
    to: arrow.to,
    color: arrow.color,
    strokeHex: ARROW_COLOR_HEX[arrow.color],
    markerId: `arrow-head-${arrow.color}`,
    x1: Number((p1.x + ux * ARROW_START_TRIM).toFixed(2)),
    y1: Number((p1.y + uy * ARROW_START_TRIM).toFixed(2)),
    x2: Number((p2.x - ux * ARROW_END_TRIM).toFixed(2)),
    y2: Number((p2.y - uy * ARROW_END_TRIM).toFixed(2)),
  };
}

function countSidePieces(fen: string): {
  w: Record<Exclude<PieceType, 'k'>, number>;
  b: Record<Exclude<PieceType, 'k'>, number>;
} {
  const counts = {
    w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    b: { q: 0, r: 0, b: 0, n: 0, p: 0 },
  };
  const chess = new Chess(fen);
  for (const sq of SQUARES) {
    const piece = chess.get(sq);
    if (!piece || piece.type === 'k') {
      continue;
    }
    counts[piece.color][piece.type] += 1;
  }
  return counts;
}

export function computeCapturedSinceStart(
  initialFen: string,
  currentFen: string,
): CapturedPiecesSummary {
  const initialCounts = countSidePieces(initialFen);
  const currentCounts = countSidePieces(currentFen);

  const capturedByWhite: Exclude<PieceType, 'k'>[] = [];
  const capturedByBlack: Exclude<PieceType, 'k'>[] = [];

  for (const pieceType of CAPTURE_ORDER) {
    const missingBlack = Math.max(0, initialCounts.b[pieceType] - currentCounts.b[pieceType]);
    for (let i = 0; i < missingBlack; i += 1) {
      capturedByWhite.push(pieceType);
    }

    const missingWhite = Math.max(0, initialCounts.w[pieceType] - currentCounts.w[pieceType]);
    for (let i = 0; i < missingWhite; i += 1) {
      capturedByBlack.push(pieceType);
    }
  }

  return { capturedByWhite, capturedByBlack };
}

function dedupeArrowsByPair(arrows: readonly ArrowHint[]): ArrowHint[] {
  const seen = new Set<string>();
  const unique: ArrowHint[] = [];
  for (const arrow of arrows) {
    const key = `${arrow.from}->${arrow.to}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(arrow);
    }
  }
  return unique;
}

export function resolveActiveBoardArrows(params: ResolveArrowsInput): ArrowHint[] {
  const {
    pendingBlunder,
    coachArrows,
    hintArrows,
    tacticalSummary,
    lastAiMove,
    inspectedControl,
    showInspectionArrows,
  } = params;

  if (pendingBlunder) {
    return dedupeArrowsByPair(pendingBlunder.arrows);
  }

  if (coachArrows && coachArrows.length > 0) {
    return dedupeArrowsByPair([...coachArrows, ...hintArrows]);
  }

  const combined: ArrowHint[] = [...hintArrows, ...tacticalSummary.arrows];

  if (
    showInspectionArrows &&
    inspectedControl &&
    inspectedControl.occupant &&
    (inspectedControl.attackers > 0 || inspectedControl.defenders > 0) &&
    hintArrows.length === 0
  ) {
    const targetSq = inspectedControl.square;
    if (inspectedControl.occupant.color === 'b') {
      const attackColor: ArrowColor =
        inspectedControl.tradeOutcome === 'free_capture' ||
        inspectedControl.tradeOutcome === 'winning_capture'
          ? 'green'
          : 'amber';
      for (const src of inspectedControl.attackerSquares) {
        combined.push({ from: src, to: targetSq, color: attackColor });
      }
      for (const src of inspectedControl.defenderSquares) {
        combined.push({ from: src, to: targetSq, color: 'red' });
      }
    } else {
      for (const src of inspectedControl.attackerSquares) {
        combined.push({ from: src, to: targetSq, color: 'red' });
      }
      for (const src of inspectedControl.defenderSquares) {
        combined.push({ from: src, to: targetSq, color: 'blue' });
      }
    }
  }

  if (lastAiMove && hintArrows.length === 0) {
    combined.push({
      from: lastAiMove.from,
      to: lastAiMove.to,
      color: 'amber',
    });
  }

  return dedupeArrowsByPair(combined);
}
