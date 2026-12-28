import { useCallback, useRef, useState } from 'react';
import { CAPTURE_GLYPHS_BLACK } from '../domain/boardGeometry';
import { BOT_LEVEL_ELO_LABELS } from '../domain/calibrator';
import { isClockTrouble, formatClockMs } from '../domain/rapidClock';
import {
  usePlayArenaController,
  type PlayArenaShellProps,
} from '../hooks/usePlayArenaController';
import { ANCHORS } from '../shared/anchors';
import { RAPID_TIME_CONTROLS } from '../shared/routes';
import { AppTopBar } from './AppTopBar';
import { BoardAdPill, ChessBoard } from './ChessBoard';
import { CoachActionBar, CoachCorner } from './CoachCorner';
import { EditorialArenaShell } from './EditorialArenaShell';
import { EditorialModal } from './EditorialModal';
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
  const closeModePopover = useCallback(() => setModePopoverOpen(false), []);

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

  const boardNode = (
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
  );

  const statusBarNode = (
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
  );

  const modeHeading =
    route.mode === 'rapid_training'
      ? t.editorial.playModeRapidTitle(route.tc)
      : t.editorial.playModeSparringTitle;

  const modePopover = (
    <EditorialModal
      isOpen={modePopoverOpen}
      onClose={closeModePopover}
      dialogTestId="play-mode-popover"
      title={t.editorial.playModeSwitcherTitle}
      ariaLabel={t.editorial.playModeSwitcherAria}
      closeAriaLabel={t.editorial.playModeSwitcherAria}
      triggerRef={modeTriggerRef}
      size="sm"
    >
      <div className="flex flex-col gap-2">
        <label
          htmlFor={ANCHORS.playArenaScenarioSelect}
          className="editorial-modal__section-title"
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
          className="editorial-modal__input"
        >
          <option value="sparring">{t.sparringOption}</option>
          {RAPID_TIME_CONTROLS.map((tc) => (
            <option key={tc} value={`rapid:${tc}`}>
              {t.rapidOption(tc)}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="editorial-modal__section-title">{t.editorial.playLevelLabel}</span>
          <span className="truncate text-xs font-medium text-[var(--ink)] editorial-tabular">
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
          className="arena-btn editorial-play-mode-modal__level-btn shrink-0 editorial-tabular"
        >
          Lv{displayLevel}
        </button>
      </div>
    </EditorialModal>
  );

  return (
    <EditorialArenaShell
      id={ANCHORS.playArena}
      ariaLabel={t.playArenaAria}
      isPortrait={isPortrait}
      emitPlayLayoutAttr={true}
      className="editorial-play-shell"
      topBar={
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
      }
      portraitTopSlot={<CoachCorner {...coachProps} collapsible={true} hideFooter={true} />}
      board={boardNode}
      statusBar={statusBarNode}
      portraitActionBar={<CoachActionBar {...coachProps} />}
      desktopSidePanel={<CoachCorner {...coachProps} collapsible={false} hideFooter={false} />}
      overlays={
        <>
          {modePopover}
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
        </>
      }
    />
  );
}
