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
