import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveActiveBoardArrows } from '../domain/boardGeometry';
import { analyzePosition, getLegalMovesForSquare } from '../domain/tacticalFacts';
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
  vi.useRealTimers();
  window.localStorage.clear();
  delete document.documentElement.dataset.boardTheme;
  delete document.documentElement.dataset.boardFrame;
});

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ROOK_GUIDE_FEN = '6k1/8/8/8/8/8/2R5/6K1 w - - 0 1';

function squareCenterPx(square: string): { x: number; y: number } {
  const fileIdx = 'abcdefgh'.indexOf(square[0]);
  const rankIdx = 8 - Number(square[1]);
  return {
    x: fileIdx * 50 + 25,
    y: rankIdx * 50 + 25,
  };
}

function mockGridRect(container: HTMLElement): HTMLElement {
  const well = container.querySelector('.cb-grid-well') as HTMLElement;
  vi.spyOn(well, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 400,
    bottom: 400,
    width: 400,
    height: 400,
    toJSON: () => ({}),
  });
  return well;
}

function dispatchPointer(
  target: Element,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  init: {
    clientX: number;
    clientY: number;
    pointerId?: number;
    pointerType?: string;
    button?: number;
  },
): void {
  const ev = new Event(type, { bubbles: true, cancelable: true }) as Event & {
    clientX: number;
    clientY: number;
    pointerId: number;
    pointerType: string;
    button: number;
  };
  ev.clientX = init.clientX;
  ev.clientY = init.clientY;
  ev.pointerId = init.pointerId ?? 1;
  ev.pointerType = init.pointerType ?? 'mouse';
  ev.button = init.button ?? 0;
  fireEvent(target, ev);
}

