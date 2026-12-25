import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { defaultApiAdapter } from '../adapters/httpApiAdapter';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
import {
  CAPTURE_GLYPHS_BLACK,
  computeCapturedSinceStart,
  resolveActiveBoardArrows,
} from '../domain/boardGeometry';
import { BOT_LEVEL_ELO_LABELS } from '../domain/calibrator';
import type { ArrowHint, BackendTacticalFactsPayload } from '../domain/chessTypes';
import {
  DEFAULT_MOVE12_TRIGGER_MOVE,
  getCompletedFullMoves,
  saveMove12Draft,
  shouldTriggerMove12CheckIn,
  type Move12CheckInCapture,
  type Move12TriggerMove,
} from '../domain/move12CheckIn';
import {
  commitRapidMove,
  createRapidClockState,
  formatClockMs,
  getElapsedDurationSec,
  getMinClockRemainingSec,
  isClockTrouble,
  pauseRapidClock,
  resumeRapidClock,
  tickRapidClock,
  type RapidClockState,
} from '../domain/rapidClock';
import { extractScorecardFromGame } from '../domain/scorecard5d';
import {
  analyzePosition,
  positionSummaryToBackendFacts,
  STANDARD_START_FEN,
  toBackendTacticalFacts,
  uciToSan,
} from '../domain/tacticalFacts';
import { createStockfishEngine } from '../engine/stockfishWorker';
import { usePortraitLayout } from '../hooks/usePortraitLayout';
import type { ApiPort } from '../ports/apiPort';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import {
  DEFAULT_RAPID_LEVEL,
  RAPID_TIME_CONTROLS,
  type AppRoute,
  type RapidLevel,
  type RapidTimeControl,
  type ScorecardTab,
  type SparringLevel,
} from '../shared/routes';
import type {
  BotLevel,
  CoachCommentCard,
  CoachCommentRequest,
  CoachDeliveryMode,
  CoachTrigger,
  DebriefNote,
  FeedbackReaction,
  GameResult,
  GamificationSummaryResponse,
  Lang,
  NewlyUnlockedBadge,
  Persona,
  Scores5D,
  ToastTone,
  UserSession,
  VisualAidsState,
} from '../shared/types';
import { useGameStore, type GameStoreEvent, type MoveHistoryRecord } from '../state/gameStore';
import { AppTopBar } from './AppTopBar';
import { BoardAdPill, ChessBoard } from './ChessBoard';
import { CoachCorner, type CoachTimelineEntry } from './CoachCorner';
import { Move12CheckInModal, type Move12DismissReason } from './Move12CheckInModal';
import type { SettingsTab } from './SettingsModal';

interface PlayArenaShellProps {
  t: CopyDictionary;
  lang: Lang;
  persona: Persona;
  visualAids: VisualAidsState;
  route: Extract<AppRoute, { name: 'play' }>;
  user: UserSession;
  api?: ApiPort;
  engine?: ChessEnginePort;
  soundFx?: SoundFxPort;
  lastSavedGameId?: string | null;
  onGameSaved?: (
    gameId: string,
    scores5d: Scores5D,
    debriefNotes: readonly DebriefNote[],
    customToast?: { message: string; tone?: ToastTone },
    initialTab?: ScorecardTab,
    move12Capture?: Move12CheckInCapture | null,
  ) => void;
  onNavigate: (next: AppRoute) => void;
  onToggleLang: () => void;
  onTogglePersona: () => void;
  onToggleVisualAid: (key: keyof VisualAidsState) => void;
  onSignOut: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
  gamificationSummary?: GamificationSummaryResponse | null;
  onOpenSettings?: (tab?: SettingsTab) => void;
  onBadgesUnlocked?: (badges: readonly NewlyUnlockedBadge[]) => void;
  onRefreshGamification?: () => void;
}

interface CardReactionState {
  simplerExpanded: boolean;
  simplerTextOverride?: string;
  reactions: Partial<Record<FeedbackReaction, boolean>>;
}

interface LastCoachRequestContext {
  target: 'ai_move' | 'blunder' | 'card';
  id: string;
  request: CoachCommentRequest;
}

function buildGameSessionId(route: Extract<AppRoute, { name: 'play' }>): string {
  const rand = Math.random().toString(36).slice(2, 8);
  if (route.mode === 'rapid_training') {
    return `rapid-${route.tc}-${Date.now()}-${rand}`;
  }
  return `sparring-${Date.now()}-${rand}`;
}

function getScenarioKey(route: Extract<AppRoute, { name: 'play' }>): string {
  if (route.mode === 'rapid_training') {
    return `rapid:${route.tc}`;
  }
  return 'sparring';
}

const SERVER_GAME_ID_RE = /^game-[a-f0-9]{12}$/;

function resolvePlayerMoveTrigger(record: MoveHistoryRecord): CoachTrigger | null {
  const { motif, capturedValue } = record.facts;
  if (motif === 'missed_opportunity') {
    return 'missed';
  }
  if (
    motif === 'fork' ||
    motif === 'checkmate' ||
    motif === 'back_rank_mate' ||
    capturedValue >= 3
  ) {
    return 'brilliant';
  }
  return null;
}

