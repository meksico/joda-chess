import { useRef, type RefObject } from 'react';
import { BOT_LEVEL_ELO_LABELS } from '../domain/calibrator';
import { CAPTURE_GLYPHS_BLACK } from '../domain/boardGeometry';
import type { PieceType } from '../domain/chessTypes';
import {
  formatClockMs,
  isClockTrouble,
  type RapidClockState,
} from '../domain/rapidClock';
import { useDismissibleOverlay } from '../hooks/useDismissibleOverlay';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import {
  ETUDE_IDS,
  RAPID_TIME_CONTROLS,
  type AppRoute,
  type EtudeId,
} from '../shared/routes';
import type {
  BotLevel,
  GamificationSummaryResponse,
  Lang,
  Persona,
  UserSession,
  VisualAidsState,
} from '../shared/types';
import { APP_VERSION } from '../shared/version';
import { StreakHudPill } from './StreakHudPill';

interface ArenaHudBarProps {
  t: CopyDictionary;
  lang: Lang;
  persona: Persona;
  route: Extract<AppRoute, { name: 'play' }>;
  user: UserSession;
  displayLevel: BotLevel;
  currentScenarioValue: string;
  materialBalance: number;
  capturedByWhite: readonly Exclude<PieceType, 'k'>[];
  visualAids: VisualAidsState;
  solvedEtudes?: readonly EtudeId[];
  rapidClock?: RapidClockState | null;
  aidsOpen: boolean;
  accountOpen: boolean;
  accountTriggerRef: RefObject<HTMLButtonElement | null>;
  accountPopoverRef: RefObject<HTMLDivElement | null>;
  gamificationSummary?: GamificationSummaryResponse | null;
  lastSavedGameId?: string | null;
  hasGameProgress?: boolean;
  onToggleAids: () => void;
  onCloseAids: () => void;
  onToggleAccount: () => void;
  onCloseAccount: () => void;
  onScenarioChange: (value: string) => void;
  onToggleVisualAid: (key: keyof VisualAidsState) => void;
  onTogglePersona: () => void;
  onToggleLang: () => void;
  onCycleLevel: () => void;
  onNavigate: (next: AppRoute) => void;
  onFinishGame: () => void;
  onSignOut: () => void;
  onOpenSettings?: () => void;
  onOpenRoadmap?: () => void;
}

