import { useId } from 'react';
import type { MoveGuidePath } from '../domain/boardGeometry';
import type { SquareCoord } from '../domain/chessTypes';

export interface BoardMoveGuidesOverlayProps {
  origin: SquareCoord;
  paths: readonly MoveGuidePath[];
  phase: 'visible' | 'fading';
}

const GUIDE_GREEN_HEX = '#22c55e';
const GUIDE_CASING_STROKE = 'rgba(15, 23, 42, 0.48)';

function formatPolylinePoints(points: readonly { x: number; y: number }[]): string {
  return points.map((pt) => `${pt.x},${pt.y}`).join(' ');
}

export function BoardMoveGuidesOverlay({
  origin,
  paths,
  phase,
}: BoardMoveGuidesOverlayProps) {
  const rawId = useId();
  if (paths.length === 0) {
    return null;
  }

  const markerId = `move-guide-head-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      data-testid="board-move-guides"
      data-guide-phase={phase}
      data-guide-origin={origin}
      className={`pointer-events-none absolute inset-0 z-[118] h-full w-full overflow-visible cb-move-guides cb-move-guides--${phase}`}
    >
      <defs>
        <marker
          id={markerId}
          markerWidth="4.2"
          markerHeight="4.2"
          refX="2.7"
          refY="2.1"
          orient="auto"
        >
          <polygon points="0 0, 4.2 2.1, 0 4.2" fill={GUIDE_GREEN_HEX} />
        </marker>
      </defs>
      <g className="cb-move-guides__casings">
        {paths.map((p) =>
          p.kind === 'ray' ? (
            <line
              key={`casing-${p.id}`}
              x1={p.x1}
              y1={p.y1}
              x2={p.x2}
              y2={p.y2}
              stroke={GUIDE_CASING_STROKE}
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
            />
          ) : (
            <polyline
              key={`casing-${p.id}`}
              points={formatPolylinePoints(p.points)}
              stroke={GUIDE_CASING_STROKE}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ),
        )}
      </g>
      <g className="cb-move-guides__strokes">
        {paths.map((p) =>
          p.kind === 'ray' ? (
            <line
              key={p.id}
              x1={p.x1}
              y1={p.y1}
              x2={p.x2}
              y2={p.y2}
              stroke={GUIDE_GREEN_HEX}
              strokeWidth="2.1"
              strokeOpacity="0.95"
              strokeLinecap="round"
              fill="none"
              markerEnd={`url(#${markerId})`}
              data-guide-kind={p.kind}
              data-guide-from={p.from}
              data-guide-to={p.to}
            />
          ) : (
            <polyline
              key={p.id}
              points={formatPolylinePoints(p.points)}
              stroke={GUIDE_GREEN_HEX}
              strokeWidth="2.1"
              strokeOpacity="0.95"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              markerEnd={`url(#${markerId})`}
              data-guide-kind={p.kind}
              data-guide-from={p.from}
              data-guide-to={p.to}
            />
          ),
        )}
      </g>
    </svg>
  );
}
