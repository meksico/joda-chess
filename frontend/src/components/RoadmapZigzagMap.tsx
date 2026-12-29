import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  buildZigzagEdges,
  buildZigzagLayout,
  computeHorizonTransform,
  computeInitialScrollTop,
  getReducedMotionHorizonTransform,
  ZIGZAG_ILLUSTRATED_ROW_STEP_PX,
} from '../domain/roadmapGeometry';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import {
  getRoadmapLockedTileUrl,
  getRoadmapStarBadgeUrl,
  getRoadmapTileUrl,
  ROADMAP_STAR_BADGE_HEIGHT,
  ROADMAP_STAR_BADGE_WIDTH,
  ROADMAP_TILE_HEIGHT,
  ROADMAP_TILE_WIDTH,
} from '../shared/roadmapTiles';
import type { Lang, ModuleWithProgress } from '../shared/types';
import { RoadmapTopoBackdrop } from './RoadmapTopoBackdrop';
import { UiIcon } from './UiIcon';

export interface RoadmapZigzagMapProps {
  modules: readonly ModuleWithProgress[];
  selectedModuleId: string | null;
  nextModuleId: string | null;
  phaseKey: string;
  lang: Lang;
  t: CopyDictionary;
  onSelectModule: (moduleId: string) => void;
}

interface SlotEntry {
  el: HTMLDivElement;
  baseXPct: number;
  yPx: number;
  isBg: boolean;
  nodeIndex?: number;
}