function renderStatefulBoard(
  fen: string,
  options: {
    initialSelected?: string | null;
    visualAids?: Partial<VisualAidsState>;
    onMove?: (from: string, to: string) => void;
    onClearSelectionSpy?: () => void;
    onTapSpy?: (sq: string) => void;
    allowOpponentSelect?: boolean;
  } = {},
) {
  const summary = analyzePosition(fen);
  const visualAids: VisualAidsState = {
    ...DEFAULT_VISUAL_AIDS,
    ...options.visualAids,
  };
  let selected: string | null = options.initialSelected ?? null;
  let targets: string[] = selected
    ? [...new Set(getLegalMovesForSquare(fen, selected).map((m) => m.to))]
    : [];

  const handleClear = () => {
    options.onClearSelectionSpy?.();
    selected = null;
    targets = [];
    rerender(buildTree());
  };

  const handleTap = (sq: string) => {
    options.onTapSpy?.(sq);
    if (selected && targets.includes(sq)) {
      options.onMove?.(selected, sq);
      selected = null;
      targets = [];
      rerender(buildTree());
      return;
    }
    const occ = summary.attackerDefenderMap[sq]?.occupant ?? null;
    if (occ && (options.allowOpponentSelect || occ.color === 'w')) {
      if (selected === sq) {
        selected = null;
        targets = [];
      } else {
        selected = sq;
        targets = [...new Set(getLegalMovesForSquare(fen, sq).map((m) => m.to))];
      }
      rerender(buildTree());
      return;
    }
    selected = selected === sq ? null : sq;
    targets = [];
    rerender(buildTree());
  };

  const buildTree = () => (
    <ChessBoard
      t={t}
      tacticalSummary={summary}
      selectedSquare={selected}
      legalTargets={targets}
      lastMove={null}
      pendingBlunder={null}
      arrows={[]}
      visualAids={visualAids}
      onTapSquare={handleTap}
      onClearSelection={handleClear}
    />
  );

  const result = render(buildTree());
  const { rerender } = result;
  return {
    ...result,
    clearExternal: handleClear,
    getSelected: () => selected,
  };
}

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

  it('supports mouse drag lift without touch halo, respects 6px threshold, and highlights hovered square (#200)', () => {
    const { container } = renderStatefulBoard(START_FEN);
    const well = mockGridRect(container);
    const g1Btn = screen.getByRole('button', { name: 'g1' });
    const g1 = squareCenterPx('g1');
    const f3 = squareCenterPx('f3');

    dispatchPointer(g1Btn, 'pointerdown', { clientX: g1.x, clientY: g1.y, pointerType: 'mouse' });
    dispatchPointer(well, 'pointermove', {
      clientX: g1.x + 3,
      clientY: g1.y - 3,
      pointerType: 'mouse',
    });
    expect(screen.queryByTestId('board-drag-piece')).not.toBeInTheDocument();

    dispatchPointer(well, 'pointermove', { clientX: f3.x, clientY: f3.y, pointerType: 'mouse' });
    const dragPiece = screen.getByTestId('board-drag-piece');
    expect(dragPiece).toHaveAttribute('data-drag-pointer-type', 'mouse');
    expect(dragPiece).toHaveAttribute('data-drag-origin', 'g1');
    expect(screen.queryByTestId('board-touch-halo')).not.toBeInTheDocument();
    expect(g1Btn).toHaveClass('cb-sq--dragging-origin');
    expect(screen.getByRole('button', { name: 'f3' })).toHaveClass('cb-sq--drag-hover');
    expect(container.querySelectorAll('img.piece-img')).toHaveLength(32);

    dispatchPointer(well, 'pointerup', { clientX: f3.x, clientY: f3.y, pointerType: 'mouse' });
  });

  it('renders touch target halo and touch drag class on touch drag lift (#200)', () => {
    const { container } = renderStatefulBoard(START_FEN);
    const well = mockGridRect(container);
    const g1Btn = screen.getByRole('button', { name: 'g1' });
    const g1 = squareCenterPx('g1');
    const g3 = squareCenterPx('g3');

    dispatchPointer(g1Btn, 'pointerdown', { clientX: g1.x, clientY: g1.y, pointerType: 'touch' });
    dispatchPointer(well, 'pointermove', { clientX: g3.x, clientY: g3.y, pointerType: 'touch' });

    const dragPiece = screen.getByTestId('board-drag-piece');
    expect(dragPiece).toHaveAttribute('data-drag-pointer-type', 'touch');
    expect(dragPiece).toHaveClass('cb-drag-piece--touch');
    expect(screen.getByTestId('board-touch-halo')).toBeInTheDocument();
  });

  it('commits legal drag-drop and suppresses move guides (#200)', () => {
    const onMove = vi.fn();
    const { container } = renderStatefulBoard(START_FEN, { onMove });
    const well = mockGridRect(container);
    const e2Btn = screen.getByRole('button', { name: 'e2' });
    const e2 = squareCenterPx('e2');
    const e4 = squareCenterPx('e4');

    dispatchPointer(e2Btn, 'pointerdown', { clientX: e2.x, clientY: e2.y });
    dispatchPointer(well, 'pointermove', { clientX: e4.x, clientY: e4.y });
    dispatchPointer(well, 'pointerup', { clientX: e4.x, clientY: e4.y });

    expect(onMove).toHaveBeenCalledWith('e2', 'e4');
    expect(screen.queryByTestId('board-move-guides')).not.toBeInTheDocument();
  });

  it('suppresses move guides and keeps selection when returning dragged piece to origin (#200)', () => {
    const { container, getSelected } = renderStatefulBoard(START_FEN);
    const well = mockGridRect(container);
    const g1Btn = screen.getByRole('button', { name: 'g1' });
    const g1 = squareCenterPx('g1');
    const g2 = squareCenterPx('g2');

    dispatchPointer(g1Btn, 'pointerdown', { clientX: g1.x, clientY: g1.y });
    dispatchPointer(well, 'pointermove', { clientX: g2.x, clientY: g2.y });
    dispatchPointer(well, 'pointerup', { clientX: g1.x, clientY: g1.y });

    expect(getSelected()).toBe('g1');
    expect(screen.queryByTestId('board-snapback-piece')).not.toBeInTheDocument();
    expect(screen.queryByTestId('board-move-guides')).not.toBeInTheDocument();
  });

  it('triggers snap-back and always-on Knight L-guides / Rook ray guides on illegal or off-board drops (#200)', () => {
    vi.useFakeTimers();
    const { container, getSelected, unmount } = renderStatefulBoard(START_FEN, {
      visualAids: { arrows: false },
    });
    const well = mockGridRect(container);
    const g1Btn = screen.getByRole('button', { name: 'g1' });
    const g1 = squareCenterPx('g1');
    const g4 = squareCenterPx('g4');

    dispatchPointer(g1Btn, 'pointerdown', { clientX: g1.x, clientY: g1.y });
    dispatchPointer(well, 'pointermove', { clientX: g4.x, clientY: g4.y });
    dispatchPointer(well, 'pointerup', { clientX: g4.x, clientY: g4.y });

    expect(getSelected()).toBe('g1');
    expect(screen.getByTestId('board-snapback-piece')).toHaveAttribute('data-snapback-origin', 'g1');
    const guides = screen.getByTestId('board-move-guides');
    expect(guides).toHaveAttribute('data-guide-phase', 'visible');
    expect(guides.querySelectorAll('[data-guide-kind="knight_l"]')).toHaveLength(2);

    act(() => {
      vi.advanceTimersByTime(190);
    });
    expect(screen.queryByTestId('board-snapback-piece')).not.toBeInTheDocument();

    // Next piece press dismisses guides (fading -> unmounted after 250ms)
    const e2Btn = screen.getByRole('button', { name: 'e2' });
    const e2 = squareCenterPx('e2');
    dispatchPointer(e2Btn, 'pointerdown', { clientX: e2.x, clientY: e2.y });
    expect(screen.getByTestId('board-move-guides')).toHaveAttribute('data-guide-phase', 'fading');
    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(screen.queryByTestId('board-move-guides')).not.toBeInTheDocument();
    unmount();

    // Off-board drop for Rook produces consolidated ray guides
    const rookView = renderStatefulBoard(ROOK_GUIDE_FEN, {
      visualAids: { arrows: false },
    });
    const rookWell = mockGridRect(rookView.container);
    const c2Btn = rookView.getByRole('button', { name: 'c2' });
    const c2 = squareCenterPx('c2');
    dispatchPointer(c2Btn, 'pointerdown', { clientX: c2.x, clientY: c2.y });
    dispatchPointer(rookWell, 'pointermove', { clientX: -30, clientY: c2.y });
    dispatchPointer(rookWell, 'pointerup', { clientX: -30, clientY: c2.y });

    expect(rookView.getSelected()).toBe('c2');
    expect(rookView.getByTestId('board-snapback-piece')).toBeInTheDocument();
    const rookGuides = rookView.getByTestId('board-move-guides');
    expect(rookGuides.querySelectorAll('[data-guide-kind="ray"]').length).toBeGreaterThanOrEqual(4);
    expect(rookGuides.querySelector('[data-guide-to="a2"]')).toBeInTheDocument();
    expect(rookGuides.querySelector('[data-guide-to="h2"]')).toBeInTheDocument();
    expect(rookGuides.querySelector('[data-guide-to="c8"]')).toBeInTheDocument();
    expect(rookGuides.querySelector('[data-guide-to="c1"]')).toBeInTheDocument();
  });

  it('fades guides on external selection clear and preserves tap/capture/keyboard parity (#200)', () => {
    vi.useFakeTimers();
    const onTapSpy = vi.fn();
    const { container, getSelected, clearExternal } = renderStatefulBoard(START_FEN, {
      onTapSpy,
    });
    const well = mockGridRect(container);

    // Tap select + tap deselect (calls onTapSquare once per cycle)
    const e2Btn = screen.getByRole('button', { name: 'e2' });
    const e2 = squareCenterPx('e2');
    dispatchPointer(e2Btn, 'pointerdown', { clientX: e2.x, clientY: e2.y });
    dispatchPointer(e2Btn, 'pointerup', { clientX: e2.x, clientY: e2.y });
    fireEvent.click(e2Btn, { detail: 1 });
    expect(getSelected()).toBe('e2');
    expect(onTapSpy).toHaveBeenCalledTimes(1);

    dispatchPointer(e2Btn, 'pointerdown', { clientX: e2.x, clientY: e2.y });
    dispatchPointer(e2Btn, 'pointerup', { clientX: e2.x, clientY: e2.y });
    fireEvent.click(e2Btn, { detail: 1 });
    expect(getSelected()).toBeNull();
    expect(onTapSpy).toHaveBeenCalledTimes(2);

    // Opponent piece (cannot select) does not lift
    const e7Btn = screen.getByRole('button', { name: 'e7' });
    const e7 = squareCenterPx('e7');
    const e5 = squareCenterPx('e5');
    dispatchPointer(e7Btn, 'pointerdown', { clientX: e7.x, clientY: e7.y });
    dispatchPointer(well, 'pointermove', { clientX: e5.x, clientY: e5.y });
    expect(screen.queryByTestId('board-drag-piece')).not.toBeInTheDocument();
    dispatchPointer(well, 'pointercancel', { clientX: e5.x, clientY: e5.y });

    // Illegal drop shows guides, then external clear fades them out
    const g1Btn = screen.getByRole('button', { name: 'g1' });
    const g1 = squareCenterPx('g1');
    const g4 = squareCenterPx('g4');
    dispatchPointer(g1Btn, 'pointerdown', { clientX: g1.x, clientY: g1.y });
    dispatchPointer(well, 'pointermove', { clientX: g4.x, clientY: g4.y });
    dispatchPointer(well, 'pointerup', { clientX: g4.x, clientY: g4.y });
    expect(screen.getByTestId('board-move-guides')).toHaveAttribute('data-guide-phase', 'visible');

    act(() => {
      clearExternal();
    });
    expect(screen.getByTestId('board-move-guides')).toHaveAttribute('data-guide-phase', 'fading');
    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(screen.queryByTestId('board-move-guides')).not.toBeInTheDocument();

    // Keyboard activation (detail: 0) still fires onTapSquare even right after pointerup
    onTapSpy.mockClear();
    fireEvent.click(e2Btn, { detail: 0 });
    expect(onTapSpy).toHaveBeenCalledWith('e2');
  });

  it('does not drag an enemy piece that is a legal capture target (#200)', () => {
    const captureFen = '6k1/5ppp/8/4r3/2N5/8/5PPP/6K1 w - - 0 1';
    const onMove = vi.fn();
    const { container } = renderStatefulBoard(captureFen, {
      initialSelected: 'c4',
      onMove,
    });
    const well = mockGridRect(container);
    const e5Btn = screen.getByRole('button', { name: 'e5' });
    const e5 = squareCenterPx('e5');
    const e4 = squareCenterPx('e4');

    dispatchPointer(e5Btn, 'pointerdown', { clientX: e5.x, clientY: e5.y });
    dispatchPointer(well, 'pointermove', { clientX: e4.x, clientY: e4.y });
    expect(screen.queryByTestId('board-drag-piece')).not.toBeInTheDocument();

    fireEvent.click(e5Btn, { detail: 1 });
    expect(onMove).toHaveBeenCalledWith('c4', 'e5');
  });
});
