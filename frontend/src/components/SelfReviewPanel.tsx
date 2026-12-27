import { type FormEvent, useEffect, useState } from 'react';
import {
  formatMove12PlanForNotes,
  normalizeMove12ImbalanceKey,
  normalizeMove12ImbalanceList,
  type Move12CheckInCapture,
} from '../domain/move12CheckIn';
import {
  buildSelfReviewPayload,
  evaluateLocalSelfReview,
  isPersistedSelfReviewQualified,
  parseVariationLines,
  PRESET_TURNING_POINT_KEYS,
  SELF_REVIEW_MIN_VARIATIONS,
  SELF_REVIEW_MIN_WORDS,
  SILMAN_IMBALANCE_KEYS,
  type SilmanImbalanceKey,
} from '../domain/selfReview';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type {
  DebriefNote,
  GameSummary,
  Lang,
  SelfReviewPayload,
  ToastTone,
} from '../shared/types';
import { EditorialTag } from './EditorialPrimitives';

interface SelfReviewPanelProps {
  t: CopyDictionary;
  lang?: Lang;
  summary: GameSummary;
  debriefNotes: readonly DebriefNote[];
  move12Capture?: Move12CheckInCapture | null;
  isSaving: boolean;
  onSaveReview: (payload: SelfReviewPayload) => Promise<boolean>;
  onOpenRadar: () => void;
  onNotify?: (message: string, tone?: ToastTone) => void;
}

