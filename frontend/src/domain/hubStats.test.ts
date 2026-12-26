import { describe, expect, it } from 'vitest';
import { computeHubGameStats, deriveAvatarInitials, formatEvalBadge } from './hubStats';
import type { EnginePvLine } from './chessTypes';
import type { GameSummary } from '../shared/types';

function makeGame(overrides: Partial<GameSummary> = {}): GameSummary {
  return {
    gameId: 'game-1',
    mode: 'sparring',
    etudeId: null,
    level: 1,
    result: 'win',
    scores5d: {
      material: 80,
      tactics: 70,
      calculation: 60,
      kingSafety: 90,
      tempo: 50,
    },
    highlightMove: '1. e4',
    turningPoint: '1... e5',
    ...overrides,
  };
}

function makeLine(overrides: Partial<EnginePvLine> = {}): EnginePvLine {
  return {
    multipv: 1,
    depth: 10,
    scoreCp: 0,
    whiteScoreCp: 0,
    mateIn: null,
    pv: ['e2e4'],
    bestMove: 'e2e4',
    ...overrides,
  };
}

describe('hubStats domain helpers (#135, REQ-MLP-001)', () => {
  describe('computeHubGameStats', () => {
    it('returns empty zeroed stats when no games exist', () => {
      expect(computeHubGameStats([])).toEqual({
        totalGames: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        scores5d: {
          material: 0,
          tactics: 0,
          calculation: 0,
          kingSafety: 0,
          tempo: 0,
        },
        overallSkillIndex: 0,
        hasRatedGames: false,
      });
    });

    it('counts W/D/L plus null results and averages 5D scores cleanly', () => {
      const stats = computeHubGameStats([
        makeGame({
          gameId: 'g1',
          result: 'win',
          scores5d: { material: 80, tactics: 70, calculation: 60, kingSafety: 90, tempo: 50 },
        }),
        makeGame({
          gameId: 'g2',
          result: 'draw',
          scores5d: { material: 60, tactics: 50, calculation: 40, kingSafety: 70, tempo: 30 },
        }),
        makeGame({
          gameId: 'g3',
          result: 'loss',
          scores5d: { material: 40, tactics: 30, calculation: 20, kingSafety: 50, tempo: 10 },
        }),
        makeGame({
          gameId: 'g4',
          result: null,
          scores5d: { material: 100, tactics: 90, calculation: 80, kingSafety: 70, tempo: 70 },
        }),
      ]);

      expect(stats.totalGames).toBe(4);
      expect(stats.wins).toBe(1);
      expect(stats.draws).toBe(1);
      expect(stats.losses).toBe(1);
      expect(stats.hasRatedGames).toBe(true);
      expect(stats.scores5d).toEqual({
        material: 70,
        tactics: 60,
        calculation: 50,
        kingSafety: 70,
        tempo: 40,
      });
      expect(stats.overallSkillIndex).toBe(58);
    });

    it('clamps out-of-range and NaN 5D dimension values before averaging', () => {
      const stats = computeHubGameStats([
        makeGame({
          gameId: 'g1',
          result: 'win',
          scores5d: {
            material: 150,
            tactics: -20,
            calculation: Number.NaN,
            kingSafety: 80,
            tempo: 100,
          },
        }),
        makeGame({
          gameId: 'g2',
          result: 'loss',
          scores5d: {
            material: 60,
            tactics: 40,
            calculation: 60,
            kingSafety: 80,
            tempo: 0,
          },
        }),
      ]);

      expect(stats.scores5d).toEqual({
        material: 80,
        tactics: 20,
        calculation: 30,
        kingSafety: 80,
        tempo: 50,
      });
      expect(stats.overallSkillIndex).toBe(52);
    });
  });

  describe('deriveAvatarInitials', () => {
    it('derives initials from English and Ukrainian display names', () => {
      expect(deriveAvatarInitials('Ada Lovelace', 'ada@example.com')).toBe('AL');
      expect(deriveAvatarInitials('Ada Augusta Lovelace', 'ada@example.com')).toBe('AL');
      expect(deriveAvatarInitials('Eugene', 'eugene@example.com')).toBe('EU');
      expect(deriveAvatarInitials('A', 'eugene@example.com')).toBe('A');
      expect(deriveAvatarInitials('Олена Коваленко', 'olena@example.com')).toBe('ОК');
      expect(deriveAvatarInitials('Тарас', 'taras@example.com')).toBe('ТА');
    });

    it('falls back to email local part and then JC when missing or symbolic', () => {
      expect(deriveAvatarInitials('', 'jane.doe@example.com')).toBe('JD');
      expect(deriveAvatarInitials(null, 'chess_player+1@example.com')).toBe('C1');
      expect(deriveAvatarInitials('   ', 'magnus@example.com')).toBe('MA');
      expect(deriveAvatarInitials('***', '---')).toBe('JC');
      expect(deriveAvatarInitials(null, null)).toBe('JC');
    });
  });

  describe('formatEvalBadge', () => {
    it('formats checkmate scores from side to move', () => {
      expect(
        formatEvalBadge({ materialBalance: 0, topLines: [], isCheckmate: true, turn: 'w' }),
      ).toBe('-#');
      expect(
        formatEvalBadge({ materialBalance: 0, topLines: [], isCheckmate: true, turn: 'b' }),
      ).toBe('+#');
    });

    it('prefers engine mate and centipawn lines over material balance', () => {
      expect(
        formatEvalBadge({
          materialBalance: -3,
          topLines: [makeLine({ mateIn: 3, whiteScoreCp: 9900 })],
          isCheckmate: false,
          turn: 'w',
        }),
      ).toBe('+M3');
      expect(
        formatEvalBadge({
          materialBalance: 3,
          topLines: [makeLine({ mateIn: -2, whiteScoreCp: -9900 })],
          isCheckmate: false,
          turn: 'w',
        }),
      ).toBe('-M2');
      expect(
        formatEvalBadge({
          materialBalance: 0,
          topLines: [makeLine({ whiteScoreCp: 150 })],
          isCheckmate: false,
          turn: 'w',
        }),
      ).toBe('+1.5');
      expect(
        formatEvalBadge({
          materialBalance: 0,
          topLines: [makeLine({ whiteScoreCp: -80 })],
          isCheckmate: false,
          turn: 'w',
        }),
      ).toBe('-0.8');
      expect(
        formatEvalBadge({
          materialBalance: 2,
          topLines: [makeLine({ whiteScoreCp: -3 })],
          isCheckmate: false,
          turn: 'w',
        }),
      ).toBe('+0.0');
    });

    it('falls back to material balance when no engine lines are present', () => {
      expect(
        formatEvalBadge({ materialBalance: 0, topLines: [], isCheckmate: false, turn: 'w' }),
      ).toBe('+0.0');
      expect(
        formatEvalBadge({ materialBalance: 3, topLines: [], isCheckmate: false, turn: 'w' }),
      ).toBe('+3.0');
      expect(
        formatEvalBadge({ materialBalance: -2, topLines: [], isCheckmate: false, turn: 'b' }),
      ).toBe('-2.0');
      expect(
        formatEvalBadge({
          materialBalance: Number.NaN,
          topLines: [],
          isCheckmate: false,
          turn: 'w',
        }),
      ).toBe('+0.0');
    });
  });
});
