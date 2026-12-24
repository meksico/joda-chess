import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { defaultApiAdapter } from '../adapters/httpApiAdapter';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
import {
  computeCapturedSinceStart,
  resolveActiveBoardArrows,
} from '../domain/boardGeometry';
import { BOT_LEVEL_ELO_LABELS } from '../domain/calibrator';
import type { ArrowHint, BackendTacticalFactsPayload } from '../domain/chessTypes';
import { getEtudeDefinition, getNextEtudeId } from '../domain/etudes';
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
  getElapsedDurationSec,
  getMinClockRemainingSec,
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
import { useDismissibleOverlay } from '../hooks/useDismissibleOverlay';
import type { ApiPort } from '../ports/apiPort';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import {
  DEFAULT_RAPID_LEVEL,
  ETUDE_IDS,
  type AppRoute,
  type EtudeId,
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
import { ArenaHudBar } from './ArenaHudBar';
import { ChessBoard } from './ChessBoard';
import { CoachCorner, type CoachTimelineEntry } from './CoachCorner';
import { Move12CheckInModal, type Move12DismissReason } from './Move12CheckInModal';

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
  solvedEtudes?: readonly EtudeId[];
  lastSavedGameId?: string | null;
  onEtudeSolved?: (id: EtudeId) => void;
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
  onOpenSettings?: () => void;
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
  if (route.mode === 'etude') {
    return `etude-${route.id}-${Date.now()}-${rand}`;
  }
  if (route.mode === 'rapid_training') {
    return `rapid-${route.tc}-${Date.now()}-${rand}`;
  }
  return `sparring-${Date.now()}-${rand}`;
}

