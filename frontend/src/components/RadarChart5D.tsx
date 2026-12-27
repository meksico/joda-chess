import {
  computeOverallScore,
  type ScorecardDimensionKey,
} from '../domain/scorecard5d';
import type { CopyDictionary } from '../shared/i18n';
import type { Scores5D } from '../shared/types';

interface RadarChart5DProps {
  scores: Scores5D;
  t: CopyDictionary;
  variant?: 'default' | 'editorial';
  className?: string;
}

const AXES: readonly ScorecardDimensionKey[] = [
  'material',
  'tactics',
  'calculation',
  'kingSafety',
  'tempo',
];

const CX = 80;
const CY = 80;
const RADIUS = 46;
const LABEL_RADIUS = 64;

function polarPoint(index: number, radius: number): { x: number; y: number } {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / AXES.length;
  return {
    x: Number((CX + radius * Math.cos(angle)).toFixed(1)),
    y: Number((CY + radius * Math.sin(angle)).toFixed(1)),
  };
}

function buildRingPoints(scale: number): string {
  return AXES.map((_, idx) => {
    const pt = polarPoint(idx, RADIUS * scale);
    return `${pt.x},${pt.y}`;
  }).join(' ');
}

export function RadarChart5D({
  scores,
  t,
  variant = 'default',
  className,
}: RadarChart5DProps) {
  const overall = computeOverallScore(scores);
  const isEditorial = variant === 'editorial';
  const innerRingScales = isEditorial ? [0.75, 0.5, 0.25] : [0.66, 0.33];

  const dataVertices = AXES.map((key, idx) => {
    const clamped = Math.max(0, Math.min(100, scores[key]));
    return {
      key,
      value: clamped,
      point: polarPoint(idx, (RADIUS * clamped) / 100),
      outer: polarPoint(idx, RADIUS),
      labelPos: polarPoint(idx, LABEL_RADIUS),
    };
  });

  const dataPolygonPoints = dataVertices
    .map((vertex) => `${vertex.point.x},${vertex.point.y}`)
    .join(' ');

  return (
    <svg
      viewBox="0 0 160 160"
      role="img"
      aria-label={t.scorecardRadarAria(overall)}
      data-testid="scorecard-radar-svg"
      className={className ?? 'h-[112px] w-[112px] shrink-0 sm:h-[132px] sm:w-[132px]'}
    >
      <title>{t.scorecardRadarAria(overall)}</title>

      {/* Concentric pentagon grid rings */}
      <polygon
        points={buildRingPoints(1)}
        fill="var(--radar-bg)"
        stroke="var(--radar-grid)"
        strokeWidth="1"
      />
      {innerRingScales.map((scale) => (
        <polygon
          key={`ring-${scale}`}
          points={buildRingPoints(scale)}
          fill="none"
          stroke="var(--radar-grid)"
          strokeWidth="0.8"
          strokeDasharray={isEditorial ? undefined : '2,2'}
        />
      ))}

      {/* Radial axis spokes */}
      {dataVertices.map((vertex) => (
        <line
          key={`spoke-${vertex.key}`}
          x1={CX}
          y1={CY}
          x2={vertex.outer.x}
          y2={vertex.outer.y}
          stroke="var(--radar-grid)"
          strokeWidth="0.8"
        />
      ))}

      {/* 5D score polygon */}
      <polygon
        data-testid="scorecard-radar-polygon"
        points={dataPolygonPoints}
        fill="var(--radar-fill)"
        stroke="var(--radar-stroke)"
        strokeWidth="2"
        strokeLinejoin={isEditorial ? 'miter' : 'round'}
      />

      {/* Vertex dots */}
      {dataVertices.map((vertex) => (
        <circle
          key={`dot-${vertex.key}`}
          cx={vertex.point.x}
          cy={vertex.point.y}
          r="2.8"
          fill="var(--radar-dot)"
          stroke="var(--radar-dot-stroke)"
          strokeWidth="1"
        />
      ))}

      {/* Center overall score */}
      <text
        x={CX}
        y={CY + 4}
        textAnchor="middle"
        fill="var(--radar-score-text)"
        fontFamily={isEditorial ? 'var(--font-display)' : undefined}
        fontSize={isEditorial ? '15' : '13'}
        fontWeight="800"
      >
        {overall}
      </text>

      {/* Axis labels */}
      {dataVertices.map((vertex) => (
        <text
          key={`lbl-${vertex.key}`}
          x={vertex.labelPos.x}
          y={vertex.labelPos.y + 3}
          textAnchor="middle"
          fill="var(--radar-label-text)"
          fontFamily={isEditorial ? 'var(--font-ui)' : undefined}
          fontSize="9.5"
          fontWeight="700"
        >
          {t.dimShortLabels[vertex.key]}
        </text>
      ))}
    </svg>
  );
}
