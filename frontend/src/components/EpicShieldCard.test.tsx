import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { HubEpicCardModel } from '../hooks/useHubController';
import { EpicShieldCard, EpicShieldCardSkeleton } from './EpicShieldCard';

const SAMPLE_EPIC: HubEpicCardModel = {
  phaseId: 'phase_3',
  order: 3,
  eloLabel: '1150–1350',
  title: 'Endgames',
  summary: 'Convert winning king and rook endgames cleanly.',
  masteredModules: 12,
  totalModules: 24,
  progressPct: 50,
  unlocked: true,
};

describe('EpicShieldCard (#186, #212, REQ-UX-018, REQ-UX-023)', () => {
  it('renders 3-layer crest art, split chevron ribbon, shield body, and handles clicks', () => {
    const onSelect = vi.fn();
    render(
      <EpicShieldCard
        epic={SAMPLE_EPIC}
        theme="forest"
        phaseLabel="PHASE 3"
        onSelect={onSelect}
      />,
    );

    const button = screen.getByRole('button', { name: /Endgames/i });
    expect(button).toHaveAttribute('data-phase-id', 'phase_3');
    expect(button).toHaveAttribute('data-epic-theme', 'forest');
    expect(button).toHaveClass('editorial-shield-card');

    const img = button.querySelector<HTMLImageElement>('img.editorial-shield-card__art');
    expect(img).not.toBeNull();
    expect(img).toHaveAttribute('src', '/epic-tiles/forest/phase_3.webp');
    expect(img).toHaveAttribute('width', '472');
    expect(img).toHaveAttribute('height', '422');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('decoding', 'sync');

    expect(screen.getByText('PHASE 3')).toHaveClass('editorial-shield-card__ribbon-phase');
    expect(screen.getByText('1150–1350')).toHaveClass(
      'editorial-shield-card__ribbon-elo',
      'editorial-tabular',
    );
    expect(screen.getByText('Endgames')).toHaveClass(
      'editorial-display',
      'editorial-shield-card__title',
    );
    expect(screen.getByText('Convert winning king and rook endgames cleanly.')).toBeInTheDocument();
    expect(screen.queryByText(/Progress/i)).toBeNull();
    expect(button.querySelector('.editorial-shield-card__progress-row')).toBeNull();
    const bar = button.querySelector<HTMLElement>('.editorial-shield-card__bar');
    const count = screen.getByText('12/24');
    expect(bar).not.toBeNull();
    expect(count).toHaveClass('editorial-shield-card__progress-count', 'editorial-tabular');
    expect(
      Boolean(bar && (bar.compareDocumentPosition(count) & Node.DOCUMENT_POSITION_FOLLOWING)),
    ).toBe(true);

    const fill = button.querySelector<HTMLElement>('.editorial-shield-card__bar-fill');
    expect(fill).toHaveStyle({ width: '50%' });

    fireEvent.click(button);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('phase_3');
  });

  it('renders localized Ukrainian ribbon label and theme-specific WebP asset', () => {
    render(
      <EpicShieldCard
        epic={{ ...SAMPLE_EPIC, phaseId: 'phase_6', order: 6, eloLabel: '1700–2200' }}
        theme="obsidian"
        phaseLabel="ЕТАП 6"
        onSelect={vi.fn()}
      />,
    );

    const img = document.querySelector<HTMLImageElement>('img.editorial-shield-card__art');
    expect(img).toHaveAttribute('src', '/epic-tiles/obsidian/phase_6.webp');
    expect(screen.getByText('ЕТАП 6')).toBeInTheDocument();
    expect(screen.getByText('1700–2200')).toBeInTheDocument();
    expect(screen.queryByText(/Прогрес/i)).toBeNull();
    expect(screen.getByText('12/24')).toHaveClass(
      'editorial-shield-card__progress-count',
      'editorial-tabular',
    );
  });

  it('renders accessible-hidden skeleton with matching 3-layer anatomy', () => {
    const { container } = render(<EpicShieldCardSkeleton />);
    const skeleton = container.firstElementChild;
    expect(skeleton).toHaveClass('editorial-shield-card', 'editorial-shield-card--skeleton');
    expect(skeleton).toHaveAttribute('aria-hidden', 'true');
    expect(skeleton?.querySelector('.editorial-shield-card__art-wrap--skeleton')).not.toBeNull();
    expect(skeleton?.querySelector('.editorial-shield-card__ribbon--skeleton')).not.toBeNull();
    expect(skeleton?.querySelector('.editorial-shield-card__body-frame')).not.toBeNull();
    expect(skeleton?.querySelector('.editorial-shield-card__inner')).not.toBeNull();
  });
});
