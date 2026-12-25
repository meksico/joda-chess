import { describe, expect, it, vi } from 'vitest';
import type { EngineAnalysisRequest, EngineAnalysisResult } from '../domain/chessTypes';
import { STANDARD_START_FEN } from '../domain/tacticalFacts';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import { GameStore, type GameStoreEvent } from './gameStore';

function createMockEngine(
  handler: (req: EngineAnalysisRequest) => Promise<EngineAnalysisResult> | EngineAnalysisResult,
): ChessEnginePort {
  return {
    init: vi.fn().mockResolvedValue(undefined),
    analyze: vi.fn((req) => Promise.resolve(handler(req))),
    stop: vi.fn(),
    terminate: vi.fn(),
    isReady: vi.fn().mockReturnValue(true),
  };
}

describe('GameStore (Street Sparring & Blunder Takeback)', () => {
  it('completes a player move, runs full-strength blunder eval, and plays calibrated AI reply', async () => {
    const calls: EngineAnalysisRequest[] = [];
    const engine = createMockEngine((req) => {
      calls.push(req);
      if (req.fen === STANDARD_START_FEN) {
        return {
          fen: req.fen,
          depth: req.depth,
          bestMove: 'e2e4',
          ponderMove: null,
          lines: [{ multipv: 1, depth: req.depth, scoreCp: 20, whiteScoreCp: 20, mateIn: null, pv: ['e2e4'], bestMove: 'e2e4' }],
          elapsedMs: 5,
        };
      }
      if (req.skillLevel === 20) {
        return {
          fen: req.fen,
          depth: req.depth,
          bestMove: 'e7e5',
          ponderMove: null,
          lines: [{ multipv: 1, depth: req.depth, scoreCp: -15, whiteScoreCp: 15, mateIn: null, pv: ['e7e5'], bestMove: 'e7e5' }],
          elapsedMs: 5,
        };
      }
      return {
        fen: req.fen,
        depth: req.depth,
        bestMove: 'c7c5',
        ponderMove: null,
        lines: [
          { multipv: 1, depth: req.depth, scoreCp: -15, whiteScoreCp: 15, mateIn: null, pv: ['e7e5'], bestMove: 'e7e5' },
          { multipv: 2, depth: req.depth, scoreCp: -18, whiteScoreCp: 18, mateIn: null, pv: ['c7c5'], bestMove: 'c7c5' },
        ],
        elapsedMs: 5,
      };
    });

    const store = new GameStore({
      engine,
      initialRoute: { name: 'play', mode: 'sparring', level: 1 },
      rng: () => 0.7,
    });

    store.tapSquare('e2');
    expect(store.getSnapshot().selectedSquare).toBe('e2');
    expect(store.getSnapshot().legalTargets).toContain('e4');

    const moved = await store.submitPlayerMove('e2', 'e4');
    expect(moved).toBe(true);

    const snap = store.getSnapshot();
    expect(snap.status).toBe('idle');
    expect(snap.history).toHaveLength(2);
    expect(snap.history[0].moveSan).toBe('e4');
    expect(snap.history[1].moveSan).toBe('c5');
    expect(snap.lastMove).toEqual({ from: 'c7', to: 'c5' });
    expect(snap.feed[0]).toMatchObject({ kind: 'ai_move', moveSan: 'c5', level: 1 });
    expect(calls[0].skillLevel).toBe(20);
    expect(calls[1].skillLevel).toBe(20);
    expect(calls[2]).toMatchObject({ depth: 4, multiPv: 4, skillLevel: 0 });
  });

  it('preserves active sparring board when difficulty level changes mid-game', async () => {
    const calls: EngineAnalysisRequest[] = [];
    const engine = createMockEngine((req) => {
      calls.push(req);
      if (req.skillLevel === 20) {
        return {
          fen: req.fen,
          depth: req.depth,
          bestMove: req.fen.includes(' w ') ? 'e2e4' : 'e7e5',
          ponderMove: null,
          lines: [{ multipv: 1, depth: req.depth, scoreCp: 10, whiteScoreCp: 10, mateIn: null, pv: ['e2e4'], bestMove: req.fen.includes(' w ') ? 'e2e4' : 'e7e5' }],
          elapsedMs: 4,
        };
      }
      return {
        fen: req.fen,
        depth: req.depth,
        bestMove: 'e7e5',
        ponderMove: null,
        lines: [
          { multipv: 1, depth: req.depth, scoreCp: 0, whiteScoreCp: 0, mateIn: null, pv: ['e7e5'], bestMove: 'e7e5' },
          { multipv: 2, depth: req.depth, scoreCp: -5, whiteScoreCp: 5, mateIn: null, pv: ['d7d5'], bestMove: 'd7d5' },
        ],
        elapsedMs: 4,
      };
    });

    const store = new GameStore({
      engine,
      initialRoute: { name: 'play', mode: 'sparring', level: 1 },
      rng: () => 0.1,
    });

    await store.submitPlayerMove('e2', 'e4');
    const fenAfterFirstTurn = store.getSnapshot().fen;

    store.syncRoute({ name: 'play', mode: 'sparring', level: 3 });
    expect(store.getSnapshot().level).toBe(3);
    expect(store.getSnapshot().fen).toBe(fenAfterFirstTurn);

    await store.submitPlayerMove('g1', 'f3');
    const lastCall = calls[calls.length - 1];
    expect(lastCall).toMatchObject({ depth: 8, multiPv: 2, skillLevel: 6 });
  });

  it('pauses on blunder, supports 1-tap rewind to preBlunderFen, and supports keeping blunder', async () => {
    const events: GameStoreEvent[] = [];
    const engine = createMockEngine((req) => {
      if (req.fen.startsWith('rnbqkbnr/pppp1ppp/B7')) {
        return {
          fen: req.fen,
          depth: req.depth,
          bestMove: 'b7a6',
          ponderMove: null,
          lines: [{ multipv: 1, depth: req.depth, scoreCp: 320, whiteScoreCp: -320, mateIn: null, pv: ['b7a6'], bestMove: 'b7a6' }],
          elapsedMs: 5,
        };
      }
      const best = req.fen.includes(' w ') ? 'g1f3' : 'e7e5';
      return {
        fen: req.fen,
        depth: req.depth,
        bestMove: best,
        ponderMove: null,
        lines: [{ multipv: 1, depth: req.depth, scoreCp: 20, whiteScoreCp: 20, mateIn: null, pv: [best], bestMove: best }],
        elapsedMs: 5,
      };
    });

    const store = new GameStore({
      engine,
      initialRoute: { name: 'play', mode: 'sparring', level: 2 },
      rng: () => 0.1,
      onEvent: (ev) => events.push(ev),
    });

    await store.submitPlayerMove('e2', 'e4');
    const preBlunderFen = store.getSnapshot().fen;

    await store.submitPlayerMove('f1', 'a6');
    const alertSnap = store.getSnapshot();
    expect(alertSnap.status).toBe('blunder_alert');
    expect(alertSnap.pendingBlunder).not.toBeNull();
    expect(alertSnap.pendingBlunder?.preBlunderFen).toBe(preBlunderFen);
    expect(alertSnap.pendingBlunder?.playedMoveSan).toBe('Ba6');
    expect(alertSnap.blundersDetected).toBe(1);
    expect(events.some((ev) => ev.type === 'move_played')).toBe(true);
    expect(events.some((ev) => ev.type === 'blunder_detected')).toBe(true);

    expect(store.rewind()).toBe(true);
    const rewoundSnap = store.getSnapshot();
    expect(rewoundSnap.status).toBe('idle');
    expect(rewoundSnap.fen).toBe(preBlunderFen);
    expect(rewoundSnap.pendingBlunder).toBeNull();
    expect(rewoundSnap.blundersRewound).toBe(1);
    expect(rewoundSnap.feed[0]).toMatchObject({ kind: 'rewind', moveSan: 'Ba6' });

    await store.submitPlayerMove('f1', 'a6');
    expect(store.getSnapshot().status).toBe('blunder_alert');
    await store.keepBlunderAndContinue();

    const keptSnap = store.getSnapshot();
    expect(keptSnap.status).toBe('idle');
    expect(keptSnap.pendingBlunder).toBeNull();
    expect(keptSnap.blundersNotRewound).toBe(1);
    expect(keptSnap.history[keptSnap.history.length - 1].moveSan).toBe('bxa6');
  });

  it('supports normal rewind after a completed turn pair and ignores stale async results on reset', async () => {
    let resolveSlowAnalysis: ((res: EngineAnalysisResult) => void) | null = null;
    let callCount = 0;

    const engine = createMockEngine((req) => {
      callCount += 1;
      if (callCount <= 3) {
        const move = req.fen.includes(' w ') ? 'e2e4' : 'e7e5';
        return {
          fen: req.fen,
          depth: req.depth,
          bestMove: move,
          ponderMove: null,
          lines: [{ multipv: 1, depth: req.depth, scoreCp: 10, whiteScoreCp: 10, mateIn: null, pv: [move], bestMove: move }],
          elapsedMs: 2,
        };
      }
      return new Promise<EngineAnalysisResult>((resolve) => {
        resolveSlowAnalysis = resolve;
      });
    });

    const store = new GameStore({
      engine,
      initialRoute: { name: 'play', mode: 'sparring', level: 1 },
      rng: () => 0.1,
    });

    await store.submitPlayerMove('e2', 'e4');
    expect(store.getSnapshot().history).toHaveLength(2);

    expect(store.rewind()).toBe(true);
    expect(store.getSnapshot().fen).toBe(STANDARD_START_FEN);
    expect(store.getSnapshot().history).toHaveLength(0);

    const pendingMove = store.submitPlayerMove('d2', 'd4');
    await vi.waitFor(() => {
      expect(resolveSlowAnalysis).not.toBeNull();
    });

    store.resetGame();
    expect(engine.stop).toHaveBeenCalled();
    expect(store.getSnapshot().fen).toBe(STANDARD_START_FEN);
    expect(store.getSnapshot().status).toBe('idle');

    resolveSlowAnalysis!({
      fen: STANDARD_START_FEN,
      depth: 5,
      bestMove: 'd2d4',
      ponderMove: null,
      lines: [{ multipv: 1, depth: 5, scoreCp: 10, whiteScoreCp: 10, mateIn: null, pv: ['d2d4'], bestMove: 'd2d4' }],
      elapsedMs: 50,
    });
    await pendingMove;

    expect(store.getSnapshot().fen).toBe(STANDARD_START_FEN);
    expect(store.getSnapshot().history).toHaveLength(0);
  });

  it('clears active square selection and legal targets via clearSelection()', () => {
    const engine = createMockEngine((req) => ({
      fen: req.fen,
      depth: req.depth,
      bestMove: 'e2e4',
      ponderMove: null,
      lines: [],
      elapsedMs: 1,
    }));

    const store = new GameStore({
      engine,
      initialRoute: { name: 'play', mode: 'sparring', level: 1 },
    });

    store.tapSquare('e2');
    expect(store.getSnapshot().selectedSquare).toBe('e2');
    expect(store.getSnapshot().legalTargets.length).toBeGreaterThan(0);

    store.clearSelection();
    expect(store.getSnapshot().selectedSquare).toBeNull();
    expect(store.getSnapshot().legalTargets).toEqual([]);
  });
});
