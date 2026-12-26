import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SoundFxPort } from '../audio/soundFx';
import type { EngineAnalysisResult } from '../domain/chessTypes';
import type { ApiPort } from '../ports/apiPort';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import { COPY } from '../shared/i18n';
import { DEFAULT_VISUAL_AIDS, type UserSession } from '../shared/types';
import { usePlayArenaController, type PlayArenaShellProps } from './usePlayArenaController';

const TEST_USER: UserSession = {
  uid: 'ctrl-tester',
  email: 'ctrl@jodachess.local',
  displayName: 'Controller Tester',
  isAdmin: false,
};

function createMockEngine(): ChessEnginePort {
  return {
    init: vi.fn().mockResolvedValue(undefined),
    isReady: vi.fn(() => true),
    analyze: vi.fn(async ({ fen }): Promise<EngineAnalysisResult> => ({
      fen,
      depth: 6,
      bestMove: 'e2e4',
      ponderMove: 'e7e5',
      elapsedMs: 5,
      lines: [
        {
          multipv: 1,
          depth: 6,
          scoreCp: 35,
          whiteScoreCp: 35,
          mateIn: null,
          pv: ['e2e4', 'e7e5'],
          bestMove: 'e2e4',
        },
      ],
    })),
    stop: vi.fn(),
    terminate: vi.fn(),
  };
}

function createMockSoundFx(): SoundFxPort {
  return {
    play: vi.fn(),
    setEnabled: vi.fn(),
    isEnabled: vi.fn(() => true),
    dispose: vi.fn(),
  };
}

function createMockApi(): ApiPort {
  return {
    getMe: vi.fn().mockResolvedValue(TEST_USER),
    patchMe: vi.fn().mockResolvedValue(TEST_USER),
    getGamificationSummary: vi.fn(),
    createGameSession: vi.fn().mockResolvedValue({
      gameId: 'game-0123456789ab',
      uid: TEST_USER.uid,
      mode: 'sparring',
      level: 1,
      issuedAt: '2026-12-26T10:00:00Z',
    }),
    saveGame: vi.fn().mockResolvedValue({
      gameId: 'game-0123456789ab',
      savedAt: '2026-12-26T10:05:00Z',
    }),
    getGame: vi.fn().mockResolvedValue(null),
    getAdminFeedback: vi.fn(),
    requestCoachComment: vi.fn().mockResolvedValue({
      text: 'Develop a central pawn.',
      simplerText: 'Move e2 to e4.',
      mode: 'fallback',
      arrows: [{ from: 'e2', to: 'e4', color: 'green' }],
      latencyMs: 1,
      triggered: true,
    }),
    submitFeedbackReaction: vi.fn().mockResolvedValue({ eventId: 'evt-1' }),
    submitFeedbackPulse: vi.fn().mockResolvedValue({ pulseId: 'pulse-1' }),
    getCurriculumPhases: vi.fn(),
    getCurriculumModule: vi.fn(),
    getMistakeVault: vi.fn(),
    submitCurriculumSession: vi.fn(),
  };
}

function makeProps(overrides: Partial<PlayArenaShellProps> = {}): PlayArenaShellProps {
  return {
    t: COPY.en,
    lang: 'en',
    persona: 'academy',
    visualAids: DEFAULT_VISUAL_AIDS,
    route: { name: 'play', mode: 'sparring', level: 1 },
    user: TEST_USER,
    api: createMockApi(),
    engine: createMockEngine(),
    soundFx: createMockSoundFx(),
    onNavigate: vi.fn(),
    onToggleLang: vi.fn(),
    onTogglePersona: vi.fn(),
    onToggleVisualAid: vi.fn(),
    onSignOut: vi.fn(),
    onNotify: vi.fn(),
    onGameSaved: vi.fn(),
    ...overrides,
  };
}

describe('usePlayArenaController (#135, REQ-MLP-001)', () => {
  it('initializes sparring defaults, derived editorial metrics, and session allocation', async () => {
    const api = createMockApi();
    const { result } = renderHook(() => usePlayArenaController(makeProps({ api })));

    expect(result.current.displayLevel).toBe(1);
    expect(result.current.currentScenarioValue).toBe('sparring');
    expect(result.current.evalBadgeText).toBe('+0.0');
    expect(result.current.fullMoveNumber).toBe(1);
    expect(result.current.turnLabel).toBe('White to move');
    expect(result.current.activeRapidClock).toBeNull();
    expect(result.current.coachProps.displayLevel).toBe(1);
    expect(result.current.coachProps.deliveryMode).toBe('live');

    await waitFor(() => {
      expect(api.createGameSession).toHaveBeenCalledWith({
        mode: 'sparring',
        etudeId: null,
        level: 1,
        timeControl: null,
      });
    });
  });

  it('initializes Rapid clock, Move-12 flag, pause toggle, and delivery mode toggle', async () => {
    const api = createMockApi();
    const onNotify = vi.fn();
    const { result } = renderHook(() =>
      usePlayArenaController(
        makeProps({
          api,
          onNotify,
          route: { name: 'play', mode: 'rapid_training', tc: '15+10', level: 3, checkin: 'move12' },
        }),
      ),
    );

    expect(result.current.activeRapidClock).not.toBeNull();
    expect(result.current.activeRapidClock?.timeControl).toBe('15+10');
    expect(result.current.move12Enabled).toBe(true);
    expect(result.current.currentScenarioValue).toBe('rapid:15+10');

    const initialRunning = result.current.activeRapidClock?.running ?? false;
    act(() => {
      result.current.actions.handleToggleRapidPause();
    });
    expect(result.current.activeRapidClock?.running).toBe(!initialRunning);

    act(() => {
      result.current.actions.handleToggleDeliveryMode();
    });
    expect(result.current.deliveryMode).toBe('debrief');
  });

  it('requests engine hint + coach card and saves game on finish', async () => {
    const api = createMockApi();
    const engine = createMockEngine();
    const onGameSaved = vi.fn();
    const { result } = renderHook(() =>
      usePlayArenaController(makeProps({ api, engine, onGameSaved })),
    );

    await waitFor(() => {
      expect(api.createGameSession).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      await result.current.actions.handleHintClick();
    });

    expect(engine.analyze).toHaveBeenCalledTimes(1);
    expect(api.requestCoachComment).toHaveBeenCalledWith(
      expect.objectContaining({
        trigger: 'hint',
        moveSan: 'e4',
      }),
    );

    await act(async () => {
      await result.current.actions.handleFinishGame();
    });

    expect(api.saveGame).toHaveBeenCalledWith(
      expect.objectContaining({
        gameId: 'game-0123456789ab',
        mode: 'sparring',
        level: 1,
      }),
    );
    expect(onGameSaved).toHaveBeenCalledWith(
      'game-0123456789ab',
      expect.any(Object),
      [],
      undefined,
      undefined,
      null,
    );
  });
});
