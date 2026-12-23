import { useMemo } from 'react';
import {
  ARROW_COLOR_HEX,
  computeArrowGeometry,
  FILES,
  RANKS,
} from '../domain/boardGeometry';
import type { ArrowColor, ArrowHint } from '../domain/chessTypes';
import { ANCHORS } from '../shared/anchors';

interface BoardArrowsOverlayProps {
  arrows: readonly ArrowHint[];
  id?: string;
  visibleFiles?: readonly string[];
  visibleRanks?: readonly number[];
}

const ARROW_COLORS: readonly ArrowColor[] = ['green', 'amber', 'red', 'blue'];

export function BoardArrowsOverlay({
  arrows,
  id = ANCHORS.playArenaArrows,
  visibleFiles = FILES,
  visibleRanks = RANKS,
}: BoardArrowsOverlayProps) {
  const renderedArrows = useMemo(
    () =>
      arrows
        .map((arrow) => computeArrowGeometry(arrow, visibleFiles, visibleRanks))
        .filter((geom): geom is NonNullable<typeof geom> => geom !== null),
    [arrows, visibleFiles, visibleRanks],
  );

  if (renderedArrows.length === 0) {
    return null;
  }

  return (
    <svg
      id={id}
      viewBox="0 0 100 100"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[120] h-full w-full overflow-visible"
    >
      <defs>
        {ARROW_COLORS.map((color) => (
          <marker
            key={color}
            id={`arrow-head-${color}`}
            markerWidth="4"
            markerHeight="4"
            refX="2.6"
            refY="2"
            orient="auto"
          >
            <polygon points="0 0, 4 2, 0 4" fill={ARROW_COLOR_HEX[color]} />
          </marker>
        ))}
      </defs>
      {renderedArrows.map((geom) => (
        <g key={geom.id}>
          <line
            x1={geom.x1}
            y1={geom.y1}
            x2={geom.x2}
            y2={geom.y2}
            stroke="rgba(15, 23, 42, 0.45)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <line
            x1={geom.x1}
            y1={geom.y1}
            x2={geom.x2}
            y2={geom.y2}
            stroke={geom.strokeHex}
            strokeWidth="2.1"
            strokeOpacity="0.92"
            strokeLinecap="round"
            markerEnd={`url(#${geom.markerId})`}
            data-arrow-from={geom.from}
            data-arrow-to={geom.to}
            data-arrow-color={geom.color}
          />
        </g>
      ))}
    </svg>
  );
}
