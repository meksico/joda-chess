import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  ROADMAP_TOPO_DISPLAY_HEIGHT,
  ROADMAP_TOPO_DISPLAY_WIDTH,
  ROADMAP_TOPO_TILE_HEIGHT,
  ROADMAP_TOPO_TILE_WIDTH,
  RoadmapTopoBackdrop,
} from './RoadmapTopoBackdrop';

describe('RoadmapTopoBackdrop (#193, #196, REQ-UX-019)', () => {
  it('renders an aria-hidden div backdrop with zero child SVG nodes', () => {
    const { container } = render(<RoadmapTopoBackdrop />);
    const el = container.querySelector('[data-testid="roadmap-topo-backdrop"]');
    expect(el).not.toBeNull();
    expect(el?.tagName).toBe('DIV');
    expect(el).toHaveClass('roadmap-zigzag-topo');
    expect(el).toHaveAttribute('aria-hidden', 'true');
    expect(el?.querySelector('svg')).toBeNull();

    expect(ROADMAP_TOPO_TILE_WIDTH).toBe(562);
    expect(ROADMAP_TOPO_TILE_HEIGHT).toBe(500);
    expect(ROADMAP_TOPO_DISPLAY_WIDTH).toBe(281);
    expect(ROADMAP_TOPO_DISPLAY_HEIGHT).toBe(250);
  });

  it('ships a compact lossless WebP alpha mask tile wired via CSS mask-image', () => {
    const assetPath = resolve(process.cwd(), 'src/assets/roadmap-topo-tile.webp');
    expect(existsSync(assetPath)).toBe(true);
    const bytes = readFileSync(assetPath);
    expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
    expect(bytes.length).toBeGreaterThanOrEqual(10_000);
    expect(bytes.length).toBeLessThanOrEqual(80_000);

    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    const ruleMatch = css.match(/\.roadmap-zigzag-topo\s*\{([^}]*)\}/);
    expect(ruleMatch, 'Missing .roadmap-zigzag-topo CSS rule').not.toBeNull();
    const rule = ruleMatch![1];
    expect(rule).toContain('background-color: var(--roadmap-topo-ink);');
    expect(rule).toContain("mask-image: url('./assets/roadmap-topo-tile.webp');");
    expect(rule).toContain("-webkit-mask-image: url('./assets/roadmap-topo-tile.webp');");
    expect(rule).toContain('mask-repeat: repeat;');
    expect(rule).toContain('mask-size: 281px 250px;');
    expect(rule).toContain('mask-mode: alpha;');
  });
});
