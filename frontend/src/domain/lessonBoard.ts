import { Chess, type Square } from 'chess.js';
import { FILES, RANKS } from './boardGeometry';
import type {
  ArrowHint,
  PieceColor,
  PieceType,
  PositionTacticalSummary,
  SquareControlInfo,
  SquareCoord,
} from './chessTypes';

export interface LessonPiece {
  color: PieceColor;
  type: PieceType;
}

export interface ParsedLessonBoard {
  pieces: Record<SquareCoord, LessonPiece | null>;
  turn: PieceColor;
  hasBothKings: boolean;
  restFields: string;
}

export interface LessonMoveOutcome {
  nextFen: string;
  uci: string;
  san: string;
  matchedValidMove: boolean;
}

const PIECE_VALUES_MAP: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export function getLessonPieceValue(type: PieceType): number {
  return PIECE_VALUES_MAP[type];
}

export function buildLessonTacticalSummary(
  fen: string,
  parsedBoard: ParsedLessonBoard,
  arrows: readonly ArrowHint[] = [],
): PositionTacticalSummary {
  const attackerDefenderMap: Record<SquareCoord, SquareControlInfo> = {};
  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (const rank of RANKS) {
    for (const file of FILES) {
      const square = `${file}${rank}`;
      const piece = parsedBoard.pieces[square] ?? null;
      const value = piece ? getLessonPieceValue(piece.type) : 0;
      if (piece) {
        if (piece.color === 'w') {
          whiteMaterial += value;
        } else {
          blackMaterial += value;
        }
      }
      attackerDefenderMap[square] = {
        square,
        occupant: piece ? { color: piece.color, type: piece.type, value } : null,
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
      };
    }
  }

  return {
    fen,
    turn: parsedBoard.turn,
    inCheck: false,
    isCheckmate: false,
    isStalemate: false,
    isDraw: false,
    isGameOver: false,
    materialBalance: whiteMaterial - blackMaterial,
    whiteMaterial,
    blackMaterial,
    capturedByWhite: [],
    capturedByBlack: [],
    hangingSquares: [],
    attackerDefenderMap,
    bestMove: null,
    bestMoveSan: null,
    topLines: [],
    arrows: [...arrows],
  };
}

function squareToCoords(sq: SquareCoord): { file: number; rank: number } | null {
  if (sq.length !== 2) {
    return null;
  }
  const file = FILES.indexOf(sq[0].toLowerCase() as (typeof FILES)[number]);
  const rank = Number.parseInt(sq[1], 10) - 1;
  if (file < 0 || !Number.isInteger(rank) || rank < 0 || rank > 7) {
    return null;
  }
  return { file, rank };
}

function coordsToSquare(file: number, rank: number): SquareCoord | null {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) {
    return null;
  }
  return `${FILES[file]}${rank + 1}`;
}

export function parseLessonFen(fen: string): ParsedLessonBoard {
  const pieces: Record<SquareCoord, LessonPiece | null> = {};
  for (const rank of RANKS) {
    for (const file of FILES) {
      pieces[`${file}${rank}`] = null;
    }
  }

  const trimmed = fen.trim();
  const parts = trimmed.split(/\s+/);
  const placement = parts[0] ?? '8/8/8/8/8/8/8/8';
  const turn: PieceColor = parts[1] === 'b' ? 'b' : 'w';
  const restFields = parts.slice(2).join(' ') || '- - 0 1';

  const ranks = placement.split('/');
  let hasWhiteKing = false;
  let hasBlackKing = false;

  for (let rowIdx = 0; rowIdx < Math.min(8, ranks.length); rowIdx += 1) {
    const rankNum = 8 - rowIdx;
    let fileIdx = 0;
    for (const ch of ranks[rowIdx]) {
      if (ch >= '1' && ch <= '8') {
        fileIdx += Number.parseInt(ch, 10);
        continue;
      }
      if (fileIdx >= 8) {
        break;
      }
      const lower = ch.toLowerCase();
      if (
        lower === 'p' ||
        lower === 'n' ||
        lower === 'b' ||
        lower === 'r' ||
        lower === 'q' ||
        lower === 'k'
      ) {
        const color: PieceColor = ch === ch.toUpperCase() ? 'w' : 'b';
        const sq = `${FILES[fileIdx]}${rankNum}`;
        pieces[sq] = { color, type: lower };
        if (lower === 'k') {
          if (color === 'w') {
            hasWhiteKing = true;
          } else {
            hasBlackKing = true;
          }
        }
        fileIdx += 1;
      }
    }
  }

  return {
    pieces,
    turn,
    hasBothKings: hasWhiteKing && hasBlackKing,
    restFields,
  };
}

