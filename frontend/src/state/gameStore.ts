import { Chess, type Square } from 'chess.js';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import {
  evaluatePlayerBlunder,
  selectCalibratedEngineMove,
  type BlunderReason,
} from '../domain/calibrator';
import type {
  ArrowHint,
  EngineAnalysisResult,
  MoveTacticalFacts,
  SquareCoord,
  TacticalMotif,
} from '../domain/chessTypes';
import {
  analyzeMoveTacticalFacts,
  getLegalMovesForSquare,
  STANDARD_START_FEN,
  validateAndApplyMove,
} from '../domain/tacticalFacts';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import type { AppRoute, PlayMode, RapidTimeControl } from '../shared/routes';
import type { BotLevel } from '../shared/types';

export type GameStatus =
  | 'idle'
  | 'evaluating_player'
  | 'blunder_alert'
  | 'ai_thinking'
  | 'game_over';

export interface MoveHistoryRecord {
  ply: number;
  playedBy: 'player' | 'ai';
  beforeFen: string;
  afterFen: string;
  moveUci: string;
  moveSan: string;
  from: SquareCoord;
  to: SquareCoord;
  facts: MoveTacticalFacts;
}

export interface PendingBlunderState {
  preBlunderFen: string;
  blunderFen: string;
  playedMoveSan: string;
  playedMoveUci: string;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  cpDelta: number;
  reasons: BlunderReason[];
  hangingSquares: SquareCoord[];
  arrows: ArrowHint[];
}

export type GameOverReason = 'checkmate' | 'draw' | 'timeout' | 'resignation';

export type GameFeedEntry =
  | {
      id: string;
      kind: 'ai_move';
      moveSan: string;
      moveUci: string;
      level: BotLevel;
      motif: TacticalMotif;
    }
  | {
      id: string;
      kind: 'rewind';
      moveSan: string | null;
      restoredPly: number;
    }
  | {
      id: string;
      kind: 'game_over';
      outcome: 'white_win' | 'black_win' | 'draw';
      reason?: GameOverReason;
    }
  | {
      id: string;
      kind: 'error';
      message: string;
    };

export interface GameState {
  mode: PlayMode;
  level: BotLevel;
  timeControl: RapidTimeControl | null;
  fen: string;
  status: GameStatus;
  selectedSquare: SquareCoord | null;
  legalTargets: SquareCoord[];
  lastMove: { from: SquareCoord; to: SquareCoord } | null;
  history: MoveHistoryRecord[];
  pendingBlunder: PendingBlunderState | null;
  feed: GameFeedEntry[];
  blundersDetected: number;
  blundersRewound: number;
  blundersNotRewound: number;
  resignedAtMove: number | null;
  gameOverReason: GameOverReason | null;
  canRewind: boolean;
  errorMessage: string | null;
}

export type GameStoreEvent =
  | {
      type: 'blunder_detected';
      blunder: PendingBlunderState;
      record: MoveHistoryRecord;
      level: BotLevel;
    }
  | { type: 'engine_error'; message: string }
  | {
      type: 'move_committed';
      side: 'w' | 'b';
      ply: number;
    }
  | {
      type: 'move_played';
      playedBy: 'player' | 'ai';
      captured: boolean;
      isCheckmate: boolean;
      record: MoveHistoryRecord;
      level: BotLevel;
      feedEntryId?: string;
    };

export interface GameStoreOptions {
  engine: ChessEnginePort;
  initialRoute: Extract<AppRoute, { name: 'play' }>;
  rng?: () => number;
  evalDepth?: number;
  onEvent?: (event: GameStoreEvent) => void;
}

const DEFAULT_EVAL_DEPTH = 5;
const MAX_EVAL_CACHE_SIZE = 64;

function computeCanRewind(
  mode: PlayMode,
  status: GameStatus,
  historyLength: number,
  pendingBlunder: PendingBlunderState | null,
): boolean {
  if (mode === 'rapid_training') {
    return false;
  }
  if (status === 'evaluating_player' || status === 'ai_thinking') {
    return false;
  }
  return pendingBlunder !== null || historyLength > 0;
}