function getScenarioKey(route: Extract<AppRoute, { name: 'play' }>): string {
  if (route.mode === 'etude') {
    return route.id;
  }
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
  solvedEtudes = [],
  lastSavedGameId = null,
  onEtudeSolved,
  onGameSaved,
  onNavigate,
  onToggleLang,
  onTogglePersona,
  onToggleVisualAid,
  onSignOut,
  onNotify,
  gamificationSummary = null,
  onOpenSettings,
  onBadgesUnlocked,
  onRefreshGamification,
}: PlayArenaShellProps) {
  const [aidsOpen, setAidsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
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
  const [etudeReactionState, setEtudeReactionState] = useState<CardReactionState>({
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

  const accountTriggerRef = useRef<HTMLButtonElement | null>(null);
  const accountPopoverRef = useRef<HTMLDivElement | null>(null);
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
          etudeId: targetRoute.mode === 'etude' ? targetRoute.id : null,
          level: targetRoute.mode === 'etude' ? 1 : targetRoute.level,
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
      setEtudeReactionState({ simplerExpanded: false, reactions: {} });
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
        case 'etude_solved':
          activeSoundFx.play('win');
          setEtudeReactionState({ simplerExpanded: false, reactions: {} });
          onEtudeSolved?.(event.etudeId);
          onNotify(t.toasts.etudeSolved(event.moveSan), 'success');
          break;
        case 'etude_trap':
          activeSoundFx.play('blunder');
          setEtudeReactionState({ simplerExpanded: false, reactions: {} });
          onNotify(t.toasts.etudeTrap(event.moveSan), 'warning');
          break;
        case 'etude_try_again':
          activeSoundFx.play(event.captured ? 'capture' : 'move');
          setEtudeReactionState({ simplerExpanded: false, reactions: {} });
          onNotify(t.toasts.etudeTryAgain(event.moveSan), 'info');
          break;
      }
    },
    [activeSoundFx, onEtudeSolved, onNotify, requestAndAttachCoachCard, t],
  );

  const etudeFen = route.mode === 'etude' ? t.etudes[route.id].fen : undefined;
  const { state: gameState, store } = useGameStore(
    activeEngine,
    route,
    etudeFen,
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

  const closeAids = useCallback(() => setAidsOpen(false), []);
  const closeAccount = useCallback(() => setAccountOpen(false), []);

  useDismissibleOverlay({
    isOpen: accountOpen,
    onClose: closeAccount,
    containerRef: accountPopoverRef,
    triggerRef: accountTriggerRef,
  });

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
  const initialScenarioFen =
    route.mode === 'etude' ? t.etudes[route.id].fen : STANDARD_START_FEN;
  const captured = useMemo(
    () => computeCapturedSinceStart(initialScenarioFen, activeFen),
    [initialScenarioFen, activeFen],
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
        etudeArrows: gameState.etudeAttempt?.arrows,
        tacticalSummary,
        lastAiMove,
        inspectedControl,
        showInspectionArrows: visualAids.ad,
      }),
    [
      gameState.pendingBlunder,
      gameState.etudeAttempt,
      coachArrows,
      hintArrows,
      tacticalSummary,
      lastAiMove,
      inspectedControl,
      visualAids.ad,
    ],
  );

  const displayLevel: BotLevel =
    route.mode === 'sparring' || route.mode === 'rapid_training' ? route.level : 1;

  const handleHintClick = async () => {
    if (route.mode === 'etude') {
      const etude = getEtudeDefinition(route.id);
      if (gameState.status === 'etude_retry') {
        store.resetEtude();
      }
      setHintArrows([...etude.hintArrows]);
      const bestSan = uciToSan(etude.fen, etude.hintMoveUci);
      onNotify(t.toasts.engineHint(bestSan, etude.hintMoveUci), 'info');
      const facts = positionSummaryToBackendFacts(
        analyzePosition(etude.fen),
        gameState.selectedSquare,
        etude.hintArrows,
      );
      facts.bestMove = etude.hintMoveUci;
      facts.bestMoveSan = bestSan;
      void requestAndAttachCoachCard({
        target: 'card',
        id: `hint-etude-${Date.now()}`,
        kind: 'hint',
        request: {
          fen: etude.fen,
          moveSan: bestSan ?? etude.hintMoveUci,
          actor: 'player',
          trigger: 'hint',
          persona,
          lang,
          level: 1,
          tacticalFacts: facts,
        },
      });
      return;
    }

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
              route.mode === 'etude'
                ? t.etudes[route.id].intro[persona]
                : route.mode === 'rapid_training'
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

      if (cardId === 'etude-result' && gameState.etudeAttempt) {
        setEtudeReactionState((prev) => {
          const base: CoachCommentCard = {
            id: 'etude-result',
            kind: 'etude',
            moveSan: gameState.etudeAttempt!.playedMoveSan,
            fen: activeFen,
            level: 1,
            actor: 'player',
            trigger: 'why',
            persona,
            lang,
            mode: 'fallback',
            text: t.etudeFeedback[gameState.etudeAttempt!.feedbackKey][persona],
            simplerText:
              prev.simplerTextOverride ??
              (route.mode === 'etude' ? t.etudes[route.id].objective : ''),
            arrows: gameState.etudeAttempt!.arrows,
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
      gameState.etudeAttempt,
      lang,
      persona,
      route,
      t,
      tacticalSummary.arrows,
    ],
  );

  const handleReact = async (card: CoachCommentCard, reaction: FeedbackReaction) => {
    updateCardById(card.id, (current) => ({
      ...current,
      simplerExpanded: reaction === 'simpler' ? true : current.simplerExpanded,
      reactions: {
        ...current.reactions,
        [reaction]: true,
      },
    }));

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
      gameState.etudeAttempt?.playedMoveSan ??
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

  const handleRetryEtude = () => {
    setHintArrows([]);
    setCoachArrows([]);
    setEtudeReactionState({ simplerExpanded: false, reactions: {} });
    store.resetEtude();
    onNotify(t.toasts.etudeReset, 'info');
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
        etudeId: gameState.etudeId,
        history: gameState.history,
        blundersRewound: gameState.blundersRewound,
        blundersNotRewound: gameState.blundersNotRewound,
        etudeAttempt: gameState.etudeAttempt,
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
        etudeId: gameState.etudeId,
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
    if ((ETUDE_IDS as readonly string[]).includes(value)) {
      onNavigate({ name: 'play', mode: 'etude', id: value as EtudeId });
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

  const nextEtudeId = route.mode === 'etude' ? getNextEtudeId(route.id) : null;
  const rapidMovesPlayed = Math.ceil(gameState.history.length / 2);
  const objectiveText =
    route.mode === 'etude'
      ? t.etudes[route.id].objective
      : route.mode === 'rapid_training'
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
      route.mode === 'etude'
        ? t.etudes[route.id].intro[persona]
        : route.mode === 'rapid_training'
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

  const etudeCard: CoachCommentCard | null =
    route.mode === 'etude' && gameState.etudeAttempt
      ? {
          id: 'etude-result',
          kind: 'etude',
          moveSan: gameState.etudeAttempt.playedMoveSan,
          fen: activeFen,
          level: 1,
          actor: 'player',
          trigger: 'why',
          persona,
          lang,
          mode: 'fallback',
          text: t.etudeFeedback[gameState.etudeAttempt.feedbackKey][persona],
          simplerText:
            etudeReactionState.simplerTextOverride ?? t.etudes[route.id].objective,
          arrows: gameState.etudeAttempt.arrows,
          simplerExpanded: etudeReactionState.simplerExpanded,
          reactions: etudeReactionState.reactions,
        }
      : null;

  return (
    <main
      id={ANCHORS.playArena}
      aria-label={t.playArenaAria}
      className="arena-shell"
    >
      <ArenaHudBar
        t={t}
        lang={lang}
        persona={persona}
        route={route}
        user={user}
        displayLevel={displayLevel}
        currentScenarioValue={currentScenarioValue}
        materialBalance={tacticalSummary.materialBalance}
        capturedByWhite={captured.capturedByWhite}
        visualAids={visualAids}
        solvedEtudes={solvedEtudes}
        rapidClock={route.mode === 'rapid_training' ? rapidClock : null}
        aidsOpen={aidsOpen}
        accountOpen={accountOpen}
        accountTriggerRef={accountTriggerRef}
        accountPopoverRef={accountPopoverRef}
        gamificationSummary={gamificationSummary}
        lastSavedGameId={lastSavedGameId}
        hasGameProgress={gameState.history.length > 0 || gameState.etudeAttempt !== null}
        onToggleAids={() => setAidsOpen((prev) => !prev)}
        onCloseAids={closeAids}
        onToggleAccount={() => setAccountOpen((prev) => !prev)}
        onCloseAccount={closeAccount}
        onScenarioChange={handleScenarioChange}
        onToggleVisualAid={onToggleVisualAid}
        onTogglePersona={onTogglePersona}
        onToggleLang={onToggleLang}
        onCycleLevel={handleCycleLevel}
        onNavigate={onNavigate}
        onFinishGame={() => {
          void handleFinishGame();
        }}
        onSignOut={onSignOut}
        onOpenSettings={onOpenSettings}
        onOpenRoadmap={() => onNavigate({ name: 'roadmap', phase: 'phase_1' })}
      />

      <div className="arena-stage">
        <div className="arena-stage__grid">
          <section className="arena-board-zone">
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
              suppressEscape={aidsOpen || accountOpen || move12ModalOpen}
            />
          </section>

          <CoachCorner
            t={t}
            persona={persona}
            route={route}
            gameState={gameState}
            solvedEtudes={solvedEtudes}
            displayLevel={displayLevel}
            rapidClock={route.mode === 'rapid_training' ? rapidClock : null}
            nextEtudeId={nextEtudeId}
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
            etudeCard={etudeCard}
            welcomeCard={welcomeCard}
            onToggleDeliveryMode={handleToggleDeliveryMode}
            onNavigate={onNavigate}
            onRetryEtude={handleRetryEtude}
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
