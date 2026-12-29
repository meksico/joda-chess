import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  EditorialArenaActionBar,
  EditorialArenaShell,
  EditorialCollapsibleStrip,
} from './EditorialArenaShell';
import { EditorialPageShell } from './EditorialPageShell';
import {
  EditorialFilterRow,
  EditorialKpiStrip,
  EditorialSegmentedToggle,
  EditorialTag,
} from './EditorialPrimitives';
import { UiIcon } from './UiIcon';

describe('EditorialPageShell (#152)', () => {
  it('renders scrollable editorial column with topBar, subHeader, bottomBar, and overlays', () => {
    render(
      <EditorialPageShell
        id="test-page"
        ariaLabel="Test Page"
        topBar={<header data-testid="top">Top</header>}
        subHeader={<div data-testid="sub">Sub</div>}
        bottomBar={<footer data-testid="bottom">Bottom</footer>}
        overlays={<div data-testid="overlay">Overlay</div>}
        bodyClassName="custom-scroll"
      >
        <p>Page Body</p>
      </EditorialPageShell>,
    );

    const root = document.getElementById('test-page')!;
    expect(root).toHaveClass('arena-shell', 'editorial-shell', 'editorial-page-shell');
    expect(root).toHaveAttribute('data-editorial-shell', 'page');
    expect(root.querySelector('.editorial-column')).not.toHaveClass('editorial-column--wide');
    expect(root.querySelector('.editorial-page-scroll')).toHaveClass('custom-scroll');
    expect(screen.getByTestId('top')).toBeInTheDocument();
    expect(screen.getByTestId('sub')).toBeInTheDocument();
    expect(screen.getByText('Page Body')).toBeInTheDocument();
    expect(screen.getByTestId('bottom')).toBeInTheDocument();
    expect(screen.getByTestId('overlay')).toBeInTheDocument();
  });

  it('supports scrollable={false} and wide column layout', () => {
    render(
      <EditorialPageShell id="wide-page" ariaLabel="Wide Page" scrollable={false} wide>
        <div data-testid="inner">Inner</div>
      </EditorialPageShell>,
    );

    const root = document.getElementById('wide-page')!;
    expect(root.querySelector('.editorial-column')).toHaveClass('editorial-column--wide');
    expect(root.querySelector('.editorial-page-scroll')).toBeNull();
    expect(screen.getByTestId('inner')).toBeInTheDocument();
  });
});