export function SelfReviewPanel({
  t,
  lang = 'en',
  summary,
  debriefNotes,
  move12Capture = null,
  isSaving,
  onSaveReview,
  onOpenRadar,
  onNotify,
}: SelfReviewPanelProps) {
  const persistedReview = summary.selfReview ?? null;

  const [notes, setNotes] = useState<string>(() => {
    if (persistedReview) {
      return persistedReview.unassistedNotes;
    }
    return move12Capture ? formatMove12PlanForNotes(move12Capture, lang) : '';
  });
  const [variationsText, setVariationsText] = useState<string>('');
  const [turningPoints, setTurningPoints] = useState<string[]>(
    persistedReview?.turningPoints ?? [],
  );
  const [turningPointInput, setTurningPointInput] = useState<string>('');
  const [move12Imbalances, setMove12Imbalances] = useState<string[]>(() => {
    if (persistedReview) {
      return normalizeMove12ImbalanceList(persistedReview.move12Imbalances);
    }
    return move12Capture ? normalizeMove12ImbalanceList(move12Capture.imbalances) : [];
  });
  const [engineRevealed, setEngineRevealed] = useState<boolean>(persistedReview !== null);
  const [revealedBeforeSave, setRevealedBeforeSave] = useState<boolean>(
    persistedReview !== null && !persistedReview.completedBeforeEngine,
  );
  const [isEditing, setIsEditing] = useState<boolean>(persistedReview === null);

  useEffect(() => {
    const nextReview = summary.selfReview ?? null;
    if (nextReview) {
      setNotes(nextReview.unassistedNotes);
      setVariationsText('');
      setTurningPoints(nextReview.turningPoints);
      setTurningPointInput('');
      setMove12Imbalances(normalizeMove12ImbalanceList(nextReview.move12Imbalances));
      setEngineRevealed(true);
      setRevealedBeforeSave(!nextReview.completedBeforeEngine);
      setIsEditing(false);
      return;
    }
    setNotes(move12Capture ? formatMove12PlanForNotes(move12Capture, lang) : '');
    setVariationsText('');
    setTurningPoints([]);
    setTurningPointInput('');
    setMove12Imbalances(
      move12Capture ? normalizeMove12ImbalanceList(move12Capture.imbalances) : [],
    );
    setEngineRevealed(false);
    setRevealedBeforeSave(false);
    setIsEditing(true);
  }, [lang, move12Capture, summary.gameId, summary.selfReview]);

  const variationLines = parseVariationLines(variationsText);
  const effectiveVariationCount =
    variationLines.length > 0
      ? variationLines.length
      : isEditing && persistedReview && variationsText.trim().length === 0
        ? persistedReview.variationCount
        : 0;

  const completedBeforeEngineFlag =
    persistedReview !== null
      ? persistedReview.completedBeforeEngine
      : !revealedBeforeSave;

  const liveEval = evaluateLocalSelfReview({
    notes,
    variationCount: effectiveVariationCount,
    completedBeforeEngine: completedBeforeEngineFlag,
  });

  const persistedQualified = isPersistedSelfReviewQualified(persistedReview);
  const hasAnyContent =
    notes.trim().length > 0 ||
    effectiveVariationCount > 0 ||
    turningPoints.length > 0 ||
    move12Imbalances.length > 0;

  const handleAddTurningPoint = (rawTag?: string) => {
    const tag = (rawTag ?? turningPointInput).trim();
    if (!tag) {
      return;
    }
    setTurningPoints((prev) => (prev.includes(tag) ? prev : [...prev, tag]));
    if (rawTag === undefined) {
      setTurningPointInput('');
    }
  };

  const handleToggleTurningPoint = (tag: string) => {
    setTurningPoints((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };

  const handleToggleImbalance = (key: SilmanImbalanceKey) => {
    setMove12Imbalances((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const handleRevealEngineBeforeSave = () => {
    setEngineRevealed(true);
    if (!persistedReview) {
      setRevealedBeforeSave(true);
      onNotify?.(t.toasts.engineDebriefUnlockedEarly, 'warning');
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving || !hasAnyContent) {
      return;
    }
    const payload = buildSelfReviewPayload({
      notes,
      variationLines,
      turningPoints,
      move12Imbalances,
      completedBeforeEngine: completedBeforeEngineFlag,
      preservedVariationCount:
        persistedReview && variationsText.trim().length === 0
          ? persistedReview.variationCount
          : 0,
    });
    const ok = await onSaveReview(payload);
    if (ok) {
      setEngineRevealed(true);
      setIsEditing(false);
    }
  };

  const lockBannerModifier = persistedReview
    ? persistedQualified
      ? 'editorial-selfreview-card--success'
      : 'editorial-selfreview-card--warning'
    : completedBeforeEngineFlag
      ? 'editorial-selfreview-card--accent'
      : 'editorial-selfreview-card--warning';

  return (
    <div
      id={ANCHORS.scorecardViewSelfReview}
      role="tabpanel"
      aria-label={t.selfReview.panelAria}
      data-engine-locked={String(!engineRevealed)}
      className="editorial-selfreview-panel flex min-w-0 flex-col gap-3"
    >
      <div
        data-testid="self-review-lock-banner"
        className={`editorial-selfreview-card ${lockBannerModifier}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="font-extrabold uppercase tracking-wider text-[var(--ink)]">
              {persistedReview
                ? persistedQualified
                  ? t.selfReview.savedVerifiedBadge
                  : persistedReview.completedBeforeEngine
                    ? t.selfReview.savedDraftBadge
                    : t.selfReview.savedAfterEngineBadge
                : completedBeforeEngineFlag
                  ? t.selfReview.lockActiveBadge
                  : t.selfReview.lockBypassedBadge}
            </div>
            <p className="m-0 mt-0.5 text-[10.5px] leading-snug text-[var(--muted)]">
              {persistedReview
                ? t.selfReview.savedSummaryMeta(
                    persistedReview.wordCount,
                    persistedReview.variationCount,
                  )
                : completedBeforeEngineFlag
                  ? t.selfReview.lockActiveHint
                  : t.selfReview.lockBypassedHint}
            </p>
          </div>

          {persistedReview && !isEditing && (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="arena-btn min-h-[30px] shrink-0 px-2.5 text-[10.5px] font-bold uppercase"
            >
              {t.selfReview.editBtn}
            </button>
          )}
        </div>
      </div>

      {move12Capture && (
        <div
          data-testid="self-review-move12-linked-banner"
          className="editorial-selfreview-card editorial-selfreview-card--warning"
        >
          <div className="flex flex-wrap items-center justify-between gap-1 font-bold text-[var(--ink)]">
            <span>{t.move12.loggedBannerTitle(move12Capture.capturedAtMove)}</span>
            <div className="flex flex-wrap items-center gap-1">
              {move12Capture.imbalances.map((key) => (
                <EditorialTag key={key} tone="info">
                  {t.selfReview.imbalanceLabels[key]}
                </EditorialTag>
              ))}
            </div>
          </div>
          {move12Capture.plan.trim().length > 0 && (
            <p className="m-0 break-words text-[10.5px] text-[var(--muted)]">
              <strong className="text-[var(--ink)]">{t.move12.loggedBannerPlanPrefix}</strong>{' '}
              {move12Capture.plan}
            </p>
          )}
        </div>
      )}

      {persistedReview && !isEditing ? (
        <div
          data-testid="self-review-saved-card"
          className="editorial-selfreview-card editorial-selfreview-card--bg"
        >
          <p className="m-0 whitespace-pre-wrap break-words text-[12px] text-[var(--ink)]">
            {persistedReview.unassistedNotes.trim()
              ? persistedReview.unassistedNotes
              : t.selfReview.savedNotesEmpty}
          </p>

          {persistedReview.turningPoints.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {persistedReview.turningPoints.map((tag) => (
                <EditorialTag key={tag} tone="warning">
                  {tag}
                </EditorialTag>
              ))}
            </div>
          )}

          {persistedReview.move12Imbalances.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {persistedReview.move12Imbalances.map((item) => {
                const normalized = normalizeMove12ImbalanceKey(item);
                const label = normalized
                  ? t.selfReview.imbalanceLabels[normalized]
                  : item;
                return (
                  <EditorialTag key={item} tone="info">
                    {label}
                  </EditorialTag>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
          className="flex min-w-0 flex-col gap-2.5"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <EditorialTag
              testId="self-review-word-counter"
              tone={liveEval.meetsWordThreshold ? 'success' : 'muted'}
              className="editorial-tabular"
            >
              {t.selfReview.wordCounter(liveEval.wordCount, SELF_REVIEW_MIN_WORDS)}
            </EditorialTag>
            <EditorialTag
              testId="self-review-variation-counter"
              tone={liveEval.meetsVariationThreshold ? 'success' : 'muted'}
              className="editorial-tabular"
            >
              {t.selfReview.variationCounter(
                liveEval.variationCount,
                SELF_REVIEW_MIN_VARIATIONS,
              )}
            </EditorialTag>
            <EditorialTag
              testId="self-review-strk08-status"
              tone={liveEval.qualified ? 'accent' : 'muted'}
            >
              {liveEval.qualified ? t.selfReview.strk08ReadyPill : t.selfReview.strk08NeededPill}
            </EditorialTag>
          </div>

          <div className="flex min-w-0 flex-col gap-1">
            <label
              htmlFor={ANCHORS.scorecardViewSelfReviewNotes}
              className="editorial-lesson-card__kicker"
            >
              {t.selfReview.notesLabel}
            </label>
            <textarea
              id={ANCHORS.scorecardViewSelfReviewNotes}
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder={t.selfReview.notesPlaceholder}
              className="arena-input w-full min-w-0 resize-y px-2.5 py-2 text-xs"
            />
          </div>

          <div className="flex min-w-0 flex-col gap-1">
            <label
              htmlFor={ANCHORS.scorecardViewSelfReviewVariations}
              className="editorial-lesson-card__kicker"
            >
              {t.selfReview.variationsLabel}
            </label>
            <textarea
              id={ANCHORS.scorecardViewSelfReviewVariations}
              rows={3}
              value={variationsText}
              onChange={(event) => setVariationsText(event.target.value)}
              placeholder={t.selfReview.variationsPlaceholder}
              className="arena-input w-full min-w-0 resize-y px-2.5 py-2 font-mono text-[11px]"
            />
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <label
              htmlFor={ANCHORS.scorecardViewSelfReviewTurningPoint}
              className="editorial-lesson-card__kicker"
            >
              {t.selfReview.turningPointsLabel}
            </label>
            <div className="flex min-w-0 items-center gap-1.5">
              <input
                id={ANCHORS.scorecardViewSelfReviewTurningPoint}
                type="text"
                maxLength={60}
                value={turningPointInput}
                onChange={(event) => setTurningPointInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleAddTurningPoint();
                  }
                }}
                placeholder={t.selfReview.turningPointsPlaceholder}
                className="arena-input min-h-[34px] min-w-0 flex-1 px-2 text-xs"
              />
              <button
                type="button"
                onClick={() => handleAddTurningPoint()}
                disabled={!turningPointInput.trim()}
                className="arena-btn min-h-[34px] shrink-0 px-3 text-[11px] font-bold uppercase disabled:opacity-50"
              >
                {t.selfReview.addTurningPointBtn}
              </button>
            </div>

            <div
              role="group"
              aria-label={t.selfReview.turningPointsPresetsAria}
              className="flex flex-wrap gap-1"
            >
              {PRESET_TURNING_POINT_KEYS.map((key) => {
                const label = t.selfReview.presetTurningPoints[key];
                const selected = turningPoints.includes(label);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleToggleTurningPoint(label)}
                    className={`editorial-filter-chip${
                      selected ? ' editorial-filter-chip--active' : ''
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {turningPoints.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {turningPoints.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    aria-label={t.selfReview.removeTurningPointAria(tag)}
                    onClick={() => handleToggleTurningPoint(tag)}
                    className="editorial-filter-chip editorial-filter-chip--active"
                  >
                    {tag} ×
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="editorial-lesson-card__kicker">
              {t.selfReview.imbalancesLabel}
            </span>
            <div
              role="group"
              aria-label={t.selfReview.imbalancesLabel}
              className="flex flex-wrap gap-1"
            >
              {SILMAN_IMBALANCE_KEYS.map((key) => {
                const selected = move12Imbalances.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleToggleImbalance(key)}
                    className={`editorial-filter-chip${
                      selected ? ' editorial-filter-chip--active' : ''
                    }`}
                  >
                    {t.selfReview.imbalanceLabels[key]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <button
              type="submit"
              disabled={!hasAnyContent || isSaving}
              aria-busy={isSaving}
              className="arena-btn--primary editorial-display min-h-[38px] flex-1 px-3 text-[13px] tracking-wider disabled:opacity-50"
            >
              {isSaving ? t.selfReview.savingBtn : t.selfReview.saveBtn}
            </button>
            {persistedReview && (
              <button
                type="button"
                onClick={() => {
                  setNotes(persistedReview.unassistedNotes);
                  setVariationsText('');
                  setTurningPoints(persistedReview.turningPoints);
                  setMove12Imbalances(persistedReview.move12Imbalances);
                  setIsEditing(false);
                }}
                className="arena-btn min-h-[38px] shrink-0 px-3 text-xs font-bold uppercase"
              >
                {t.selfReview.cancelEditBtn}
              </button>
            )}
          </div>
        </form>
      )}

      <div
        data-testid="self-review-engine-gate"
        data-engine-locked={String(!engineRevealed)}
        className={`editorial-selfreview-card ${
          engineRevealed
            ? 'editorial-selfreview-card--accent'
            : 'editorial-selfreview-card--bg'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="font-extrabold uppercase tracking-wider text-[var(--ink)]">
            {engineRevealed
              ? t.selfReview.engineUnlockedTitle
              : t.selfReview.engineLockedTitle}
          </strong>

          {!engineRevealed ? (
            <button
              type="button"
              onClick={handleRevealEngineBeforeSave}
              className="arena-btn--active-warning min-h-[28px] shrink-0 px-2.5 text-[10px] font-bold uppercase"
            >
              {t.selfReview.revealEngineBeforeSaveBtn}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenRadar}
              className="arena-btn min-h-[28px] shrink-0 px-2.5 text-[10px] font-bold uppercase"
            >
              {t.selfReview.openRadarBtn}
            </button>
          )}
        </div>

        {!engineRevealed ? (
          <p className="m-0 text-[10.5px] text-[var(--muted)]">{t.selfReview.engineLockedHint}</p>
        ) : (
          <div className="flex min-w-0 flex-col gap-2">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <div className="border border-[var(--panel-success-border)] bg-[var(--bg)] p-2">
                <strong className="editorial-lesson-card__kicker block text-[var(--panel-success-text)]">
                  {t.bestMoveLbl}
                </strong>
                <div className="mt-0.5 break-words text-[11.5px] font-semibold text-[var(--ink)]">
                  {summary.highlightMove}
                </div>
              </div>
              <div className="border border-[var(--panel-warning-border)] bg-[var(--bg)] p-2">
                <strong className="editorial-lesson-card__kicker block text-[var(--panel-warning-text)]">
                  {t.turningPtLbl}
                </strong>
                <div className="mt-0.5 break-words text-[11.5px] font-semibold text-[var(--ink)]">
                  {summary.turningPoint}
                </div>
              </div>
            </div>

            {debriefNotes.length > 0 ? (
              <ul className="m-0 space-y-0.5 pl-4 text-[11px] text-[var(--muted)]">
                {debriefNotes.map((item) => (
                  <li key={item.id}>
                    <span className="font-bold text-[var(--ink)]">{item.moveSan}</span>:{' '}
                    {item.summary}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-[10.5px] text-[var(--muted)]">{t.selfReview.noDebriefNotes}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