export function PlayArenaShell({
  t,
  lang,
  persona,
  visualAids,
  route,
  user,
  api = defaultApiAdapter,
  engine,
  soundFx,
  lastSavedGameId: _lastSavedGameId = null,
  onGameSaved,
  onNavigate,
  onToggleLang,
  onTogglePersona: _onTogglePersona,
  onToggleVisualAid,
  onSignOut,
  onNotify,
  gamificationSummary = null,
  onOpenSettings,
  onBadgesUnlocked,
  onRefreshGamification,
}: PlayArenaShellProps) {
  void _lastSavedGameId;
  void _onTogglePersona;
  const [isAnalyzingHint, setIsAnalyzingHint] = useState(false);
  const [isAskingWhy, setIsAskingWhy] = useState(false);
  const [isFinishingGame, setIsFinishingGame] = useState(false);
  const [hintArrows, setHintArrows] = useState<ArrowHint[]>([]);
  const [coachArrows, setCoachArrows] = useState<ArrowHint[]>([]);
  const [deliveryMode, setDeliveryMode] = useState<CoachDeliveryMode>('live');
  const [deferredDebriefCount, setDeferredDebriefCount] = useState(0);
  const [debriefNotes, setDebriefNotes] = useState<DebriefNote[]>([]);
  const [coachCards, setCoachCards] = useState<Array<{ seq: number; card: CoachCommentCard }>>([]);
  const [aiCommentByFeedId, setAiCommentByFeedId] = useState<Record<string, CoachCommentCard>>({});
  const [blunderCard, setBlunderCard] = useState<CoachCommentCard | null>(null);
  const [welcomeState, setWelcomeState] = useState<CardReactionState>({
    simplerExpanded: false,
    reactions: {},
  });
  const [rapidClock, setRapidClock] = useState<RapidClockState | null>(() =>
    route.mode === 'rapid_training' ? createRapidClockState(route.tc) : null,
  );
  const [move12TriggerMove, setMove12TriggerMove] = useState<Move12TriggerMove>(
    DEFAULT_MOVE12_TRIGGER_MOVE,
  );
  const [move12ModalOpen, setMove12ModalOpen] = useState(false);
  const [move12Triggered, setMove12Triggered] = useState(false);
  const [move12Capture, setMove12Capture] = useState<Move12CheckInCapture | null>(null);

  const clockPausedByMove12Ref = useRef<boolean>(false);
  const ownedEngineRef = useRef<ChessEnginePort | null>(null);
  const ownedSoundFxRef = useRef<SoundFxPort | null>(null);
  const hintRequestIdRef = useRef(0);
  const coachRequestCounterRef = useRef(0);
  const refreshRequestCounterRef = useRef(0);
  const sessionRequestCounterRef = useRef(0);
  const mountedRef = useRef(true);
  const seqRef = useRef(0);
  const feedSeqMapRef = useRef<Record<string, number>>({});
  const gameIdRef = useRef<string>(buildGameSessionId(route));
  const serverGameIdRef = useRef<string | null>(null);
  const rapidClockRef = useRef<RapidClockState | null>(rapidClock);
  const lastClockTickAtRef = useRef<number>(Date.now());
  const flagHandledRef = useRef<boolean>(false);
  const lastCoachRequestRef = useRef<LastCoachRequestContext | null>(null);
  const langRef = useRef<Lang>(lang);
  const personaRef = useRef<Persona>(persona);
  const deliveryModeRef = useRef<CoachDeliveryMode>(deliveryMode);
  const prevScenarioKeyRef = useRef<string>(getScenarioKey(route));
  const prevLangPersonaRef = useRef<{ lang: Lang; persona: Persona }>({ lang, persona });

  langRef.current = lang;
  personaRef.current = persona;
  deliveryModeRef.current = deliveryMode;
  rapidClockRef.current = rapidClock;

  if (!engine && !ownedEngineRef.current) {
    ownedEngineRef.current = createStockfishEngine();
  }
  const activeEngine = engine ?? ownedEngineRef.current!;

  if (!soundFx && !ownedSoundFxRef.current) {
    ownedSoundFxRef.current = createWebAudioSoundFx({
      enabled: visualAids.sound,
    });
  }
  const activeSoundFx = soundFx ?? ownedSoundFxRef.current!;

  useEffect(() => {
    activeSoundFx.setEnabled(visualAids.sound);
  }, [activeSoundFx, visualAids.sound]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      ownedEngineRef.current?.terminate();
      ownedEngineRef.current = null;
      ownedSoundFxRef.current?.dispose();
      ownedSoundFxRef.current = null;
    };
  }, []);

  const allocateGameSession = useCallback(
    (targetRoute: Extract<AppRoute, { name: 'play' }>) => {
      serverGameIdRef.current = null;
      gameIdRef.current = buildGameSessionId(targetRoute);
      if (!api.createGameSession) {
        return;
      }
      const reqId = sessionRequestCounterRef.current + 1;
      sessionRequestCounterRef.current = reqId;
      void api
        .createGameSession({
          mode: targetRoute.mode,
          etudeId: null,
          level: targetRoute.level,
          timeControl: targetRoute.mode === 'rapid_training' ? targetRoute.tc : null,
        })
        .then((session) => {
          if (!mountedRef.current || sessionRequestCounterRef.current !== reqId) {
            return;
          }
          if (SERVER_GAME_ID_RE.test(session.gameId)) {
            serverGameIdRef.current = session.gameId;
            gameIdRef.current = session.gameId;
          }
        })
        .catch(() => {
          // Keep local session ID if backend session allocation is unreachable
        });
    },
    [api],
  );

  const resetRapidClockForRoute = useCallback(
    (nextRoute: Extract<AppRoute, { name: 'play' }>) => {
      flagHandledRef.current = false;
      lastClockTickAtRef.current = Date.now();
      if (nextRoute.mode === 'rapid_training') {
        const fresh = createRapidClockState(nextRoute.tc);
        rapidClockRef.current = fresh;
        setRapidClock(fresh);
      } else {
        rapidClockRef.current = null;
        setRapidClock(null);
      }
    },
    [],
  );

  const resetCoachSessionState = useCallback(
    (nextRoute: Extract<AppRoute, { name: 'play' }>) => {
      coachRequestCounterRef.current += 1;
      refreshRequestCounterRef.current += 1;
      allocateGameSession(nextRoute);
      resetRapidClockForRoute(nextRoute);
      lastCoachRequestRef.current = null;
      feedSeqMapRef.current = {};
      setCoachArrows([]);
      setDeferredDebriefCount(0);
      setDebriefNotes([]);
      setCoachCards([]);
      setAiCommentByFeedId({});
      setBlunderCard(null);
      setWelcomeState({ simplerExpanded: false, reactions: {} });
      clockPausedByMove12Ref.current = false;
      setMove12ModalOpen(false);
      setMove12Triggered(false);
      setMove12Capture(null);
    },
    [allocateGameSession, resetRapidClockForRoute],
  );

  useEffect(() => {
    allocateGameSession(route);
    // Allocate once on initial mount; scenario transitions allocate via resetCoachSessionState
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scenarioKey = getScenarioKey(route);
  useEffect(() => {
    if (prevScenarioKeyRef.current !== scenarioKey) {
      prevScenarioKeyRef.current = scenarioKey;
      resetCoachSessionState(route);
    }
  }, [resetCoachSessionState, route, scenarioKey]);

  const requestAndAttachCoachCard = useCallback(
    async (params: {
      target: 'ai_move' | 'blunder' | 'card';
      id: string;
      kind: CoachCommentCard['kind'];
      request: CoachCommentRequest;
      headline?: string;
    }) => {
      const reqId = coachRequestCounterRef.current + 1;
      coachRequestCounterRef.current = reqId;
      lastCoachRequestRef.current = {
        target: params.target,
        id: params.id,
        request: params.request,
      };
      try {
        const res = await api.requestCoachComment(params.request);
        if (!mountedRef.current) {
          return;
        }
        if (!res.triggered || !res.text) {
          return;
        }
        const builtCard: CoachCommentCard = {
          id: params.id,
          kind: params.kind,
          moveSan: params.request.moveSan,
          fen: params.request.fen,
          level: params.request.level,
          actor: params.request.actor,
          trigger: params.request.trigger,
          persona: params.request.persona,
          lang: params.request.lang,
          mode: res.mode,
          text: res.text,
          simplerText: res.simplerText,
          arrows: res.arrows,
          tacticalFacts: params.request.tacticalFacts,
          simplerExpanded: false,
          reactions: {},
          headline: params.headline,
          fallbackReason: res.fallbackReason ?? null,
        };

        if (params.target === 'ai_move') {
          setAiCommentByFeedId((prev) => ({
            ...prev,
            [params.id]: builtCard,
          }));
        } else if (params.target === 'blunder') {
          setBlunderCard(builtCard);
        } else {
          seqRef.current += 1;
          const nextSeq = seqRef.current;
          setCoachCards((prev) => [{ seq: nextSeq, card: builtCard }, ...prev]);
        }
      } catch {
        if (mountedRef.current && coachRequestCounterRef.current === reqId) {
          onNotify(t.toasts.coachError, 'warning');
        }
      }
    },
    [api, onNotify, t.toasts.coachError],
  );

  const handleStoreEvent = useCallback(
    (event: GameStoreEvent) => {
      const currentLang = langRef.current;
      const currentPersona = personaRef.current;
      const currentDelivery = deliveryModeRef.current;

      switch (event.type) {
        case 'blunder_detected': {
          activeSoundFx.play('blunder');
          onNotify(t.toasts.blunderDetected(event.blunder.playedMoveSan), 'warning');
          if (currentDelivery === 'debrief') {
            setDeferredDebriefCount((count) => count + 1);
            setDebriefNotes((prev) => [
              ...prev,
              {
                id: `debrief-blunder-${event.record.ply}-${Date.now()}`,
                moveSan: event.blunder.playedMoveSan,
                kind: 'blunder',
                summary: t.formatBlunderSummary(
                  event.blunder.playedMoveSan,
                  event.blunder.cpDelta,
                  event.blunder.reasons,
                  event.blunder.hangingSquares,
                ),
              },
            ]);
            break;
          }
          const blunderRequest: CoachCommentRequest = {
            fen: event.blunder.blunderFen,
            moveSan: event.blunder.playedMoveSan,
            actor: 'player',
            trigger: 'blunder',
            persona: currentPersona,
            lang: currentLang,
            level: event.level,
            tacticalFacts: toBackendTacticalFacts(event.record.facts),
          };
          void requestAndAttachCoachCard({
            target: 'blunder',
            id: `blunder-${event.record.ply}`,
            kind: 'blunder',
            request: blunderRequest,
          });
          break;
        }
        case 'engine_error':
          onNotify(t.toasts.aiError, 'error');
          break;
        case 'move_committed': {
          const currentClock = rapidClockRef.current;
          if (currentClock && currentClock.flaggedSide === null) {
            const now = Date.now();
            const elapsed = Math.max(0, now - lastClockTickAtRef.current);
            lastClockTickAtRef.current = now;
            const nextClock = commitRapidMove(currentClock, event.side, elapsed);
            rapidClockRef.current = nextClock;
            setRapidClock(nextClock);
          }
          break;
        }
        case 'move_played': {
          activeSoundFx.play(
            event.isCheckmate ? 'win' : event.captured ? 'capture' : 'move',
          );
          if (event.playedBy === 'ai') {
            if (currentDelivery === 'debrief') {
              setDeferredDebriefCount((count) => count + 1);
              setDebriefNotes((prev) => [
                ...prev,
                {
                  id: `debrief-ai-${event.record.ply}-${Date.now()}`,
                  moveSan: event.record.moveSan,
                  kind: 'ai_move',
                  summary: t.formatAiMoveFeed(event.record.moveSan, event.level),
                },
              ]);
              break;
            }
            if (event.feedEntryId) {
              const aiRequest: CoachCommentRequest = {
                fen: event.record.afterFen,
                moveSan: event.record.moveSan,
                actor: 'ai',
                trigger: 'ai_move',
                persona: currentPersona,
                lang: currentLang,
                level: event.level,
                tacticalFacts: toBackendTacticalFacts(event.record.facts),
              };
              void requestAndAttachCoachCard({
                target: 'ai_move',
                id: event.feedEntryId,
                kind: 'ai_move',
                request: aiRequest,
              });
            }
            break;
          }

          const selectiveTrigger = resolvePlayerMoveTrigger(event.record);
          if (selectiveTrigger) {
            if (currentDelivery === 'debrief') {
              setDeferredDebriefCount((count) => count + 1);
              setDebriefNotes((prev) => [
                ...prev,
                {
                  id: `debrief-${selectiveTrigger}-${event.record.ply}-${Date.now()}`,
                  moveSan: event.record.moveSan,
                  kind: selectiveTrigger === 'missed' ? 'missed' : 'brilliant',
                  summary:
                    selectiveTrigger === 'missed'
                      ? t.coachCardTitles.missed
                      : t.coachCardTitles.brilliant,
                },
              ]);
              break;
            }
            if (selectiveTrigger === 'missed' && event.record.facts.arrows.length > 0) {
              setCoachArrows(event.record.facts.arrows);
            }
            const playerRequest: CoachCommentRequest = {
              fen: event.record.afterFen,
              moveSan: event.record.moveSan,
              actor: 'player',
              trigger: selectiveTrigger,
              persona: currentPersona,
              lang: currentLang,
              level: event.level,
              tacticalFacts: toBackendTacticalFacts(event.record.facts),
            };
            void requestAndAttachCoachCard({
              target: 'card',
              id: `player-${selectiveTrigger}-${event.record.ply}`,
              kind: selectiveTrigger === 'missed' ? 'missed' : 'brilliant',
              request: playerRequest,
            });
          }
          break;
        }
      }
    },
    [activeSoundFx, onNotify, requestAndAttachCoachCard, t],
  );

  const { state: gameState, store } = useGameStore(
    activeEngine,
    route,
    handleStoreEvent,
  );

  // Live Rapid Training Fischer clock tick loop (250ms cadence)
  const isRapidRunning =
    route.mode === 'rapid_training' &&
    rapidClock !== null &&
    rapidClock.running &&
    rapidClock.flaggedSide === null &&
    gameState.status !== 'game_over';

  useEffect(() => {
    if (!isRapidRunning) {
      return;
    }
    lastClockTickAtRef.current = Date.now();
    const timerId = window.setInterval(() => {
      const current = rapidClockRef.current;
      if (!current || !current.running || current.flaggedSide !== null) {
        return;
      }
      const now = Date.now();
      const deltaMs = Math.max(0, now - lastClockTickAtRef.current);
      lastClockTickAtRef.current = now;
      const next = tickRapidClock(current, deltaMs);
      if (next !== current) {
        rapidClockRef.current = next;
        setRapidClock(next);
      }
    }, 250);
    return () => {
      window.clearInterval(timerId);
    };
  }, [isRapidRunning]);

  // Pause clock automatically when Rapid game ends (checkmate/draw/resign/flag)
  useEffect(() => {
    if (gameState.status === 'game_over' && rapidClockRef.current?.running) {
      const paused = pauseRapidClock(rapidClockRef.current);
      rapidClockRef.current = paused;
      setRapidClock(paused);
    }
  }, [gameState.status]);

  // Handle Fischer clock flag detection -> game_over + toast + sound
  const flaggedSide = rapidClock?.flaggedSide ?? null;
  useEffect(() => {
    if (route.mode !== 'rapid_training' || !flaggedSide || flagHandledRef.current) {
      return;
    }
    flagHandledRef.current = true;
    const declared = store.declareFlag(flaggedSide);
    if (declared) {
      activeSoundFx.play(flaggedSide === 'w' ? 'blunder' : 'win');
      onNotify(
        flaggedSide === 'w' ? t.toasts.rapidFlagWhite : t.toasts.rapidFlagBlack,
        flaggedSide === 'w' ? 'warning' : 'success',
      );
    }
  }, [activeSoundFx, flaggedSide, onNotify, route.mode, store, t]);

  const move12Enabled = route.mode === 'rapid_training' && route.checkin === 'move12';
  const completedFullMoves = getCompletedFullMoves(gameState.history.length);

  // IM-4.4.5 Move-12 Rapid Check-In: auto-pause Rapid clock once full move 10–12 is reached
  useEffect(() => {
    if (
      !shouldTriggerMove12CheckIn({
        enabled: move12Enabled,
        triggerMove: move12TriggerMove,
        historyLength: gameState.history.length,
        gameStatus: gameState.status,
        alreadyTriggered: move12Triggered,
      })
    ) {
      return;
    }
    setMove12Triggered(true);
    const currentClock = rapidClockRef.current;
    if (currentClock && currentClock.running && currentClock.flaggedSide === null) {
      const paused = pauseRapidClock(currentClock);
      rapidClockRef.current = paused;
      setRapidClock(paused);
      clockPausedByMove12Ref.current = true;
    } else {
      clockPausedByMove12Ref.current = false;
    }
    setMove12ModalOpen(true);
    onNotify(t.toasts.move12CheckinOpened(completedFullMoves), 'info');
  }, [
    completedFullMoves,
    gameState.history.length,
    gameState.status,
    move12Enabled,
    move12TriggerMove,
    move12Triggered,
    onNotify,
    t.toasts,
  ]);

  const resumeClockAfterMove12 = useCallback(() => {
    if (!clockPausedByMove12Ref.current) {
      return;
    }
    clockPausedByMove12Ref.current = false;
    const currentClock = rapidClockRef.current;
    if (
      currentClock &&
      !currentClock.running &&
      currentClock.flaggedSide === null &&
      gameState.status !== 'game_over'
    ) {
      lastClockTickAtRef.current = Date.now();
      const resumed = resumeRapidClock(currentClock);
      rapidClockRef.current = resumed;
      setRapidClock(resumed);
    }
  }, [gameState.status]);

  const handleMove12Submit = useCallback(
    (capture: Move12CheckInCapture) => {
      setMove12Capture(capture);
      setMove12ModalOpen(false);
      resumeClockAfterMove12();
      onNotify(t.toasts.move12CheckinLogged(capture.imbalances.length), 'success');
    },
    [onNotify, resumeClockAfterMove12, t.toasts],
  );

  const handleMove12Dismiss = useCallback(
    (reason: Move12DismissReason) => {
      setMove12ModalOpen(false);
      resumeClockAfterMove12();
      onNotify(
        reason === 'timeout' ? t.toasts.move12CheckinTimedOut : t.toasts.move12CheckinDismissed,
        'info',
      );
    },
    [onNotify, resumeClockAfterMove12, t.toasts],
  );

  const handleToggleMove12 = () => {
    if (route.mode !== 'rapid_training') {
      return;
    }
    const nextEnabled = route.checkin !== 'move12';
    onNavigate({
      name: 'play',
      mode: 'rapid_training',
      tc: route.tc,
      level: route.level,
      ...(nextEnabled ? { checkin: 'move12' as const } : {}),
    });
    onNotify(
      nextEnabled ? t.toasts.move12Enabled(move12TriggerMove) : t.toasts.move12Disabled,
      'info',
    );
  };

  const handleChangeMove12TriggerMove = (nextMove: Move12TriggerMove) => {
    setMove12TriggerMove(nextMove);
    onNotify(t.toasts.move12TriggerMoveChanged(nextMove), 'info');
  };

  const handleOpenMove12Modal = () => {
    if (!move12Enabled || gameState.status === 'game_over') {
      return;
    }
    const currentClock = rapidClockRef.current;
    if (currentClock && currentClock.running && currentClock.flaggedSide === null) {
      const paused = pauseRapidClock(currentClock);
      rapidClockRef.current = paused;
      setRapidClock(paused);
      clockPausedByMove12Ref.current = true;
    }
    setMove12ModalOpen(true);
  };

  const activeFen = gameState.fen;
  useEffect(() => {
    setHintArrows([]);
    setCoachArrows([]);
  }, [activeFen]);

  useEffect(() => {
    const prev = prevLangPersonaRef.current;
    if (prev.lang === lang && prev.persona === persona) {
      return;
    }
    prevLangPersonaRef.current = { lang, persona };

    const lastCtx = lastCoachRequestRef.current;
    if (!lastCtx) {
      return;
    }
    const updatedReq: CoachCommentRequest = {
      ...lastCtx.request,
      lang,
      persona,
    };
    lastCoachRequestRef.current = {
      ...lastCtx,
      request: updatedReq,
    };
    const refreshId = refreshRequestCounterRef.current + 1;
    refreshRequestCounterRef.current = refreshId;

    void api
      .requestCoachComment(updatedReq)
      .then((res) => {
        if (!mountedRef.current || refreshRequestCounterRef.current !== refreshId) {
          return;
        }
        if (!res.triggered || !res.text) {
          return;
        }
        if (lastCtx.target === 'ai_move') {
          setAiCommentByFeedId((current) => {
            const existing = current[lastCtx.id];
            if (!existing) {
              return current;
            }
            return {
              ...current,
              [lastCtx.id]: {
                ...existing,
                lang,
                persona,
                mode: res.mode,
                text: res.text,
                simplerText: res.simplerText,
                arrows: res.arrows,
                fallbackReason: res.fallbackReason ?? null,
              },
            };
          });
        } else if (lastCtx.target === 'blunder') {
          setBlunderCard((current) =>
            current
              ? {
                  ...current,
                  lang,
                  persona,
                  mode: res.mode,
                  text: res.text,
                  simplerText: res.simplerText,
                  arrows: res.arrows,
                  fallbackReason: res.fallbackReason ?? null,
                }
              : current,
          );
        } else {
          setCoachCards((current) =>
            current.map((item) =>
              item.card.id === lastCtx.id
                ? {
                    ...item,
                    card: {
                      ...item.card,
                      lang,
                      persona,
                      mode: res.mode,
                      text: res.text,
                      simplerText: res.simplerText,
                      arrows: res.arrows,
                      fallbackReason: res.fallbackReason ?? null,
                    },
                  }
                : item,
            ),
          );
        }
      })
      .catch(() => {
        // Keep prior card text if refresh fails
      });
  }, [api, lang, persona]);

  const tacticalSummary = useMemo(() => analyzePosition(activeFen), [activeFen]);
  const captured = useMemo(
    () => computeCapturedSinceStart(STANDARD_START_FEN, activeFen),
    [activeFen],
  );

  const inspectedControl = gameState.selectedSquare
    ? tacticalSummary.attackerDefenderMap[gameState.selectedSquare] ?? null
    : null;

  const latestHistoryEntry = gameState.history[gameState.history.length - 1] ?? null;
  const lastAiMove = useMemo(
    () =>
      latestHistoryEntry && latestHistoryEntry.playedBy === 'ai'
        ? { from: latestHistoryEntry.from, to: latestHistoryEntry.to }
        : null,
    [latestHistoryEntry],
  );

  const activeArrows = useMemo(
    () =>
      resolveActiveBoardArrows({
        pendingBlunder: gameState.pendingBlunder,
        coachArrows,
        hintArrows,
        tacticalSummary,
        lastAiMove,
        inspectedControl,
        showInspectionArrows: visualAids.ad,
      }),
    [
      gameState.pendingBlunder,
      coachArrows,
      hintArrows,
      tacticalSummary,
      lastAiMove,
      inspectedControl,
      visualAids.ad,
    ],
  );

  const displayLevel: BotLevel = route.level;

  const handleHintClick = async () => {
    if (isAnalyzingHint) {
      return;
    }
    const reqId = hintRequestIdRef.current + 1;
    hintRequestIdRef.current = reqId;
    setIsAnalyzingHint(true);
    try {
      const result = await activeEngine.analyze({
        fen: activeFen,
        depth: 6,
        multiPv: 2,
        skillLevel: 20,
      });
      if (!mountedRef.current || hintRequestIdRef.current !== reqId) {
        return;
      }
      if (!result.bestMove) {
        setHintArrows([]);
        onNotify(t.toasts.engineNoMoves, 'info');
        return;
      }
      const nextHintArrows: ArrowHint[] =
        result.bestMove.length >= 4
          ? [
              {
                from: result.bestMove.slice(0, 2),
                to: result.bestMove.slice(2, 4),
                color: 'green',
              },
            ]
          : [];
      setHintArrows(nextHintArrows);
      const bestSan = uciToSan(activeFen, result.bestMove);
      onNotify(t.toasts.engineHint(bestSan, result.bestMove), 'info');
      const summary = analyzePosition(activeFen, result);
      const facts = positionSummaryToBackendFacts(
        summary,
        gameState.selectedSquare,
        nextHintArrows,
      );
      void requestAndAttachCoachCard({
        target: 'card',
        id: `hint-${Date.now()}`,
        kind: 'hint',
        request: {
          fen: activeFen,
          moveSan: bestSan ?? result.bestMove,
          actor: 'player',
          trigger: 'hint',
          persona,
          lang,
          level: displayLevel,
          tacticalFacts: facts,
        },
      });
    } catch {
      if (mountedRef.current && hintRequestIdRef.current === reqId) {
        onNotify(t.toasts.engineError, 'error');
      }
    } finally {
      if (mountedRef.current && hintRequestIdRef.current === reqId) {
        setIsAnalyzingHint(false);
      }
    }
  };

  const handleWhyClick = async () => {
    if (isAskingWhy) {
      return;
    }
    setIsAskingWhy(true);
    try {
      const targetFen = latestHistoryEntry ? latestHistoryEntry.afterFen : activeFen;
      const targetMoveSan = latestHistoryEntry ? latestHistoryEntry.moveSan : 'Start';
      const targetActor = latestHistoryEntry ? latestHistoryEntry.playedBy : 'player';
      const targetFacts: BackendTacticalFactsPayload = latestHistoryEntry
        ? toBackendTacticalFacts(latestHistoryEntry.facts)
        : positionSummaryToBackendFacts(tacticalSummary, gameState.selectedSquare);

      await requestAndAttachCoachCard({
        target: 'card',
        id: `why-${Date.now()}`,
        kind: 'why',
        request: {
          fen: targetFen,
          moveSan: targetMoveSan,
          actor: targetActor,
          trigger: 'why',
          persona,
          lang,
          level: displayLevel,
          tacticalFacts: targetFacts,
        },
      });
      onNotify(t.toasts.coachExplained, 'info');
    } finally {
      if (mountedRef.current) {
        setIsAskingWhy(false);
      }
    }
  };

  const updateCardById = useCallback(
    (cardId: string, updater: (prev: CoachCommentCard) => CoachCommentCard) => {
      if (cardId === 'welcome') {
        setWelcomeState((prev) => {
          const base: CoachCommentCard = {
            id: 'welcome',
            kind: 'welcome',
            moveSan: 'Start',
            fen: activeFen,
            level: displayLevel,
            actor: 'ai',
            trigger: 'why',
            persona,
            lang,
            mode: 'fallback',
            text:
              route.mode === 'rapid_training'
                ? t.rapid.welcomeText(route.tc, route.level, BOT_LEVEL_ELO_LABELS[route.level])
                : t.coachWelcome[persona],
            simplerText:
              prev.simplerTextOverride ??
              (route.mode === 'rapid_training'
                ? t.rapid.welcomeSimpler
                : t.coachWelcomeSimpler[persona]),
            arrows: tacticalSummary.arrows,
            simplerExpanded: prev.simplerExpanded,
            reactions: prev.reactions,
          };
          const updated = updater(base);
          return {
            simplerExpanded: updated.simplerExpanded,
            simplerTextOverride: updated.simplerText,
            reactions: updated.reactions,
          };
        });
        return;
      }

      if (blunderCard && blunderCard.id === cardId) {
        setBlunderCard((prev) => (prev ? updater(prev) : prev));
        return;
      }

      if (aiCommentByFeedId[cardId]) {
        setAiCommentByFeedId((prev) => {
          const existing = prev[cardId];
          if (!existing) {
            return prev;
          }
          return { ...prev, [cardId]: updater(existing) };
        });
        return;
      }

      setCoachCards((prev) =>
        prev.map((item) =>
          item.card.id === cardId ? { ...item, card: updater(item.card) } : item,
        ),
      );
    },
    [
      activeFen,
      aiCommentByFeedId,
      blunderCard,
      displayLevel,
      lang,
      persona,
      route,
      t,
      tacticalSummary.arrows,
    ],
  );

  const handleReact = async (card: CoachCommentCard, reaction: FeedbackReaction) => {
    const nextActive = !card.reactions[reaction];
    updateCardById(card.id, (current) => ({
      ...current,
      simplerExpanded: reaction === 'simpler' ? nextActive : current.simplerExpanded,
      reactions: {
        ...current.reactions,
        [reaction]: nextActive,
      },
    }));

    if (reaction === 'arrows' && !nextActive) {
      setCoachArrows([]);
      return;
    }
    if (!nextActive) {
      return;
    }

    if (reaction === 'simpler' && !card.simplerText && card.tacticalFacts) {
      try {
        const res = await api.requestCoachComment({
          fen: card.fen,
          moveSan: card.moveSan,
          actor: card.actor,
          trigger: 'simpler',
          persona,
          lang,
          level: card.level,
          tacticalFacts: card.tacticalFacts,
        });
        if (mountedRef.current && res.simplerText) {
          updateCardById(card.id, (current) => ({
            ...current,
            simplerExpanded: true,
            simplerText: res.simplerText,
          }));
        }
      } catch {
        // Keep optimistic expansion
      }
    }

    if (reaction === 'arrows') {
      const arrowsToShow = card.arrows.length > 0 ? card.arrows : tacticalSummary.arrows;
      if (arrowsToShow.length > 0) {
        setCoachArrows([...arrowsToShow]);
        if (!visualAids.arrows) {
          onToggleVisualAid('arrows');
        }
        onNotify(t.toasts.coachArrowsShown, 'info');
      } else {
        onNotify(t.toasts.coachArrowsNone, 'info');
      }
    }

    try {
      await api.submitFeedbackReaction({
        gameId: gameIdRef.current,
        fen: card.fen,
        moveSan: card.moveSan,
        persona,
        lang,
        coachText: card.text,
        reaction,
      });
      if (mountedRef.current) {
        onNotify(t.toasts.reactionSaved(t.reactionLabels[reaction]), 'success');
      }
    } catch {
      if (mountedRef.current) {
        onNotify(t.toasts.reactionError, 'error');
      }
    }
  };

  const handleToggleDeliveryMode = () => {
    const nextMode: CoachDeliveryMode = deliveryMode === 'live' ? 'debrief' : 'live';
    setDeliveryMode(nextMode);
    if (nextMode === 'live') {
      setDeferredDebriefCount(0);
    }
    onNotify(t.toasts.deliveryModeChanged(nextMode), 'info');
  };

  const handleRewind = () => {
    const rewoundSan =
      gameState.pendingBlunder?.playedMoveSan ??
      gameState.history[gameState.history.length - 1]?.moveSan ??
      null;
    const ok = store.rewind();
    if (ok) {
      setBlunderCard(null);
      setCoachArrows([]);
      activeSoundFx.play('move');
      onNotify(t.toasts.rewindSuccess(rewoundSan), 'info');
    } else {
      onNotify(t.toasts.rewindUnavailable, 'info');
    }
  };

  const handleNewGame = () => {
    setHintArrows([]);
    resetCoachSessionState(route);
    store.resetGame();
    if (route.mode === 'rapid_training') {
      onNotify(t.toasts.rapidStarted(route.tc, route.level), 'info');
    } else {
      onNotify(t.toasts.newGameStarted, 'info');
    }
  };

  const handleToggleRapidTc = () => {
    if (route.mode !== 'rapid_training') {
      return;
    }
    const nextTc: RapidTimeControl = route.tc === '15+10' ? '10+5' : '15+10';
    setHintArrows([]);
    onNavigate({
      name: 'play',
      mode: 'rapid_training',
      tc: nextTc,
      level: route.level,
      ...(route.checkin ? { checkin: route.checkin } : {}),
    });
    onNotify(t.toasts.rapidTimeControlChanged(nextTc), 'info');
  };

  const handleToggleRapidPause = () => {
    const current = rapidClockRef.current;
    if (!current || current.flaggedSide !== null || gameState.status === 'game_over') {
      return;
    }
    lastClockTickAtRef.current = Date.now();
    const next = current.running ? pauseRapidClock(current) : resumeRapidClock(current);
    rapidClockRef.current = next;
    setRapidClock(next);
    onNotify(t.toasts.rapidClockPaused(!next.running), 'info');
  };

  const handleResignRapid = () => {
    if (route.mode !== 'rapid_training' || gameState.status === 'game_over') {
      return;
    }
    const resignedAt = store.resignGame();
    if (resignedAt === null) {
      return;
    }
    if (rapidClockRef.current) {
      const paused = pauseRapidClock(rapidClockRef.current);
      rapidClockRef.current = paused;
      setRapidClock(paused);
    }
    activeSoundFx.play('blunder');
    if (resignedAt < 15) {
      onNotify(t.toasts.rapidResignedEarly(resignedAt), 'warning');
    } else {
      onNotify(t.toasts.rapidResigned(resignedAt), 'info');
    }
  };

  const handleFinishGame = async () => {
    if (isFinishingGame) {
      return;
    }
    setIsFinishingGame(true);
    try {
      const computed = extractScorecardFromGame({
        mode: gameState.mode,
        level: displayLevel,
        history: gameState.history,
        blundersRewound: gameState.blundersRewound,
        blundersNotRewound: gameState.blundersNotRewound,
        feed: gameState.feed,
        lang,
      });
      const isRapid = route.mode === 'rapid_training';
      const movesCount = Math.ceil(gameState.history.length / 2);
      const resolvedResult: GameResult | null =
        gameState.resignedAtMove !== null
          ? 'loss'
          : computed.outcome === 'white_win'
            ? 'win'
            : computed.outcome === 'black_win'
              ? 'loss'
              : computed.outcome === 'draw'
                ? 'draw'
                : null;
      const minClockRemainingSec =
        isRapid && rapidClockRef.current
          ? getMinClockRemainingSec(rapidClockRef.current)
          : null;
      const durationSec =
        isRapid && rapidClockRef.current
          ? getElapsedDurationSec(rapidClockRef.current)
          : null;

      const saved = await api.saveGame({
        ...(serverGameIdRef.current ? { gameId: serverGameIdRef.current } : {}),
        mode: gameState.mode,
        etudeId: null,
        level: displayLevel,
        timeControl: isRapid ? route.tc : null,
        result: resolvedResult,
        movesCount,
        resignedAtMove: gameState.resignedAtMove,
        minClockRemainingSec,
        durationSec,
        pgn: computed.pgn,
        scores5d: computed.scores5d,
        highlightMove: computed.highlightMove,
        turningPoint: computed.turningPoint,
      });
      if (!mountedRef.current) {
        return;
      }
      if (saved.newlyUnlockedBadges && saved.newlyUnlockedBadges.length > 0) {
        onBadgesUnlocked?.(saved.newlyUnlockedBadges);
      } else {
        onRefreshGamification?.();
      }
      const rapidQualified =
        isRapid &&
        (saved.streakDelta?.rapidGameValid ??
          (movesCount >= 30 &&
            (gameState.resignedAtMove === null || gameState.resignedAtMove >= 15)));
      const customToast = isRapid
        ? {
            message: rapidQualified
              ? t.toasts.rapidSavedQualified(route.tc, movesCount)
              : t.toasts.rapidSavedUnqualified(route.tc, movesCount),
            tone: (rapidQualified ? 'success' : 'info') as ToastTone,
          }
        : undefined;

      if (isRapid && move12Capture) {
        saveMove12Draft(saved.gameId, move12Capture);
      }

      if (onGameSaved) {
        onGameSaved(
          saved.gameId,
          computed.scores5d,
          debriefNotes,
          customToast,
          isRapid ? 'review' : undefined,
          isRapid ? move12Capture : null,
        );
      } else {
        onNotify(customToast?.message ?? t.toasts.gameSaved, customToast?.tone ?? 'success');
        onNavigate(
          isRapid
            ? { name: 'scorecard', gameId: saved.gameId, tab: 'review' }
            : { name: 'scorecard', gameId: saved.gameId },
        );
      }
    } catch {
      if (mountedRef.current) {
        onNotify(t.toasts.gameSaveError, 'error');
      }
    } finally {
      if (mountedRef.current) {
        setIsFinishingGame(false);
      }
    }
  };

  const currentScenarioValue = getScenarioKey(route);

  const handleScenarioChange = (value: string) => {
    setHintArrows([]);
    if (value === 'sparring') {
      onNavigate({ name: 'play', mode: 'sparring', level: 1 });
      return;
    }
    if (value === 'rapid:15+10' || value === 'rapid:10+5') {
      const nextTc: RapidTimeControl = value === 'rapid:10+5' ? '10+5' : '15+10';
      const nextLevel: RapidLevel =
        route.mode === 'rapid_training' ? route.level : DEFAULT_RAPID_LEVEL;
      const nextCheckin = route.mode === 'rapid_training' ? route.checkin : undefined;
      onNavigate({
        name: 'play',
        mode: 'rapid_training',
        tc: nextTc,
        level: nextLevel,
        ...(nextCheckin ? { checkin: nextCheckin } : {}),
      });
      onNotify(t.toasts.rapidStarted(nextTc, nextLevel), 'info');
      return;
    }
  };

  const handleCycleLevel = () => {
    if (route.mode === 'rapid_training') {
      const nextLevel = ((route.level % 8) + 1) as RapidLevel;
      onNavigate({
        name: 'play',
        mode: 'rapid_training',
        tc: route.tc,
        level: nextLevel,
        ...(route.checkin ? { checkin: route.checkin } : {}),
      });
      onNotify(
        t.toasts.rapidLevelChanged(nextLevel, BOT_LEVEL_ELO_LABELS[nextLevel]),
        'info',
      );
      return;
    }
    const currentLevel: SparringLevel =
      route.mode === 'sparring' ? route.level : 1;
    const nextLevel = ((currentLevel % 3) + 1) as SparringLevel;
    onNavigate({ name: 'play', mode: 'sparring', level: nextLevel });
    onNotify(t.toasts.levelChanged(nextLevel), 'info');
  };

  const rapidMovesPlayed = Math.ceil(gameState.history.length / 2);
  const objectiveText =
    route.mode === 'rapid_training'
      ? t.rapid.objectiveLine(
          route.tc,
          route.level,
          BOT_LEVEL_ELO_LABELS[route.level],
          rapidMovesPlayed,
        )
      : t.sparringObjective;
  const isBusy =
    gameState.status === 'evaluating_player' ||
    gameState.status === 'ai_thinking';

  // Ensure every feed entry has a deterministic sequence number for newest-first interleaving
  const unseenIds: string[] = [];
  for (const entry of gameState.feed) {
    if (feedSeqMapRef.current[entry.id] === undefined) {
      unseenIds.push(entry.id);
    }
  }
  for (let i = unseenIds.length - 1; i >= 0; i -= 1) {
    seqRef.current += 1;
    feedSeqMapRef.current[unseenIds[i]] = seqRef.current;
  }

  const timeline: CoachTimelineEntry[] = [
    ...gameState.feed.map((entry) => ({
      seq: feedSeqMapRef.current[entry.id] ?? 0,
      kind: 'store' as const,
      storeEntry: entry,
    })),
    ...coachCards.map((item) => ({
      seq: item.seq,
      kind: 'coach' as const,
      coachCard: item.card,
    })),
  ].sort((a, b) => b.seq - a.seq);

  const welcomeCard: CoachCommentCard = {
    id: 'welcome',
    kind: 'welcome',
    moveSan: 'Start',
    fen: activeFen,
    level: displayLevel,
    actor: 'ai',
    trigger: 'why',
    persona,
    lang,
    mode: 'fallback',
    text:
      route.mode === 'rapid_training'
        ? t.rapid.welcomeText(route.tc, route.level, BOT_LEVEL_ELO_LABELS[route.level])
        : t.coachWelcome[persona],
    simplerText:
      welcomeState.simplerTextOverride ??
      (route.mode === 'rapid_training'
        ? t.rapid.welcomeSimpler
        : t.coachWelcomeSimpler[persona]),
    arrows: tacticalSummary.arrows,
    simplerExpanded: welcomeState.simplerExpanded,
    reactions: welcomeState.reactions,
  };

  const isPortrait = usePortraitLayout();
  const materialText = t.formatMaterialBalance(tacticalSummary.materialBalance);
  const materialRatioPct = Math.max(
    8,
    Math.min(92, 50 + tacticalSummary.materialBalance * 5),
  );
  const activeRapidClock = route.mode === 'rapid_training' ? rapidClock : null;
  const showInlineAdPill =
    visualAids.ad &&
    inspectedControl !== null &&
    (inspectedControl.occupant !== null ||
      inspectedControl.attackers > 0 ||
      inspectedControl.defenders > 0);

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
              onChange={(event) => handleScenarioChange(event.target.value)}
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
              onClick={handleCycleLevel}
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
                    onClearSelection={() => store.clearSelection()}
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
              onTapSquare={(sq) => store.tapSquare(sq)}
              onClearSelection={() => store.clearSelection()}
              suppressEscape={move12ModalOpen}
              hideAdPill={isPortrait}
            />
          </section>

          <CoachCorner
            t={t}
            persona={persona}
            route={route}
            gameState={gameState}
            displayLevel={displayLevel}
            rapidClock={route.mode === 'rapid_training' ? rapidClock : null}
            objectiveText={objectiveText}
            isBusy={isBusy}
            isAnalyzingHint={isAnalyzingHint}
            isAskingWhy={isAskingWhy}
            isFinishingGame={isFinishingGame}
            deliveryMode={deliveryMode}
            deferredDebriefCount={deferredDebriefCount}
            timeline={timeline}
            aiCommentByFeedId={aiCommentByFeedId}
            blunderCard={blunderCard}
            welcomeCard={welcomeCard}
            onToggleDeliveryMode={handleToggleDeliveryMode}
            onHint={() => {
              void handleHintClick();
            }}
            onWhy={() => {
              void handleWhyClick();
            }}
            onRewind={handleRewind}
            onKeepBlunder={() => {
              void store.keepBlunderAndContinue();
            }}
            onNewGame={handleNewGame}
            onFinishGame={() => {
              void handleFinishGame();
            }}
            onToggleRapidTc={handleToggleRapidTc}
            onToggleRapidPause={handleToggleRapidPause}
            onResignRapid={handleResignRapid}
            move12Enabled={move12Enabled}
            move12TriggerMove={move12TriggerMove}
            move12Capture={move12Capture}
            move12Triggered={move12Triggered}
            onToggleMove12={handleToggleMove12}
            onChangeMove12TriggerMove={handleChangeMove12TriggerMove}
            onOpenMove12Modal={handleOpenMove12Modal}
            onReact={(card, reaction) => {
              void handleReact(card, reaction);
            }}
            gamificationSummary={gamificationSummary}
            onOpenSettings={onOpenSettings}
          />
        </div>
      </div>

      <Move12CheckInModal
        t={t}
        isOpen={move12ModalOpen}
        triggerMove={move12TriggerMove}
        currentMove={Math.max(move12TriggerMove, completedFullMoves)}
        currentFen={activeFen}
        initialCapture={move12Capture}
        onSubmit={handleMove12Submit}
        onDismiss={handleMove12Dismiss}
      />
    </main>
  );
}
