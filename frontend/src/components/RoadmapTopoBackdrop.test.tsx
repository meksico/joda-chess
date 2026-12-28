import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ROADMAP_TOPO_TILE_SIZE, RoadmapTopoBackdrop } from './RoadmapTopoBackdrop';

describe('RoadmapTopoBackdrop (#193, REQ-UX-019)', () => {
  it('renders a seamless 360x360 aria-hidden SVG pattern with wrapped ridges and compass rose', () => {
    const { container } = render(<RoadmapTopoBackdrop />);
    const svg = container.querySelector('[data-testid="roadmap-topo-backdrop"]');
    expect(svg).not.toBeNull();
    expect(svg).toHaveClass('roadmap-zigzag-topo');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');

    const pattern = svg?.querySelector('pattern');
    expect(pattern).not.toBeNull();
    const patternId = pattern?.getAttribute('id') ?? '';
    expect(patternId.length).toBeGreaterThan(0);
    expect(pattern).toHaveAttribute('width', String(ROADMAP_TOPO_TILE_SIZE));
    expect(pattern).toHaveAttribute('height', String(ROADMAP_TOPO_TILE_SIZE));
    expect(pattern).toHaveAttribute('patternUnits', 'userSpaceOnUse');

    const fillRect = svg?.querySelector('rect');
    expect(fillRect).toHaveAttribute('fill', `url(#${patternId})`);
    expect(fillRect).toHaveAttribute('width', '100%');
    expect(fillRect).toHaveAttribute('height', '100%');

    expect(svg?.querySelector('[data-topo-compass="true"]')).not.toBeNull();
    expect(svg?.querySelector('g[transform="translate(-360, 0)"]')).not.toBeNull();
    expect(svg?.querySelector('g[transform="translate(0, -360)"]')).not.toBeNull();
  });

  it('assigns unique pattern IDs when mounted more than once', () => {
    const { container } = render(
      <>
        <RoadmapTopoBackdrop />
        <RoadmapTopoBackdrop />
      </>,
    );
    const ids = Array.from(container.querySelectorAll('pattern')).map((el) =>
      el.getAttribute('id'),
    );
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
  });
});
