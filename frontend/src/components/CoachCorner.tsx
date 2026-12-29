import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MOVE12_TRIGGER_MOVES,
  type Move12CheckInCapture,
  type Move12TriggerMove,
} from '../domain/move12CheckIn';
import type { RapidClockState } from '../domain/rapidClock';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { AppRoute, RapidTimeControl } from '../shared/routes';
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
import { EditorialMessageDeck, type ArenaDeckCard } from './EditorialMessageDeck';
import { EditorialModal } from './EditorialModal';
import { FatigueBanner } from './FatigueBanner';
import type { SettingsTab } from './SettingsModal';
import { UiIcon, type UIconName } from './UiIcon';

const REACTION_ORDER: readonly FeedbackReaction[] = [
  'helpful',
  'simpler',
  'arrows',
  'harder',
  'confusing',
];

const REACTION_ICON_NAMES: Record<FeedbackReaction, UIconName> = {
  helpful: 'social-network',
  simpler: 'sparkles',
  arrows: 'bullseye-arrow',
  harder: 'flame',
  confusing: 'question',
};

const SECONDARY_REACTIONS: readonly FeedbackReaction[] = [
  'simpler',
  'arrows',
  'harder',
  'confusing',
];

const LONG_PRESS_MS = 350;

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
  displayLevel: BotLevel;
  rapidClock?: RapidClockState | null;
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
  welcomeCard: CoachCommentCard;
  onToggleDeliveryMode: () => void;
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
  onOpenSettings?: (tab?: SettingsTab) => void;
  collapsible?: boolean;
  hideFooter?: boolean;
}

interface ReactionChipsBarProps {
  t: CopyDictionary;
  card: CoachCommentCard;
  onReact: (card: CoachCommentCard, reaction: FeedbackReaction) => void;
}

function ReactionChipsBar({ t, card, onReact }: ReactionChipsBarProps) {
  const [trayOpen, setTrayOpen] = useState(false);
  const triggerWrapRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const openTray = useCallback(() => {
    setTrayOpen(true);
  }, []);

  const closeTray = useCallback(() => {
    setTrayOpen(false);
  }, []);

  useEffect(() => clearLongPressTimer, [clearLongPressTimer]);

  const helpfulActive = Boolean(card.reactions.helpful);

  return (
    <div
      role="group"
      aria-label={t.reactionBarAria}
      className="mt-1.5 flex flex-wrap items-center gap-1"
    >
      <div ref={triggerWrapRef} className="inline-flex items-center">
        <button
          type="button"
          data-reaction-trigger="true"
          aria-pressed={helpfulActive}
          aria-label={t.reactionAriaLabels.helpful}
          title={t.reactionLabels.helpful}
          onPointerDown={() => {
            longPressFiredRef.current = false;
            clearLongPressTimer();
            longPressTimerRef.current = window.setTimeout(() => {
              longPressTimerRef.current = null;
              longPressFiredRef.current = true;
              openTray();
            }, LONG_PRESS_MS);
          }}
          onPointerUp={clearLongPressTimer}
          onPointerCancel={clearLongPressTimer}
          onPointerLeave={clearLongPressTimer}
          onContextMenu={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
              event.preventDefault();
              openTray();
            }
          }}
          onClick={() => {
            if (longPressFiredRef.current) {
              longPressFiredRef.current = false;
              return;
            }
            onReact(card, 'helpful');
          }}
          className={`inline-flex min-h-[22px] select-none touch-manipulation items-center justify-center rounded-l-full border-r-0 px-2 py-0.5 text-[11px] leading-tight font-semibold ${
            helpfulActive ? 'arena-chip--active' : 'arena-chip'
          }`}
        >
          <UiIcon name={REACTION_ICON_NAMES.helpful} size="xs" />
        </button>
        <button
          type="button"
          data-reaction-tray-toggle="true"
          aria-label={t.reactionMoreAria}
          aria-expanded={trayOpen}
          aria-haspopup="dialog"
          onClick={() => {
            if (trayOpen) {
              closeTray();
            } else {
              openTray();
            }
          }}
          className={`min-h-[22px] select-none touch-manipulation rounded-r-full px-1 py-0.5 text-[10px] leading-tight font-semibold ${
            trayOpen || helpfulActive ? 'arena-chip--active' : 'arena-chip'
          }`}
        >
          ▾
        </button>
      </div>

      {SECONDARY_REACTIONS.filter((reaction) => Boolean(card.reactions[reaction])).map(
        (reaction) => (
          <button
            key={reaction}
            type="button"
            data-active-reaction={reaction}
            aria-pressed="true"
            aria-label={t.reactionAriaLabels[reaction]}
            title={t.reactionLabels[reaction]}
            onClick={() => onReact(card, reaction)}
            className="arena-chip--active inline-flex min-h-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] leading-tight font-semibold"
          >
            <UiIcon name={REACTION_ICON_NAMES[reaction]} size="xs" />
          </button>
        ),
      )}

      <EditorialModal
        isOpen={trayOpen}
        onClose={closeTray}
        title={t.reactionTrayAria}
        ariaLabel={t.reactionTrayAria}
        closeAriaLabel={t.closeReactionTrayAria}
        triggerRef={triggerWrapRef}
        dataAttrs={{ 'data-reaction-tray': 'true' }}
        size="sm"
      >
        <div role="group" aria-label={t.reactionTrayAria} className="editorial-reaction-grid">
          {REACTION_ORDER.map((reaction) => {
            const active = Boolean(card.reactions[reaction]);
            return (
              <button
                key={reaction}
                type="button"
                data-reaction-option={reaction}
                aria-pressed={active}
                aria-label={t.reactionAriaLabels[reaction]}
                onClick={() => {
                  onReact(card, reaction);
                  setTrayOpen(false);
                }}
                className={`editorial-reaction-btn ${active ? 'arena-btn--primary' : 'arena-btn'}`}
              >
                <UiIcon name={REACTION_ICON_NAMES[reaction]} size="md" />
                <span>{t.reactionLabels[reaction]}</span>
              </button>
            );
          })}
        </div>
      </EditorialModal>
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

