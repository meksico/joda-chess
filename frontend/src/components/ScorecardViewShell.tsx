import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
  clearMove12Draft,
  loadMove12Draft,
  type Move12CheckInCapture,
} from '../domain/move12CheckIn';
import {
  computeOverallScore,
  findStrongestAndFocusDimensions,
  type ScorecardDimensionKey,
} from '../domain/scorecard5d';
import { isPersistedSelfReviewQualified } from '../domain/selfReview';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { ScorecardTab } from '../shared/routes';
import type {
  DebriefNote,
  GameSummary,
  Lang,
  NewlyUnlockedBadge,
  PulseRating,
  SelfReviewPayload,
  ToastTone,
} from '../shared/types';
import { AppTopBar } from './AppTopBar';
import type { SettingsTab } from './SettingsModal';
import { RadarChart5D } from './RadarChart5D';
import { SelfReviewPanel } from './SelfReviewPanel';

interface ScorecardViewShellProps {
  t: CopyDictionary;
  lang: Lang;
  gameId: string;
  tab?: ScorecardTab;
  api: ApiPort;
  debriefNotes?: readonly DebriefNote[];
  initialMove12Capture?: Move12CheckInCapture | null;
  onChangeTab?: (tab: ScorecardTab) => void;
  onToggleLang: () => void;
  onOpenSettings?: (tab?: SettingsTab) => void;
  onPlayAgain: () => void;
  onBack?: (summary: GameSummary | null) => void;
  onMissingGame: () => void;
  onPulseSaved: () => void;
  onPulseError?: () => void;
  onBadgesUnlocked?: (badges: readonly NewlyUnlockedBadge[]) => void;
  onRefreshGamification?: () => void;
  onNotify?: (message: string, tone?: ToastTone) => void;
}

