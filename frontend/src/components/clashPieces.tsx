import type { ReactNode } from 'react';
import type { ChessPieceType } from '../domain/clashPair';

export const CLASH_PIECE_VIEWBOX = '0 0 80 110';

export type ClashPieceSide = 'white' | 'black';

interface PiecePalette {
  fill: string;
  stroke: string;
  strokeWidth: number;
  facetFill: string;
  facetOpacity: number;
}

const WHITE_PALETTE: PiecePalette = {
  fill: 'var(--clash-piece-white-fill)',
  stroke: 'var(--clash-piece-white-stroke)',
  strokeWidth: 3,
  facetFill: 'var(--clash-piece-white-stroke)',
  facetOpacity: 0.2,
};

const BLACK_PALETTE: PiecePalette = {
  fill: 'var(--clash-piece-black-fill)',
  stroke: 'var(--clash-piece-black-highlight)',
  strokeWidth: 2.5,
  facetFill: 'var(--clash-piece-black-highlight)',
  facetOpacity: 0.55,
};

function renderKing(p: PiecePalette): ReactNode {
  return (
    <>
      <polygon
        points="37,6 43,6 43,13 50,13 50,19 43,19 43,27 37,27 37,19 30,19 30,13 37,13"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <polygon
        points="22,30 58,30 53,50 47,76 57,92 23,92 33,76 27,50"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <polygon
        points="40,30 58,30 53,50 47,76 57,92 40,92"
        fill={p.facetFill}
        opacity={p.facetOpacity}
      />
      <line x1="27" y1="48" x2="53" y2="48" stroke={p.stroke} strokeWidth={2} />
      <rect
        x="17"
        y="92"
        width="46"
        height="7"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <rect
        x="13"
        y="99"
        width="54"
        height="6"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
    </>
  );
}

function renderQueen(p: PiecePalette): ReactNode {
  return (
    <>
      <polygon
        points="16,24 27,40 31,20 40,36 49,20 53,40 64,24 56,52 24,52"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <polygon points="40,12 44,18 40,24 36,18" fill={p.fill} stroke={p.stroke} strokeWidth={2} />
      <polygon
        points="24,52 56,52 47,76 57,92 23,92 33,76"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <polygon
        points="40,36 49,20 53,40 64,24 56,52 47,76 57,92 40,92"
        fill={p.facetFill}
        opacity={p.facetOpacity}
      />
      <rect
        x="17"
        y="92"
        width="46"
        height="7"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <rect
        x="13"
        y="99"
        width="54"
        height="6"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
    </>
  );
}

function renderRook(p: PiecePalette): ReactNode {
  return (
    <>
      <polygon
        points="16,18 27,18 27,28 34,28 34,18 46,18 46,28 53,28 53,18 64,18 64,38 56,46 24,46 16,38"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <polygon
        points="24,46 56,46 53,80 59,92 21,92 27,80"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <polygon
        points="40,18 46,18 46,28 53,28 53,18 64,18 64,38 56,46 53,80 59,92 40,92"
        fill={p.facetFill}
        opacity={p.facetOpacity}
      />
      <line x1="25" y1="62" x2="55" y2="62" stroke={p.stroke} strokeWidth={2} />
      <rect
        x="15"
        y="92"
        width="50"
        height="13"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
    </>
  );
}

function renderBishop(p: PiecePalette): ReactNode {
  return (
    <>
      <polygon
        points="40,8 45,14 40,20 35,14"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <polygon
        points="40,20 56,40 50,58 30,58 24,40"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <line x1="34" y1="31" x2="49" y2="46" stroke={p.stroke} strokeWidth={3} />
      <polygon
        points="28,58 52,58 46,78 56,92 24,92 34,78"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <polygon
        points="40,20 56,40 50,58 46,78 56,92 40,92"
        fill={p.facetFill}
        opacity={p.facetOpacity}
      />
      <rect
        x="17"
        y="92"
        width="46"
        height="13"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
    </>
  );
}

function renderKnight(p: PiecePalette): ReactNode {
  return (
    <>
      <polygon
        points="20,92 60,92 54,74 44,64 46,52 64,46 66,34 48,20 42,10 34,18 22,26 16,44 26,64"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <polygon
        points="34,18 42,10 48,20 66,34 64,46 46,52 44,64 54,74 60,92 40,92 36,64 30,44"
        fill={p.facetFill}
        opacity={p.facetOpacity}
      />
      <polygon points="48,30 55,32 51,37" fill={p.stroke} />
      <line x1="22" y1="36" x2="34" y2="54" stroke={p.stroke} strokeWidth={2} />
      <rect
        x="15"
        y="92"
        width="50"
        height="13"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
    </>
  );
}

function renderPawn(p: PiecePalette): ReactNode {
  return (
    <>
      <polygon
        points="40,22 54,32 54,48 40,56 26,48 26,32"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <polygon
        points="24,56 56,56 51,63 29,63"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <polygon
        points="29,63 51,63 58,92 22,92"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
      <polygon
        points="40,22 54,32 54,48 40,56 51,63 58,92 40,92"
        fill={p.facetFill}
        opacity={p.facetOpacity}
      />
      <rect
        x="16"
        y="92"
        width="48"
        height="13"
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.strokeWidth}
        strokeLinejoin="round"
      />
    </>
  );
}

const CLASH_PIECE_RENDERERS: Record<ChessPieceType, (palette: PiecePalette) => ReactNode> = {
  king: renderKing,
  queen: renderQueen,
  rook: renderRook,
  bishop: renderBishop,
  knight: renderKnight,
  pawn: renderPawn,
};

export interface ClashPieceSvgProps {
  piece: ChessPieceType;
  side: ClashPieceSide;
  className?: string;
}

export function ClashPieceSvg({ piece, side, className }: ClashPieceSvgProps) {
  const palette = side === 'white' ? WHITE_PALETTE : BLACK_PALETTE;
  const content = CLASH_PIECE_RENDERERS[piece](palette);
  const mirrorHorizontal = piece === 'knight' && side === 'black';

  return (
    <svg
      viewBox={CLASH_PIECE_VIEWBOX}
      className={className}
      aria-hidden="true"
      focusable="false"
      data-piece-type={piece}
      data-piece-side={side}
    >
      {mirrorHorizontal ? <g transform="translate(80 0) scale(-1 1)">{content}</g> : content}
    </svg>
  );
}