export function CoachActionBar({
  t,
  route,
  gameState,
  rapidClock = null,
  isBusy,
  isAnalyzingHint,
  isFinishingGame = false,
  onHint,
  onRewind,
  onNewGame,
  onFinishGame,
  onToggleRapidPause,
  onResignRapid,
  move12Enabled = false,
  move12Capture = null,
  move12Triggered = false,
  onToggleMove12,
  onOpenMove12Modal,
}: CoachCornerProps) {
  return (
    <div
      id={ANCHORS.coachCornerFooter}
      className="editorial-play-action-bar"
    >
      {route.mode === 'rapid_training' ? (
        <>
          <button
            type="button"
            aria-pressed={rapidClock ? !rapidClock.running : false}
            disabled={gameState.status === 'game_over' || !rapidClock || rapidClock.flaggedSide !== null}
            onClick={onToggleRapidPause}
            className="arena-btn editorial-play-action-btn disabled:opacity-50"
          >
            {rapidClock?.running ? t.rapid.pauseBtn : t.rapid.resumeBtn}
          </button>
          {move12Enabled && (move12Capture || move12Triggered) && onOpenMove12Modal ? (
            <button
              type="button"
              onClick={onOpenMove12Modal}
              aria-label={t.move12.modalAria}
              data-testid="rapid-move12-reopen"
              className="arena-btn--active-success editorial-play-action-btn"
            >
              {move12Capture
                ? t.move12.loggedBadge(move12Capture.capturedAtMove)
                : t.move12.toggleBtnShort}
            </button>
          ) : (
            <button
              type="button"
              aria-pressed={move12Enabled}
              aria-label={t.move12.toggleAria(move12Enabled)}
              disabled={!onToggleMove12}
              onClick={onToggleMove12}
              data-testid="rapid-move12-toggle"
              className={`editorial-play-action-btn disabled:opacity-50 ${
                move12Enabled ? 'arena-btn--active-warning' : 'arena-btn'
              }`}
            >
              {move12Capture
                ? t.move12.loggedBadge(move12Capture.capturedAtMove)
                : t.move12.toggleBtnShort}
            </button>
          )}
          <button
            type="button"
            aria-label={t.rapid.resignAria}
            disabled={gameState.status === 'game_over' || isFinishingGame}
            onClick={onResignRapid}
            className="arena-btn--danger editorial-play-action-btn disabled:opacity-50"
          >
            {t.rapid.resignBtn}
          </button>
          <button
            type="button"
            disabled={isFinishingGame}
            aria-busy={isFinishingGame}
            onClick={onFinishGame}
            className="arena-btn--primary editorial-play-action-btn disabled:opacity-60"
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
            className="arena-btn editorial-play-action-btn disabled:opacity-60"
          >
            {t.hintBtn}
          </button>
          <button
            type="button"
            disabled={!gameState.canRewind}
            onClick={onRewind}
            className={`editorial-play-action-btn disabled:opacity-50 ${
              gameState.pendingBlunder ? 'arena-btn--active-warning' : 'arena-btn'
            }`}
          >
            {t.editorial.playBackBtn}
          </button>
          <button
            type="button"
            disabled={isBusy || isFinishingGame}
            onClick={onNewGame}
            className="arena-btn editorial-play-action-btn disabled:opacity-50"
          >
            {t.editorial.playResetBtn}
          </button>
          <button
            type="button"
            disabled={isFinishingGame}
            aria-busy={isFinishingGame}
            onClick={onFinishGame}
            className="arena-btn--primary editorial-play-action-btn disabled:opacity-60"
          >
            {t.finishBtn}
          </button>
        </>
      )}
    </div>
  );
}

