import { createRef } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ALL_CLASH_PAIRS } from '../domain/clashPair';
import { SkillIndexClashCard } from './SkillIndexClashCard';

describe('SkillIndexClashCard (#176)', () => {
  it('renders score, localized labels, forwarded radarButtonRef, and interactive callbacks', () => {
    const onViewRadar = vi.fn();
    const onReplayClash = vi.fn();
    const radarButtonRef = createRef<HTMLButtonElement>();

    render(
      <SkillIndexClashCard
        cardId="hub-view__hero"
        scoreTestId="hub-skill-index"
        score={59}
        maxScore={100}
        eyebrowLabel="OVERALL SKILL INDEX"
        statusLabel="ACTIVE"
        ctaLabel="VIEW 5D RADAR →"
        ariaLabel="Overall Skill Index"
        replayAriaLabel="Shuffle chess clash pieces"
        whitePiece="knight"
        blackPiece="king"
        onViewRadar={onViewRadar}
        onReplayClash={onReplayClash}
        radarButtonRef={radarButtonRef}
        animationKey="init-0"
      />,
    );

    expect(screen.getByTestId('hub-skill-index')).toHaveTextContent('59');
    expect(screen.getByText('/ 100')).toBeInTheDocument();
    expect(screen.getByText('OVERALL SKILL INDEX')).toBeInTheDocument();
    expect(screen.getByText('ACTIVE')).toBeInTheDocument();

    const radarBtn = screen.getByRole('button', { name: 'VIEW 5D RADAR →' });
    expect(radarButtonRef.current).toBe(radarBtn);
    fireEvent.click(radarBtn);
    expect(onViewRadar).toHaveBeenCalledTimes(1);

    const replayBtn = screen.getByRole('button', { name: 'Shuffle chess clash pieces' });
    fireEvent.click(replayBtn);
    expect(onReplayClash).toHaveBeenCalledTimes(1);

    const stage = screen.getByTestId('hub-clash-stage');
    expect(stage).toHaveAttribute('aria-hidden', 'true');
    expect(stage).toHaveAttribute('data-white-piece', 'knight');
    expect(stage).toHaveAttribute('data-black-piece', 'king');
  });

  it('renders all 36 (whitePiece, blackPiece) combinations and mirrors black knight', () => {
    const { rerender, unmount } = render(
      <SkillIndexClashCard score={42} whitePiece="king" blackPiece="king" />,
    );

    for (const pair of ALL_CLASH_PAIRS) {
      rerender(
        <SkillIndexClashCard
          score={42}
          whitePiece={pair.whitePiece}
          blackPiece={pair.blackPiece}
        />,
      );
      const stage = screen.getByTestId('hub-clash-stage');
      expect(stage).toHaveAttribute('aria-hidden', 'true');
      const whiteSvg = stage.querySelector('svg[data-piece-side="white"]');
      const blackSvg = stage.querySelector('svg[data-piece-side="black"]');
      expect(whiteSvg).toHaveAttribute('data-piece-type', pair.whitePiece);
      expect(blackSvg).toHaveAttribute('data-piece-type', pair.blackPiece);
      expect(whiteSvg?.querySelector('g[transform]')).toBeNull();
      if (pair.blackPiece === 'knight') {
        expect(blackSvg?.querySelector('g[transform="translate(80 0) scale(-1 1)"]')).not.toBeNull();
      } else {
        expect(blackSvg?.querySelector('g[transform]')).toBeNull();
      }
      expect(within(stage).queryByRole('button')).toBeNull();
    }

    unmount();
  });

  it('remounts the clash stage when animationKey changes to replay the entrance animation', () => {
    const { rerender } = render(
      <SkillIndexClashCard
        score={71}
        whitePiece="rook"
        blackPiece="queen"
        animationKey="k1"
      />,
    );

    const firstStage = screen.getByTestId('hub-clash-stage');
    rerender(
      <SkillIndexClashCard
        score={71}
        whitePiece="rook"
        blackPiece="queen"
        animationKey="k2"
      />,
    );
    const secondStage = screen.getByTestId('hub-clash-stage');
    expect(secondStage).not.toBe(firstStage);
  });
});