export function ScorecardViewShell({
  t,
  lang,
  gameId,
  tab,
  api,
  debriefNotes = [],
  initialMove12Capture = null,
  onChangeTab,
  onToggleLang,
  onOpenSettings,
  onPlayAgain,
  onBack,
  onMissingGame,
  onPulseSaved,
  onPulseError,
  onBadgesUnlocked,
  onRefreshGamification,
  onNotify,
}: ScorecardViewShellProps) {
  const [summary, setSummary] = useState<GameSummary | null>(null);
  const [localTab, setLocalTab] = useState<ScorecardTab>(tab ?? 'radar');
  const [pulseRating, setPulseRating] = useState<PulseRating>('just_right');
  const [pulseNote, setPulseNote] = useState('');
  const [isSubmittingPulse, setIsSubmittingPulse] = useState(false);
  const [isSavingSelfReview, setIsSavingSelfReview] = useState(false);

  const activeTab: ScorecardTab = onChangeTab ? (tab ?? 'radar') : localTab;
  const effectiveMove12Capture = useMemo<Move12CheckInCapture | null>(
    () => initialMove12Capture ?? loadMove12Draft(gameId),
    [gameId, initialMove12Capture],
  );

  useEffect(() => {
    if (tab !== undefined) {
      setLocalTab(tab);
    }
  }, [tab]);

  useEffect(() => {
    let active = true;
    setSummary(null);
    void api.getGame(gameId).then((loaded) => {
      if (!active) {
        return;
      }
      if (!loaded) {
        onMissingGame();
        return;
      }
      setSummary(loaded);
    });
    return () => {
      active = false;
    };
  }, [api, gameId, onMissingGame]);

  const handleSelectTab = (nextTab: ScorecardTab) => {
    if (onChangeTab) {
      onChangeTab(nextTab);
    } else {
      setLocalTab(nextTab);
    }
  };

  const dims: Array<{ key: ScorecardDimensionKey; label: string; value: number }> = summary
    ? [
        { key: 'material', label: t.dimLabels.material, value: summary.scores5d.material },
        { key: 'tactics', label: t.dimLabels.tactics, value: summary.scores5d.tactics },
        {
          key: 'calculation',
          label: t.dimLabels.calculation,
          value: summary.scores5d.calculation,
        },
        { key: 'kingSafety', label: t.dimLabels.kingSafety, value: summary.scores5d.kingSafety },
        { key: 'tempo', label: t.dimLabels.tempo, value: summary.scores5d.tempo },
      ]
    : [];

  const overallScore = summary ? computeOverallScore(summary.scores5d) : null;
  const highlights = summary ? findStrongestAndFocusDimensions(summary.scores5d) : null;
  const selfReviewQualified = isPersistedSelfReviewQualified(summary?.selfReview);

  const scenarioBadge = summary
    ? summary.mode === 'etude' && summary.etudeId
      ? t.legacyEtudeTitles[summary.etudeId]
      : summary.mode === 'rapid_training'
        ? t.rapid.scorecardRapidBadge(summary.timeControl ?? '15+10', summary.level)
        : t.scorecardSparringBadge(summary.level)
    : null;

  const handleSaveSelfReview = async (payload: SelfReviewPayload): Promise<boolean> => {
    if (!summary || isSavingSelfReview) {
      return false;
    }
    setIsSavingSelfReview(true);
    try {
      const saved = await api.saveGame({
        gameId: summary.gameId,
        mode: summary.mode,
        moduleId: summary.moduleId ?? null,
        etudeId: summary.etudeId,
        level: summary.level,
        timeControl: summary.timeControl ?? null,
        result: summary.result ?? null,
        movesCount: summary.movesCount ?? 0,
        resignedAtMove: summary.resignedAtMove ?? null,
        minClockRemainingSec: summary.minClockRemainingSec ?? null,
        voidDisconnect: summary.voidDisconnect ?? false,
        pgn: summary.pgn ?? '',
        scores5d: summary.scores5d,
        selfReview: payload,
        highlightMove: summary.highlightMove,
        turningPoint: summary.turningPoint,
      });

      setSummary((prev) =>
        prev
          ? {
              ...prev,
              selfReview: payload,
              savedAt: saved.savedAt,
            }
          : prev,
      );
      clearMove12Draft(summary.gameId);

      if (saved.unlockedPhaseIds && saved.unlockedPhaseIds.includes('phase_5')) {
        if (saved.newlyUnlockedBadges && saved.newlyUnlockedBadges.length > 0) {
          onBadgesUnlocked?.(saved.newlyUnlockedBadges);
        } else {
          onRefreshGamification?.();
        }
        onNotify?.(t.toasts.phase5Unlocked, 'success');
      } else if (saved.newlyUnlockedBadges && saved.newlyUnlockedBadges.length > 0) {
        onBadgesUnlocked?.(saved.newlyUnlockedBadges);
      } else {
        onRefreshGamification?.();
        const serverQualified =
          saved.streakDelta?.selfReviewValid ?? isPersistedSelfReviewQualified(payload);
        if (serverQualified) {
          onNotify?.(t.toasts.selfReviewSavedQualified, 'success');
        } else if (!payload.completedBeforeEngine) {
          onNotify?.(t.toasts.selfReviewSavedAfterEngine, 'info');
        } else {
          onNotify?.(t.toasts.selfReviewSavedDraft, 'info');
        }
      }
      return true;
    } catch {
      onNotify?.(t.toasts.selfReviewSaveError, 'error');
      return false;
    } finally {
      setIsSavingSelfReview(false);
    }
  };

  const handleSubmitPulse = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!summary || isSubmittingPulse) {
      return;
    }
    setIsSubmittingPulse(true);
    try {
      await api.submitFeedbackPulse({
        gameId: summary.gameId,
        rating: pulseRating,
        note: pulseNote.trim(),
      });
      onPulseSaved();
    } catch {
      onPulseError?.();
    } finally {
      setIsSubmittingPulse(false);
    }
  };

  return (
    <main
      id={ANCHORS.scorecardView}
      aria-label={t.scorecardAria}
      className="arena-shell"
    >
      <AppTopBar
        t={t}
        lang={lang}
        onToggleLang={onToggleLang}
        onOpenSettings={onOpenSettings}
        leftSlot={
          <>
            <button
              type="button"
              onClick={() => (onBack ? onBack(summary) : onPlayAgain())}
              className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 whitespace-nowrap rounded-full px-2 text-[10px] font-bold"
            >
              {t.backBtn}
            </button>
            <span aria-hidden="true" className="shrink-0 text-sm">
              📊
            </span>
            <h1 className="m-0 truncate text-xs font-extrabold text-[var(--topbar-text)] sm:text-sm">
              {t.scorecardTitle}
            </h1>
            {scenarioBadge && (
              <span className="arena-topbar-pill hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-block">
                {scenarioBadge}
              </span>
            )}
            {overallScore !== null && (
              <span
                data-testid="scorecard-overall-badge"
                className="arena-topbar-pill--accent shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold"
              >
                {t.scorecardOverallLbl}: {overallScore}/100
              </span>
            )}
          </>
        }
      />

      <div className="arena-page-stage flex">
        <div className="arena-scorecard-grid">
          <div
            data-testid="scorecard-main-panel"
            className="arena-hub-panel flex min-h-0 min-w-0 flex-col gap-2 overflow-y-auto p-2.5 sm:p-3"
          >
            {/* View-scoped Scorecard Tablist (?tab=radar | ?tab=review) */}
            <div
              role="tablist"
              aria-label={t.selfReview.tablistAria}
              className="arena-divider flex flex-wrap items-center gap-1.5 border-b pb-1.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'radar'}
                aria-controls={ANCHORS.scorecardViewRadar}
                onClick={() => handleSelectTab('radar')}
                className={`min-h-8 rounded-lg px-2.5 text-[11px] font-bold ${
                  activeTab === 'radar' ? 'arena-btn--primary' : 'arena-tab'
                }`}
              >
                {t.selfReview.tabRadar}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'review'}
                aria-controls={ANCHORS.scorecardViewSelfReview}
                onClick={() => handleSelectTab('review')}
                className={`flex min-h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold ${
                  activeTab === 'review' ? 'arena-btn--primary' : 'arena-tab'
                }`}
              >
                <span>{t.selfReview.tabReview}</span>
                {selfReviewQualified && (
                  <span
                    aria-hidden="true"
                    className={
                      activeTab === 'review'
                        ? 'rounded border border-current/30 px-1 text-[9px] font-extrabold'
                        : 'arena-card--success rounded border px-1 text-[9px] font-extrabold'
                    }
                  >
                    ✓
                  </span>
                )}
              </button>
            </div>

            {!summary ? (
              <div className="arena-text-muted flex flex-1 items-center justify-center text-xs">
                {t.scorecardLoading}
              </div>
            ) : activeTab === 'review' ? (
              <SelfReviewPanel
                t={t}
                lang={lang}
                summary={summary}
                debriefNotes={debriefNotes}
                move12Capture={effectiveMove12Capture}
                isSaving={isSavingSelfReview}
                onSaveReview={handleSaveSelfReview}
                onOpenRadar={() => handleSelectTab('radar')}
                onNotify={onNotify}
              />
            ) : (
              <section
                id={ANCHORS.scorecardViewRadar}
                role="tabpanel"
                aria-label={t.scorecardTitle}
                className="flex min-w-0 flex-col gap-2"
              >
                <div className="scorecard-radar-layout grid grid-cols-[112px_1fr] items-center gap-2 sm:grid-cols-[132px_1fr] sm:gap-3">
                  <RadarChart5D scores={summary.scores5d} t={t} />

                  <div data-testid="scorecard-dim-bars" className="grid min-w-0 gap-1.5">
                    {dims.map((dim) => {
                      const isStrongest =
                        highlights !== null &&
                        highlights.strongestDimension === dim.key &&
                        highlights.strongestDimension !== highlights.focusDimension;
                      const isFocus =
                        highlights !== null &&
                        highlights.focusDimension === dim.key &&
                        highlights.strongestDimension !== highlights.focusDimension;
                      return (
                        <div key={dim.key} className="space-y-0.5 text-[11px]">
                          <div className="arena-text flex items-center justify-between gap-1 font-bold">
                            <span className="flex min-w-0 items-center gap-1 truncate">
                              <span className="truncate">{dim.label}</span>
                              {isStrongest && (
                                <span className="arena-card--success shrink-0 rounded border px-1 text-[9px] font-bold">
                                  {t.scorecardStrongestLbl}
                                </span>
                              )}
                              {isFocus && (
                                <span className="arena-card--warning shrink-0 rounded border px-1 text-[9px] font-bold">
                                  {t.scorecardFocusLbl}
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 tabular-nums">{dim.value}/100</span>
                          </div>
                          <div className="arena-progress-track h-1.5 w-full overflow-hidden rounded-full">
                            <div
                              className={`h-full rounded-full ${
                                isStrongest
                                  ? 'arena-progress-fill--success'
                                  : isFocus
                                    ? 'arena-progress-fill--warning'
                                    : 'arena-progress-fill'
                              }`}
                              style={{ width: `${dim.value}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="scorecard-highlights-grid grid grid-cols-2 gap-2 text-[11px]">
                  <div
                    data-testid="scorecard-best-move"
                    className="arena-card--success min-w-0 rounded-lg border p-2"
                  >
                    <strong className="arena-text-success block">{t.bestMoveLbl}</strong>
                    <div className="arena-text mt-0.5 break-words">{summary.highlightMove}</div>
                  </div>
                  <div
                    data-testid="scorecard-turning-point"
                    className="arena-card--warning min-w-0 rounded-lg border p-2"
                  >
                    <strong className="arena-text-warning block">{t.turningPtLbl}</strong>
                    <div className="arena-text mt-0.5 break-words">{summary.turningPoint}</div>
                  </div>
                </div>

                {debriefNotes.length > 0 && (
                  <div
                    data-testid="scorecard-debrief-recap"
                    className="arena-surface-subtle rounded-lg border p-2 text-[11px]"
                  >
                    <strong className="arena-panel-accent block">{t.scorecardDebriefTitle}</strong>
                    <ul className="arena-text-soft mt-1 space-y-0.5 pl-4">
                      {debriefNotes.map((item) => (
                        <li key={item.id}>
                          <span className="arena-text font-bold">{item.moveSan}</span>:{' '}
                          {item.summary}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="arena-surface-subtle flex flex-wrap items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px]">
                  <span className="arena-text-soft min-w-0 flex-1">
                    {summary.selfReview
                      ? t.selfReview.savedSummaryMeta(
                          summary.selfReview.wordCount,
                          summary.selfReview.variationCount,
                        )
                      : t.selfReview.subtitle}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('review')}
                    className="arena-btn--accent min-h-8 shrink-0 rounded-lg px-2.5 text-[11px] font-bold"
                  >
                    {summary.selfReview
                      ? t.selfReview.viewSavedReviewCtaBtn
                      : t.selfReview.openReviewCtaBtn}
                  </button>
                </div>
              </section>
            )}
          </div>

          <section
            id={ANCHORS.scorecardViewPulse}
            aria-label={t.pulseTitle}
            className="arena-hub-panel flex min-h-0 min-w-0 flex-col gap-2 overflow-y-auto p-2.5 sm:p-3"
          >
            <h2 className="arena-text m-0 text-xs font-bold sm:text-sm">{t.pulseTitle}</h2>
            <p className="arena-text-soft m-0 text-[11px]">{t.pulseSub}</p>

            <form
              onSubmit={(event) => {
                void handleSubmitPulse(event);
              }}
              className="flex flex-1 flex-col gap-2"
            >
              <div role="group" aria-label={t.pulseTitle} className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['too_easy', t.pulseEasy],
                    ['just_right', t.pulseRight],
                    ['brain_fried', t.pulseHard],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={pulseRating === key}
                    onClick={() => setPulseRating(key)}
                    className={`min-h-10 rounded-xl px-1.5 py-1.5 text-[10px] font-bold leading-tight sm:text-[11px] ${
                      pulseRating === key ? 'arena-btn--primary' : 'arena-btn'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor={ANCHORS.scorecardViewPulseNote}
                  className="arena-text-soft text-[11px] font-semibold"
                >
                  {t.pulseNoteLabel}
                </label>
                <input
                  id={ANCHORS.scorecardViewPulseNote}
                  type="text"
                  maxLength={200}
                  value={pulseNote}
                  onChange={(event) => setPulseNote(event.target.value)}
                  placeholder={t.pulseNotePlaceholder}
                  className="arena-input min-h-9 w-full rounded-lg px-2.5 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={!summary || isSubmittingPulse}
                aria-busy={isSubmittingPulse}
                className="arena-btn--primary mt-auto min-h-10 rounded-xl px-3 text-xs font-bold disabled:opacity-60"
              >
                {isSubmittingPulse ? t.submittingPulseBtn : t.submitPulseBtn}
              </button>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
