import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveActiveBoardArrows } from '../domain/boardGeometry';
import { analyzePosition } from '../domain/tacticalFacts';
import { ANCHORS } from '../shared/anchors';
import {
  saveBoardStylePreference,
  type BoardFrameMode,
  type BoardThemeId,
} from '../shared/boardThemes';
import { COPY } from '../shared/i18n';
import { DEFAULT_VISUAL_AIDS, type VisualAidsState } from '../shared/types';
import { ChessBoard } from './ChessBoard';

const t = COPY.en;
const ETUDE_1_FEN = '6k1/5ppp/8/4r3/2N5/8/5PPP/6K1 w - - 0 1';
const ETUDE_2_FEN = '6k1/5ppp/2p1p3/3r4/6b1/4N3/3Q1PPP/6K1 w - - 0 1';
const ETUDE_3_FEN = '6k1/5pbp/6p1/8/3Q4/8/5PPP/6K1 w - - 0 1';

afterEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.boardTheme;
  delete document.documentElement.dataset.boardFrame;
});

function renderBoard(
  fen: string,
  overrides: {
    selectedSquare?: string | null;
    visualAids?: Partial<VisualAidsState>;
    onTapSquare?: (sq: string) => void;
    onClearSelection?: () => void;
    boardTheme?: BoardThemeId;
    boardFrame?: BoardFrameMode;
    visibleFiles?: readonly string[];
    visibleRanks?: readonly number[];
  } = {},
) {
  const tacticalSummary = analyzePosition(fen);
  const visualAids: VisualAidsState = {
    ...DEFAULT_VISUAL_AIDS,
    ...overrides.visualAids,
  };
  const selectedSquare = overrides.selectedSquare ?? null;
  const inspectedControl = selectedSquare
    ? tacticalSummary.attackerDefenderMap[selectedSquare] ?? null
    : null;
  const arrows = resolveActiveBoardArrows({
    pendingBlunder: null,
    hintArrows: [],
    tacticalSummary,
    lastAiMove: null,
    inspectedControl,
    showInspectionArrows: visualAids.ad,
  });

  return render(
    <ChessBoard
      t={t}
      tacticalSummary={tacticalSummary}
      selectedSquare={selectedSquare}
      legalTargets={[]}
      lastMove={null}
      pendingBlunder={null}
      arrows={arrows}
      visualAids={visualAids}
      onTapSquare={overrides.onTapSquare ?? vi.fn()}
      onClearSelection={overrides.onClearSelection ?? vi.fn()}
      boardTheme={overrides.boardTheme}
      boardFrame={overrides.boardFrame}
      visibleFiles={overrides.visibleFiles}
      visibleRanks={overrides.visibleRanks}
    />,
  );
}