function createInitialState(route: Extract<AppRoute, { name: 'play' }>): GameState {
  const mode: PlayMode = route.mode;
  const level: BotLevel = route.level;
  const timeControl: RapidTimeControl | null =
    route.mode === 'rapid_training' ? route.tc : null;

  return {
    mode,
    level,
    timeControl,
    fen: STANDARD_START_FEN,
    status: 'idle',
    selectedSquare: null,
    legalTargets: [],
    lastMove: null,
    history: [],
    pendingBlunder: null,
    feed: [],
    blundersDetected: 0,
    blundersRewound: 0,
    blundersNotRewound: 0,
    resignedAtMove: null,
    gameOverReason: null,
    canRewind: false,
    errorMessage: null,
  };
}

function getGameOverOutcome(
  chess: Chess,
  lastMover: 'player' | 'ai',
): 'white_win' | 'black_win' | 'draw' {
  if (chess.isCheckmate()) {
    return lastMover === 'player' ? 'white_win' : 'black_win';
  }
  return 'draw';
}

export class GameStore {
  private readonly engine: ChessEnginePort;
  private readonly rng: () => number;
  private readonly evalDepth: number;
  private readonly listeners = new Set<() => void>();
  private readonly evalCache = new Map<string, EngineAnalysisResult>();
  private onEvent?: (event: GameStoreEvent) => void;
  private state: GameState;
  private generationId = 0;
  private feedCounter = 0;

  constructor(options: GameStoreOptions) {
    this.engine = options.engine;
    this.rng = options.rng ?? Math.random;
    this.evalDepth = options.evalDepth ?? DEFAULT_EVAL_DEPTH;
    this.onEvent = options.onEvent;
    this.state = createInitialState(options.initialRoute);
  }

  setEventListener(listener: ((event: GameStoreEvent) => void) | undefined): void {
    this.onEvent = listener;
  }

  readonly getSnapshot = (): GameState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emitChange(): void {
    for (const listener of [...this.listeners]) {
      listener();
    }
  }

  private updateState(partial: Partial<GameState>): void {
    const next: GameState = {
      ...this.state,
      ...partial,
    };
    next.canRewind = computeCanRewind(
      next.mode,
      next.status,
      next.history.length,
      next.pendingBlunder,
    );
    this.state = next;
    this.emitChange();
  }

  private nextFeedId(prefix: string): string {
    this.feedCounter += 1;
    return `${prefix}-${this.feedCounter}`;
  }

