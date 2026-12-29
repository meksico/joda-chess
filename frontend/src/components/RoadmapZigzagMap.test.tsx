import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANCHORS } from '../shared/anchors';
import { BOARD_THEME_IDS } from '../shared/boardThemes';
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
  phaseId: ModuleWithProgress['module']['phaseId'] = 'phase_1',
): ModuleWithProgress {
  return {
    module: {
      moduleId,
      code,
      phaseId,
      tierCode: phaseId === 'phase_2' ? '2.1' : '1.1',
      order,
      title: { en: `Lesson ${order}`, uk: `Урок ${order}` },
      objective: { en: `Goal ${order}`, uk: `Мета ${order}` },
      subTier: 'Intro',
      playableInRelease: 'v0.2.0',
      primaryMode: phaseId === 'phase_2' ? 'PUZZLE_GUIDED' : 'SANDBOX_DRILL',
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
      phaseId,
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

describe('RoadmapZigzagMap (#138, #218)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders classic 3D zigzag diamond tiles for Phase 2+ with fillers, check+stars, and selection handler', async () => {
    const user = userEvent.setup();
    const onSelectModule = vi.fn();
    const modules = [
      makeModule('st_2_1_1', 'ST-2.1.1', 1, 'mastered', 3, 'phase_2'),
      makeModule('st_2_1_2', 'ST-2.1.2', 2, 'unlocked', 0, 'phase_2'),
      makeModule('st_2_1_3', 'ST-2.1.3', 3, 'locked', 0, 'phase_2'),
    ];

    render(
      <RoadmapZigzagMap
        modules={modules}
        selectedModuleId="st_2_1_2"
        nextModuleId="st_2_1_2"
        phaseKey="phase_2:all"
        lang="en"
        t={COPY.en}
        onSelectModule={onSelectModule}
      />,
    );

    const viewport = document.getElementById(ANCHORS.roadmapZigzagViewport);
    expect(viewport).not.toBeNull();
    expect(viewport).toHaveAttribute('data-illustrated', 'false');
    expect(screen.queryByTestId('roadmap-zigzag-path')).toBeNull();
    expect(document.querySelectorAll('.zigzag-tile--illustrated')).toHaveLength(0);
    expect(document.querySelectorAll('.is-bg-only').length).toBeGreaterThanOrEqual(4);

    const tile1 = document.querySelector('[data-module-id="st_2_1_1"]')!;
    expect(tile1).toHaveAttribute('data-module-code', 'ST-2.1.1');
    expect(tile1).toHaveAttribute('data-status', 'mastered');
    expect(tile1).toHaveTextContent('✓');
    expect(tile1).toHaveTextContent('★★★');

    const tile2 = document.querySelector('[data-module-id="st_2_1_2"]')!;
    expect(tile2).toHaveAttribute('data-is-next', 'true');
    expect(tile2).toHaveClass('is-selected');
    expect(tile2).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('roadmap-next-badge')).toHaveTextContent('NEXT');

    const tile3 = document.querySelector('[data-module-id="st_2_1_3"]')!;
    expect(tile3).toHaveAttribute('data-status', 'locked');
    expect(tile3).toHaveTextContent('3');

    await user.click(tile3);
    expect(onSelectModule).toHaveBeenCalledWith('st_2_1_3');
  });

  it('renders illustrated Phase 1 tiles, locked/1-3 star overlays, auras, golden SVG path & scroll sync (#218)', async () => {
    const user = userEvent.setup();
    const onSelectModule = vi.fn();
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

    const modules = [
      makeModule('mg_1_1_1', 'MG-1.1.1', 1, 'mastered', 3),
      makeModule('mg_1_1_2', 'MG-1.1.2', 2, 'mastered', 2),
      makeModule('mg_1_1_3', 'MG-1.1.3', 3, 'mastered', 1),
      makeModule('mg_1_1_4', 'MG-1.1.4', 4, 'unlocked', 0),
      makeModule('mg_1_1_5', 'MG-1.1.5', 5, 'locked', 0),
    ];

    render(
      <RoadmapZigzagMap
        modules={modules}
        selectedModuleId="mg_1_1_4"
        nextModuleId="mg_1_1_4"
        phaseKey="phase_1:all"
        lang="en"
        t={COPY.en}
        onSelectModule={onSelectModule}
      />,
    );

    const viewport = document.getElementById(ANCHORS.roadmapZigzagViewport)!;
    expect(viewport).toHaveAttribute('data-illustrated', 'true');
    expect(viewport).toHaveClass('roadmap-zigzag-viewport--illustrated');
    expect(document.querySelectorAll('.is-bg-only')).toHaveLength(0);

    const plane = document.querySelector('.roadmap-zigzag-plane')!;
    expect(plane.firstElementChild).toHaveAttribute('data-testid', 'roadmap-topo-backdrop');
    const pathSvg = plane.children[1];
    expect(pathSvg).toHaveAttribute('data-testid', 'roadmap-zigzag-path');
    expect(pathSvg).toHaveAttribute('aria-hidden', 'true');
    expect(pathSvg.querySelectorAll('[data-edge-state="active"]')).toHaveLength(3);
    expect(pathSvg.querySelectorAll('[data-edge-state="locked"]')).toHaveLength(1);
    expect(pathSvg.querySelectorAll('.roadmap-zigzag-path__glow')).toHaveLength(3);

    const tile1 = document.querySelector('[data-module-id="mg_1_1_1"]')!;
    expect(tile1).toHaveClass('zigzag-tile--illustrated');
    expect(tile1).toHaveAttribute('data-module-code', 'MG-1.1.1');
    expect(tile1).toHaveAttribute('data-status', 'mastered');
    expect(tile1).toHaveAttribute('data-lesson-number', '1');
    expect(tile1.querySelector('img.zigzag-tile-art__img')).toHaveAttribute(
      'src',
      '/roadmap-tiles/phase_1/mg_1_1_1.webp',
    );
    expect(tile1.querySelector('img.zigzag-tile-art__img')).toHaveAttribute('width', '184');
    expect(tile1.querySelector('img.zigzag-tile-art__img')).toHaveAttribute('height', '144');
    expect(tile1.querySelector('[data-testid="roadmap-star-badge"]')).toHaveAttribute(
      'src',
      '/roadmap-tiles/shared/stars_3.webp',
    );
    expect(tile1.querySelector('[data-testid="roadmap-star-badge"]')).toHaveAttribute(
      'width',
      '148',
    );
    expect(tile1.querySelector('[data-testid="roadmap-star-badge"]')).toHaveAttribute(
      'height',
      '82',
    );
    expect(tile1.querySelector('[data-testid="roadmap-tile-aura-gold"]')).not.toBeNull();

    const tile2 = document.querySelector('[data-module-id="mg_1_1_2"]')!;
    expect(tile2.querySelector('[data-testid="roadmap-star-badge"]')).toHaveAttribute(
      'src',
      '/roadmap-tiles/shared/stars_2.webp',
    );
    expect(tile2.querySelector('[data-testid="roadmap-tile-aura-gold"]')).toBeNull();

    const tile3 = document.querySelector('[data-module-id="mg_1_1_3"]')!;
    expect(tile3.querySelector('[data-testid="roadmap-star-badge"]')).toHaveAttribute(
      'src',
      '/roadmap-tiles/shared/stars_1.webp',
    );

    const tile4 = document.querySelector('[data-module-id="mg_1_1_4"]')!;
    expect(tile4).toHaveAttribute('data-is-next', 'true');
    expect(tile4).toHaveAttribute('aria-pressed', 'true');
    expect(tile4.querySelector('[data-testid="roadmap-tile-aura-active"]')).not.toBeNull();
    expect(screen.getByTestId('roadmap-next-badge')).toHaveTextContent('NEXT');

    const tile5 = document.querySelector('[data-module-id="mg_1_1_5"]')!;
    expect(tile5).toHaveAttribute('data-status', 'locked');
    expect(tile5.querySelector('img.zigzag-tile-art__img')).toHaveAttribute(
      'src',
      '/roadmap-tiles/shared/locked.webp',
    );
    expect(tile5.querySelector('[data-testid="roadmap-star-badge"]')).toBeNull();

    await user.click(tile5);
    expect(onSelectModule).toHaveBeenCalledWith('mg_1_1_5');

    // Scroll updates SVG edge x1/x2 live to match horizon-pulled node positions.
    const edge1 = pathSvg.querySelector('[data-edge-id="edge-1-2"] line.roadmap-zigzag-path__line')!;
    Object.defineProperty(viewport, 'clientHeight', { value: 500, configurable: true });
    viewport.scrollTop = 0;
    fireEvent.scroll(viewport);
    for (const cb of rafCallbacks.splice(0)) {
      cb(16);
    }
    const x1Before = edge1.getAttribute('x1');

    viewport.scrollTop = 420;
    fireEvent.scroll(viewport);
    for (const cb of rafCallbacks.splice(0)) {
      cb(32);
    }
    const x1After = edge1.getAttribute('x1');
    expect(x1After).not.toBe(x1Before);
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

    const illustratedTileRule = getRuleBody('.zigzag-tile--illustrated');
    expect(illustratedTileRule).toContain('transform: none;');

    const auraRule = getRuleBody('.zigzag-tile-art__aura');
    expect(auraRule).not.toMatch(/border-radius/);
    expect(auraRule).toContain('inset: 0;');

    // All 9 themes + :root define the 3 golden/muted path tokens (#218).
    const rootBlock = css.match(/:root\s*\{([^}]*)\}/);
    expect(rootBlock).not.toBeNull();
    for (const token of [
      '--roadmap-path-active:',
      '--roadmap-path-active-glow:',
      '--roadmap-path-locked:',
    ]) {
      expect(rootBlock![1]).toContain(token);
      for (const themeId of BOARD_THEME_IDS) {
        const themeMatch = css.match(
          new RegExp(`\\[data-board-theme="${themeId}"\\]\\s*\\{([^}]*)\\}`),
        );
        expect(themeMatch, `Missing theme block ${themeId}`).not.toBeNull();
        expect(themeMatch![1], `Missing ${token} in ${themeId}`).toContain(token);
      }
    }

    expect(css).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*\.zigzag-tile-art__aura--gold[\s\S]*animation:\s*none;/,
    );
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