interface EdgeLineEntry {
  main: SVGLineElement | null;
  glow: SVGLineElement | null;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function resolveVisualState(
  entry: ModuleWithProgress,
  isNext: boolean,
): 'active' | 'mastered' | 'cooldown' | 'unlocked' | 'locked' {
  if (isNext) {
    return 'active';
  }
  if (entry.progress.status === 'mastered') {
    return 'mastered';
  }
  if (entry.progress.status === 'cooldown') {
    return 'cooldown';
  }
  if (entry.progress.status === 'unlocked' || entry.progress.status === 'in_progress') {
    return 'unlocked';
  }
  return 'locked';
}

export function RoadmapZigzagMap({
  modules,
  selectedModuleId,
  nextModuleId,
  phaseKey,
  lang,
  t,
  onSelectModule,
}: RoadmapZigzagMapProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const slotEntriesRef = useRef<Map<string, SlotEntry>>(new Map());
  const edgeLinesRef = useRef<Map<string, EdgeLineEntry>>(new Map());
  const rafRef = useRef<number | null>(null);

  const isIllustrated = useMemo(
    () =>
      modules.length > 0 &&
      modules.every((entry) => getRoadmapTileUrl(entry.module.moduleId) !== null),
    [modules],
  );

  const layout = useMemo(
    () =>
      buildZigzagLayout(
        modules.length,
        isIllustrated
          ? { rowStepPx: ZIGZAG_ILLUSTRATED_ROW_STEP_PX, includeFillers: false }
          : undefined,
      ),
    [modules.length, isIllustrated],
  );

  const edges = useMemo(
    () => (isIllustrated ? buildZigzagEdges(layout.nodes, modules, nextModuleId) : []),
    [isIllustrated, layout.nodes, modules, nextModuleId],
  );

  const reducedMotion = prefersReducedMotion();

  const applyTransforms = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    const isReduced = prefersReducedMotion();
    const vpHeight = viewport.clientHeight || 520;
    const scrollTop = viewport.scrollTop;
    const liveNodes = new Map<number, { xPct: number; yPx: number; opacity: number }>();

    for (const entry of slotEntriesRef.current.values()) {
      const tf = isReduced
        ? getReducedMotionHorizonTransform(entry.baseXPct)
        : computeHorizonTransform((entry.yPx - scrollTop) / vpHeight, entry.baseXPct);
      entry.el.style.left = `${tf.xPct.toFixed(3)}%`;
      entry.el.style.transform = `translate(-50%, -50%) scale(${tf.scale.toFixed(4)})`;
      entry.el.style.opacity = entry.isBg
        ? (tf.opacity * 0.52).toFixed(3)
        : tf.opacity.toFixed(3);
      if (entry.nodeIndex !== undefined) {
        const slotH = entry.el.offsetHeight || 119;
        const yAnchor = entry.yPx + slotH * 0.12 * tf.scale;
        liveNodes.set(entry.nodeIndex, {
          xPct: tf.xPct,
          yPx: yAnchor,
          opacity: tf.opacity,
        });
      }
    }

    if (isIllustrated) {
      for (const edge of edges) {
        const from = liveNodes.get(edge.fromIndex);
        const to = liveNodes.get(edge.toIndex);
        const lineEntry = edgeLinesRef.current.get(edge.id);
        if (!from || !to || !lineEntry) {
          continue;
        }
        const x1 = `${from.xPct.toFixed(3)}%`;
        const y1 = from.yPx.toFixed(1);
        const x2 = `${to.xPct.toFixed(3)}%`;
        const y2 = to.yPx.toFixed(1);
        const opacity = Math.min(from.opacity, to.opacity).toFixed(3);
        for (const el of [lineEntry.main, lineEntry.glow]) {
          if (!el) {
            continue;
          }
          el.setAttribute('x1', x1);
          el.setAttribute('y1', y1);
          el.setAttribute('x2', x2);
          el.setAttribute('y2', y2);
          el.setAttribute('opacity', opacity);
        }
      }
    }
  }, [edges, isIllustrated]);

  const scheduleTransforms = useCallback(() => {
    if (typeof window === 'undefined') {
      return;
    }
    if (rafRef.current !== null) {
      return;
    }
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      applyTransforms();
    });
  }, [applyTransforms]);

  // Register scroll & resize listeners with coalesced rAF updates.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return undefined;
    }
    const handleScroll = () => {
      scheduleTransforms();
    };
    const handleResize = () => {
      scheduleTransforms();
    };
    viewport.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(viewport);
    return () => {
      viewport.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [scheduleTransforms]);

  // Frame NEXT (or selected / first) module lower-center on phase switches.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    const targetId = nextModuleId ?? selectedModuleId;
    const targetIndex = targetId
      ? modules.findIndex((entry) => entry.module.moduleId === targetId)
      : 0;
    const targetNode =
      layout.nodes[targetIndex >= 0 ? targetIndex : 0] ?? layout.nodes[0];
    if (targetNode) {
      const vpHeight = viewport.clientHeight || 520;
      viewport.scrollTop = computeInitialScrollTop(
        targetNode.yPx,
        vpHeight,
        layout.planeHeightPx,
      );
    }
    applyTransforms();
    // Intentionally frame only on phase/book change or module count changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseKey, layout.planeHeightPx]);

  // Re-apply transforms cleanly whenever module entries change without resetting scroll.
  useEffect(() => {
    applyTransforms();
  }, [applyTransforms, modules.length, selectedModuleId, nextModuleId]);

  const setSlotRef = useCallback(
    (key: string, baseXPct: number, yPx: number, isBg: boolean, nodeIndex?: number) =>
      (el: HTMLDivElement | null) => {
        if (el) {
          slotEntriesRef.current.set(key, { el, baseXPct, yPx, isBg, nodeIndex });
        } else {
          slotEntriesRef.current.delete(key);
        }
      },
    [],
  );

  const setEdgeLineRef = useCallback(
    (edgeId: string, kind: 'main' | 'glow') => (el: SVGLineElement | null) => {
      const existing = edgeLinesRef.current.get(edgeId) ?? { main: null, glow: null };
      existing[kind] = el;
      if (!existing.main && !existing.glow) {
        edgeLinesRef.current.delete(edgeId);
      } else {
        edgeLinesRef.current.set(edgeId, existing);
      }
    },
    [],
  );

  return (
    <div
      ref={viewportRef}
      id={ANCHORS.roadmapZigzagViewport}
      role="region"
      aria-label={t.editorial.roadmapMapAria}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      data-illustrated={isIllustrated ? 'true' : 'false'}
      className={`roadmap-zigzag-viewport${
        isIllustrated ? ' roadmap-zigzag-viewport--illustrated' : ''
      }`}
    >
      <div
        className="roadmap-zigzag-plane"
        style={{ height: `${layout.planeHeightPx}px` }}
      >
        <RoadmapTopoBackdrop />

        {isIllustrated && (
          <svg
            className="roadmap-zigzag-path"
            data-testid="roadmap-zigzag-path"
            aria-hidden="true"
            width="100%"
            height={layout.planeHeightPx}
          >
            {edges.map((edge) => {
              const fromNode = layout.nodes[edge.fromIndex];
              const toNode = layout.nodes[edge.toIndex];
              if (!fromNode || !toNode) {
                return null;
              }
              const y1 = (fromNode.yPx + 14).toFixed(1);
              const y2 = (toNode.yPx + 14).toFixed(1);
              return (
                <g key={edge.id} data-edge-id={edge.id} data-edge-state={edge.state}>
                  {edge.state === 'active' && (
                    <line
                      ref={setEdgeLineRef(edge.id, 'glow')}
                      x1={`${fromNode.xPct}%`}
                      y1={y1}
                      x2={`${toNode.xPct}%`}
                      y2={y2}
                      className="roadmap-zigzag-path__glow"
                    />
                  )}
                  <line
                    ref={setEdgeLineRef(edge.id, 'main')}
                    x1={`${fromNode.xPct}%`}
                    y1={y1}
                    x2={`${toNode.xPct}%`}
                    y2={y2}
                    className={
                      edge.state === 'active'
                        ? 'roadmap-zigzag-path__line roadmap-zigzag-path__line--active'
                        : 'roadmap-zigzag-path__line roadmap-zigzag-path__line--locked'
                    }
                  />
                </g>
              );
            })}
          </svg>
        )}

        {layout.fillers.map((filler) => (
          <div
            key={filler.id}
            ref={setSlotRef(filler.id, filler.xPct, filler.yPx, true)}
            aria-hidden="true"
            className="zigzag-slot zigzag-slot--bg is-bg-only"
            style={{
              left: `${filler.xPct}%`,
              top: `${filler.yPx}px`,
            }}
          >
            <div className="zigzag-tile zigzag-tile--bg" />
          </div>
        ))}

        {modules.map((entry, idx) => {
          const node = layout.nodes[idx];
          if (!node) {
            return null;
          }
          const { module: mod, progress } = entry;
          const isNext = mod.moduleId === nextModuleId;
          const isSelected = mod.moduleId === selectedModuleId;
          const visualState = resolveVisualState(entry, isNext);
          const statusLabel = t.editorial.roadmapStatusLabels[progress.status];
          const clampedStars = Math.max(0, Math.min(3, Math.round(progress.stars)));
          const isLocked = progress.status === 'locked';
          const tileImgSrc = isIllustrated
            ? isLocked
              ? getRoadmapLockedTileUrl()
              : (getRoadmapTileUrl(mod.moduleId) ?? getRoadmapLockedTileUrl())
            : null;
          const starBadgeUrl =
            isIllustrated && progress.status === 'mastered'
              ? getRoadmapStarBadgeUrl(clampedStars)
              : null;
          const isGoldMastered =
            isIllustrated && progress.status === 'mastered' && clampedStars === 3;
          const showActiveAura = isIllustrated && isNext && !isGoldMastered;

          const slotClasses = [
            'zigzag-slot',
            'zigzag-slot--interactive',
            isIllustrated ? 'zigzag-slot--illustrated' : '',
            isNext ? 'zigzag-slot--next' : '',
            isSelected ? 'zigzag-slot--selected' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const tileClasses = [
            'zigzag-tile',
            isIllustrated ? 'zigzag-tile--illustrated' : '',
            `zigzag-tile--${visualState}`,
            isSelected ? 'is-selected' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <div
              key={mod.moduleId}
              ref={setSlotRef(`node:${mod.moduleId}`, node.xPct, node.yPx, false, idx)}
              className={slotClasses}
              style={{
                left: `${node.xPct}%`,
                top: `${node.yPx}px`,
              }}
            >
              {isNext && (
                <span
                  data-testid="roadmap-next-badge"
                  aria-hidden="true"
                  className={`zigzag-next-badge${
                    isIllustrated ? ' zigzag-next-badge--illustrated' : ''
                  }`}
                >
                  {t.editorial.roadmapNextBadge}
                </span>
              )}

              <button
                type="button"
                data-module-id={mod.moduleId}
                data-module-code={mod.code}
                data-status={progress.status}
                data-lesson-number={node.lessonNumber}
                data-is-next={isNext ? 'true' : undefined}
                aria-pressed={isSelected}
                aria-label={t.editorial.roadmapTileAria(
                  node.lessonNumber,
                  mod.title[lang],
                  statusLabel,
                  clampedStars,
                )}
                onClick={() => onSelectModule(mod.moduleId)}
                className={tileClasses}
              >
                {isIllustrated && tileImgSrc ? (
                  <>
                    {(isGoldMastered || showActiveAura) && (
                      <span
                        aria-hidden="true"
                        data-testid={
                          isGoldMastered ? 'roadmap-tile-aura-gold' : 'roadmap-tile-aura-active'
                        }
                        className={
                          isGoldMastered
                            ? 'zigzag-tile-art__aura zigzag-tile-art__aura--gold'
                            : 'zigzag-tile-art__aura zigzag-tile-art__aura--active'
                        }
                      />
                    )}
                    <img
                      src={tileImgSrc}
                      alt=""
                      aria-hidden="true"
                      width={ROADMAP_TILE_WIDTH}
                      height={ROADMAP_TILE_HEIGHT}
                      decoding="async"
                      draggable={false}
                      className="zigzag-tile-art__img"
                    />
                    {starBadgeUrl && (
                      <img
                        src={starBadgeUrl}
                        alt=""
                        aria-hidden="true"
                        data-testid="roadmap-star-badge"
                        data-stars={clampedStars}
                        width={ROADMAP_STAR_BADGE_WIDTH}
                        height={ROADMAP_STAR_BADGE_HEIGHT}
                        decoding="async"
                        draggable={false}
                        className="zigzag-star-badge"
                      />
                    )}
                  </>
                ) : (
                  <span className="zigzag-tile__inner">
                    {progress.status === 'mastered' ? (
                      <>
                        <span className="zigzag-tile__check" aria-hidden="true">
                          ✓
                        </span>
                        <span className="zigzag-tile__stars" aria-hidden="true">
                          {[1, 2, 3]
                            .map((starIdx) => (starIdx <= clampedStars ? '★' : '☆'))
                            .join('')}
                        </span>
                      </>
                    ) : progress.status === 'cooldown' ? (
                      <>
                        <span className="zigzag-tile__num editorial-tabular">
                          {node.lessonNumber}
                        </span>
                        <span className="zigzag-tile__cooldown" aria-hidden="true">
                          <UiIcon name="hourglass-end" size="xs" />
                        </span>
                      </>
                    ) : (
                      <span className="zigzag-tile__num editorial-tabular">
                        {node.lessonNumber}
                      </span>
                    )}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