  private cacheEvaluation(fen: string, result: EngineAnalysisResult): void {
    if (this.evalCache.has(fen)) {
      this.evalCache.delete(fen);
    } else if (this.evalCache.size >= MAX_EVAL_CACHE_SIZE) {
      const oldestKey = this.evalCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.evalCache.delete(oldestKey);
      }
    }
    this.evalCache.set(fen, result);
  }

  private async analyzeFullStrength(
    fen: string,
    generation: number,
  ): Promise<EngineAnalysisResult | undefined> {
    const cached = this.evalCache.get(fen);
    if (cached) {
      return cached;
    }
    const chess = new Chess(fen);
    if (chess.moves().length === 0) {
      return undefined;
    }
    const result = await this.engine.analyze({
      fen,
      depth: this.evalDepth,
      multiPv: 1,
      skillLevel: 20,
    });
    if (generation === this.generationId) {
      this.cacheEvaluation(fen, result);
    }
    return result;
  }

  private cancelInFlightWork(): void {
    this.generationId += 1;
    if (
      this.state.status === 'evaluating_player' ||
      this.state.status === 'ai_thinking'
    ) {
      this.engine.stop();
    }
  }

  syncRoute(route: Extract<AppRoute, { name: 'play' }>): void {
    if (route.mode === 'sparring' && this.state.mode === 'sparring') {
      if (this.state.level !== route.level) {
        this.updateState({ level: route.level });
      }
      return;
    }

    if (
      route.mode === 'rapid_training' &&
      this.state.mode === 'rapid_training' &&
      this.state.timeControl === route.tc
    ) {
      if (this.state.level !== route.level) {
        this.updateState({ level: route.level });
      }
      return;
    }

    this.cancelInFlightWork();
    this.state = createInitialState(route);
    this.emitChange();
  }

  resetGame(): void {
    this.cancelInFlightWork();
    if (this.state.mode === 'rapid_training') {
      this.state = createInitialState({
        name: 'play',
        mode: 'rapid_training',
        tc: this.state.timeControl ?? '15+10',
        level: this.state.level,
      });
      this.emitChange();
      return;
    }
    const sparringLevel = (
      this.state.level === 2 || this.state.level === 3 ? this.state.level : 1
    ) as 1 | 2 | 3;
    this.state = createInitialState({
      name: 'play',
      mode: 'sparring',
      level: sparringLevel,
    });
    this.emitChange();
  }

  resignGame(): number | null {
    if (
      (this.state.mode !== 'sparring' && this.state.mode !== 'rapid_training') ||
      this.state.status === 'game_over'
    ) {
      return null;
    }
    this.cancelInFlightWork();
    const fullMove = Math.max(1, Math.ceil(this.state.history.length / 2));
    this.updateState({
      status: 'game_over',
      selectedSquare: null,
      legalTargets: [],
      pendingBlunder: null,
      resignedAtMove: fullMove,
      gameOverReason: 'resignation',
      errorMessage: null,
      feed: [
        {
          id: this.nextFeedId('over'),
          kind: 'game_over',
          outcome: 'black_win',
          reason: 'resignation',
        },
        ...this.state.feed,
      ],
    });
    return fullMove;
  }

  declareFlag(flaggedSide: 'w' | 'b'): boolean {
    if (
      this.state.mode !== 'rapid_training' ||
      this.state.status === 'game_over'
    ) {
      return false;
    }
    this.cancelInFlightWork();
    const outcome = flaggedSide === 'w' ? 'black_win' : 'white_win';
    this.updateState({
      status: 'game_over',
      selectedSquare: null,
      legalTargets: [],
      pendingBlunder: null,
      gameOverReason: 'timeout',
      errorMessage: null,
      feed: [
        {
          id: this.nextFeedId('over'),
          kind: 'game_over',
          outcome,
          reason: 'timeout',
        },
        ...this.state.feed,
      ],
    });
    return true;
  }

  clearSelection(): void {
    if (this.state.selectedSquare === null && this.state.legalTargets.length === 0) {
      return;
    }
    this.updateState({
      selectedSquare: null,
      legalTargets: [],
    });
  }

  tapSquare(square: SquareCoord): void {
    if (this.state.status !== 'idle') {
      return;
    }

    const { selectedSquare, legalTargets, fen } = this.state;
    if (selectedSquare && legalTargets.includes(square)) {
      void this.submitPlayerMove(selectedSquare, square);
      return;
    }

    const chess = new Chess(fen);
    const occupant = chess.get(square as Square);
    if (occupant && occupant.color === 'w' && chess.turn() === 'w') {
      if (selectedSquare === square) {
        this.updateState({
          selectedSquare: null,
          legalTargets: [],
        });
        return;
      }
      const moves = getLegalMovesForSquare(fen, square);
      const targets = [...new Set(moves.map((m) => m.to))];
      this.updateState({
        selectedSquare: square,
        legalTargets: targets,
      });
      return;
    }

    const nextSelected = selectedSquare === square ? null : square;
    this.updateState({
      selectedSquare: nextSelected,
      legalTargets: [],
    });
  }

  async submitPlayerMove(
    from: SquareCoord,
    to: SquareCoord,
    promotion?: 'q' | 'r' | 'b' | 'n',
  ): Promise<boolean> {
    const isPlayableMatch =
      this.state.mode === 'sparring' || this.state.mode === 'rapid_training';
    if (!isPlayableMatch || this.state.status !== 'idle') {
      return false;
    }

    const preMoveFen = this.state.fen;
    const preChess = new Chess(preMoveFen);
    if (preChess.turn() !== 'w' || preChess.isGameOver()) {
      return false;
    }

    const movingPiece = preChess.get(from as Square);
    const effectivePromotion =
      promotion ??
      (movingPiece?.type === 'p' && to[1] === '8' ? 'q' : undefined);

    const uciCandidate = `${from}${to}${effectivePromotion ?? ''}`;
    const applied = validateAndApplyMove(preMoveFen, uciCandidate);
    if (!applied) {
      return false;
    }

    const generation = this.generationId;
    const afterChess = new Chess(applied.afterFen);
    const nextPly = this.state.history.length + 1;

    this.onEvent?.({
      type: 'move_committed',
      side: 'w',
      ply: nextPly,
    });

    if (afterChess.isGameOver()) {
      const facts = analyzeMoveTacticalFacts({
        beforeFen: preMoveFen,
        move: applied.moveUci,
      });
      const record: MoveHistoryRecord = {
        ply: nextPly,
        playedBy: 'player',
        beforeFen: preMoveFen,
        afterFen: applied.afterFen,
        moveUci: applied.moveUci,
        moveSan: applied.moveSan,
        from: applied.from,
        to: applied.to,
        facts,
      };
      const outcome = getGameOverOutcome(afterChess, 'player');
      const reason: GameOverReason = afterChess.isCheckmate() ? 'checkmate' : 'draw';
      this.updateState({
        fen: applied.afterFen,
        status: 'game_over',
        selectedSquare: null,
        legalTargets: [],
        lastMove: { from: applied.from, to: applied.to },
        history: [...this.state.history, record],
        pendingBlunder: null,
        gameOverReason: reason,
        errorMessage: null,
        feed: [
          {
            id: this.nextFeedId('over'),
            kind: 'game_over',
            outcome,
            reason,
          },
          ...this.state.feed,
        ],
      });
      this.onEvent?.({
        type: 'move_played',
        playedBy: 'player',
        captured: applied.captured !== null,
        isCheckmate: afterChess.isCheckmate(),
        record,
        level: this.state.level,
      });
      return true;
    }

    const prevLastMove = this.state.lastMove;
    this.updateState({
      fen: applied.afterFen,
      status: 'evaluating_player',
      selectedSquare: null,
      legalTargets: [],
      lastMove: { from: applied.from, to: applied.to },
      pendingBlunder: null,
      errorMessage: null,
    });

    let engineBefore: EngineAnalysisResult | undefined;
    let engineAfter: EngineAnalysisResult | undefined;
    try {
      engineBefore = await this.analyzeFullStrength(preMoveFen, generation);
      if (generation !== this.generationId) {
        return true;
      }
      engineAfter = await this.analyzeFullStrength(applied.afterFen, generation);
    } catch (err) {
      if (generation !== this.generationId) {
        return true;
      }
      const message =
        err instanceof Error ? err.message : 'Engine evaluation failed';
      this.updateState({
        fen: preMoveFen,
        lastMove: prevLastMove,
      });
      this.handleEngineFailure(message);
      return true;
    }

    if (generation !== this.generationId) {
      return true;
    }

    const facts = analyzeMoveTacticalFacts({
      beforeFen: preMoveFen,
      move: applied.moveUci,
      engineBefore,
      engineAfter,
    });

    const record: MoveHistoryRecord = {
      ply: this.state.history.length + 1,
      playedBy: 'player',
      beforeFen: preMoveFen,
      afterFen: applied.afterFen,
      moveUci: applied.moveUci,
      moveSan: applied.moveSan,
      from: applied.from,
      to: applied.to,
      facts,
    };

    const blunder = evaluatePlayerBlunder({
      facts,
      engineBefore,
      engineAfter,
    });

    if (blunder.isBlunder && this.state.mode === 'sparring') {
      const pendingBlunder: PendingBlunderState = {
        preBlunderFen: preMoveFen,
        blunderFen: applied.afterFen,
        playedMoveSan: applied.moveSan,
        playedMoveUci: applied.moveUci,
        bestMoveUci: blunder.bestMoveUci,
        bestMoveSan: blunder.bestMoveSan,
        cpDelta: blunder.cpDelta,
        reasons: blunder.reasons,
        hangingSquares: blunder.hangingValuableSquares,
        arrows: blunder.arrows,
      };
      this.updateState({
        history: [...this.state.history, record],
        pendingBlunder,
        status: 'blunder_alert',
        blundersDetected: this.state.blundersDetected + 1,
      });
      this.onEvent?.({
        type: 'blunder_detected',
        blunder: pendingBlunder,
        record,
        level: this.state.level,
      });
      return true;
    }

    this.updateState({
      history: [...this.state.history, record],
      status: 'ai_thinking',
      blundersDetected: blunder.isBlunder
        ? this.state.blundersDetected + 1
        : this.state.blundersDetected,
      blundersNotRewound: blunder.isBlunder
        ? this.state.blundersNotRewound + 1
        : this.state.blundersNotRewound,
    });
    this.onEvent?.({
      type: 'move_played',
      playedBy: 'player',
      captured: applied.captured !== null,
      isCheckmate: false,
      record,
      level: this.state.level,
    });

    await this.runAiReply(applied.afterFen, generation);
    return true;
  }

  async keepBlunderAndContinue(): Promise<void> {
    if (
      this.state.mode !== 'sparring' ||
      this.state.status !== 'blunder_alert' ||
      !this.state.pendingBlunder
    ) {
      return;
    }

    const generation = this.generationId;
    const fen = this.state.fen;
    this.updateState({
      pendingBlunder: null,
      status: 'ai_thinking',
      blundersNotRewound: this.state.blundersNotRewound + 1,
      errorMessage: null,
    });

    await this.runAiReply(fen, generation);
  }

  rewind(): boolean {
    if (this.state.mode === 'rapid_training') {
      return false;
    }
    if (
      this.state.status === 'evaluating_player' ||
      this.state.status === 'ai_thinking'
    ) {
      return false;
    }

    if (this.state.pendingBlunder) {
      const blunder = this.state.pendingBlunder;
      const nextHistory = this.state.history.slice(0, -1);
      const prevMove = nextHistory[nextHistory.length - 1] ?? null;
      this.updateState({
        fen: blunder.preBlunderFen,
        status: 'idle',
        selectedSquare: null,
        legalTargets: [],
        lastMove: prevMove ? { from: prevMove.from, to: prevMove.to } : null,
        history: nextHistory,
        pendingBlunder: null,
        blundersRewound: this.state.blundersRewound + 1,
        errorMessage: null,
        feed: [
          {
            id: this.nextFeedId('rewind'),
            kind: 'rewind',
            moveSan: blunder.playedMoveSan,
            restoredPly: nextHistory.length,
          },
          ...this.state.feed,
        ],
      });
      return true;
    }

    if (this.state.history.length === 0) {
      return false;
    }

    const nextHistory = [...this.state.history];
    if (nextHistory[nextHistory.length - 1]?.playedBy === 'ai') {
      nextHistory.pop();
    }
    const poppedPlayer = nextHistory.pop() ?? null;
    if (!poppedPlayer) {
      return false;
    }

    const prevMove = nextHistory[nextHistory.length - 1] ?? null;
    this.updateState({
      fen: poppedPlayer.beforeFen,
      status: 'idle',
      selectedSquare: null,
      legalTargets: [],
      lastMove: prevMove ? { from: prevMove.from, to: prevMove.to } : null,
      history: nextHistory,
      pendingBlunder: null,
      errorMessage: null,
      feed: [
        {
          id: this.nextFeedId('rewind'),
          kind: 'rewind',
          moveSan: poppedPlayer.moveSan,
          restoredPly: nextHistory.length,
        },
        ...this.state.feed,
      ],
    });
    return true;
  }

  private async runAiReply(fenForAi: string, generation: number): Promise<void> {
    const levelUsed = this.state.level;
    try {
      const selection = await selectCalibratedEngineMove(
        this.engine,
        fenForAi,
        levelUsed,
        this.rng,
      );
      if (generation !== this.generationId) {
        return;
      }

      if (!selection) {
        const chess = new Chess(fenForAi);
        if (chess.isGameOver()) {
          const outcome = getGameOverOutcome(chess, 'player');
          this.updateState({
            status: 'game_over',
            feed: [
              {
                id: this.nextFeedId('over'),
                kind: 'game_over',
                outcome,
              },
              ...this.state.feed,
            ],
          });
        } else {
          this.updateState({ status: 'idle' });
        }
        return;
      }

      const applied = validateAndApplyMove(fenForAi, selection.moveUci);
      if (!applied) {
        this.handleEngineFailure(
          `Engine suggested illegal move "${selection.moveUci}"`,
        );
        return;
      }

      const facts = analyzeMoveTacticalFacts({
        beforeFen: fenForAi,
        move: applied.moveUci,
      });

      const record: MoveHistoryRecord = {
        ply: this.state.history.length + 1,
        playedBy: 'ai',
        beforeFen: fenForAi,
        afterFen: applied.afterFen,
        moveUci: applied.moveUci,
        moveSan: applied.moveSan,
        from: applied.from,
        to: applied.to,
        facts,
      };

      const afterChess = new Chess(applied.afterFen);
      const isGameOver = afterChess.isGameOver();
      const aiFeedId = this.nextFeedId('ai');
      const nextFeed: GameFeedEntry[] = [
        {
          id: aiFeedId,
          kind: 'ai_move',
          moveSan: applied.moveSan,
          moveUci: applied.moveUci,
          level: levelUsed,
          motif: facts.motif,
        },
        ...this.state.feed,
      ];

      let nextGameOverReason: GameOverReason | null = this.state.gameOverReason;
      if (isGameOver) {
        nextGameOverReason = afterChess.isCheckmate() ? 'checkmate' : 'draw';
        nextFeed.unshift({
          id: this.nextFeedId('over'),
          kind: 'game_over',
          outcome: getGameOverOutcome(afterChess, 'ai'),
          reason: nextGameOverReason,
        });
      }

      this.onEvent?.({
        type: 'move_committed',
        side: 'b',
        ply: record.ply,
      });

      this.updateState({
        fen: applied.afterFen,
        status: isGameOver ? 'game_over' : 'idle',
        selectedSquare: null,
        legalTargets: [],
        lastMove: { from: applied.from, to: applied.to },
        history: [...this.state.history, record],
        pendingBlunder: null,
        gameOverReason: nextGameOverReason,
        errorMessage: null,
        feed: nextFeed,
      });
      this.onEvent?.({
        type: 'move_played',
        playedBy: 'ai',
        captured: applied.captured !== null,
        isCheckmate: afterChess.isCheckmate(),
        record,
        level: levelUsed,
        feedEntryId: aiFeedId,
      });
    } catch (err) {
      if (generation !== this.generationId) {
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Calibrated AI move failed';
      this.handleEngineFailure(message);
    }
  }

  private handleEngineFailure(message: string): void {
    this.updateState({
      status: 'idle',
      errorMessage: message,
      feed: [
        {
          id: this.nextFeedId('err'),
          kind: 'error',
          message,
        },
        ...this.state.feed,
      ],
    });
    this.onEvent?.({ type: 'engine_error', message });
  }
}

export function useGameStore(
  engine: ChessEnginePort,
  route: Extract<AppRoute, { name: 'play' }>,
  onEvent?: (event: GameStoreEvent) => void,
): { state: GameState; store: GameStore } {
  const storeRef = useRef<GameStore | null>(null);
  if (!storeRef.current) {
    storeRef.current = new GameStore({
      engine,
      initialRoute: route,
      onEvent,
    });
  }

  const store = storeRef.current;

  useEffect(() => {
    store.setEventListener(onEvent);
  }, [store, onEvent]);

  useEffect(() => {
    store.syncRoute(route);
  }, [store, route]);

  const state = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );

  return { state, store };
}