export function CoachCorner(props: CoachCornerProps) {
  const {
    t,
    persona,
    route,
    gameState,
    displayLevel,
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
    welcomeCard,
    onToggleDeliveryMode,
    onWhy,
    onRewind,
    onKeepBlunder,
    onNewGame,
    onFinishGame,
    onToggleRapidTc,
    move12Enabled = false,
    move12TriggerMove = 12,
    move12Capture = null,
    onChangeMove12TriggerMove,
    onReact,
    gamificationSummary = null,
    onOpenSettings,
    collapsible = false,
    hideFooter = false,
  } = props;

  const isPortraitDeck = Boolean(collapsible);
  const rapidMovesPlayed = Math.ceil(gameState.history.length / 2);

  const subbarAndFatigueNode = (
    <>
      <div
        id={ANCHORS.coachCornerEtudeBar}
        className="editorial-play-coach-subbar"
      >
        <span
          className={
            route.mode === 'rapid_training'
              ? 'coach-objective-text--rapid min-w-0 flex-1 truncate font-semibold editorial-tabular'
              : 'coach-objective-text--sparring min-w-0 flex-1 truncate font-medium'
          }
        >
          {route.mode === 'rapid_training' ? `M${rapidMovesPlayed}/30` : objectiveText}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-busy={isAskingWhy}
            disabled={isAskingWhy || isBusy}
            onClick={onWhy}
            className="arena-btn px-1.5 py-0.5 text-[10px] font-bold disabled:opacity-60"
          >
            {t.whyBtn}
          </button>
          {route.mode === 'rapid_training' && (() => {
            const nextTc: RapidTimeControl = route.tc === '15+10' ? '10+5' : '15+10';
            return (
              <button
                type="button"
                onClick={onToggleRapidTc}
                aria-label={t.rapid.toggleTimeControlAria(nextTc)}
                className="arena-btn--active-success px-1.5 py-0.5 text-[10px] font-bold"
              >
                {route.tc}
              </button>
            );
          })()}
          {route.mode === 'rapid_training' &&
            move12Enabled &&
            onChangeMove12TriggerMove &&
            !move12Capture && (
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
                  className="arena-select-inline px-1 py-0.5 text-[10px] font-bold"
                >
                  {MOVE12_TRIGGER_MOVES.map((mNum) => (
                    <option key={mNum} value={mNum}>
                      {t.move12.triggerOption(mNum)}
                    </option>
                  ))}
                </select>
              </>
            )}
          <button
            type="button"
            aria-pressed={deliveryMode === 'debrief'}
            aria-label={t.toggleDeliveryModeAria}
            onClick={onToggleDeliveryMode}
            className={`px-1.5 py-0.5 text-[10px] font-bold ${
              deliveryMode === 'debrief' ? 'arena-btn--active-warning' : 'arena-btn'
            }`}
          >
            {t.deliveryModeLabels[deliveryMode]}
          </button>
        </div>
      </div>

      <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />
    </>
  );

  const coachDeckCards: ArenaDeckCard[] = [];

  if (gameState.pendingBlunder) {
    coachDeckCards.push({
      id: `blunder-${gameState.pendingBlunder.playedMoveUci}-${gameState.history.length}`,
      tone: 'danger',
      content: (
        <article
          id={ANCHORS.coachCornerBlunderAlert}
          role="alert"
          className="arena-card--danger border border-l-4 px-2.5 py-2 text-xs leading-snug"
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
            <p className="arena-simpler-box mt-1 mb-0 px-2 py-1 text-[11px]">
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
              className="arena-btn--active-warning min-h-[28px] px-2.5 py-1 text-[11px] font-bold"
            >
              {t.rewindMoveBtn}
            </button>
            <button
              type="button"
              onClick={onKeepBlunder}
              className="arena-btn min-h-[28px] px-2.5 py-1 text-[11px] font-semibold"
            >
              {t.keepMoveBtn}
            </button>
          </div>
          {blunderCard && <ReactionChipsBar t={t} card={blunderCard} onReact={onReact} />}
        </article>
      ),
    });
  }

  if (isBusy || isAskingWhy || isAnalyzingHint) {
    coachDeckCards.push({
      id: 'status-busy',
      tone: 'info',
      content: (
        <div
          role="status"
          aria-busy="true"
          className="arena-card--info border px-2.5 py-1.5 text-[11px] font-semibold"
        >
          {gameState.status === 'evaluating_player'
            ? t.statusEvaluating
            : gameState.status === 'ai_thinking'
              ? t.statusAiThinking
              : t.statusAskingCoach}
        </div>
      ),
    });
  }

  if (
    (route.mode === 'sparring' || route.mode === 'rapid_training') &&
    deliveryMode === 'debrief'
  ) {
    coachDeckCards.push({
      id: 'status-debrief',
      tone: 'warning',
      content: (
        <div role="status" className="arena-card--warning border px-2.5 py-1.5 text-[11px]">
          {t.formatDebriefBanner(deferredDebriefCount)}
        </div>
      ),
    });
  }

  for (const item of timeline) {
    if (item.kind === 'coach' && item.coachCard) {
      const card = item.coachCard;
      const variantClass =
        card.kind === 'brilliant'
          ? 'arena-card--success border border-l-4'
          : card.kind === 'missed'
            ? 'arena-card--purple border border-l-4'
            : 'arena-chat-card';
      const titleKey =
        card.kind === 'brilliant' ||
        card.kind === 'missed' ||
        card.kind === 'hint' ||
        card.kind === 'why'
          ? card.kind
          : 'why';
      const tone =
        card.kind === 'brilliant'
          ? 'success'
          : card.kind === 'missed'
            ? 'warning'
            : card.kind === 'hint'
              ? 'info'
              : 'accent';
      coachDeckCards.push({
        id: `coach-${card.id}`,
        tone,
        content: (
          <article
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
              <p className="arena-simpler-box mt-1 mb-0 px-2 py-1 text-[11px]">
                <strong>{t.simplerPrefix}</strong> {card.simplerText}
              </p>
            )}
            <ReactionChipsBar t={t} card={card} onReact={onReact} />
          </article>
        ),
      });
      continue;
    }

    const entry = item.storeEntry;
    if (!entry) {
      continue;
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
      coachDeckCards.push({
        id: `store-${entry.id}`,
        tone: 'success',
        content: (
          <article className="arena-card--success border px-2.5 py-2 text-xs leading-snug">
            <p className="m-0 font-semibold">{outcomeText}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={isFinishingGame}
                aria-busy={isFinishingGame}
                onClick={onFinishGame}
                className="arena-btn--primary min-h-[28px] px-2.5 py-1 text-[11px] font-bold disabled:opacity-60"
              >
                {t.viewScorecardBtn}
              </button>
              <button
                type="button"
                onClick={onNewGame}
                className="arena-btn--accent min-h-[28px] px-2.5 py-1 text-[11px] font-bold"
              >
                {t.newGameBtn}
              </button>
            </div>
          </article>
        ),
      });
      continue;
    }

    if (entry.kind === 'ai_move') {
      const aiCard = aiCommentByFeedId[entry.id];
      coachDeckCards.push({
        id: `store-${entry.id}`,
        tone: 'default',
        content: (
          <article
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
            {aiCard && aiCard.text && <p className="mt-1 mb-0">{aiCard.text}</p>}
            {aiCard?.simplerExpanded && aiCard.simplerText && (
              <p className="arena-simpler-box mt-1 mb-0 px-2 py-1 text-[11px]">
                <strong>{t.simplerPrefix}</strong> {aiCard.simplerText}
              </p>
            )}
            {aiCard && <ReactionChipsBar t={t} card={aiCard} onReact={onReact} />}
          </article>
        ),
      });
      continue;
    }

    if (entry.kind === 'rewind') {
      coachDeckCards.push({
        id: `store-${entry.id}`,
        tone: 'warning',
        content: (
          <article className="arena-card--warning border px-2.5 py-1.5 text-[11px] leading-snug">
            <p className="m-0">{t.formatRewindFeed(entry.moveSan)}</p>
          </article>
        ),
      });
      continue;
    }

    coachDeckCards.push({
      id: `store-${entry.id}`,
      tone: 'danger',
      content: (
        <article className="arena-card--danger border px-2.5 py-1.5 text-[11px] leading-snug">
          <p className="m-0">{entry.message}</p>
        </article>
      ),
    });
  }

  coachDeckCards.push({
    id: 'welcome',
    tone: 'default',
    content: (
      <article
        data-coach-kind="welcome"
        className="arena-chat-card px-2.5 py-2 text-xs leading-snug"
      >
        <div className="arena-card-title mb-1 flex items-center justify-between text-[10px] font-bold">
          <span>{t.coachNames[persona]}</span>
          <span>
            {route.mode === 'rapid_training'
              ? `${route.tc} · Lv${displayLevel}`
              : `Lv${displayLevel}`}
          </span>
        </div>
        <p className="m-0">{welcomeCard.text}</p>
        {welcomeCard.simplerExpanded && welcomeCard.simplerText && (
          <p className="arena-simpler-box mt-1 mb-0 px-2 py-1 text-[11px]">
            <strong>{t.simplerPrefix}</strong> {welcomeCard.simplerText}
          </p>
        )}
        <ReactionChipsBar t={t} card={welcomeCard} onReact={onReact} />
      </article>
    ),
  });

  if (isPortraitDeck) {
    return (
      <aside
        id={ANCHORS.coachCorner}
        aria-label={t.coachCornerAria}
        data-coach-expanded="true"
        className="arena-panel-card editorial-play-coach editorial-play-coach--portrait-deck"
      >
        <EditorialMessageDeck
          items={coachDeckCards}
          mode="portrait-deck"
          feedId={ANCHORS.coachCornerFeed}
          ariaLive="polite"
          ariaLabel={t.editorial.msgDeckAria}
          prevAriaLabel={t.editorial.msgDeckPrevAria}
          nextAriaLabel={t.editorial.msgDeckNextAria}
          scrubberAriaLabel={t.editorial.msgDeckScrubberAria}
          counterAriaLabel={t.editorial.msgDeckCounterAria}
          topSlot={subbarAndFatigueNode}
        />
      </aside>
    );
  }

  return (
    <aside
      id={ANCHORS.coachCorner}
      aria-label={t.coachCornerAria}
      data-coach-expanded="true"
      className="arena-panel-card editorial-play-coach editorial-play-coach--expanded"
    >
      <div id={ANCHORS.coachCornerHeader} className="editorial-play-coach-header">
        <div className="editorial-play-coach-static-head">
          <span className="editorial-play-coach-title">{t.editorial.playCoachNoteTitle}</span>
          <span className="editorial-play-coach-meta truncate">
            <span>{t.coachNames[persona]}</span>
            <span aria-hidden="true">·</span>
            <span className="editorial-tabular">
              {route.mode === 'rapid_training'
                ? `${route.tc} · Lv${displayLevel}`
                : `v${APP_VERSION}`}
            </span>
          </span>
        </div>
      </div>

      <EditorialMessageDeck
        items={coachDeckCards}
        mode="desktop-feed"
        feedId={ANCHORS.coachCornerFeed}
        ariaLive="polite"
        ariaLabel={t.editorial.msgDeckAria}
        prevAriaLabel={t.editorial.msgDeckPrevAria}
        nextAriaLabel={t.editorial.msgDeckNextAria}
        scrubberAriaLabel={t.editorial.msgDeckScrubberAria}
        counterAriaLabel={t.editorial.msgDeckCounterAria}
        topSlot={subbarAndFatigueNode}
      />

      {!hideFooter && <CoachActionBar {...props} />}
    </aside>
  );
}