function serializeLessonFen(
  pieces: Record<SquareCoord, LessonPiece | null>,
  turn: PieceColor,
  restFields: string,
): string {
  const rankStrings: string[] = [];
  for (const rank of RANKS) {
    let row = '';
    let emptyRun = 0;
    for (const file of FILES) {
      const piece = pieces[`${file}${rank}`];
      if (!piece) {
        emptyRun += 1;
      } else {
        if (emptyRun > 0) {
          row += String(emptyRun);
          emptyRun = 0;
        }
        row += piece.color === 'w' ? piece.type.toUpperCase() : piece.type;
      }
    }
    if (emptyRun > 0) {
      row += String(emptyRun);
    }
    rankStrings.push(row);
  }
  return `${rankStrings.join('/')} ${turn} ${restFields}`;
}

function computePseudoLegalTargets(
  board: ParsedLessonBoard,
  fromSquare: SquareCoord,
): SquareCoord[] {
  const piece = board.pieces[fromSquare];
  if (!piece || piece.color !== board.turn) {
    return [];
  }
  const origin = squareToCoords(fromSquare);
  if (!origin) {
    return [];
  }

  const targets: SquareCoord[] = [];
  const enemy: PieceColor = piece.color === 'w' ? 'b' : 'w';

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? 1 : -1;
    const startRank = piece.color === 'w' ? 1 : 6;
    const oneStep = coordsToSquare(origin.file, origin.rank + dir);
    if (oneStep && !board.pieces[oneStep]) {
      targets.push(oneStep);
      const twoStep = coordsToSquare(origin.file, origin.rank + dir * 2);
      if (origin.rank === startRank && twoStep && !board.pieces[twoStep]) {
        targets.push(twoStep);
      }
    }
    for (const df of [-1, 1]) {
      const diag = coordsToSquare(origin.file + df, origin.rank + dir);
      if (diag && board.pieces[diag]?.color === enemy) {
        targets.push(diag);
      }
    }
    return targets;
  }

  if (piece.type === 'n') {
    const jumps: ReadonlyArray<readonly [number, number]> = [
      [1, 2],
      [2, 1],
      [2, -1],
      [1, -2],
      [-1, -2],
      [-2, -1],
      [-2, 1],
      [-1, 2],
    ];
    for (const [df, dr] of jumps) {
      const sq = coordsToSquare(origin.file + df, origin.rank + dr);
      if (sq && board.pieces[sq]?.color !== piece.color) {
        targets.push(sq);
      }
    }
    return targets;
  }

  if (piece.type === 'k') {
    for (let df = -1; df <= 1; df += 1) {
      for (let dr = -1; dr <= 1; dr += 1) {
        if (df === 0 && dr === 0) {
          continue;
        }
        const sq = coordsToSquare(origin.file + df, origin.rank + dr);
        if (sq && board.pieces[sq]?.color !== piece.color) {
          targets.push(sq);
        }
      }
    }
    return targets;
  }

  const directions: Array<readonly [number, number]> = [];
  if (piece.type === 'r' || piece.type === 'q') {
    directions.push([1, 0], [-1, 0], [0, 1], [0, -1]);
  }
  if (piece.type === 'b' || piece.type === 'q') {
    directions.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
  }

  for (const [df, dr] of directions) {
    let f = origin.file + df;
    let r = origin.rank + dr;
    while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
      const sq = coordsToSquare(f, r)!;
      const occupant = board.pieces[sq];
      if (!occupant) {
        targets.push(sq);
      } else {
        if (occupant.color === enemy) {
          targets.push(sq);
        }
        break;
      }
      f += df;
      r += dr;
    }
  }

  return targets;
}

