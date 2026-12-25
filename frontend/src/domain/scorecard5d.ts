import type { PlayMode } from '../shared/routes';
import type { BotLevel, Lang, Scores5D } from '../shared/types';
import type {
  GameFeedEntry,
  MoveHistoryRecord,
} from '../state/gameStore';
import { STANDARD_START_FEN } from './tacticalFacts';

export type ScorecardDimensionKey = keyof Scores5D;

export type MatchOutcome = 'white_win' | 'black_win' | 'draw' | 'in_progress';

export interface ScorecardTelemetry {
  blundersNotRewound: number;
  blundersRewound: number;
  safeCaptures: number;
  tacticsFound: number;
  tacticsMissed: number;
  multiStepSequencesSolved: number;
  twoMoveTrapsFellInto: number;
  castledBeforeMove12: boolean;
  backRankOrMateBlunders: number;
  kingExposureWarnings: number;
  developingOrForcingMoves: number;
  passiveRepeatedPieceMoves: number;
}

export interface ScorecardExtractionInput {
  mode: PlayMode;
  level: BotLevel;
  history: readonly MoveHistoryRecord[];
  blundersRewound: number;
  blundersNotRewound: number;
  feed?: readonly GameFeedEntry[];
  lang?: Lang;
}

export interface ComputedScorecard {
  scores5d: Scores5D;
  overallScore: number;
  strongestDimension: ScorecardDimensionKey;
  focusDimension: ScorecardDimensionKey;
  telemetry: ScorecardTelemetry;
  highlightMove: string;
  turningPoint: string;
  pgn: string;
  totalMoves: number;
  outcome: MatchOutcome;
}

const DIMENSION_ORDER: readonly ScorecardDimensionKey[] = [
  'material',
  'tactics',
  'calculation',
  'kingSafety',
  'tempo',
];

const CENTRAL_OPENING_TARGETS = new Set(['c4', 'd3', 'd4', 'e3', 'e4']);

export function clampScore(value: number, min = 0, max = 100): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.round(value)));
}

/**
 * Deterministic 5D Skill Scorecard formulas from SRS.md Section 2.9 (REQ-SCORE-001):
 * - Material Discipline: clamp(100 - 18*blunders_not_rewound - 6*blunders_rewound + 4*safe_captures, 0, 100)
 * - Tactical Vision: 65 if tactics_found + tactics_missed == 0, else clamp(round(100 * tactics_found / total), 20, 100)
 * - Calculation Depth: clamp(50 + 10*multi_step_sequences_solved - 10*two_move_traps_fell_into, 0, 100)
 * - King Safety & Defense: clamp(80 + (15 if castled_before_move_12 else 0) - 25*back_rank_or_mate_blunders - 10*king_exposure_warnings, 0, 100)
 * - Tempo & Initiative: clamp(60 + 5*developing_or_forcing_moves - 8*passive_repeated_piece_moves, 0, 100)
 */
export function computeScores5D(telemetry: ScorecardTelemetry): Scores5D {
  const blundersNotRewound = Math.max(0, telemetry.blundersNotRewound);
  const blundersRewound = Math.max(0, telemetry.blundersRewound);
  const safeCaptures = Math.max(0, telemetry.safeCaptures);
  const tacticsFound = Math.max(0, telemetry.tacticsFound);
  const tacticsMissed = Math.max(0, telemetry.tacticsMissed);
  const multiStep = Math.max(0, telemetry.multiStepSequencesSolved);
  const traps = Math.max(0, telemetry.twoMoveTrapsFellInto);
  const mateBlunders = Math.max(0, telemetry.backRankOrMateBlunders);
  const kingExposure = Math.max(0, telemetry.kingExposureWarnings);
  const forcing = Math.max(0, telemetry.developingOrForcingMoves);
  const passiveRepeats = Math.max(0, telemetry.passiveRepeatedPieceMoves);

  const material = clampScore(
    100 - 18 * blundersNotRewound - 6 * blundersRewound + 4 * safeCaptures,
    0,
    100,
  );

  const totalTactics = tacticsFound + tacticsMissed;
  const tactics =
    totalTactics === 0
      ? 65
      : clampScore(Math.round((100 * tacticsFound) / totalTactics), 20, 100);

  const calculation = clampScore(50 + 10 * multiStep - 10 * traps, 0, 100);

  const kingSafety = clampScore(
    80 + (telemetry.castledBeforeMove12 ? 15 : 0) - 25 * mateBlunders - 10 * kingExposure,
    0,
    100,
  );

  const tempo = clampScore(60 + 5 * forcing - 8 * passiveRepeats, 0, 100);

  return {
    material,
    tactics,
    calculation,
    kingSafety,
    tempo,
  };
}

