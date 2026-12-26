import { useCallback, useRef, useState } from 'react';
import { CAPTURE_GLYPHS_BLACK } from '../domain/boardGeometry';
import { BOT_LEVEL_ELO_LABELS } from '../domain/calibrator';
import { isClockTrouble, formatClockMs } from '../domain/rapidClock';
import { useDismissibleOverlay } from '../hooks/useDismissibleOverlay';
import {
  usePlayArenaController,
  type PlayArenaShellProps,
} from '../hooks/usePlayArenaController';
import { ANCHORS } from '../shared/anchors';
import { RAPID_TIME_CONTROLS } from '../shared/routes';
import { AppTopBar } from './AppTopBar';
import { BoardAdPill, ChessBoard } from './ChessBoard';
import { CoachActionBar, CoachCorner } from './CoachCorner';
import { Move12CheckInModal } from './Move12CheckInModal';

export type { PlayArenaShellProps };

export function PlayArenaShell(props: PlayArenaShellProps) {
  const {
    t,
    lang,
    visualAids,
    route,
    user,
    onNavigate,
    onToggleLang,
    onSignOut,
    gamificationSummary = null,
    onOpenSettings,
  } = props;
  const ctrl = usePlayArenaController(props);
  const {
    gameState,
    activeFen,
    tacticalSummary,
    captured,
    inspectedControl,
    activeArrows,
    displayLevel,
    currentScenarioValue,
    isPortrait,
    materialText,
    activeRapidClock,
    showInlineAdPill,
    evalBadgeText,
    turnLabel,
    fullMoveNumber,
    move12TriggerMove,
    move12ModalOpen,
    move12Capture,
    completedFullMoves,
    coachProps,
    actions,
  } = ctrl;

  const [modePopoverOpen, setModePopoverOpen] = useState(false);
  const modeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const modePopoverRef = useRef<HTMLDivElement | null>(null);
  const closeModePopover = useCallback(() => setModePopoverOpen(false), []);

  useDismissibleOverlay({
    isOpen: modePopoverOpen,
    onClose: closeModePopover,
    containerRef: modePopoverRef,
    triggerRef: modeTriggerRef,
  });

  const renderTopbarBadge = () => {
    if (activeRapidClock) {
      const whiteCls =
        activeRapidClock.flaggedSide === 'w'
          ? 'editorial-play-clock__side editorial-play-clock__side--flagged'
          : isClockTrouble(activeRapidClock.whiteRemainingMs)
            ? 'editorial-play-clock__side editorial-play-clock__side--trouble'
            : activeRapidClock.activeTurn === 'w' && activeRapidClock.running
              ? 'editorial-play-clock__side editorial-play-clock__side--active'
              : 'editorial-play-clock__side';
      const blackCls =
        activeRapidClock.flaggedSide === 'b'
          ? 'editorial-play-clock__side editorial-play-clock__side--flagged'
          : activeRapidClock.activeTurn === 'b' && activeRapidClock.running
            ? 'editorial-play-clock__side editorial-play-clock__side--active'
            : 'editorial-play-clock__side editorial-play-clock__side--muted';

      return (
        <div
          id={ANCHORS.playArenaClock}
          role="timer"
          aria-label={t.rapid.clockAria(
            formatClockMs(activeRapidClock.whiteRemainingMs),
            formatClockMs(activeRapidClock.blackRemainingMs),
            activeRapidClock.timeControl,
          )}
          data-time-control={activeRapidClock.timeControl}
          data-active-turn={activeRapidClock.activeTurn}
          data-running={String(activeRapidClock.running)}
          data-flagged={activeRapidClock.flaggedSide ?? 'none'}
          data-clock-trouble={String(isClockTrouble(activeRapidClock.whiteRemainingMs))}
          className="editorial-topbar-badge editorial-play-clock editorial-tabular"
        >
          <span data-clock-side="w" className={whiteCls}>
            <span aria-hidden="true">♔</span> {formatClockMs(activeRapidClock.whiteRemainingMs)}
          </span>
          <span aria-hidden="true" className="editorial-play-clock__sep">
            |
          </span>
          <span data-clock-side="b" className={blackCls}>
            <span aria-hidden="true">♚</span> {formatClockMs(activeRapidClock.blackRemainingMs)}
          </span>
        </div>
      );
    }

    return (
      <span
        data-testid="play-eval-badge"
        aria-label={t.editorial.playEvalAria(evalBadgeText)}
        className="editorial-topbar-badge editorial-tabular"
      >
        {evalBadgeText}
      </span>
    );
  };

  const renderBoardSection = () => (
    <section className="editorial-play-board-zone">
      <div className="editorial-play-board-canvas">
        <ChessBoard
          t={t}
          tacticalSummary={tacticalSummary}
          selectedSquare={gameState.selectedSquare}
          legalTargets={gameState.legalTargets}
          lastMove={gameState.lastMove}
          pendingBlunder={gameState.pendingBlunder}
          arrows={activeArrows}
          visualAids={visualAids}
          onTapSquare={actions.handleTapSquare}
          onClearSelection={actions.handleClearSelection}
          suppressEscape={move12ModalOpen || modePopoverOpen}
          hideAdPill={true}
        />
      </div>

      <div id={ANCHORS.playArenaBoardBar} className="editorial-play-status-bar">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`editorial-turn-swatch${
              tacticalSummary.turn === 'b' ? ' editorial-turn-swatch--black' : ''
            }`}
          />
          <span
            className={
              showInlineAdPill
                ? 'hidden truncate font-semibold sm:inline'
                : 'truncate font-semibold'
            }
          >
            {turnLabel}
          </span>
        </div>

        {showInlineAdPill && inspectedControl && (
          <BoardAdPill
            t={t}
            control={inspectedControl}
            onClearSelection={actions.handleClearSelection}
            className="editorial-ad-pill min-w-0 shrink"
          />
        )}

        <div className="flex shrink-0 items-center gap-2.5">
          <span
            id={ANCHORS.playArenaMaterialBar}
            aria-label={materialText}
            className="editorial-play-stat editorial-tabular"
          >
            <span>{t.editorial.playMatLabel(tacticalSummary.materialBalance)}</span>
            {captured.capturedByWhite.length > 0 && (
              <span
                id={ANCHORS.playArenaCapturedStrip}
                aria-label={t.capturedPiecesAria}
                className="editorial-play-captured"
              >
                {captured.capturedByWhite.map((piece) => CAPTURE_GLYPHS_BLACK[piece]).join('')}
              </span>
            )}
          </span>
          <span
            data-testid="play-move-counter"
            className="editorial-play-move editorial-tabular"
          >
            {t.editorial.playMoveCounter(fullMoveNumber)}
          </span>
        </div>
      </div>
    </section>
  );

  const modeHeading =
    route.mode === 'rapid_training'
      ? t.editorial.playModeRapidTitle(route.tc)
      : t.editorial.playModeSparringTitle;

  return (
    <main
      id={ANCHORS.playArena}
      aria-label={t.playArenaAria}
      data-play-layout={isPortrait ? 'portrait' : 'desktop'}
      className="arena-shell editorial-shell editorial-play-shell"
    >
      <div
        className={
          isPortrait
            ? 'editorial-column editorial-play-column'
            : 'editorial-column editorial-column--wide editorial-play-column editorial-play-column--landscape'
        }
      >
        <AppTopBar
          id={ANCHORS.playArenaHud}
          variant="editorial-game"
          t={t}
          lang={lang}
          route={route}
          user={user}
          gamificationSummary={gamificationSummary}
          onNavigate={onNavigate}
          onToggleLang={onToggleLang}
          onOpenSettings={onOpenSettings}
          onSignOut={onSignOut}
          onBack={() => onNavigate({ name: 'hub' })}
          backAriaLabel={t.editorial.backToHubAria}
          showMenuButton={true}
          leftSlot={
            <button
              ref={modeTriggerRef}
              type="button"
              data-testid="play-mode-switcher-btn"
              aria-expanded={modePopoverOpen}
              aria-label={t.editorial.playModeSwitcherAria}
              onClick={() => setModePopoverOpen((prev) => !prev)}
              className="editorial-play-mode-btn"
            >
              <span className="flex max-w-full min-w-0 items-center gap-1">
                <h1 className="editorial-header-title m-0">{modeHeading}</h1>
                <span className="editorial-play-level-tag editorial-tabular">
                  Lv{displayLevel}
                </span>
                <span aria-hidden="true" className="shrink-0 text-[10px] leading-none">
                  ▾
                </span>
              </span>
              <span className="editorial-header-subtitle">{turnLabel}</span>
            </button>
          }
          rightSlot={renderTopbarBadge()}
        />

        {modePopoverOpen && (
          <div
            ref={modePopoverRef}
            role="dialog"
            data-testid="play-mode-popover"
            aria-label={t.editorial.playModeSwitcherAria}
            className="arena-popover-card editorial-popover editorial-play-mode-popover"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-1.5">
              <span className="editorial-display text-[13px]">
                {t.editorial.playModeSwitcherTitle}
              </span>
              <button
                type="button"
                onClick={closeModePopover}
                aria-label={t.editorial.playModeSwitcherAria}
                className="editorial-roadmap-info-btn"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor={ANCHORS.playArenaScenarioSelect}
                className="text-[10px] font-bold tracking-wider text-[var(--muted)] uppercase"
              >
                {t.scenarioAria}
              </label>
              <select
                id={ANCHORS.playArenaScenarioSelect}
                aria-label={t.scenarioAria}
                value={currentScenarioValue}
                onChange={(event) => {
                  closeModePopover();
                  actions.handleScenarioChange(event.target.value);
                }}
                className="arena-input min-h-[34px] w-full px-2 text-xs font-semibold"
              >
                <option value="sparring">{t.sparringOption}</option>
                {RAPID_TIME_CONTROLS.map((tc) => (
                  <option key={tc} value={`rapid:${tc}`}>
                    {t.rapidOption(tc)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex min-w-0 flex-col">
                <span className="text-[10px] font-bold tracking-wider text-[var(--muted)] uppercase">
                  {t.editorial.playLevelLabel}
                </span>
                <span className="truncate text-[11px] font-medium text-[var(--ink)] editorial-tabular">
                  {BOT_LEVEL_ELO_LABELS[displayLevel]}
                </span>
              </div>
              <button
                type="button"
                onClick={actions.handleCycleLevel}
                aria-label={
                  route.mode === 'rapid_training'
                    ? t.rapid.cycleRapidLevelAria(displayLevel, BOT_LEVEL_ELO_LABELS[displayLevel])
                    : t.cycleDifficultyAria
                }
                className="arena-btn min-h-[32px] shrink-0 px-3 text-xs font-bold editorial-tabular"
              >
                Lv{displayLevel}
              </button>
            </div>
          </div>
        )}

        {isPortrait ? (
          <div className="editorial-play-portrait-body">
            <CoachCorner {...coachProps} collapsible={true} hideFooter={true} />
            {renderBoardSection()}
            <CoachActionBar {...coachProps} />
          </div>
        ) : (
          <div className="editorial-play-desktop-grid">
            {renderBoardSection()}
            <CoachCorner {...coachProps} collapsible={false} hideFooter={false} />
          </div>
        )}
      </div>

      <Move12CheckInModal
        t={t}
        isOpen={move12ModalOpen}
        triggerMove={move12TriggerMove}
        currentMove={Math.max(move12TriggerMove, completedFullMoves)}
        currentFen={activeFen}
        initialCapture={move12Capture}
        onSubmit={actions.handleMove12Submit}
        onDismiss={actions.handleMove12Dismiss}
      />
    </main>
  );
}