export function ArenaHudBar({
  t,
  lang,
  persona,
  route,
  user,
  displayLevel,
  currentScenarioValue,
  materialBalance,
  capturedByWhite,
  visualAids,
  solvedEtudes = [],
  rapidClock = null,
  aidsOpen,
  accountOpen,
  accountTriggerRef,
  accountPopoverRef,
  gamificationSummary = null,
  lastSavedGameId = null,
  hasGameProgress = false,
  onToggleAids,
  onCloseAids,
  onToggleAccount,
  onCloseAccount,
  onScenarioChange,
  onToggleVisualAid,
  onTogglePersona,
  onToggleLang,
  onCycleLevel,
  onNavigate,
  onFinishGame,
  onSignOut,
  onOpenSettings,
  onOpenRoadmap,
}: ArenaHudBarProps) {
  const aidsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const aidsPopoverRef = useRef<HTMLDivElement | null>(null);

  useDismissibleOverlay({
    isOpen: aidsOpen,
    onClose: onCloseAids,
    containerRef: aidsPopoverRef,
    triggerRef: aidsTriggerRef,
  });

  const materialText = t.formatMaterialBalance(materialBalance);
  const materialRatioPct = Math.max(
    8,
    Math.min(92, 50 + materialBalance * 5),
  );

  return (
    <>
      <header
        id={ANCHORS.playArenaHud}
        className="arena-topbar compact-arena-hud"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-1.5">
          <label htmlFor={ANCHORS.playArenaScenarioSelect} className="sr-only">
            {t.scenarioAria}
          </label>
          <select
            id={ANCHORS.playArenaScenarioSelect}
            aria-label={t.scenarioAria}
            value={currentScenarioValue}
            onChange={(event) => onScenarioChange(event.target.value)}
            className="arena-topbar-pill min-h-[26px] md:min-h-[30px] max-w-[104px] sm:max-w-[180px] md:max-w-[230px] min-w-0 truncate rounded-full px-2 text-[10px] sm:text-[11px] font-semibold"
          >
            <option value="sparring">{t.sparringOption}</option>
            {RAPID_TIME_CONTROLS.map((tc) => (
              <option key={tc} value={`rapid:${tc}`}>
                {t.rapidOption(tc)}
              </option>
            ))}
            {ETUDE_IDS.map((etudeId) => (
              <option key={etudeId} value={etudeId}>
                {t.etudes[etudeId].title}
                {solvedEtudes.includes(etudeId) ? ' ✓' : ''}
              </option>
            ))}
          </select>

          {rapidClock ? (
            <div
              id={ANCHORS.playArenaClock}
              role="timer"
              aria-label={t.rapid.clockAria(
                formatClockMs(rapidClock.whiteRemainingMs),
                formatClockMs(rapidClock.blackRemainingMs),
                rapidClock.timeControl,
              )}
              data-time-control={rapidClock.timeControl}
              data-active-turn={rapidClock.activeTurn}
              data-running={String(rapidClock.running)}
              data-flagged={rapidClock.flaggedSide ?? 'none'}
              data-clock-trouble={String(isClockTrouble(rapidClock.whiteRemainingMs))}
              className="flex min-w-0 items-center gap-1 rounded-full border border-white/15 bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-100"
            >
              <span
                data-clock-side="w"
                className={`rounded-full px-1.5 py-0.2 ${
                  rapidClock.flaggedSide === 'w'
                    ? 'bg-rose-600 text-white'
                    : isClockTrouble(rapidClock.whiteRemainingMs)
                      ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/70'
                      : rapidClock.activeTurn === 'w' && rapidClock.running
                        ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/70'
                        : 'text-slate-100'
                }`}
              >
                <span aria-hidden="true">♔</span> {formatClockMs(rapidClock.whiteRemainingMs)}
              </span>
              <span aria-hidden="true" className="text-white/35">
                |
              </span>
              <span
                data-clock-side="b"
                className={`rounded-full px-1.5 py-0.2 ${
                  rapidClock.flaggedSide === 'b'
                    ? 'bg-rose-600 text-white'
                    : rapidClock.activeTurn === 'b' && rapidClock.running
                      ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/70'
                      : 'text-slate-300'
                }`}
              >
                <span aria-hidden="true">♚</span> {formatClockMs(rapidClock.blackRemainingMs)}
              </span>
            </div>
          ) : (
            <div
              id={ANCHORS.playArenaMaterialBar}
              aria-label={materialText}
              className="flex min-w-0 items-center gap-1 sm:gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-1.5 sm:px-2 py-0.5 text-[10px] font-bold text-slate-100"
            >
              <span
                aria-hidden="true"
                className="inline-block h-1.5 w-5 sm:w-6 shrink-0 overflow-hidden rounded-full bg-black/50"
              >
                <span
                  className="block h-full bg-emerald-400 transition-[width] duration-200"
                  style={{ width: `${materialRatioPct}%` }}
                />
              </span>
              <span className="truncate">{materialText}</span>
              {capturedByWhite.length > 0 && (
                <span
                  id={ANCHORS.playArenaCapturedStrip}
                  aria-label={t.capturedPiecesAria}
                  className="max-w-[28px] sm:max-w-[54px] truncate text-[10px] tracking-tighter text-slate-300"
                >
                  {capturedByWhite.map((piece) => CAPTURE_GLYPHS_BLACK[piece]).join('')}
                </span>
              )}
            </div>
          )}

          {onOpenRoadmap && (
            <button
              type="button"
              onClick={onOpenRoadmap}
              aria-label={t.openRoadmapAria}
              className="inline-flex min-h-[26px] md:min-h-[30px] shrink-0 items-center gap-1 rounded-full border border-sky-400/40 bg-sky-500/15 px-1.5 sm:px-2 text-[10px] sm:text-[11px] font-bold text-sky-100 hover:bg-sky-500/25"
            >
              <span aria-hidden="true">🗺️</span>
              <span className="hidden lg:inline">{t.roadmapBtnShort}</span>
            </button>
          )}

          <button
            ref={aidsTriggerRef}
            type="button"
            onClick={onToggleAids}
            aria-expanded={aidsOpen}
            aria-controls={ANCHORS.visualAidsPopover}
            aria-label={t.visualAidsSettings}
            className="arena-topbar-pill inline-flex min-h-[26px] md:min-h-[30px] shrink-0 items-center gap-1 rounded-full px-1.5 sm:px-2 text-[10px] sm:text-[11px] font-bold"
          >
            <span aria-hidden="true">👁</span>
            <span className="hidden sm:inline">{t.aidsBtn}</span>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <StreakHudPill
            t={t}
            summary={gamificationSummary}
            onOpenBadges={() => onNavigate({ name: 'badges', family: 'ALL', rank: 'ALL' })}
            onOpenSettings={() => onOpenSettings?.()}
          />
          <button
            type="button"
            onClick={onTogglePersona}
            aria-pressed={persona === 'hustler'}
            aria-label={t.switchPersonaAria}
            className="arena-topbar-pill min-h-[26px] md:min-h-[30px] rounded-full px-1.5 text-[10px] font-bold"
          >
            🎓/🕶️
          </button>
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={t.switchLangAria}
            className="arena-topbar-pill min-h-[26px] md:min-h-[30px] rounded-full px-1.5 sm:px-2 text-[10px] font-bold"
          >
            {lang.toUpperCase()}
          </button>
          <button
            type="button"
            onClick={onCycleLevel}
            aria-label={
              route.mode === 'rapid_training'
                ? t.rapid.cycleRapidLevelAria(displayLevel, BOT_LEVEL_ELO_LABELS[displayLevel])
                : t.cycleDifficultyAria
            }
            className="arena-topbar-pill min-h-[26px] md:min-h-[30px] rounded-full px-1.5 sm:px-2 text-[10px] font-bold"
          >
            Lv{displayLevel}
          </button>
          <button
            ref={accountTriggerRef}
            type="button"
            onClick={onToggleAccount}
            aria-expanded={accountOpen}
            aria-controls={ANCHORS.accountMenuPopover}
            aria-label={t.accountMenuAria}
            className="arena-topbar-pill min-h-[26px] md:min-h-[30px] rounded-full px-2 text-[10px] font-bold"
          >
            ☰
          </button>
        </div>
      </header>

      {aidsOpen && (
        <div
          ref={aidsPopoverRef}
          id={ANCHORS.visualAidsPopover}
          role="dialog"
          aria-label={t.aidsTitle}
          className="fixed top-[38px] md:top-[48px] left-2 z-40 flex w-56 max-w-[calc(100vw-1rem)] flex-col gap-1.5 rounded-xl border border-sky-400/70 bg-slate-900 p-2.5 text-slate-100 shadow-2xl"
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-100">
            <span>{t.aidsTitle}</span>
            <button
              type="button"
              onClick={onCloseAids}
              aria-label={t.closeVisualAids}
              className="rounded-md border border-slate-600 bg-slate-800 px-2 py-0.5 text-[10px] font-bold hover:bg-slate-700"
            >
              ✕
            </button>
          </div>
          {(Object.keys(visualAids) as Array<keyof VisualAidsState>).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={visualAids[key]}
              onClick={() => onToggleVisualAid(key)}
              className="flex items-center justify-between rounded-lg bg-slate-800 px-2 py-1.5 text-left text-[11px] text-slate-100 hover:bg-slate-700"
            >
              <span>{t.aidLabels[key]}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  visualAids[key]
                    ? 'bg-emerald-500 text-emerald-950'
                    : 'bg-slate-600 text-slate-200'
                }`}
              >
                {visualAids[key] ? 'ON' : 'OFF'}
              </span>
            </button>
          ))}
        </div>
      )}

      {accountOpen && (
        <div
          ref={accountPopoverRef}
          id={ANCHORS.accountMenuPopover}
          role="dialog"
          aria-label={t.accountMenuAria}
          className="fixed top-[38px] md:top-[48px] right-2 z-40 flex w-56 max-w-[calc(100vw-1rem)] flex-col gap-1.5 rounded-xl border border-sky-400/70 bg-slate-900 p-2.5 text-slate-100 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-100">
            <span className="truncate">{user.email}</span>
            <button
              type="button"
              onClick={onCloseAccount}
              aria-label={t.closeAccountMenuAria}
              className="rounded-md border border-slate-600 bg-slate-800 px-2 py-0.5 text-[10px] font-bold hover:bg-slate-700"
            >
              ✕
            </button>
          </div>
          <div className="text-[10px] font-semibold text-slate-400">
            JodaChess v{APP_VERSION}
          </div>
          <button
            type="button"
            onClick={() => {
              onCloseAccount();
              onNavigate({ name: 'roadmap', phase: 'phase_1' });
            }}
            className="rounded-lg bg-sky-500/20 px-2.5 py-1.5 text-left text-[11px] font-bold text-sky-100 hover:bg-sky-500/30"
          >
            🗺️ {t.navRoadmap}
          </button>
          <button
            type="button"
            onClick={() => {
              onCloseAccount();
              onNavigate({ name: 'woodpecker' });
            }}
            className="rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-left text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/25"
          >
            {t.woodpecker.navWoodpecker}
          </button>
          <button
            type="button"
            onClick={() => {
              onCloseAccount();
              onNavigate({ name: 'badges', family: 'ALL', rank: 'ALL' });
            }}
            className="rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-left text-[11px] font-bold text-amber-100 hover:bg-amber-500/25"
          >
            {t.gamification.navBadges}
          </button>
          <button
            type="button"
            onClick={() => {
              onCloseAccount();
              onNavigate({ name: 'diary', mode: 'all' });
            }}
            className="rounded-lg bg-indigo-500/15 px-2.5 py-1.5 text-left text-[11px] font-bold text-indigo-100 hover:bg-indigo-500/25"
          >
            {t.diary.navDiary}
          </button>
          {onOpenSettings && (
            <button
              type="button"
              onClick={() => {
                onCloseAccount();
                onOpenSettings();
              }}
              className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-left text-[11px] font-semibold text-slate-100 hover:bg-slate-700"
            >
              {t.gamification.navSettings}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onCloseAccount();
              if (lastSavedGameId) {
                onNavigate({ name: 'scorecard', gameId: lastSavedGameId });
              } else if (hasGameProgress) {
                onFinishGame();
              } else {
                onNavigate({ name: 'scorecard', gameId: 'demo-game' });
              }
            }}
            className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-left text-[11px] font-semibold text-slate-100 hover:bg-slate-700"
          >
            {t.navScorecard}
          </button>
          {user.isAdmin && (
            <button
              type="button"
              onClick={() => {
                onCloseAccount();
                onNavigate({ name: 'admin', filter: 'all' });
              }}
              className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-left text-[11px] font-semibold text-slate-100 hover:bg-slate-700"
            >
              {t.navAdmin}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onCloseAccount();
              onSignOut();
            }}
            className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-left text-[11px] font-semibold text-rose-200 hover:bg-slate-700"
          >
            {t.navSignout}
          </button>
        </div>
      )}
    </>
  );
}