describe('EditorialArenaShell (#152)', () => {
  it('renders portrait arena layout without bottom nav and preserves .cboard-stage', () => {
    render(
      <EditorialArenaShell
        id="arena-root"
        ariaLabel="Arena"
        isPortrait
        emitPlayLayoutAttr
        topBar={<header data-testid="arena-top">Top</header>}
        portraitTopSlot={<div data-testid="portrait-strip">Strip</div>}
        board={<div className="cboard-stage">Board</div>}
        statusBar={<div data-testid="status-bar">Status</div>}
        portraitActionBar={<div data-testid="action-bar">Actions</div>}
        desktopSidePanel={<aside data-testid="desktop-panel">Panel</aside>}
        columnOverlays={<div data-testid="col-overlay">Popover</div>}
      />,
    );

    const root = document.getElementById('arena-root')!;
    expect(root).toHaveClass('arena-shell', 'editorial-shell', 'editorial-arena-shell');
    expect(root).toHaveAttribute('data-editorial-shell', 'arena');
    expect(root).toHaveAttribute('data-arena-layout', 'portrait');
    expect(root).toHaveAttribute('data-play-layout', 'portrait');
    expect(root.querySelector('.editorial-play-portrait-body')).not.toBeNull();
    expect(root.querySelector('.editorial-play-portrait-top')).not.toBeNull();
    expect(
      root.querySelector('.editorial-play-portrait-top')?.contains(screen.getByTestId('portrait-strip')),
    ).toBe(true);
    expect(root.querySelector('.editorial-play-desktop-grid')).toBeNull();
    expect(root.querySelector('.cboard-stage')).not.toBeNull();
    expect(screen.getByTestId('portrait-strip')).toBeInTheDocument();
    expect(screen.getByTestId('status-bar')).toBeInTheDocument();
    expect(screen.getByTestId('action-bar')).toBeInTheDocument();
    expect(screen.getByTestId('col-overlay')).toBeInTheDocument();
    expect(screen.queryByTestId('desktop-panel')).toBeNull();
    expect(document.getElementById('editorial-bottom-nav')).toBeNull();

    // REQ-UX-022: Portrait stacks TopSlot -> ActionBar -> StatusBar -> BoardCanvas.
    const stripEl = screen.getByTestId('portrait-strip');
    const actionEl = screen.getByTestId('action-bar');
    const statusEl = screen.getByTestId('status-bar');
    const boardCanvasEl = root.querySelector('.editorial-play-board-canvas')!;
    expect(stripEl.compareDocumentPosition(actionEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(actionEl.compareDocumentPosition(statusEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      statusEl.compareDocumentPosition(boardCanvasEl) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('renders adaptive 2-column desktop layout without play-specific attribute by default', () => {
    render(
      <EditorialArenaShell
        id="arena-desktop"
        ariaLabel="Desktop Arena"
        isPortrait={false}
        topBar={<header>Top</header>}
        portraitTopSlot={<div data-testid="portrait-strip">Strip</div>}
        board={<div className="cboard-stage">Board</div>}
        statusBar={<div data-testid="status-bar">Status</div>}
        portraitActionBar={<div data-testid="action-bar">Actions</div>}
        desktopSidePanel={<aside data-testid="desktop-panel">Panel</aside>}
      />,
    );

    const root = document.getElementById('arena-desktop')!;
    expect(root).toHaveAttribute('data-arena-layout', 'desktop');
    expect(root).not.toHaveAttribute('data-play-layout');
    expect(root.querySelector('.editorial-column')).toHaveClass('editorial-column--wide');
    expect(root.querySelector('.editorial-play-desktop-grid')).not.toBeNull();
    expect(screen.getByTestId('desktop-panel')).toBeInTheDocument();
    expect(screen.queryByTestId('portrait-strip')).toBeNull();
    expect(screen.queryByTestId('action-bar')).toBeNull();

    // REQ-UX-022: Desktop places StatusBar above BoardCanvas in the left column.
    const statusEl = screen.getByTestId('status-bar');
    const boardCanvasEl = root.querySelector('.editorial-play-board-canvas')!;
    expect(
      statusEl.compareDocumentPosition(boardCanvasEl) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('keeps portraitActionBar below emptyState outside .editorial-play-portrait-body (REQ-UX-022)', () => {
    render(
      <EditorialArenaShell
        id="arena-empty"
        ariaLabel="Empty Arena"
        isPortrait
        topBar={<header>Top</header>}
        board={null}
        desktopSidePanel={null}
        emptyState={<div data-testid="empty-body">Empty</div>}
        portraitActionBar={<div data-testid="empty-actions">Actions</div>}
      />,
    );

    const root = document.getElementById('arena-empty')!;
    expect(root.querySelector('.editorial-play-portrait-body')).toBeNull();
    const emptyEl = screen.getByTestId('empty-body');
    const actionsEl = screen.getByTestId('empty-actions');
    expect(emptyEl.compareDocumentPosition(actionsEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('toggles EditorialCollapsibleStrip in uncontrolled and controlled modes and sets action bar columns', () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <>
        <EditorialCollapsibleStrip
          title="PROMPT"
          meta="Step 1"
          panelId="strip-panel"
          toggleTestId="strip-toggle"
          expandAriaLabel="Expand prompt"
          collapseAriaLabel="Collapse prompt"
        >
          <p>Prompt details</p>
        </EditorialCollapsibleStrip>
        <EditorialArenaActionBar id="arena-actions" columns={3}>
          <button type="button" className="editorial-play-action-btn">
            A
          </button>
        </EditorialArenaActionBar>
      </>,
    );

    const toggle = screen.getByTestId('strip-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', 'strip-panel');
    expect(screen.queryByText('Prompt details')).toBeNull();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Prompt details')).toBeInTheDocument();
    expect(document.getElementById('arena-actions')?.style.getPropertyValue('--ed-action-cols')).toBe(
      '3',
    );

    rerender(
      <EditorialCollapsibleStrip
        title="PROMPT"
        panelId="strip-panel-ctrl"
        toggleTestId="strip-toggle"
        expanded={false}
        onToggle={onToggle}
      >
        <p>Controlled body</p>
      </EditorialCollapsibleStrip>,
    );
    fireEvent.click(screen.getByTestId('strip-toggle'));
    expect(onToggle).toHaveBeenCalledWith(true);
    expect(screen.queryByText('Controlled body')).toBeNull();
  });
});

describe('EditorialPrimitives (#152)', () => {
  it('renders EditorialKpiStrip with tabular values and compact modifier', () => {
    render(
      <EditorialKpiStrip
        id="kpi"
        ariaLabel="Metrics"
        compact
        items={[
          { key: 'a', label: 'Games', value: 12, testId: 'kpi-games' },
          { key: 'b', label: 'Wins', value: 8, testId: 'kpi-wins' },
        ]}
      />,
    );

    const strip = document.getElementById('kpi')!;
    expect(strip).toHaveClass('editorial-kpi-strip', 'editorial-kpi-strip--compact');
    expect(strip.style.getPropertyValue('--ed-kpi-cols')).toBe('2');
    expect(screen.getByTestId('kpi-games')).toHaveTextContent('12');
    expect(screen.getByTestId('kpi-wins')).toHaveTextContent('8');
  });

  it('renders EditorialFilterRow with horizontal scroll attribute, counts, and disabled handling', () => {
    const onChange = vi.fn();
    render(
      <EditorialFilterRow
        id="filters"
        ariaLabel="Filters"
        value="all"
        onChange={onChange}
        options={[
          { value: 'all', label: 'All', count: 10 },
          { value: 'open', label: 'Open', count: 4 },
          { value: 'locked', label: 'Locked', disabled: true },
        ]}
      />,
    );

    const row = document.getElementById('filters')!;
    expect(row).toHaveAttribute('data-scroll-x', 'true');
    expect(screen.getByRole('button', { name: /All/i })).toHaveAttribute('aria-pressed', 'true');
    const openBtn = screen.getByRole('button', { name: /Open/i });
    expect(openBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(openBtn);
    expect(onChange).toHaveBeenCalledWith('open');
    expect(screen.getByRole('button', { name: /Locked/i })).toBeDisabled();
  });

  it('supports EditorialSegmentedToggle keyboard nav in tablist mode and aria-pressed in group mode', () => {
    const onTabChange = vi.fn();
    const { rerender } = render(
      <EditorialSegmentedToggle
        ariaLabel="View mode"
        value="lesson"
        onChange={onTabChange}
        fullWidth
        options={[
          { value: 'lesson', label: 'Lesson', controlsId: 'p-lesson' },
          { value: 'practice', label: 'Practice', controlsId: 'p-practice' },
        ]}
      />,
    );

    const lessonTab = screen.getByRole('tab', { name: 'Lesson' });
    const practiceTab = screen.getByRole('tab', { name: 'Practice' });
    expect(lessonTab).toHaveAttribute('aria-selected', 'true');
    expect(lessonTab).toHaveAttribute('aria-controls', 'p-lesson');
    expect(practiceTab).toHaveAttribute('tabindex', '-1');

    fireEvent.keyDown(lessonTab, { key: 'ArrowRight' });
    expect(onTabChange).toHaveBeenCalledWith('practice');
    fireEvent.keyDown(practiceTab, { key: 'Home' });
    expect(onTabChange).toHaveBeenCalledWith('lesson');
    fireEvent.keyDown(lessonTab, { key: 'End' });
    expect(onTabChange).toHaveBeenCalledWith('practice');

    const onGroupChange = vi.fn();
    rerender(
      <EditorialSegmentedToggle
        ariaLabel="Sort"
        roleMode="group"
        value="new"
        onChange={onGroupChange}
        options={[
          { value: 'new', label: 'New' },
          { value: 'old', label: 'Old' },
        ]}
      />,
    );
    expect(screen.getByRole('button', { name: 'New' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Old' }));
    expect(onGroupChange).toHaveBeenCalledWith('old');
  });

  it('renders optional decorative icon slot in EditorialSegmentedToggle without polluting accessible names (#178)', () => {
    const { rerender } = render(
      <EditorialSegmentedToggle
        ariaLabel="Settings tabs"
        value="board"
        onChange={vi.fn()}
        options={[
          { value: 'board', label: 'Board & Play', icon: <UiIcon name="palette" size="sm" /> },
          { value: 'schedule', label: 'Schedule', icon: <UiIcon name="calendar" size="sm" /> },
        ]}
      />,
    );

    const boardTab = screen.getByRole('tab', { name: 'Board & Play' });
    const scheduleTab = screen.getByRole('tab', { name: 'Schedule' });
    expect(boardTab.querySelector('.ui-icon.fi-ts-palette')).not.toBeNull();
    expect(scheduleTab.querySelector('.ui-icon.fi-ts-calendar')).not.toBeNull();

    rerender(
      <EditorialSegmentedToggle
        ariaLabel="Settings groups"
        roleMode="group"
        value="board"
        onChange={vi.fn()}
        options={[
          { value: 'board', label: 'Board & Play', icon: <UiIcon name="palette" size="sm" /> },
          { value: 'schedule', label: 'Schedule', icon: <UiIcon name="calendar" size="sm" /> },
        ]}
      />,
    );

    const boardBtn = screen.getByRole('button', { name: 'Board & Play' });
    const scheduleBtn = screen.getByRole('button', { name: 'Schedule' });
    expect(boardBtn.querySelector('.ui-icon.fi-ts-palette')).not.toBeNull();
    expect(scheduleBtn.querySelector('.ui-icon.fi-ts-calendar')).not.toBeNull();
  });

  it('renders EditorialTag with tone modifiers and accessible label', () => {
    render(
      <>
        <EditorialTag tone="accent" testId="tag-accent" ariaLabel="Active badge">
          Active
        </EditorialTag>
        <EditorialTag tone="warning" testId="tag-warning">
          Cooldown
        </EditorialTag>
      </>,
    );

    expect(screen.getByTestId('tag-accent')).toHaveClass('editorial-tag', 'editorial-tag--accent');
    expect(screen.getByTestId('tag-accent')).toHaveAttribute('aria-label', 'Active badge');
    expect(screen.getByTestId('tag-warning')).toHaveClass('editorial-tag', 'editorial-tag--warning');
  });
});

describe('UI_CONTRACT.md CSS height tokens (#152)', () => {
  it('locks all 5 --ed-* default tokens and compact/ultra-compact overrides in index.css', () => {
    const cssPath = path.resolve(__dirname, '..', 'index.css');
    const css = fs.readFileSync(cssPath, 'utf-8');

    expect(css).toMatch(/--ed-topbar-h:\s*52px;/);
    expect(css).toMatch(/--ed-control-h:\s*32px;/);
    expect(css).toMatch(/--ed-bottom-bar-h:\s*46px;/);
    expect(css).toMatch(/--ed-status-bar-h:\s*34px;/);
    expect(css).toMatch(/--ed-strip-toggle-h:\s*36px;/);

    expect(css).toMatch(/--ed-topbar-h:\s*42px;/);
    expect(css).toMatch(/--ed-bottom-bar-h:\s*36px;/);
    expect(css).toMatch(/--ed-topbar-h:\s*38px;/);
    expect(css).toMatch(/--ed-status-bar-h:\s*26px;/);
    expect(css).toMatch(/--ed-bottom-bar-h:\s*34px;/);
    expect(css).toMatch(/--ed-status-bar-h:\s*24px;/);
    expect(css).toMatch(/--ed-bottom-bar-h:\s*30px;/);
  });

  it('locks Portrait 100%-width board CSS and defines --msg-deck-needle across :root and all 9 themes (#224)', () => {
    const cssPath = path.resolve(__dirname, '..', 'index.css');
    const css = fs.readFileSync(cssPath, 'utf-8');

    expect(css).toMatch(/\.editorial-play-portrait-top\s*\{/);
    expect(css).toMatch(/\.editorial-msg-deck\s*\{/);
    expect(css).toMatch(/--ed-board-extra-h:\s*28px;/);
    expect(css).toMatch(/--ed-board-extra-h:\s*22px;/);
    expect(css).toMatch(/--ed-deck-min-h:\s*80px;/);

    const needleMatches = css.match(/--msg-deck-needle:\s*#[0-9A-Fa-f]{6};/g) ?? [];
    expect(needleMatches.length).toBe(10); // :root + 9 themes
    expect(css).toMatch(/\[data-board-theme="sand"\][\s\S]*?--msg-deck-needle:\s*#F5A623;/);
    expect(css).toMatch(/\[data-board-theme="obsidian"\][\s\S]*?--msg-deck-needle:\s*#F5A623;/);
  });
});
