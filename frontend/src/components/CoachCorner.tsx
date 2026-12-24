import {
  MOVE12_TRIGGER_MOVES,
  type Move12CheckInCapture,
  type Move12TriggerMove,
} from '../domain/move12CheckIn';
import type { RapidClockState } from '../domain/rapidClock';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { AppRoute, EtudeId, RapidTimeControl } from '../shared/routes';
import type {
  BotLevel,
  CoachCommentCard,
  CoachDeliveryMode,
  FeedbackReaction,
  GamificationSummaryResponse,
  Persona,
} from '../shared/types';
import { APP_VERSION } from '../shared/version';
import type { GameFeedEntry, GameState } from '../state/gameStore';
import { FatigueBanner } from './FatigueBanner';

const REACTION_ORDER: readonly FeedbackReaction[] = [
  'helpful',
  'simpler',
  'arrows',
  'harder',
  'confusing',
];

export interface CoachTimelineEntry {
  seq: number;
  kind: 'store' | 'coach';
  storeEntry?: GameFeedEntry;
  coachCard?: CoachCommentCard;
}

export interface CoachCornerProps {
  t: CopyDictionary;
  persona: Persona;
  route: Extract<AppRoute, { name: 'play' }>;
  gameState: GameState;
  solvedEtudes: readonly EtudeId[];
  displayLevel: BotLevel;
  rapidClock?: RapidClockState | null;
  nextEtudeId: EtudeId | null;
  objectiveText: string;
  isBusy: boolean;
  isAnalyzingHint: boolean;
  isAskingWhy: boolean;
  isFinishingGame?: boolean;
  deliveryMode: CoachDeliveryMode;
  deferredDebriefCount: number;
  timeline: readonly CoachTimelineEntry[];
  aiCommentByFeedId: Readonly<Record<string, CoachCommentCard>>;
  blunderCard: CoachCommentCard | null;
  etudeCard: CoachCommentCard | null;
  welcomeCard: CoachCommentCard;
  onToggleDeliveryMode: () => void;
  onNavigate: (next: AppRoute) => void;
  onRetryEtude: () => void;
  onHint: () => void;
  onWhy: () => void;
  onRewind: () => void;
  onKeepBlunder: () => void;
  onNewGame: () => void;
  onFinishGame: () => void;
  onToggleRapidTc?: () => void;
  onToggleRapidPause?: () => void;
  onResignRapid?: () => void;
  move12Enabled?: boolean;
  move12TriggerMove?: Move12TriggerMove;
  move12Capture?: Move12CheckInCapture | null;
  move12Triggered?: boolean;
  onToggleMove12?: () => void;
  onChangeMove12TriggerMove?: (moveNum: Move12TriggerMove) => void;
  onOpenMove12Modal?: () => void;
  onReact: (card: CoachCommentCard, reaction: FeedbackReaction) => void;
  gamificationSummary?: GamificationSummaryResponse | null;
  onOpenSettings?: () => void;
}

interface ReactionChipsBarProps {
  t: CopyDictionary;
  card: CoachCommentCard;
  onReact: (card: CoachCommentCard, reaction: FeedbackReaction) => void;
}

function ReactionChipsBar({ t, card, onReact }: ReactionChipsBarProps) {
  return (
    <div
      role="group"
      aria-label={t.reactionBarAria}
      className="mt-1.5 flex flex-wrap gap-1"
    >
      {REACTION_ORDER.map((reaction) => {
        const active = Boolean(card.reactions[reaction]);
        return (
          <button
            key={reaction}
            type="button"
            aria-pressed={active}
            aria-label={t.reactionAriaLabels[reaction]}
            onClick={() => onReact(card, reaction)}
            className={`min-h-[22px] rounded-full px-1.5 py-0.5 text-[10px] leading-tight font-semibold ${
              active ? 'arena-chip--active' : 'arena-chip'
            }`}
          >
            {t.reactionLabels[reaction]}
          </button>
        );
      })}
    </div>
  );
}

function ModeBadge({ t, mode }: { t: CopyDictionary; mode: CoachCommentCard['mode'] }) {
  if (mode === 'skipped') {
    return null;
  }
  const label = mode === 'gemini' ? t.coachModeBadges.gemini : t.coachModeBadges.fallback;
  return (
    <span
      className={`rounded px-1 py-0.2 text-[9px] font-semibold ${
        mode === 'gemini'
          ? 'arena-card--info border'
          : 'arena-panel-badge'
      }`}
    >
      {label}
    </span>
  );
}

