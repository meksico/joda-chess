import { type CSSProperties, type ReactNode, useState } from 'react';
import { usePortraitLayout } from '../hooks/usePortraitLayout';

export interface EditorialArenaShellProps {
  id: string;
  ariaLabel: string;
  topBar: ReactNode;
  board: ReactNode;
  statusBar?: ReactNode;
  portraitTopSlot?: ReactNode;
  portraitActionBar?: ReactNode;
  desktopSidePanel: ReactNode;
  columnOverlays?: ReactNode;
  overlays?: ReactNode;
  emptyState?: ReactNode;
  mainDataAttrs?: Readonly<Record<string, string | undefined>>;
  isPortrait?: boolean;
  emitPlayLayoutAttr?: boolean;
  className?: string;
}

export function EditorialArenaShell({
  id,
  ariaLabel,
  topBar,
  board,
  statusBar,
  portraitTopSlot,
  portraitActionBar,
  desktopSidePanel,
  columnOverlays,
  overlays,
  emptyState,
  mainDataAttrs,
  isPortrait,
  emitPlayLayoutAttr = false,
  className,
}: EditorialArenaShellProps) {
  const hookPortrait = usePortraitLayout();
  const resolvedPortrait = isPortrait ?? hookPortrait;
  const layout = resolvedPortrait ? 'portrait' : 'desktop';
  const mainClass = `arena-shell editorial-shell editorial-arena-shell${className ? ` ${className}` : ''}`;
  const columnClass = resolvedPortrait
    ? 'editorial-column editorial-play-column'
    : 'editorial-column editorial-column--wide editorial-play-column editorial-play-column--landscape';

  const resolvedDataAttrs: Record<string, string> = {};
  if (mainDataAttrs) {
    for (const [key, value] of Object.entries(mainDataAttrs)) {
      if (value !== undefined) {
        resolvedDataAttrs[key] = value;
      }
    }
  }

  const boardSection = (
    <section className="editorial-play-board-zone">
      {resolvedPortrait ? portraitActionBar : null}
      {statusBar}
      <div className="editorial-play-board-canvas">{board}</div>
    </section>
  );

  return (
    <main
      id={id}
      aria-label={ariaLabel}
      data-editorial-shell="arena"
      data-arena-layout={layout}
      {...(emitPlayLayoutAttr ? { 'data-play-layout': layout } : {})}
      {...resolvedDataAttrs}
      className={mainClass}
    >
      <div className={columnClass}>
        {topBar}
        {columnOverlays}
        {emptyState !== undefined ? (
          <>
            <div className="editorial-arena-empty-body">{emptyState}</div>
            {portraitActionBar}
          </>
        ) : resolvedPortrait ? (
          <div className="editorial-play-portrait-body">
            <div className="editorial-play-portrait-top">{portraitTopSlot}</div>
            {boardSection}
          </div>
        ) : (
          <div className="editorial-play-desktop-grid">
            {boardSection}
            {desktopSidePanel}
          </div>
        )}
      </div>
      {overlays}
    </main>
  );
}

export interface EditorialCollapsibleStripProps {
  id?: string;
  title: string;
  meta?: ReactNode;
  panelId: string;
  toggleTestId?: string;
  expanded?: boolean;
  defaultExpanded?: boolean;
  onToggle?: (nextExpanded: boolean) => void;
  expandAriaLabel?: string;
  collapseAriaLabel?: string;
  children: ReactNode;
  className?: string;
}

export function EditorialCollapsibleStrip({
  id,
  title,
  meta,
  panelId,
  toggleTestId,
  expanded,
  defaultExpanded = false,
  onToggle,
  expandAriaLabel,
  collapseAriaLabel,
  children,
  className,
}: EditorialCollapsibleStripProps) {
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isControlled = expanded !== undefined;
  const isExpanded = isControlled ? expanded : internalExpanded;

  const handleToggle = () => {
    const next = !isExpanded;
    if (!isControlled) {
      setInternalExpanded(next);
    }
    onToggle?.(next);
  };

  const containerClass = `editorial-collapsible-strip${className ? ` ${className}` : ''}`;

  return (
    <div id={id} data-expanded={String(isExpanded)} className={containerClass}>
      <button
        type="button"
        data-testid={toggleTestId}
        aria-expanded={isExpanded}
        aria-controls={panelId}
        aria-label={isExpanded ? collapseAriaLabel : expandAriaLabel}
        onClick={handleToggle}
        className="editorial-play-coach-toggle"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="editorial-play-coach-title">{title}</span>
          {meta && <span className="editorial-play-coach-persona truncate">{meta}</span>}
        </span>
        <span aria-hidden="true" className="editorial-play-coach-symbol">
          {isExpanded ? '−' : '+'}
        </span>
      </button>
      {isExpanded && (
        <div id={panelId} className="editorial-collapsible-strip__body">
          {children}
        </div>
      )}
    </div>
  );
}

export interface EditorialArenaActionBarProps {
  id?: string;
  columns?: number;
  className?: string;
  children: ReactNode;
}

export function EditorialArenaActionBar({
  id,
  columns = 4,
  className,
  children,
}: EditorialArenaActionBarProps) {
  const style = { '--ed-action-cols': String(columns) } as CSSProperties;
  const barClass = `editorial-play-action-bar${className ? ` ${className}` : ''}`;

  return (
    <div id={id} style={style} className={barClass}>
      {children}
    </div>
  );
}
