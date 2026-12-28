import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import type { ModuleWithProgress } from '../shared/types';
import { RoadmapZigzagMap } from './RoadmapZigzagMap';

const RUBRIC = { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 } as const;

function makeModule(
  moduleId: string,
  code: string,
  order: number,
  status: ModuleWithProgress['progress']['status'],
  stars: number,
): ModuleWithProgress {
  return {
    module: {
      moduleId,
      code,
      phaseId: 'phase_1',
      tierCode: '1.1',
      order,
      title: { en: `Lesson ${order}`, uk: `Урок ${order}` },
      objective: { en: `Goal ${order}`, uk: `Мета ${order}` },
      subTier: 'Intro',
      playableInRelease: 'v0.2.0',
      primaryMode: 'SANDBOX_DRILL',
      isDiagnosticMix: false,
      hintsEnabled: true,
      sessionDrawCount: 1,
      poolSize: 1,
      skillWeights: { material: 0.2, tactics: 0.2, calculation: 0.2, kingSafety: 0.2, tempo: 0.2 },
      exitGate: { ruleType: 'min_score', minScore100: 60, starRubric: RUBRIC },
    },
    progress: {
      uid: 'u1',
      moduleId,
      phaseId: 'phase_1',
      status,
      bestScore100: stars > 0 ? 90 : 0,
      stars,
      currentStreak: 0,
      bestStreak: 0,
      attemptsCount: stars > 0 ? 1 : 0,
      updatedAt: '',
    },
  };
}