describe('ChessBoard', () => {
  it('renders piece value badges when values=true and hides them when values=false', () => {
    const { container, rerender } = renderBoard(ETUDE_1_FEN, {
      visualAids: { values: true },
    });

    expect(container.querySelectorAll('[data-piece-value="5"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-piece-value="3"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-piece-value="1"]').length).toBeGreaterThanOrEqual(6);

    const summary = analyzePosition(ETUDE_1_FEN);
    rerender(
      <ChessBoard
        t={t}
        tacticalSummary={summary}
        selectedSquare={null}
        legalTargets={[]}
        lastMove={null}
        pendingBlunder={null}
        arrows={[]}
        visualAids={{ ...DEFAULT_VISUAL_AIDS, values: false }}
        onTapSquare={vi.fn()}
        onClearSelection={vi.fn()}
      />,
    );

    expect(container.querySelectorAll('[data-piece-value]')).toHaveLength(0);
  });

  it('renders pulsing danger halos on both opponent and player hanging pieces and toggles cleanly', () => {
    const { container: etude1Container } = renderBoard(ETUDE_1_FEN);
    const e5Btn = screen.getByRole('button', { name: 'e5' });
    expect(e5Btn).toHaveAttribute('data-hanging', 'true');
    expect(e5Btn).toHaveAttribute('data-hanging-side', 'opponent');
    expect(etude1Container.querySelectorAll('[data-danger-halo="true"]')).toHaveLength(1);

    const { container: etude3Container, rerender } = renderBoard(ETUDE_3_FEN);
    const d4Btn = etude3Container.querySelector('button[aria-label="d4"]');
    expect(d4Btn).toHaveAttribute('data-hanging', 'true');
    expect(d4Btn).toHaveAttribute('data-hanging-side', 'player');

    const etude3Summary = analyzePosition(ETUDE_3_FEN);
    rerender(
      <ChessBoard
        t={t}
        tacticalSummary={etude3Summary}
        selectedSquare={null}
        legalTargets={[]}
        lastMove={null}
        pendingBlunder={null}
        arrows={etude3Summary.arrows}
        visualAids={{ ...DEFAULT_VISUAL_AIDS, halos: false }}
        onTapSquare={vi.fn()}
        onClearSelection={vi.fn()}
      />,
    );

    expect(etude3Container.querySelectorAll('[data-danger-halo="true"]')).toHaveLength(0);
  });

  it('renders SVG arrows overlay when arrows=true and unmounts when arrows=false', () => {
    const { container, rerender } = renderBoard(ETUDE_3_FEN);
    const svg = container.querySelector(`#${ANCHORS.playArenaArrows}`);
    expect(svg).toBeInTheDocument();
    const redArrow = container.querySelector(
      '[data-arrow-from="g7"][data-arrow-to="d4"][data-arrow-color="red"]',
    );
    expect(redArrow).toBeInTheDocument();

    const etude3Summary = analyzePosition(ETUDE_3_FEN);
    rerender(
      <ChessBoard
        t={t}
        tacticalSummary={etude3Summary}
        selectedSquare={null}
        legalTargets={[]}
        lastMove={null}
        pendingBlunder={null}
        arrows={etude3Summary.arrows}
        visualAids={{ ...DEFAULT_VISUAL_AIDS, arrows: false }}
        onTapSquare={vi.fn()}
        onClearSelection={vi.fn()}
      />,
    );

    expect(container.querySelector(`#${ANCHORS.playArenaArrows}`)).not.toBeInTheDocument();
  });

  it('shows A/D inspection pill with trade outcome, dismisses on click, and hides when ad=false', async () => {
    const user = userEvent.setup();
    const onClearSelection = vi.fn();

    const { container, rerender } = renderBoard(ETUDE_2_FEN, {
      selectedSquare: 'd5',
      onClearSelection,
    });

    const pill = screen.getByRole('status');
    expect(pill).toHaveAttribute('id', ANCHORS.playArenaAdPill);
    expect(pill).toHaveAttribute('data-trade-outcome', 'winning_capture');
    expect(pill).toHaveTextContent(/d5:\s*2A vs 2D/i);

    await user.click(screen.getByRole('button', { name: t.dismissAdPillAria }));
    expect(onClearSelection).toHaveBeenCalledTimes(1);

    const etude2Summary = analyzePosition(ETUDE_2_FEN);
    rerender(
      <ChessBoard
        t={t}
        tacticalSummary={etude2Summary}
        selectedSquare="d5"
        legalTargets={[]}
        lastMove={null}
        pendingBlunder={null}
        arrows={[]}
        visualAids={{ ...DEFAULT_VISUAL_AIDS, ad: false }}
        onTapSquare={vi.fn()}
        onClearSelection={onClearSelection}
      />,
    );

    expect(container.querySelector(`#${ANCHORS.playArenaAdPill}`)).not.toBeInTheDocument();
  });

  it('defaults to forest tray, supports theme/frame overrides, and reacts to preference saves (#92)', () => {
    const { container, rerender } = renderBoard(ETUDE_1_FEN);
    const board = container.querySelector(`#${ANCHORS.playArenaBoard}`);
    expect(board).toHaveAttribute('data-board-theme', 'forest');
    expect(board).toHaveAttribute('data-board-frame', 'tray');
    expect(board).toHaveClass('cboard', 'cboard--tray');

    act(() => {
      saveBoardStylePreference({ theme: 'obsidian', frame: 'slab' });
    });
    expect(board).toHaveAttribute('data-board-theme', 'obsidian');
    expect(board).toHaveAttribute('data-board-frame', 'slab');
    expect(board).toHaveClass('cboard', 'cboard--slab');

    const summary = analyzePosition(ETUDE_1_FEN);
    rerender(
      <ChessBoard
        t={t}
        tacticalSummary={summary}
        selectedSquare={null}
        legalTargets={[]}
        lastMove={null}
        pendingBlunder={null}
        arrows={[]}
        visualAids={DEFAULT_VISUAL_AIDS}
        onTapSquare={vi.fn()}
        onClearSelection={vi.fn()}
        boardTheme="sand"
        boardFrame="slab"
      />,
    );
    expect(board).toHaveAttribute('data-board-theme', 'sand');
    expect(board).toHaveAttribute('data-board-frame', 'slab');
  });

  it('renders luxury satin WebP images with zero Unicode chess glyphs (#92)', () => {
    const { container } = renderBoard(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    );
    const imgs = container.querySelectorAll('.piece-wrap--luxury > img.piece-img');
    expect(imgs).toHaveLength(32);

    for (const img of imgs) {
      expect(img.getAttribute('src')).toMatch(/^\/pieces\/luxury-satin\/[wb][KQRBNP]\.webp$/);
      expect(img).toHaveAttribute('alt', '');
      expect(img).toHaveAttribute('aria-hidden', 'true');
    }

    const buttons = container.querySelectorAll('button.cb-sq');
    expect(buttons).toHaveLength(64);
    for (const btn of buttons) {
      expect(btn.textContent ?? '').not.toMatch(/[♔♕♖♗♘♙♚♛♜♝♞♟]/);
    }
  });

  it('mounts arrows inside .cb-grid-well, orders row z-index with +5 selection, and renders tray/slab lips (#92)', () => {
    const { container, rerender } = renderBoard(ETUDE_3_FEN, {
      selectedSquare: 'd4',
      boardFrame: 'tray',
    });

    const well = container.querySelector('.cb-grid-well');
    const arrows = container.querySelector(`#${ANCHORS.playArenaArrows}`);
    expect(well).not.toBeNull();
    expect(arrows?.parentElement).toBe(well);

    const a8 = screen.getByRole('button', { name: 'a8' });
    const a1 = screen.getByRole('button', { name: 'a1' });
    const d4 = screen.getByRole('button', { name: 'd4' });
    expect(Number(a8.style.zIndex)).toBe(10);
    expect(Number(a1.style.zIndex)).toBe(80);
    expect(Number(d4.style.zIndex)).toBe(55);
    expect(Number(a8.style.zIndex)).toBeLessThan(Number(a1.style.zIndex));

    expect(container.querySelector('.cb-rail-ranks')).toBeInTheDocument();
    expect(container.querySelector('.cb-rail-files')).toBeInTheDocument();
    expect(container.querySelector('.cb-frame-lip')).toBeInTheDocument();

    const summary = analyzePosition(ETUDE_3_FEN);
    rerender(
      <ChessBoard
        t={t}
        tacticalSummary={summary}
        selectedSquare={null}
        legalTargets={[]}
        lastMove={null}
        pendingBlunder={null}
        arrows={[]}
        visualAids={DEFAULT_VISUAL_AIDS}
        onTapSquare={vi.fn()}
        onClearSelection={vi.fn()}
        boardTheme="sand"
        boardFrame="slab"
        visibleFiles={['a', 'b', 'c', 'd', 'e', 'f']}
        visibleRanks={[6, 5, 4, 3, 2, 1]}
      />,
    );

    const lipCells = container.querySelectorAll('.cb-tile-lip > span');
    expect(lipCells).toHaveLength(6);
    expect(lipCells[0]).toHaveClass('cb-lip-cell--dark');
    expect(lipCells[1]).toHaveClass('cb-lip-cell--light');
    expect(lipCells[2]).toHaveClass('cb-lip-cell--dark');
  });

  it('applies data-lesson-highlight and cb-sq--lesson-highlight for lesson cards (#97)', () => {
    const summary = analyzePosition(ETUDE_1_FEN);
    render(
      <ChessBoard
        t={t}
        tacticalSummary={summary}
        selectedSquare={null}
        legalTargets={[]}
        lastMove={null}
        pendingBlunder={null}
        arrows={[]}
        visualAids={{ ...DEFAULT_VISUAL_AIDS, halos: false, ad: false }}
        onTapSquare={vi.fn()}
        onClearSelection={vi.fn()}
        boardId={ANCHORS.learnArenaBoard}
        arrowsId={ANCHORS.learnArenaArrows}
        lessonHighlightSquares={['b2', 'b4']}
      />,
    );

    const b2 = screen.getByRole('button', { name: 'b2' });
    const b4 = screen.getByRole('button', { name: 'b4' });
    const a2 = screen.getByRole('button', { name: 'a2' });
    expect(b2).toHaveAttribute('data-lesson-highlight', 'true');
    expect(b2).toHaveClass('cb-sq--lesson-highlight');
    expect(b4).toHaveAttribute('data-lesson-highlight', 'true');
    expect(a2).not.toHaveAttribute('data-lesson-highlight');
  });

  it('suppresses internal A/D pill when hideAdPill=true (portrait board strip hoisting)', () => {
    const { container } = render(
      <ChessBoard
        t={t}
        tacticalSummary={analyzePosition(ETUDE_2_FEN)}
        selectedSquare="d5"
        legalTargets={[]}
        lastMove={null}
        pendingBlunder={null}
        arrows={[]}
        visualAids={DEFAULT_VISUAL_AIDS}
        onTapSquare={vi.fn()}
        onClearSelection={vi.fn()}
        hideAdPill={true}
      />,
    );

    expect(container.querySelector(`#${ANCHORS.playArenaAdPill}`)).not.toBeInTheDocument();
  });
});