export function computeOverallScore(scores: Scores5D): number {
  const total =
    scores.material + scores.tactics + scores.calculation + scores.kingSafety + scores.tempo;
  return clampScore(total / 5, 0, 100);
}

export function findStrongestAndFocusDimensions(scores: Scores5D): {
  strongestDimension: ScorecardDimensionKey;
  focusDimension: ScorecardDimensionKey;
} {
  let strongestDimension: ScorecardDimensionKey = DIMENSION_ORDER[0];
  let focusDimension: ScorecardDimensionKey = DIMENSION_ORDER[0];

  for (const key of DIMENSION_ORDER) {
    if (scores[key] > scores[strongestDimension]) {
      strongestDimension = key;
    }
    if (scores[key] < scores[focusDimension]) {
      focusDimension = key;
    }
  }

  return { strongestDimension, focusDimension };
}

function fullMoveNumber(ply: number): number {
  return Math.max(1, Math.ceil(ply / 2));
}

function formatMoveTag(record: MoveHistoryRecord): string {
  const moveNum = fullMoveNumber(record.ply);
  return record.playedBy === 'player'
    ? `${moveNum}. ${record.moveSan}`
    : `${moveNum}... ${record.moveSan}`;
}

export function buildPgnFromHistory(
  history: readonly MoveHistoryRecord[],
  options?: { startFen?: string },
): string {
  const headers: string[] = [];
  if (options?.startFen && options.startFen !== STANDARD_START_FEN) {
    headers.push('[SetUp "1"]');
    headers.push(`[FEN "${options.startFen}"]`);
  }

  if (history.length === 0) {
    return headers.length > 0 ? headers.join('\n') : '*';
  }

  const parts: string[] = [];
  for (let i = 0; i < history.length; i += 2) {
    const moveNum = Math.floor(i / 2) + 1;
    const white = history[i];
    const black = history[i + 1];
    if (white && black) {
      parts.push(`${moveNum}. ${white.moveSan} ${black.moveSan}`);
    } else if (white) {
      parts.push(`${moveNum}. ${white.moveSan}`);
    }
  }

  const movetext = parts.join(' ');
  return headers.length > 0 ? `${headers.join('\n')}\n\n${movetext}` : movetext;
}

function resolveSparringOutcome(feed: readonly GameFeedEntry[] | undefined): MatchOutcome {
  if (!feed) {
    return 'in_progress';
  }
  const gameOver = feed.find(
    (entry): entry is Extract<GameFeedEntry, { kind: 'game_over' }> =>
      entry.kind === 'game_over',
  );
  return gameOver ? gameOver.outcome : 'in_progress';
}

function scoreBestMoveCandidate(record: MoveHistoryRecord): number {
  const { motif, cpDelta, capturedValue, hangingSquares } = record.facts;
  let score = cpDelta + capturedValue * 45;
  if (motif === 'checkmate' || motif === 'back_rank_mate') {
    score += 1200;
  } else if (motif === 'fork') {
    score += 550;
  } else if (motif === 'free_capture') {
    score += 320;
  } else if (motif === 'safe_capture') {
    score += 140;
  }
  if (motif === 'blunder') {
    score -= 800;
  }
  if (record.moveSan.startsWith('O-O')) {
    score += 90;
  }
  if (record.moveSan.includes('+') || record.moveSan.includes('#')) {
    score += 65;
  }
  if (hangingSquares.includes(record.to)) {
    score -= 220;
  }
  return score;
}

