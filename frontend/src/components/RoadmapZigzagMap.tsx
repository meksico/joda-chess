import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  buildZigzagLayout,
  computeHorizonTransform,
  computeInitialScrollTop,
  getReducedMotionHorizonTransform,
} from '../domain/roadmapGeometry';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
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
  const rafRef = useRef<number | null>(null);

  const layout = useMemo(() => buildZigzagLayout(modules.length), [modules.length]);
  const reducedMotion = prefersReducedMotion();

  const applyTransforms = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    const isReduced = prefersReducedMotion();
    const vpHeight = viewport.clientHeight || 520;
    const scrollTop = viewport.scrollTop;

    for (const entry of slotEntriesRef.current.values()) {
      const tf = isReduced
        ? getReducedMotionHorizonTransform(entry.baseXPct)
        : computeHorizonTransform((entry.yPx - scrollTop) / vpHeight, entry.baseXPct);
      entry.el.style.left = `${tf.xPct.toFixed(3)}%`;
      entry.el.style.transform = `translate(-50%, -50%) scale(${tf.scale.toFixed(4)})`;
      entry.el.style.opacity = entry.isBg
        ? (tf.opacity * 0.52).toFixed(3)
        : tf.opacity.toFixed(3);
    }
  }, []);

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
    return () => {
      viewport.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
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
    (key: string, baseXPct: number, yPx: number, isBg: boolean) =>
      (el: HTMLDivElement | null) => {
        if (el) {
          slotEntriesRef.current.set(key, { el, baseXPct, yPx, isBg });
        } else {
          slotEntriesRef.current.delete(key);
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
      className="roadmap-zigzag-viewport"
    >
      <div
        className="roadmap-zigzag-plane"
        style={{ height: `${layout.planeHeightPx}px` }}
      >
        <RoadmapTopoBackdrop />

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

          const slotClasses = [
            'zigzag-slot',
            'zigzag-slot--interactive',
            isNext ? 'zigzag-slot--next' : '',
            isSelected ? 'zigzag-slot--selected' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const tileClasses = [
            'zigzag-tile',
            `zigzag-tile--${visualState}`,
            isSelected ? 'is-selected' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <div
              key={mod.moduleId}
              ref={setSlotRef(`node:${mod.moduleId}`, node.xPct, node.yPx, false)}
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
                  className="zigzag-next-badge"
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
                <span className="zigzag-tile__inner">
                  {progress.status === 'mastered' ? (
                    <>
                      <span className="zigzag-tile__check" aria-hidden="true">
                        ✓
                      </span>
                      <span className="zigzag-tile__stars" aria-hidden="true">
                        {[1, 2, 3].map((starIdx) => (starIdx <= clampedStars ? '★' : '☆')).join('')}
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
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