describe('RoadmapZigzagMap (#138)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders 3D zigzag tiles with semantic data attrs, NEXT badge, mastered check+stars, and selection handler', async () => {
    const user = userEvent.setup();
    const onSelectModule = vi.fn();
    const modules = [
      makeModule('mg_1_1_1', 'MG-1.1.1', 1, 'mastered', 3),
      makeModule('mg_1_1_2', 'MG-1.1.2', 2, 'unlocked', 0),
      makeModule('mg_1_1_3', 'MG-1.1.3', 3, 'locked', 0),
    ];

    render(
      <RoadmapZigzagMap
        modules={modules}
        selectedModuleId="mg_1_1_2"
        nextModuleId="mg_1_1_2"
        phaseKey="phase_1:all"
        lang="en"
        t={COPY.en}
        onSelectModule={onSelectModule}
      />,
    );

    const viewport = document.getElementById(ANCHORS.roadmapZigzagViewport);
    expect(viewport).not.toBeNull();
    expect(document.querySelectorAll('.is-bg-only').length).toBeGreaterThanOrEqual(4);

    const tile1 = document.querySelector('[data-module-id="mg_1_1_1"]')!;
    expect(tile1).toHaveAttribute('data-module-code', 'MG-1.1.1');
    expect(tile1).toHaveAttribute('data-status', 'mastered');
    expect(tile1).toHaveTextContent('✓');
    expect(tile1).toHaveTextContent('★★★');

    const tile2 = document.querySelector('[data-module-id="mg_1_1_2"]')!;
    expect(tile2).toHaveAttribute('data-is-next', 'true');
    expect(tile2).toHaveClass('is-selected');
    expect(tile2).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('roadmap-next-badge')).toHaveTextContent('NEXT');

    const tile3 = document.querySelector('[data-module-id="mg_1_1_3"]')!;
    expect(tile3).toHaveAttribute('data-status', 'locked');
    expect(tile3).toHaveTextContent('3');

    await user.click(tile3);
    expect(onSelectModule).toHaveBeenCalledWith('mg_1_1_3');
  });

  it('respects prefers-reduced-motion: reduce with zero scale distortion', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const modules = [
      makeModule('mg_1_1_1', 'MG-1.1.1', 1, 'mastered', 2),
      makeModule('mg_1_1_2', 'MG-1.1.2', 2, 'unlocked', 0),
    ];

    render(
      <RoadmapZigzagMap
        modules={modules}
        selectedModuleId="mg_1_1_2"
        nextModuleId="mg_1_1_2"
        phaseKey="phase_1:all"
        lang="en"
        t={COPY.en}
        onSelectModule={vi.fn()}
      />,
    );

    const viewport = document.getElementById(ANCHORS.roadmapZigzagViewport)!;
    expect(viewport).toHaveAttribute('data-reduced-motion', 'true');
    const slot = document.querySelector('.zigzag-slot--interactive') as HTMLDivElement;
    expect(slot.style.transform).toBe('translate(-50%, -50%) scale(1.0000)');
    expect(slot.style.opacity).toBe('1');
  });

  it('applies horizon scaling on scroll via rAF when reduced motion is off', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    const modules = Array.from({ length: 8 }, (_, idx) =>
      makeModule(`mg_1_1_${idx + 1}`, `MG-1.1.${idx + 1}`, idx + 1, 'unlocked', 0),
    );

    render(
      <RoadmapZigzagMap
        modules={modules}
        selectedModuleId="mg_1_1_1"
        nextModuleId="mg_1_1_1"
        phaseKey="phase_1:all"
        lang="en"
        t={COPY.en}
        onSelectModule={vi.fn()}
      />,
    );

    const viewport = document.getElementById(ANCHORS.roadmapZigzagViewport)!;
    expect(viewport).toHaveAttribute('data-reduced-motion', 'false');
    Object.defineProperty(viewport, 'clientHeight', { value: 500, configurable: true });
    viewport.scrollTop = 300;
    fireEvent.scroll(viewport);
    for (const cb of rafCallbacks.splice(0)) {
      cb(16);
    }

    const slots = Array.from(
      document.querySelectorAll('.zigzag-slot--interactive'),
    ) as HTMLDivElement[];
    const topSlot = slots[slots.length - 1];
    const bottomSlot = slots[0];
    const parseScale = (el: HTMLDivElement) => {
      const m = /scale\(([\d.]+)\)/.exec(el.style.transform);
      return m ? Number.parseFloat(m[1]) : 1;
    };
    expect(parseScale(topSlot)).toBeLessThan(parseScale(bottomSlot));
  });

  it('locks orthographic flat stacking in index.css to prevent iOS WebKit perspective distortion (#147)', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    const getRuleBody = (selector: string): string => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
      expect(match, `Missing CSS rule for ${selector}`).not.toBeNull();
      return match![1];
    };

    const viewportRule = getRuleBody('.roadmap-zigzag-viewport');
    expect(viewportRule).not.toMatch(/\bperspective\s*:/);
    expect(viewportRule).not.toMatch(/\bperspective-origin\s*:/);

    const planeRule = getRuleBody('.roadmap-zigzag-plane');
    expect(planeRule).toContain('transform-style: flat;');
    expect(planeRule).not.toContain('preserve-3d');

    const slotRule = getRuleBody('.zigzag-slot');
    expect(slotRule).toContain('transform-style: flat;');
    expect(slotRule).not.toContain('preserve-3d');

    const tileRule = getRuleBody('.zigzag-tile');
    expect(tileRule).toContain('transform: rotateX(48deg) rotateZ(45deg);');
  });

  it('renders RoadmapTopoBackdrop as the first non-interactive layer inside .roadmap-zigzag-plane (#193)', () => {
    const modules = [makeModule('mg_1_1_1', 'MG-1.1.1', 1, 'unlocked', 0)];
    render(
      <RoadmapZigzagMap
        modules={modules}
        selectedModuleId="mg_1_1_1"
        nextModuleId="mg_1_1_1"
        phaseKey="phase_1:all"
        lang="en"
        t={COPY.en}
        onSelectModule={vi.fn()}
      />,
    );

    const plane = document.querySelector('.roadmap-zigzag-plane');
    expect(plane).not.toBeNull();
    const topo = plane?.firstElementChild;
    expect(topo).toHaveAttribute('data-testid', 'roadmap-topo-backdrop');
    expect(topo).toHaveAttribute('aria-hidden', 'true');
    const firstSlot = plane?.querySelector('.zigzag-slot');
    expect(firstSlot).not.toBeNull();
    expect(
      Boolean(
        topo && firstSlot && (topo.compareDocumentPosition(firstSlot) & Node.DOCUMENT_POSITION_FOLLOWING),
      ),
    ).toBe(true);

    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    const topoRuleMatch = css.match(/\.roadmap-zigzag-topo\s*\{([^}]*)\}/);
    expect(topoRuleMatch, 'Missing .roadmap-zigzag-topo rule').not.toBeNull();
    const topoRule = topoRuleMatch![1];
    expect(topoRule).toContain('pointer-events: none;');
    expect(topoRule).toContain('z-index: 0;');
    expect(topoRule).toContain('background-color: var(--roadmap-topo-ink);');
    expect(topoRule).toContain('mask-repeat: repeat;');

    expect(css).toMatch(
      /@media\s*\(forced-colors:\s*active\)\s*\{\s*\.roadmap-zigzag-topo\s*\{\s*display:\s*none;\s*\}\s*\}/,
    );
  });
});