function formatHighlightMove(
  playerMoves: readonly MoveHistoryRecord[],
  lang: Lang,
): string {
  if (playerMoves.length === 0) {
    return lang === 'uk' ? 'Ще не зіграно ходів' : 'No moves played yet';
  }

  let best = playerMoves[0];
  let bestScore = scoreBestMoveCandidate(best);
  for (let i = 1; i < playerMoves.length; i += 1) {
    const candidate = playerMoves[i];
    const score = scoreBestMoveCandidate(candidate);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  const tag = formatMoveTag(best);
  const { motif, capturedValue, cpDelta } = best.facts;
  if (motif === 'checkmate' || motif === 'back_rank_mate') {
    return `${tag} (${lang === 'uk' ? 'Мат!' : 'Checkmate!'})`;
  }
  if (motif === 'fork') {
    return `${tag} (${lang === 'uk' ? 'Вилка' : 'Fork'})`;
  }
  if (capturedValue > 0 && cpDelta > -100) {
    return `${tag} (+${capturedValue})`;
  }
  if (best.moveSan.startsWith('O-O')) {
    return `${tag} (${lang === 'uk' ? 'Рокіровка — безпека короля' : 'Castled for King Safety'})`;
  }
  if (cpDelta > 0) {
    return `${tag} (+${cpDelta} cp)`;
  }
  return `${tag} (${lang === 'uk' ? 'Солідний хід' : 'Solid move'})`;
}

function formatTurningPoint(
  history: readonly MoveHistoryRecord[],
  feed: readonly GameFeedEntry[] | undefined,
  lang: Lang,
): string {
  const playerMoves = history.filter((m) => m.playedBy === 'player');

  // 1. Worst kept blunder or mate-in-1 threat
  const severeBlunders = playerMoves.filter(
    (m) => m.facts.allowsMateIn1 || m.facts.motif === 'blunder' || m.facts.cpDelta <= -150,
  );
  if (severeBlunders.length > 0) {
    const worst = severeBlunders.reduce((acc, cur) =>
      cur.facts.cpDelta < acc.facts.cpDelta ? cur : acc,
    );
    const tag = formatMoveTag(worst);
    if (worst.facts.allowsMateIn1) {
      return `${tag} (${lang === 'uk' ? 'Допущено мат в 1 хід' : 'Allowed mate in 1'})`;
    }
    const suggestion = worst.facts.bestMoveSan ?? worst.facts.bestMove;
    if (suggestion) {
      return lang === 'uk'
        ? `${tag} (${worst.facts.cpDelta} cp · краще ${suggestion})`
        : `${tag} (${worst.facts.cpDelta} cp · try ${suggestion})`;
    }
    return `${tag} (${worst.facts.cpDelta} cp)`;
  }

  // 2. Biggest missed tactical opportunity
  const missedMoves = playerMoves.filter(
    (m) => m.facts.motif === 'missed_opportunity' || m.facts.bestMoveCpGap >= 250,
  );
  if (missedMoves.length > 0) {
    const biggestMiss = missedMoves.reduce((acc, cur) =>
      cur.facts.bestMoveCpGap > acc.facts.bestMoveCpGap ? cur : acc,
    );
    const tag = formatMoveTag(biggestMiss);
    const missedIdea = biggestMiss.facts.bestMoveSan ?? biggestMiss.facts.bestMove;
    if (missedIdea) {
      return lang === 'uk'
        ? `${tag} (Пропущено ${missedIdea})`
        : `${tag} (Missed ${missedIdea})`;
    }
    return `${tag} (${lang === 'uk' ? 'Втрачена тактика' : 'Missed tactic'})`;
  }

  // 3. Rewound blunder recovery from feed
  const rewindEntry = feed?.find(
    (entry): entry is Extract<GameFeedEntry, { kind: 'rewind' }> => entry.kind === 'rewind',
  );
  if (rewindEntry && rewindEntry.moveSan) {
    return lang === 'uk'
      ? `Скасовано ${rewindEntry.moveSan} — вчасний порятунок!`
      : `Rewound ${rewindEntry.moveSan} — smart recovery!`;
  }

  // 4. Largest absolute eval swing across any move in history
  if (history.length > 0) {
    const swing = history.reduce((acc, cur) =>
      Math.abs(cur.facts.cpDelta) > Math.abs(acc.facts.cpDelta) ? cur : acc,
    );
    const tag = formatMoveTag(swing);
    const sign = swing.facts.cpDelta > 0 ? '+' : '';
    return `${tag} (${sign}${swing.facts.cpDelta} cp)`;
  }

  return lang === 'uk' ? 'Спокійна партія без різких зламів' : 'Steady game with no sharp swings';
}

/**
 * Extracts deterministic match telemetry, 5D scores, Best Move, Turning Point,
 * and PGN from a Street Sparring or Rapid Training game.
 */
export function extractScorecardFromGame(
  input: ScorecardExtractionInput,
): ComputedScorecard {
  const lang: Lang = input.lang ?? 'en';
  const history = input.history;
  const playerMoves = history.filter((m) => m.playedBy === 'player');
  const outcome = resolveSparringOutcome(input.feed);

  let safeCaptures = 0;
  let tacticsFound = 0;
  let tacticsMissed = 0;
  let multiStepSequencesSolved = 0;
  let twoMoveTrapsFellInto = 0;
  let castledBeforeMove12 = false;
  let backRankOrMateBlunders = 0;
  let kingExposureWarnings = 0;
  let developingOrForcingMoves = 0;
  let passiveRepeatedPieceMoves = 0;

  let prevPlayerMove: MoveHistoryRecord | null = null;

  for (const move of playerMoves) {
    const moveNum = fullMoveNumber(move.ply);
    const { facts } = move;
    const isBlunder = facts.motif === 'blunder' || facts.cpDelta <= -200;
    const isCheckOrMate = move.moveSan.includes('+') || move.moveSan.includes('#');

    if (facts.capturedValue > 0 && facts.cpDelta > -100 && !isBlunder) {
      safeCaptures += 1;
    }

    const foundTactic =
      facts.motif === 'fork' ||
      facts.motif === 'checkmate' ||
      facts.motif === 'back_rank_mate' ||
      facts.motif === 'free_capture' ||
      (facts.capturedValue >= 3 && facts.cpDelta >= 0 && !isBlunder);
    if (foundTactic) {
      tacticsFound += 1;
    }

    if (facts.motif === 'missed_opportunity' || facts.bestMoveCpGap >= 250) {
      tacticsMissed += 1;
    }

    if (
      facts.motif === 'fork' ||
      facts.motif === 'checkmate' ||
      facts.motif === 'back_rank_mate' ||
      (facts.cpDelta >= 150 && facts.capturedValue >= 1 && !isBlunder)
    ) {
      multiStepSequencesSolved += 1;
    }

    if (
      (isBlunder && facts.cpDelta <= -200) ||
      (facts.capturedPiece !== null &&
        facts.attackerDefenderDetail.tradeOutcome === 'losing_capture')
    ) {
      twoMoveTrapsFellInto += 1;
    }

    if (moveNum <= 12 && move.moveSan.startsWith('O-O')) {
      castledBeforeMove12 = true;
    }

    if (facts.allowsMateIn1) {
      backRankOrMateBlunders += 1;
    } else if (
      (facts.piece === 'k' && !move.moveSan.startsWith('O-O') && moveNum <= 10) ||
      (facts.piece === 'k' && facts.cpDelta <= -120)
    ) {
      kingExposureWarnings += 1;
    }

    const isEarlyDevelopment =
      moveNum <= 10 &&
      (((facts.piece === 'n' || facts.piece === 'b') && move.from.endsWith('1')) ||
        (facts.piece === 'p' && CENTRAL_OPENING_TARGETS.has(move.to)));

    if (isCheckOrMate || isEarlyDevelopment || (facts.capturedValue > 0 && !isBlunder)) {
      developingOrForcingMoves += 1;
    }

    if (
      prevPlayerMove !== null &&
      moveNum <= 12 &&
      facts.piece !== 'p' &&
      facts.piece !== 'k' &&
      !facts.capturedPiece &&
      !isCheckOrMate &&
      prevPlayerMove.to === move.from &&
      prevPlayerMove.facts.piece === facts.piece
    ) {
      passiveRepeatedPieceMoves += 1;
    }

    prevPlayerMove = move;
  }

  if (outcome === 'black_win' && backRankOrMateBlunders === 0) {
    backRankOrMateBlunders = 1;
  }

  const telemetry: ScorecardTelemetry = {
    blundersNotRewound: Math.max(0, input.blundersNotRewound),
    blundersRewound: Math.max(0, input.blundersRewound),
    safeCaptures,
    tacticsFound,
    tacticsMissed,
    multiStepSequencesSolved,
    twoMoveTrapsFellInto,
    castledBeforeMove12,
    backRankOrMateBlunders,
    kingExposureWarnings,
    developingOrForcingMoves,
    passiveRepeatedPieceMoves,
  };

  const scores5d = computeScores5D(telemetry);
  const overallScore = computeOverallScore(scores5d);
  const { strongestDimension, focusDimension } = findStrongestAndFocusDimensions(scores5d);

  return {
    scores5d,
    overallScore,
    strongestDimension,
    focusDimension,
    telemetry,
    highlightMove: formatHighlightMove(playerMoves, lang),
    turningPoint: formatTurningPoint(history, input.feed, lang),
    pgn: buildPgnFromHistory(history),
    totalMoves: history.length,
    outcome,
  };
}
