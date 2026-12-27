import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import { EditorialBottomNav } from './EditorialBottomNav';

describe('EditorialBottomNav (#136)', () => {
  it('renders 3-tab sharp navigation bar in EN, marks active tab, and invokes callback', () => {
    const onSelectTab = vi.fn();
    render(<EditorialBottomNav activeTab="hub" t={COPY.en} onSelectTab={onSelectTab} />);

    const nav = document.getElementById(ANCHORS.editorialBottomNav);
    expect(nav).not.toBeNull();
    expect(nav).toHaveClass('editorial-bottom-nav');
    expect(nav).toHaveAttribute('aria-label', COPY.en.editorial.bottomNavAria);

    const hubBtn = screen.getByRole('button', { name: 'HUB' });
    const roadmapBtn = screen.getByRole('button', { name: 'ROADMAP' });
    const playBtn = screen.getByRole('button', { name: 'PLAY' });

    expect(hubBtn).toHaveAttribute('aria-current', 'page');
    expect(hubBtn).toHaveClass('editorial-bottom-nav__tab--active');
    expect(roadmapBtn).not.toHaveAttribute('aria-current');
    expect(playBtn).not.toHaveAttribute('aria-current');

    fireEvent.click(hubBtn);
    fireEvent.click(roadmapBtn);
    fireEvent.click(playBtn);
    expect(onSelectTab).toHaveBeenNthCalledWith(1, 'hub');
    expect(onSelectTab).toHaveBeenNthCalledWith(2, 'roadmap');
    expect(onSelectTab).toHaveBeenNthCalledWith(3, 'play');
  });

  it('renders localized UK labels with active roadmap state', () => {
    render(<EditorialBottomNav activeTab="roadmap" t={COPY.uk} onSelectTab={vi.fn()} />);

    expect(screen.getByRole('navigation', { name: COPY.uk.editorial.bottomNavAria })).toBeVisible();
    expect(screen.getByRole('button', { name: 'ХАБ' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('button', { name: 'КАРТА' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'ГРАТИ' })).not.toHaveAttribute('aria-current');
  });

  it('renders all tabs neutral when activeTab is null (#159)', () => {
    render(<EditorialBottomNav activeTab={null} t={COPY.en} onSelectTab={vi.fn()} />);

    const nav = document.getElementById(ANCHORS.editorialBottomNav);
    expect(nav).not.toBeNull();
    for (const label of ['HUB', 'ROADMAP', 'PLAY']) {
      const btn = screen.getByRole('button', { name: label });
      expect(btn).not.toHaveAttribute('aria-current');
      expect(btn).not.toHaveClass('editorial-bottom-nav__tab--active');
    }
  });

  it('returns null when hidden is true', () => {
    const { container } = render(
      <EditorialBottomNav activeTab="play" t={COPY.en} onSelectTab={vi.fn()} hidden />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(document.getElementById(ANCHORS.editorialBottomNav)).toBeNull();
  });
});
