import type { Lang, ModuleWithProgress } from '../shared/types';

export const ZIGZAG_COLUMNS = [50, 24, 50, 76] as const;
export const ZIGZAG_ROW_STEP_PX = 62;
export const ZIGZAG_ILLUSTRATED_ROW_STEP_PX = 104;
export const ZIGZAG_TOP_PADDING_PX = 160;
export const ZIGZAG_BOTTOM_PADDING_PX = 180;
export const ZIGZAG_BASE_PLANE_PADDING_PX = ZIGZAG_TOP_PADDING_PX + ZIGZAG_BOTTOM_PADDING_PX;
export const ZIGZAG_TILE_SIZE_PX = 118;
export const ZIGZAG_HORIZON_MIN_SCALE = 0.62;
export const ZIGZAG_HORIZON_MAX_SCALE = 1.06;

export interface ZigzagLayoutOptions {
  rowStepPx?: number;
  topPaddingPx?: number;
  bottomPaddingPx?: number;
  includeFillers?: boolean;
}

export interface ZigzagEdge {
  id: string;
  fromIndex: number;
  toIndex: number;
  state: 'active' | 'locked';
}

export interface ZigzagNodePosition {
  index: number;
  lessonNumber: number;
  xPct: number;
  yPx: number;
}

export interface ZigzagFillerPosition {
  id: string;
  xPct: number;
  yPx: number;
}

export interface ZigzagLayout {
  planeHeightPx: number;
  nodes: ZigzagNodePosition[];
  fillers: ZigzagFillerPosition[];
}

export interface HorizonTransform {
  scale: number;
  xPct: number;
  opacity: number;
}

/**
 * Computes total scrollable plane height for bottom-to-top zigzag modules.
 * 24-module Phases 1-5 yield 1766px (classic) or 2732px (illustrated); Phase 6 books yield 1394px.
 */
export function computePlaneHeight(count: number, options?: ZigzagLayoutOptions): number {
  const rowStepPx = options?.rowStepPx ?? ZIGZAG_ROW_STEP_PX;
  const topPaddingPx = options?.topPaddingPx ?? ZIGZAG_TOP_PADDING_PX;
  const bottomPaddingPx = options?.bottomPaddingPx ?? ZIGZAG_BOTTOM_PADDING_PX;
  const basePaddingPx = topPaddingPx + bottomPaddingPx;
  if (count <= 1) {
    return basePaddingPx;
  }
  return basePaddingPx + (count - 1) * rowStepPx;
}

/**
 * Builds deterministic [50, 24, 50, 76] bottom-to-top zigzag coordinates
 * and optional safe-bounded isometric filler diamonds within xPct [24..76].
 */
export function buildZigzagLayout(count: number, options?: ZigzagLayoutOptions): ZigzagLayout {
  const rowStepPx = options?.rowStepPx ?? ZIGZAG_ROW_STEP_PX;
  const bottomPaddingPx = options?.bottomPaddingPx ?? ZIGZAG_BOTTOM_PADDING_PX;
  const includeFillers = options?.includeFillers ?? true;
  const safeCount = Math.max(0, Math.floor(count));
  const planeHeightPx = computePlaneHeight(safeCount, options);
  if (safeCount === 0) {
    return { planeHeightPx, nodes: [], fillers: [] };
  }

  const nodes: ZigzagNodePosition[] = [];
  const fillers: ZigzagFillerPosition[] = [];
  const fillerKeys = new Set<string>();

  const addFiller = (xPct: number, yPx: number) => {
    const key = `${xPct}:${yPx}`;
    if (fillerKeys.has(key)) {
      return;
    }
    fillerKeys.add(key);
    fillers.push({ id: `bg-${xPct}-${yPx}`, xPct, yPx });
  };

  for (let i = 0; i < safeCount; i += 1) {
    const xPct = ZIGZAG_COLUMNS[i % ZIGZAG_COLUMNS.length];
    const yPx = planeHeightPx - bottomPaddingPx - i * rowStepPx;
    nodes.push({
      index: i,
      lessonNumber: i + 1,
      xPct,
      yPx,
    });
    if (includeFillers) {
      if (xPct === 24) {
        addFiller(76, yPx);
      } else if (xPct === 76) {
        addFiller(24, yPx);
      }
    }
  }

  if (includeFillers) {
    const bottomY = nodes[0].yPx;
    addFiller(24, bottomY + rowStepPx);
    addFiller(76, bottomY + rowStepPx);

    const topNode = nodes[nodes.length - 1];
    const topFrameY = topNode.yPx - rowStepPx;
    if (topNode.xPct === 50) {
      addFiller(24, topFrameY);
      addFiller(76, topFrameY);
    } else {
      addFiller(50, topFrameY);
    }
  }

  return { planeHeightPx, nodes, fillers };
}

