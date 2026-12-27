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
import { EditorialArenaActionBar } from './EditorialArenaShell';
import { EditorialPageShell } from './EditorialPageShell';
import {
  EditorialKpiStrip,
  EditorialSegmentedToggle,
  EditorialTag,
} from './EditorialPrimitives';
import { RadarChart5D } from './RadarChart5D';
import { SelfReviewPanel } from './SelfReviewPanel';
import type { SettingsTab } from './SettingsModal';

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
        { key: 'material', label: t.dimShortLabels.material, value: summary.scores5d.material },
        { key: 'tactics', label: t.dimShortLabels.tactics, value: summary.scores5d.tactics },
        {
          key: 'calculation',
          label: t.dimShortLabels.calculation,
          value: summary.scores5d.calculation,
        },
        {
          key: 'kingSafety',
          label: t.dimShortLabels.kingSafety,
          value: summary.scores5d.kingSafety,
        },
        { key: 'tempo', label: t.dimShortLabels.tempo, value: summary.scores5d.tempo },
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

  const outcomeKicker =
    summary?.result === 'win'
      ? t.editorial.scorecardOutcomeWin
      : summary?.result === 'loss'
        ? t.editorial.scorecardOutcomeLoss
        : summary?.result === 'draw'
          ? t.editorial.scorecardOutcomeDraw
          : t.editorial.scorecardOutcomeComplete;

  const headerSubtitle = [
    scenarioBadge,
    summary?.movesCount ? t.editorial.scorecardMovesMeta(summary.movesCount) : null,
  ]
    .filter(Boolean)
    .join(' · ');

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
    <EditorialPageShell
      id={ANCHORS.scorecardView}
      ariaLabel={t.scorecardAria}
      bodyClassName="editorial-scorecard-scroll"
      topBar={
        <AppTopBar
          variant="editorial-game"
          t={t}
          lang={lang}
          onToggleLang={onToggleLang}
          onOpenSettings={onOpenSettings}
          onBack={() => (onBack ? onBack(summary) : onPlayAgain())}
          backAriaLabel={t.backBtn}
          showMenuButton={true}
          leftSlot={
            <div className="flex min-w-0 flex-col justify-center">
              <h1 className="editorial-header-title m-0">{t.scorecardTitle}</h1>
              {headerSubtitle && (
                <span className="editorial-header-subtitle">{headerSubtitle}</span>
              )}
            </div>
          }
          rightSlot={
            <EditorialSegmentedToggle
              className="editorial-topbar-segmented"
              roleMode="tablist"
              ariaLabel={t.selfReview.tablistAria}
              value={activeTab}
              onChange={handleSelectTab}
              options={[
                {
                  value: 'radar',
                  label: t.editorial.scorecardTabRadar,
                  ariaLabel: t.selfReview.tabRadar,
                  controlsId: ANCHORS.scorecardViewRadar,
                },
                {
                  value: 'review',
                  label: selfReviewQualified
                    ? `${t.editorial.scorecardTabReview} ✓`
                    : t.editorial.scorecardTabReview,
                  ariaLabel: t.selfReview.tabReview,
                  controlsId: ANCHORS.scorecardViewSelfReview,
                },
              ]}
            />
          }
        />
      }
      bottomBar={
        <EditorialArenaActionBar columns={2} className="editorial-scorecard-bottom-bar">
          <button
            type="button"
            onClick={() => handleSelectTab(activeTab === 'radar' ? 'review' : 'radar')}
            className="editorial-play-action-btn"
          >
            {activeTab === 'radar'
              ? t.editorial.scorecardSelfReviewBottomBtn
              : t.editorial.scorecardRadarBottomBtn}
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="editorial-play-action-btn arena-btn--primary"
          >
            {t.editorial.scorecardPlayAgainCta}
          </button>
        </EditorialArenaActionBar>
      }
    >
      <div data-testid="scorecard-main-panel" className="flex min-w-0 flex-col gap-3">
        {!summary ? (
          <div className="editorial-scorecard-card items-center justify-center py-8 text-center text-xs font-semibold text-[var(--muted)]">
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
            className="flex min-w-0 flex-col gap-3"
          >
            <div className="editorial-scorecard-hero">
              <div className="editorial-scorecard-hero__top">
                <span className="editorial-scorecard-hero__kicker">{outcomeKicker}</span>
                {overallScore !== null && (
                  <span className="editorial-hub-active-pill">{t.scorecardOverallLbl}</span>
                )}
              </div>

              {overallScore !== null && (
                <div
                  data-testid="scorecard-overall-badge"
                  className="editorial-hub-hero__score-row"
                >
                  <span className="editorial-display editorial-tabular editorial-hub-score-num">
                    {overallScore}
                  </span>
                  <span className="editorial-tabular editorial-hub-score-denom">/100</span>
                </div>
              )}

              <div
                data-testid="scorecard-best-move"
                className="editorial-scorecard-highlight-pill"
              >
                <span className="uppercase">{t.bestMoveLbl}:</span> {summary.highlightMove}
              </div>
            </div>

            <div className="editorial-scorecard-radar-card">
              <div className="editorial-scorecard-radar-wrap">
                <RadarChart5D scores={summary.scores5d} t={t} variant="editorial" />
              </div>
              <div data-testid="scorecard-dim-bars">
                <EditorialKpiStrip
                  compact
                  columns={5}
                  className="editorial-scorecard-kpi"
                  items={dims.map((dim) => ({
                    key: dim.key,
                    label: dim.label,
                    value: (
                      <>
                        {dim.value}
                        <span className="sr-only">/100</span>
                      </>
                    ),
                  }))}
                />
              </div>
            </div>

            <div
              data-testid="scorecard-turning-point"
              className="editorial-scorecard-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="editorial-lesson-card__kicker">{t.turningPtLbl}</span>
                {highlights && highlights.strongestDimension !== highlights.focusDimension && (
                  <div className="flex flex-wrap items-center gap-1">
                    <EditorialTag tone="success">
                      {t.scorecardStrongestLbl}: {t.dimShortLabels[highlights.strongestDimension]}
                    </EditorialTag>
                    <EditorialTag tone="warning">
                      {t.scorecardFocusLbl}: {t.dimShortLabels[highlights.focusDimension]}
                    </EditorialTag>
                  </div>
                )}
              </div>
              <div className="text-[12px] font-semibold text-[var(--ink)] break-words">
                {summary.turningPoint}
              </div>
            </div>

            {debriefNotes.length > 0 && (
              <div
                data-testid="scorecard-debrief-recap"
                className="editorial-scorecard-card"
              >
                <strong className="editorial-lesson-card__kicker">
                  {t.scorecardDebriefTitle}
                </strong>
                <ul className="m-0 space-y-1 pl-4 text-[11.5px] text-[var(--muted)]">
                  {debriefNotes.map((item) => (
                    <li key={item.id}>
                      <span className="font-bold text-[var(--ink)]">{item.moveSan}</span>:{' '}
                      {item.summary}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </div>

      <section
        id={ANCHORS.scorecardViewPulse}
        aria-label={t.pulseTitle}
        className="editorial-scorecard-pulse"
      >
        <div>
          <h2 className="editorial-scorecard-pulse-kicker">{t.pulseTitle}</h2>
          <p className="m-0 mt-0.5 text-[11px] text-[var(--muted)]">{t.pulseSub}</p>
        </div>

        <form
          onSubmit={(event) => {
            void handleSubmitPulse(event);
          }}
          className="flex flex-col gap-2"
        >
          <div
            role="group"
            aria-label={t.pulseTitle}
            className="editorial-scorecard-pulse-grid"
          >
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
                className={`editorial-scorecard-pulse-btn${
                  pulseRating === key ? ' editorial-scorecard-pulse-btn--active' : ''
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={ANCHORS.scorecardViewPulseNote}
              className="text-[10.5px] font-semibold text-[var(--muted)]"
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
              className="arena-input min-h-[34px] w-full px-2.5 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={!summary || isSubmittingPulse}
            aria-busy={isSubmittingPulse}
            className="arena-btn editorial-scorecard-pulse-submit disabled:opacity-60"
          >
            {isSubmittingPulse ? t.submittingPulseBtn : t.submitPulseBtn}
          </button>
        </form>
      </section>
    </EditorialPageShell>
  );
}