export function CoachCorner({
  t,
  persona,
  route,
  gameState,
  solvedEtudes,
  displayLevel,
  rapidClock = null,
  nextEtudeId,
  objectiveText,
  isBusy,
  isAnalyzingHint,
  isAskingWhy,
  isFinishingGame = false,
  deliveryMode,
  deferredDebriefCount,
  timeline,
  aiCommentByFeedId,
  blunderCard,
  etudeCard,
  welcomeCard,
  onToggleDeliveryMode,
  onNavigate,
  onRetryEtude,
  onHint,
  onWhy,
  onRewind,
  onKeepBlunder,
  onNewGame,
  onFinishGame,
  onToggleRapidTc,
  onToggleRapidPause,
  onResignRapid,
  move12Enabled = false,
  move12TriggerMove = 12,
  move12Capture = null,
  move12Triggered = false,
  onToggleMove12,
  onChangeMove12TriggerMove,
  onOpenMove12Modal,
  onReact,
  gamificationSummary = null,
  onOpenSettings,
}: CoachCornerProps) {
  return (
    <aside
      id={ANCHORS.coachCorner}
      aria-label={t.coachCornerAria}
      className="arena-panel-card"
    >
      <div
        id={ANCHORS.coachCornerHeader}
        className="arena-panel-header compact-coach-header flex h-[38px] shrink-0 items-center justify-between gap-2 px-3"
      >
        <div className="flex min-w-0 items-center gap-1.5 truncate text-[12px] font-extrabold">
          <span aria-hidden="true">{persona === 'academy' ? '🎓' : '🕶️'}</span>
          <span className="truncate">{t.coachNames[persona]}</span>
        </div>
        <span className="arena-panel-badge shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold">
          {route.mode === 'etude'
            ? `${solvedEtudes.length}/5 ✓`
            : route.mode === 'rapid_training'
              ? `${route.tc} · Lv${displayLevel}`
              : `v${APP_VERSION}`}
        </span>
      </div>

      <div
        id={ANCHORS.coachCornerEtudeBar}
        className="arena-panel-subbar flex shrink-0 items-center justify-between gap-1.5 px-2.5 py-1.5 text-[11px]"
      >
        <span className="min-w-0 flex-1 truncate font-medium">{objectiveText}</span>
        {route.mode === 'etude' ? (
          <div className="flex shrink-0 items-center gap-1">
            <span
              aria-label={t.etudeProgressAria(solvedEtudes.length, 5)}
              className="arena-card--success rounded border px-1.5 py-0.5 text-[10px] font-bold"
            >
              {solvedEtudes.length}/5 ✓
            </span>
            {gameState.etudeAttempt !== null && (
              <button
                type="button"
                onClick={onRetryEtude}
                className="arena-btn rounded px-1.5 py-0.5 text-[10px] font-bold"
              >
                {t.retryEtudeBtn}
              </button>
            )}
            {gameState.status === 'etude_solved' && nextEtudeId !== null && (
              <button
                type="button"
                onClick={() =>
                  onNavigate({ name: 'play', mode: 'etude', id: nextEtudeId })
                }
                className="rounded border border-emerald-500 bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 hover:bg-emerald-400"
              >
                {t.nextEtudeBtn}
              </button>
            )}
          </div>
        ) : route.mode === 'rapid_training' ? (
          <div className="flex shrink-0 items-center gap-1">
            {(() => {
              const nextTc: RapidTimeControl = route.tc === '15+10' ? '10+5' : '15+10';
              return (
                <button
                  type="button"
                  onClick={onToggleRapidTc}
                  aria-label={t.rapid.toggleTimeControlAria(nextTc)}
                  className="arena-btn--active-success rounded px-1.5 py-0.5 text-[10px] font-bold"
                >
                  {route.tc}
                </button>
              );
            })()}
            {onToggleMove12 && (
              <button
                type="button"
                aria-pressed={move12Enabled}
                aria-label={t.move12.toggleAria(move12Enabled)}
                onClick={onToggleMove12}
                data-testid="rapid-move12-toggle"
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  move12Enabled ? 'arena-btn--active-warning' : 'arena-btn'
                }`}
              >
                {move12Capture
                  ? t.move12.loggedBadge(move12Capture.capturedAtMove)
                  : t.move12.toggleBtnShort}
              </button>
            )}
            {move12Enabled && onChangeMove12TriggerMove && !move12Capture && (
              <>
                <label htmlFor={ANCHORS.playArenaMove12Trigger} className="sr-only">
                  {t.move12.triggerMoveLabel}
                </label>
                <select
                  id={ANCHORS.playArenaMove12Trigger}
                  aria-label={t.move12.triggerMoveAria}
                  value={move12TriggerMove}
                  onChange={(event) => {
                    const parsed = Number.parseInt(event.target.value, 10);
                    if (parsed === 10 || parsed === 11 || parsed === 12) {
                      onChangeMove12TriggerMove(parsed);
                    }
                  }}
                  className="arena-select-inline rounded px-1 py-0.5 text-[10px] font-bold"
                >
                  {MOVE12_TRIGGER_MOVES.map((mNum) => (
                    <option key={mNum} value={mNum}>
                      {t.move12.triggerOption(mNum)}
                    </option>
                  ))}
                </select>
              </>
            )}
            {move12Enabled && (move12Capture || move12Triggered) && onOpenMove12Modal && (
              <button
                type="button"
                onClick={onOpenMove12Modal}
                aria-label={t.move12.modalAria}
                data-testid="rapid-move12-reopen"
                className="arena-btn--active-success rounded px-1.5 py-0.5 text-[10px] font-bold"
              >
                🧭
              </button>
            )}
            <button
              type="button"
              aria-pressed={deliveryMode === 'debrief'}
              aria-label={t.toggleDeliveryModeAria}
              onClick={onToggleDeliveryMode}
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                deliveryMode === 'debrief' ? 'arena-btn--active-warning' : 'arena-btn'
              }`}
            >
              {t.deliveryModeLabels[deliveryMode]}
            </button>
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-pressed={deliveryMode === 'debrief'}
              aria-label={t.toggleDeliveryModeAria}
              onClick={onToggleDeliveryMode}
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                deliveryMode === 'debrief' ? 'arena-btn--active-warning' : 'arena-btn'
              }`}
            >
              {t.deliveryModeLabels[deliveryMode]}
            </button>
          </div>
        )}
      </div>

      <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />

      <div
        id={ANCHORS.coachCornerFeed}
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 py-2"
      >
        {route.mode === 'etude' && gameState.etudeAttempt && (
          <article
            id={ANCHORS.coachCornerEtudeResult}
            role="status"
            data-outcome={gameState.etudeAttempt.outcome}
            className={`rounded-xl border border-l-4 px-2.5 py-2 text-xs leading-snug ${
              gameState.etudeAttempt.outcome === 'solved'
                ? 'arena-card--success'
                : gameState.etudeAttempt.outcome === 'trap'
                  ? 'arena-card--danger'
                  : 'arena-card--warning'
            }`}
          >
            <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold">
              <span>
                {gameState.etudeAttempt.outcome === 'solved'
                  ? t.etudeSolvedTitle
                  : gameState.etudeAttempt.outcome === 'trap'
                    ? t.etudeTrapTitle
                    : t.etudeTryAgainTitle}
              </span>
              <span>{gameState.etudeAttempt.playedMoveSan}</span>
            </div>
            <p className="m-0">
              {t.etudeFeedback[gameState.etudeAttempt.feedbackKey][persona]}
            </p>
            {etudeCard?.simplerExpanded && etudeCard.simplerText && (
              <p className="arena-simpler-box mt-1 mb-0 rounded-md px-2 py-1 text-[11px]">
                <strong>{t.simplerPrefix}</strong> {etudeCard.simplerText}
              </p>
            )}
            {gameState.etudeAttempt.outcome === 'solved' &&
              solvedEtudes.length >= 5 && (
                <p className="mt-1 mb-0 text-[11px] font-bold">
                  {t.allEtudesCompletedBanner}
                </p>
              )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {gameState.etudeAttempt.outcome === 'solved' &&
                (nextEtudeId !== null ? (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        name: 'play',
                        mode: 'etude',
                        id: nextEtudeId,
                      })
                    }
                    className="min-h-[28px] rounded-lg border border-emerald-500 bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    {t.nextEtudeBtn}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        name: 'play',
                        mode: 'sparring',
                        level: 1,
                      })
                    }
                    className="min-h-[28px] rounded-lg border border-sky-500 bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-500"
                  >
                    {t.startSparringBtn}
                  </button>
                ))}
              <button
                type="button"
                onClick={onRetryEtude}
                className="arena-btn min-h-[28px] rounded-lg px-2.5 py-1 text-[11px] font-semibold"
              >
                {t.retryEtudeBtn}
              </button>
              {gameState.etudeAttempt.outcome !== 'solved' && (
                <button
                  type="button"
                  onClick={onHint}
                  className="arena-btn--active-success min-h-[28px] rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                >
                  {t.hintBtn}
                </button>
              )}
            </div>
            {etudeCard && (
              <ReactionChipsBar t={t} card={etudeCard} onReact={onReact} />
            )}
          </article>
        )}

        {gameState.pendingBlunder && (
          <article
            id={ANCHORS.coachCornerBlunderAlert}
            role="alert"
            className="arena-card--danger rounded-xl border border-l-4 px-2.5 py-2 text-xs leading-snug"
          >
            <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold">
              <span>{t.blunderTitle}</span>
              <span className="flex items-center gap-1">
                {blunderCard && <ModeBadge t={t} mode={blunderCard.mode} />}
                <span>{gameState.pendingBlunder.playedMoveSan}</span>
              </span>
            </div>
            <p className="m-0">
              {blunderCard?.text ||
                t.formatBlunderSummary(
                  gameState.pendingBlunder.playedMoveSan,
                  gameState.pendingBlunder.cpDelta,
                  gameState.pendingBlunder.reasons,
                  gameState.pendingBlunder.hangingSquares,
                )}
            </p>
            {blunderCard?.simplerExpanded && blunderCard.simplerText && (
              <p className="arena-simpler-box mt-1 mb-0 rounded-md px-2 py-1 text-[11px]">
                <strong>{t.simplerPrefix}</strong> {blunderCard.simplerText}
              </p>
            )}
            {gameState.pendingBlunder.bestMoveUci && (
              <p className="mt-1 mb-0 text-[11px] font-semibold">
                {t.formatBlunderSuggestion(
                  gameState.pendingBlunder.bestMoveSan,
                  gameState.pendingBlunder.bestMoveUci,
                )}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={onRewind}
                className="min-h-[28px] rounded-lg border border-amber-400 bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-300"
              >
                {t.rewindMoveBtn}
              </button>
              <button
                type="button"
                onClick={onKeepBlunder}
                className="arena-btn min-h-[28px] rounded-lg px-2.5 py-1 text-[11px] font-semibold"
              >
                {t.keepMoveBtn}
              </button>
            </div>
            {blunderCard && (
              <ReactionChipsBar t={t} card={blunderCard} onReact={onReact} />
            )}
          </article>
        )}

        {(isBusy || isAskingWhy || isAnalyzingHint) && (
          <div
            role="status"
            aria-busy="true"
            className="arena-card--info rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold"
          >
            {gameState.status === 'evaluating_player'
              ? t.statusEvaluating
              : gameState.status === 'ai_thinking'
                ? t.statusAiThinking
                : t.statusAskingCoach}
          </div>
        )}

        {(route.mode === 'sparring' || route.mode === 'rapid_training') &&
          deliveryMode === 'debrief' && (
          <div
            role="status"
            className="arena-card--warning rounded-lg border px-2.5 py-1.5 text-[11px]"
          >
            {t.formatDebriefBanner(deferredDebriefCount)}
          </div>
        )}

        {timeline.map((item) => {
          if (item.kind === 'coach' && item.coachCard) {
            const card = item.coachCard;
            const variantClass =
              card.kind === 'brilliant'
                ? 'arena-card--success rounded-xl border border-l-4'
                : card.kind === 'missed'
                  ? 'arena-card--purple rounded-xl border border-l-4'
                  : 'arena-chat-card';
            const titleKey =
              card.kind === 'brilliant' ||
              card.kind === 'missed' ||
              card.kind === 'hint' ||
              card.kind === 'why'
                ? card.kind
                : 'why';
            return (
              <article
                key={card.id}
                data-coach-kind={card.kind}
                className={`px-2.5 py-2 text-xs leading-snug ${variantClass}`}
              >
                <div className="arena-card-title mb-0.5 flex items-center justify-between gap-2 text-[10px] font-bold">
                  <span>{card.headline ?? t.coachCardTitles[titleKey]}</span>
                  <span className="flex items-center gap-1">
                    <ModeBadge t={t} mode={card.mode} />
                    <span>{card.moveSan}</span>
                  </span>
                </div>
                <p className="m-0">{card.text}</p>
                {card.simplerExpanded && card.simplerText && (
                  <p className="arena-simpler-box mt-1 mb-0 rounded-md px-2 py-1 text-[11px]">
                    <strong>{t.simplerPrefix}</strong> {card.simplerText}
                  </p>
                )}
                <ReactionChipsBar t={t} card={card} onReact={onReact} />
              </article>
            );
          }

          const entry = item.storeEntry;
          if (!entry) {
            return null;
          }

          if (entry.kind === 'game_over') {
            const outcomeText =
              entry.reason === 'timeout'
                ? entry.outcome === 'white_win'
                  ? t.rapid.timeoutWhiteWin
                  : t.rapid.timeoutWhiteLoss
                : entry.reason === 'resignation'
                  ? t.rapid.resignedOutcome(gameState.resignedAtMove ?? 1)
                  : t.gameOverOutcomes[entry.outcome];
            return (
              <article
                key={entry.id}
                className="arena-card--success rounded-xl border px-2.5 py-2 text-xs leading-snug"
              >
                <p className="m-0 font-semibold">
                  {outcomeText}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={isFinishingGame}
                    aria-busy={isFinishingGame}
                    onClick={onFinishGame}
                    className="min-h-[28px] rounded-lg border border-sky-500 bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-500 disabled:opacity-60"
                  >
                    {t.viewScorecardBtn}
                  </button>
                  <button
                    type="button"
                    onClick={onNewGame}
                    className="min-h-[28px] rounded-lg border border-emerald-500 bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    {t.newGameBtn}
                  </button>
                </div>
              </article>
            );
          }

          if (entry.kind === 'ai_move') {
            const aiCard = aiCommentByFeedId[entry.id];
            return (
              <article
                key={entry.id}
                data-coach-kind="ai_move"
                className="arena-chat-card px-2.5 py-2 text-xs leading-snug"
              >
                <div className="arena-card-title mb-0.5 flex items-center justify-between gap-2 text-[10px] font-bold">
                  <span>{t.coachNames[persona]}</span>
                  <span className="flex items-center gap-1">
                    {aiCard && <ModeBadge t={t} mode={aiCard.mode} />}
                    <span>Lv{entry.level}</span>
                  </span>
                </div>
                <p className="arena-move-heading m-0 font-semibold">
                  {t.formatAiMoveFeed(entry.moveSan, entry.level)}
                </p>
                {aiCard && aiCard.text && (
                  <p className="mt-1 mb-0">{aiCard.text}</p>
                )}
                {aiCard?.simplerExpanded && aiCard.simplerText && (
                  <p className="arena-simpler-box mt-1 mb-0 rounded-md px-2 py-1 text-[11px]">
                    <strong>{t.simplerPrefix}</strong> {aiCard.simplerText}
                  </p>
                )}
                {aiCard && (
                  <ReactionChipsBar t={t} card={aiCard} onReact={onReact} />
                )}
              </article>
            );
          }

          if (entry.kind === 'rewind') {
            return (
              <article
                key={entry.id}
                className="arena-card--warning rounded-xl border px-2.5 py-1.5 text-[11px] leading-snug"
              >
                <p className="m-0">{t.formatRewindFeed(entry.moveSan)}</p>
              </article>
            );
          }

          if (entry.kind === 'etude_feedback') {
            return null;
          }

          return (
            <article
              key={entry.id}
              className="arena-card--danger rounded-xl border px-2.5 py-1.5 text-[11px] leading-snug"
            >
              <p className="m-0">{entry.message}</p>
            </article>
          );
        })}

        <article
          data-coach-kind="welcome"
          className="arena-chat-card px-2.5 py-2 text-xs leading-snug"
        >
          <div className="arena-card-title mb-1 flex items-center justify-between text-[10px] font-bold">
            <span>{t.coachNames[persona]}</span>
            <span>
              {route.mode === 'etude'
                ? route.id
                : route.mode === 'rapid_training'
                  ? `${route.tc} · Lv${displayLevel}`
                  : `Lv${displayLevel}`}
            </span>
          </div>
          <p className="m-0">{welcomeCard.text}</p>
          {welcomeCard.simplerExpanded && welcomeCard.simplerText && (
            <p className="arena-simpler-box mt-1 mb-0 rounded-md px-2 py-1 text-[11px]">
              <strong>{t.simplerPrefix}</strong> {welcomeCard.simplerText}
            </p>
          )}
          <ReactionChipsBar t={t} card={welcomeCard} onReact={onReact} />
        </article>
      </div>

      <div
        id={ANCHORS.coachCornerFooter}
        className="arena-panel-footer compact-coach-footer grid shrink-0 grid-cols-4 gap-1.5 px-2.5 py-2"
      >
        {route.mode === 'rapid_training' ? (
          <>
            <button
              type="button"
              aria-pressed={rapidClock ? !rapidClock.running : false}
              disabled={gameState.status === 'game_over' || !rapidClock || rapidClock.flaggedSide !== null}
              onClick={onToggleRapidPause}
              className="arena-btn flex min-h-[32px] items-center justify-center rounded-lg px-1 text-[10px] font-bold disabled:opacity-50"
            >
              {rapidClock?.running ? t.rapid.pauseBtn : t.rapid.resumeBtn}
            </button>
            <button
              type="button"
              aria-busy={isAskingWhy}
              disabled={isAskingWhy || isBusy}
              onClick={onWhy}
              className="arena-btn flex min-h-[32px] items-center justify-center rounded-lg px-1 text-[10px] font-bold disabled:opacity-60"
            >
              {t.whyBtn}
            </button>
            <button
              type="button"
              aria-label={t.rapid.resignAria}
              disabled={gameState.status === 'game_over' || isFinishingGame}
              onClick={onResignRapid}
              className="arena-btn--danger flex min-h-[32px] items-center justify-center rounded-lg px-1 text-[10px] font-bold disabled:opacity-50"
            >
              {t.rapid.resignBtn}
            </button>
            <button
              type="button"
              disabled={isFinishingGame}
              aria-busy={isFinishingGame}
              onClick={onFinishGame}
              className="flex min-h-[32px] items-center justify-center rounded-lg border border-sky-500 bg-sky-600 px-1 text-[10px] font-bold text-white hover:bg-sky-500 disabled:opacity-60"
            >
              {t.finishBtn}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              aria-busy={isAnalyzingHint}
              disabled={isAnalyzingHint || isBusy}
              onClick={onHint}
              className="arena-btn flex min-h-[32px] items-center justify-center rounded-lg px-1 text-[10px] font-bold disabled:opacity-60"
            >
              {t.hintBtn}
            </button>
            <button
              type="button"
              aria-busy={isAskingWhy}
              disabled={isAskingWhy || isBusy}
              onClick={onWhy}
              className="arena-btn flex min-h-[32px] items-center justify-center rounded-lg px-1 text-[10px] font-bold disabled:opacity-60"
            >
              {t.whyBtn}
            </button>
            <button
              type="button"
              disabled={!gameState.canRewind}
              onClick={onRewind}
              className={`flex min-h-[32px] items-center justify-center rounded-lg px-1 text-[10px] font-bold disabled:opacity-50 ${
                gameState.pendingBlunder
                  ? 'border border-amber-400 bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'arena-btn'
              }`}
            >
              {t.rewindBtn}
            </button>
            <button
              type="button"
              disabled={isFinishingGame}
              aria-busy={isFinishingGame}
              onClick={onFinishGame}
              className="flex min-h-[32px] items-center justify-center rounded-lg border border-sky-500 bg-sky-600 px-1 text-[10px] font-bold text-white hover:bg-sky-500 disabled:opacity-60"
            >
              {t.finishBtn}
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
