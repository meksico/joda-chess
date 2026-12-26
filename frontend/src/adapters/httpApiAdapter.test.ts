import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthForbiddenError, AuthUnauthorizedError } from '../ports/apiPort';
import type { GameCreateRequest, GameSummary } from '../shared/types';
import { HttpApiAdapter } from './httpApiAdapter';

const SAMPLE_GAME: GameSummary = {
  gameId: 'game-0123456789ab',
  mode: 'sparring',
  etudeId: null,
  level: 2,
  result: 'win',
  scores5d: { material: 82, tactics: 76, calculation: 68, kingSafety: 84, tempo: 72 },
  highlightMove: '10. Nf3-e5',
  turningPoint: '12. Qd1-h5',
  savedAt: '2026-12-26T10:00:00Z',
};

function makeSaveRequest(overrides: Partial<GameCreateRequest> = {}): GameCreateRequest {
  return {
    mode: 'sparring',
    etudeId: null,
    level: 1,
    result: 'draw',
    movesCount: 10,
    pgn: '1. e4 e5',
    scores5d: { material: 70, tactics: 65, calculation: 60, kingSafety: 75, tempo: 62 },
    highlightMove: '1. e4',
    turningPoint: '1... e5',
    ...overrides,
  };
}

describe('HttpApiAdapter.listGames (#135, REQ-MLP-001)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls GET /api/games and returns server game summaries', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify([SAMPLE_GAME]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const adapter = new HttpApiAdapter('tester@jodachess.local');
    const games = await adapter.listGames();

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/games',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer dev:tester@jodachess.local',
        }),
      }),
    );
    expect(games).toEqual([SAMPLE_GAME]);
  });

  it('throws AuthUnauthorizedError on 401 and AuthForbiddenError on 403', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }));

    const adapter = new HttpApiAdapter('tester@jodachess.local');
    await expect(adapter.listGames()).rejects.toBeInstanceOf(AuthUnauthorizedError);

    fetchSpy.mockResolvedValueOnce(new Response('Forbidden', { status: 403 }));
    await expect(adapter.listGames()).rejects.toBeInstanceOf(AuthForbiddenError);
  });

  it('falls back to locally cached games sorted newest-first when network fails', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
      const adapter = new HttpApiAdapter('tester@jodachess.local');

      vi.setSystemTime(new Date('2026-12-26T08:00:00Z'));
      const older = await adapter.saveGame(makeSaveRequest({ gameId: 'game-aaaaaaaaaaaa', result: 'loss' }));

      vi.setSystemTime(new Date('2026-12-26T09:00:00Z'));
      const newer = await adapter.saveGame(makeSaveRequest({ gameId: 'game-bbbbbbbbbbbb', result: 'win' }));

      const games = await adapter.listGames();
      expect(games.map((g) => g.gameId)).toEqual([newer.gameId, older.gameId]);
      expect(games.map((g) => g.result)).toEqual(['win', 'loss']);
    } finally {
      vi.useRealTimers();
    }
  });
});
