import type { PositionTacticalSummary } from './chessTypes';
import type { GameSummary, Scores5D } from '../shared/types';
import { clampScore, computeOverallScore } from './scorecard5d';

export interface HubGameStats {
  totalGames: number;
  wins: number;
  draws: number;
  losses: number;
  scores5d: Scores5D;
  overallSkillIndex: number;
  hasRatedGames: boolean;
}

const ZERO_SCORES_5D: Scores5D = {
  material: 0,
  tactics: 0,
  calculation: 0,
  kingSafety: 0,
  tempo: 0,
};

function extractAlnumChars(token: string): string {
  const matches = token.match(/[\p{L}\p{N}]+/gu);
  return matches ? matches.join('') : '';
}

function initialsFromTokens(tokens: readonly string[]): string | null {
  const cleaned = tokens.map(extractAlnumChars).filter((item) => item.length > 0);
  if (cleaned.length === 0) {
    return null;
  }
  if (cleaned.length >= 2) {
    const first = cleaned[0].slice(0, 1);
    const last = cleaned[cleaned.length - 1].slice(0, 1);
    return `${first}${last}`.toUpperCase();
  }
  return cleaned[0].slice(0, 2).toUpperCase();
}

export function computeHubGameStats(games: readonly GameSummary[]): HubGameStats {
  if (games.length === 0) {
    return {
      totalGames: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      scores5d: { ...ZERO_SCORES_5D },
      overallSkillIndex: 0,
      hasRatedGames: false,
    };
  }

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let materialSum = 0;
  let tacticsSum = 0;
  let calculationSum = 0;
  let kingSafetySum = 0;
  let tempoSum = 0;

  for (const game of games) {
    if (game.result === 'win') {
      wins += 1;
    } else if (game.result === 'draw') {
      draws += 1;
    } else if (game.result === 'loss') {
      losses += 1;
    }
    materialSum += clampScore(game.scores5d.material, 0, 100);
    tacticsSum += clampScore(game.scores5d.tactics, 0, 100);
    calculationSum += clampScore(game.scores5d.calculation, 0, 100);
    kingSafetySum += clampScore(game.scores5d.kingSafety, 0, 100);
    tempoSum += clampScore(game.scores5d.tempo, 0, 100);
  }

  const count = games.length;
  const scores5d: Scores5D = {
    material: clampScore(materialSum / count, 0, 100),
    tactics: clampScore(tacticsSum / count, 0, 100),
    calculation: clampScore(calculationSum / count, 0, 100),
    kingSafety: clampScore(kingSafetySum / count, 0, 100),
    tempo: clampScore(tempoSum / count, 0, 100),
  };

  return {
    totalGames: count,
    wins,
    draws,
    losses,
    scores5d,
    overallSkillIndex: computeOverallScore(scores5d),
    hasRatedGames: true,
  };
}

export function deriveAvatarInitials(
  displayName?: string | null,
  email?: string | null,
): string {
  const trimmedName = displayName?.trim() ?? '';
  if (trimmedName.length > 0) {
    const nameInitials = initialsFromTokens(trimmedName.split(/\s+/));
    if (nameInitials) {
      return nameInitials;
    }
  }

  const trimmedEmail = email?.trim() ?? '';
  if (trimmedEmail.length > 0) {
    const localPart = trimmedEmail.split('@')[0] ?? '';
    const emailInitials = initialsFromTokens(localPart.split(/[._+\-\s]+/));
    if (emailInitials) {
      return emailInitials;
    }
  }

  return 'JC';
}

export function formatEvalBadge(
  tacticalSummary: Pick<
    PositionTacticalSummary,
    'materialBalance' | 'topLines' | 'isCheckmate' | 'turn'
  >,
): string {
  if (tacticalSummary.isCheckmate) {
    return tacticalSummary.turn === 'w' ? '-#' : '+#';
  }

  if (tacticalSummary.topLines.length > 0) {
    const topLine = tacticalSummary.topLines[0];
    if (topLine.mateIn !== null && Number.isFinite(topLine.mateIn)) {
      const absMate = Math.max(1, Math.abs(Math.trunc(topLine.mateIn)));
      return topLine.whiteScoreCp < 0 ? `-M${absMate}` : `+M${absMate}`;
    }
    if (Number.isFinite(topLine.whiteScoreCp)) {
      const pawns = topLine.whiteScoreCp / 100;
      if (Math.abs(pawns) < 0.05) {
        return '+0.0';
      }
      return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
    }
  }

  const mb = tacticalSummary.materialBalance;
  if (!Number.isFinite(mb) || Math.abs(mb) < 0.05) {
    return '+0.0';
  }
  return mb > 0 ? `+${mb.toFixed(1)}` : mb.toFixed(1);
}