/**
 * Builds sequential SVG connector edges between consecutive zigzag nodes.
 * An edge is active (golden) only when both endpoints are unlocked/reached or NEXT.
 */
export function buildZigzagEdges(
  nodes: readonly ZigzagNodePosition[],
  modules: readonly ModuleWithProgress[],
  nextModuleId: string | null,
): ZigzagEdge[] {
  const edgeCount = Math.min(nodes.length, modules.length) - 1;
  if (edgeCount <= 0) {
    return [];
  }
  const isReached = (entry: ModuleWithProgress): boolean =>
    entry.progress.status !== 'locked' || entry.module.moduleId === nextModuleId;

  const edges: ZigzagEdge[] = [];
  for (let i = 0; i < edgeCount; i += 1) {
    const fromNode = nodes[i];
    const toNode = nodes[i + 1];
    edges.push({
      id: `edge-${fromNode.index}-${toNode.index}`,
      fromIndex: i,
      toIndex: i + 1,
      state: isReached(modules[i]) && isReached(modules[i + 1]) ? 'active' : 'locked',
    });
  }
  return edges;
}

/**
 * Computes horizon scaling, inward horizontal pull toward 50%, and opacity fade
 * for a normalized vertical viewport position relY (0=horizon top, 1=foreground bottom).
 */
export function computeHorizonTransform(relY: number, baseXPct: number): HorizonTransform {
  const t = Math.max(0, Math.min(1, relY));
  const scale =
    ZIGZAG_HORIZON_MIN_SCALE +
    (ZIGZAG_HORIZON_MAX_SCALE - ZIGZAG_HORIZON_MIN_SCALE) * t;
  const pull = 0.66 + 0.34 * t;
  const xPct = 50 + (baseXPct - 50) * pull;
  const opacity = t >= 0.55 ? 1 : 0.42 + (t / 0.55) * 0.58;
  return { scale, xPct, opacity };
}

/** Identity transform used when prefers-reduced-motion: reduce is active. */
export function getReducedMotionHorizonTransform(baseXPct: number): HorizonTransform {
  return { scale: 1, xPct: baseXPct, opacity: 1 };
}

/** Computes clamped scrollTop framing targetYPx at lower-center (64% down viewport). */
export function computeInitialScrollTop(
  targetYPx: number,
  viewportHeightPx: number,
  planeHeightPx: number,
): number {
  const safeViewportHeight = Math.max(0, viewportHeightPx);
  const desired = targetYPx - safeViewportHeight * 0.64;
  const maxScroll = Math.max(0, planeHeightPx - safeViewportHeight);
  return Math.max(0, Math.min(maxScroll, Math.round(desired)));
}

/** Picks the primary NEXT module (in_progress first, then unlocked). */
export function resolveNextModuleId(modules: readonly ModuleWithProgress[]): string | null {
  const inProgress = modules.find((entry) => entry.progress.status === 'in_progress');
  if (inProgress) {
    return inProgress.module.moduleId;
  }
  const unlocked = modules.find((entry) => entry.progress.status === 'unlocked');
  return unlocked ? unlocked.module.moduleId : null;
}

/** Formats localized editorial phase heading (e.g. "PHASE 1 · MINI-GAMES"). */
export function formatEditorialPhaseTitle(order: number, rawTitle: string, lang: Lang): string {
  const cleanName = rawTitle.replace(/^(?:Phase|Етап)\s+\d+\s*[:·-]\s*/i, '').trim() || rawTitle.trim();
  const prefix = lang === 'uk' ? 'ЕТАП' : 'PHASE';
  return `${prefix} ${order} · ${cleanName}`;
}
