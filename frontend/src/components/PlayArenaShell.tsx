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
import { CoachCorner } from './CoachCorner';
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
    materialRatioPct,
    activeRapidClock,
    showInlineAdPill,
    move12TriggerMove,
    move12ModalOpen,
    move12Capture,
    completedFullMoves,
    coachProps,
    actions,
  } = ctrl;

  const renderStatusIndicator = (variant: 'topbar' | 'strip') => {
    if (activeRapidClock) {
      const containerCls =
        variant === 'strip'
          ? 'arena-panel-badge flex min-w-0 shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums'
          : 'flex min-w-0 items-center gap-1 rounded-full border border-white/15 bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-100';
      const whiteCls =
        activeRapidClock.flaggedSide === 'w'
          ? variant === 'strip'
            ? 'arena-btn--danger rounded-full px-1.5'
            : 'bg-rose-600 text-white rounded-full px-1.5 py-0.2'
          : isClockTrouble(activeRapidClock.whiteRemainingMs)
            ? variant === 'strip'
              ? 'arena-btn--active-warning rounded-full px-1.5'
              : 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/70 rounded-full px-1.5 py-0.2'
            : activeRapidClock.activeTurn === 'w' && activeRapidClock.running
              ? variant === 'strip'
                ? 'arena-btn--active-success rounded-full px-1.5'
                : 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/70 rounded-full px-1.5 py-0.2'
              : variant === 'strip'
                ? 'arena-text rounded-full px-1'
                : 'text-slate-100 rounded-full px-1.5 py-0.2';
      const blackCls =
        activeRapidClock.flaggedSide === 'b'
          ? variant === 'strip'
            ? 'arena-btn--danger rounded-full px-1.5'
            : 'bg-rose-600 text-white rounded-full px-1.5 py-0.2'
          : activeRapidClock.activeTurn === 'b' && activeRapidClock.running
            ? variant === 'strip'
              ? 'arena-card--info rounded-full border px-1.5'
              : 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/70 rounded-full px-1.5 py-0.2'
            : variant === 'strip'
              ? 'arena-text-soft rounded-full px-1'
              : 'text-slate-300 rounded-full px-1.5 py-0.2';
      const sepCls = variant === 'strip' ? 'arena-text-muted' : 'text-white/35';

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
          className={containerCls}
        >
          <span data-clock-side="w" className={whiteCls}>
            <span aria-hidden="true">♔</span> {formatClockMs(activeRapidClock.whiteRemainingMs)}
          </span>
          <span aria-hidden="true" className={sepCls}>
            |
          </span>
          <span data-clock-side="b" className={blackCls}>
            <span aria-hidden="true">♚</span> {formatClockMs(activeRapidClock.blackRemainingMs)}
          </span>
        </div>
      );
    }

    const materialContainerCls =
      variant === 'strip'
        ? 'arena-panel-badge flex min-w-0 shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold'
        : 'flex min-w-0 items-center gap-1 sm:gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-1.5 sm:px-2 py-0.5 text-[10px] font-bold text-slate-100';
    const trackCls =
      variant === 'strip'
        ? 'arena-progress-track inline-block h-1.5 w-5 shrink-0 overflow-hidden rounded-full'
        : 'inline-block h-1.5 w-5 sm:w-6 shrink-0 overflow-hidden rounded-full bg-black/50';
    const fillCls =
      variant === 'strip'
        ? 'arena-progress-fill--success block h-full transition-[width] duration-200'
        : 'block h-full bg-emerald-400 transition-[width] duration-200';
    const stripCls =
      variant === 'strip'
        ? 'arena-text-soft max-w-[44px] truncate text-[10px] tracking-tighter'
        : 'max-w-[28px] sm:max-w-[54px] truncate text-[10px] tracking-tighter text-slate-300';

    return (
      <div
        id={ANCHORS.playArenaMaterialBar}
        aria-label={materialText}
        className={materialContainerCls}
      >
        <span aria-hidden="true" className={trackCls}>
          <span className={fillCls} style={{ width: `${materialRatioPct}%` }} />
        </span>
        <span className="truncate">{materialText}</span>
        {captured.capturedByWhite.length > 0 && (
          <span
            id={ANCHORS.playArenaCapturedStrip}
            aria-label={t.capturedPiecesAria}
            className={stripCls}
          >
            {captured.capturedByWhite.map((piece) => CAPTURE_GLYPHS_BLACK[piece]).join('')}
          </span>
        )}
      </div>
    );
  };

  return (
    <main
      id={ANCHORS.playArena}
      aria-label={t.playArenaAria}
      className="arena-shell"
    >
      <AppTopBar
        id={ANCHORS.playArenaHud}
        t={t}
        lang={lang}
        route={route}
        user={user}
        gamificationSummary={gamificationSummary}
        onNavigate={onNavigate}
        onToggleLang={onToggleLang}
        onOpenSettings={onOpenSettings}
        onSignOut={onSignOut}
        leftSlot={
          <>
            <label htmlFor={ANCHORS.playArenaScenarioSelect} className="sr-only">
              {t.scenarioAria}
            </label>
            <select
              id={ANCHORS.playArenaScenarioSelect}
              aria-label={t.scenarioAria}
              value={currentScenarioValue}
              onChange={(event) => actions.handleScenarioChange(event.target.value)}
              className="arena-topbar-pill min-h-[26px] md:min-h-[30px] max-w-[116px] sm:max-w-[180px] md:max-w-[230px] min-w-0 truncate rounded-full px-2 text-[10px] sm:text-[11px] font-semibold"
            >
              <option value="sparring">{t.sparringOption}</option>
              {RAPID_TIME_CONTROLS.map((tc) => (
                <option key={tc} value={`rapid:${tc}`}>
                  {t.rapidOption(tc)}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={actions.handleCycleLevel}
              aria-label={
                route.mode === 'rapid_training'
                  ? t.rapid.cycleRapidLevelAria(displayLevel, BOT_LEVEL_ELO_LABELS[displayLevel])
                  : t.cycleDifficultyAria
              }
              className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 rounded-full px-1.5 sm:px-2 text-[10px] font-bold"
            >
              Lv{displayLevel}
            </button>

            {!isPortrait && renderStatusIndicator('topbar')}
          </>
        }
      />

      <div className="arena-stage">
        <div
          className={`arena-stage__grid${isPortrait ? ' arena-stage__grid--with-strip' : ''}`}
        >
          <section className="arena-board-zone">
            {isPortrait && (
              <div id={ANCHORS.playArenaBoardBar} className="arena-board-strip">
                {renderStatusIndicator('strip')}
                {showInlineAdPill && inspectedControl && (
                  <BoardAdPill
                    t={t}
                    control={inspectedControl}
                    onClearSelection={actions.handleClearSelection}
                    className="min-w-0 max-w-[58%] shrink"
                  />
                )}
              </div>
            )}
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
              suppressEscape={move12ModalOpen}
              hideAdPill={isPortrait}
            />
          </section>

          <CoachCorner {...coachProps} />
        </div>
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