export function getLessonLegalTargets(fen: string, fromSquare: SquareCoord): SquareCoord[] {
  const board = parseLessonFen(fen);
  const piece = board.pieces[fromSquare];
  if (!piece || piece.color !== board.turn) {
    return [];
  }

  if (board.hasBothKings) {
    try {
      const chess = new Chess(fen);
      const moves = chess.moves({ square: fromSquare as Square, verbose: true });
      const uniqueTargets = new Set<SquareCoord>();
      for (const move of moves) {
        uniqueTargets.add(move.to);
      }
      return Array.from(uniqueTargets);
    } catch {
      // Fall back to pseudo-legal generation for non-standard FENs
    }
  }

  return computePseudoLegalTargets(board, fromSquare);
}

export function isMicroCheckMoveValid(
  uci: string,
  validUciMoves: readonly string[],
): boolean {
  const normalized = uci.trim().toLowerCase();
  const base4 = normalized.slice(0, 4);
  return validUciMoves.some((candidate) => {
    const clean = candidate.trim().toLowerCase();
    if (clean === normalized) {
      return true;
    }
    // Match promotion move when player clicks from->to and validUciMoves includes promotion
    if (clean.length === 5 && normalized.length === 5) {
      return clean === normalized;
    }
    return clean.slice(0, 4) === base4 && (clean.length === 4 || normalized.length === 4);
  });
}

function resolvePromotionPiece(
  from: SquareCoord,
  to: SquareCoord,
  piece: LessonPiece,
  validUciMoves: readonly string[],
): 'q' | 'r' | 'b' | 'n' | undefined {
  if (piece.type !== 'p') {
    return undefined;
  }
  const toRank = to[1];
  const isPromotion =
    (piece.color === 'w' && toRank === '8') || (piece.color === 'b' && toRank === '1');
  if (!isPromotion) {
    return undefined;
  }
  const base = `${from}${to}`.toLowerCase();
  for (const candidate of validUciMoves) {
    const clean = candidate.trim().toLowerCase();
    if (clean.startsWith(base) && clean.length === 5) {
      const promo = clean[4];
      if (promo === 'q' || promo === 'r' || promo === 'b' || promo === 'n') {
        return promo;
      }
    }
  }
  return 'q';
}

export function applyLessonMove(
  fen: string,
  from: SquareCoord,
  to: SquareCoord,
  validUciMoves: readonly string[] = [],
): LessonMoveOutcome | null {
  const board = parseLessonFen(fen);
  const piece = board.pieces[from];
  if (!piece || piece.color !== board.turn) {
    return null;
  }

  const legalTargets = getLessonLegalTargets(fen, from);
  if (!legalTargets.includes(to)) {
    return null;
  }

  const promotion = resolvePromotionPiece(from, to, piece, validUciMoves);

  if (board.hasBothKings) {
    try {
      const chess = new Chess(fen);
      const result = chess.move({
        from: from as Square,
        to: to as Square,
        ...(promotion ? { promotion } : {}),
      });
      if (!result) {
        return null;
      }
      const uci = `${result.from}${result.to}${result.promotion ?? ''}`;
      return {
        nextFen: chess.fen(),
        uci,
        san: result.san,
        matchedValidMove: isMicroCheckMoveValid(uci, validUciMoves),
      };
    } catch {
      // Fall through to kingless/variant update
    }
  }

  const nextPieces: Record<SquareCoord, LessonPiece | null> = { ...board.pieces };
  const captured = nextPieces[to] !== null;
  nextPieces[from] = null;
  nextPieces[to] = promotion
    ? { color: piece.color, type: promotion }
    : { color: piece.color, type: piece.type };

  const nextTurn: PieceColor = board.turn === 'w' ? 'b' : 'w';
  const nextFen = serializeLessonFen(nextPieces, nextTurn, board.restFields);
  const uci = `${from}${to}${promotion ?? ''}`;
  const piecePrefix = piece.type === 'p' ? (captured ? from[0] : '') : piece.type.toUpperCase();
  const san = `${piecePrefix}${captured ? 'x' : ''}${to}${promotion ? `=${promotion.toUpperCase()}` : ''}`;

  return {
    nextFen,
    uci,
    san,
    matchedValidMove: isMicroCheckMoveValid(uci, validUciMoves),
  };
}
