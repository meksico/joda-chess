import { useCallback, useEffect, useMemo, useState } from 'react';
import { computeHubGameStats, type HubGameStats } from '../domain/hubStats';
import { clampScore, computeOverallScore } from '../domain/scorecard5d';
import type { ApiPort } from '../ports/apiPort';
import type { PhaseId } from '../shared/routes';
import type {
  CurriculumPhaseSummary,
  GameSummary,
  GamificationSummaryResponse,
  Lang,
  Scores5D,
  UserSession,
} from '../shared/types';

export interface HubEpicCardModel {
  phaseId: PhaseId;
  order: number;
  eloLabel: string;
  title: string;
  summary: string;
  masteredModules: number;
  totalModules: number;
  progressPct: number;
  unlocked: boolean;
}

export interface UseHubControllerParams {
  api: ApiPort;
  lang: Lang;
  user: UserSession;
  gamificationSummary: GamificationSummaryResponse | null;
}

export interface UseHubControllerResult {
  loading: boolean;
  loadError: boolean;
  stats: HubGameStats;
  epics: HubEpicCardModel[];
  radarModalOpen: boolean;
  openRadarModal: () => void;
  closeRadarModal: () => void;
  reload: () => void;
}

function normalizePhaseTitle(rawTitle: string): string {
  return rawTitle.replace(/^(?:Phase|Етап)\s+\d+\s*[:·-]\s*/i, '').trim() || rawTitle.trim();
}

function normalizePhaseSummary(rawSummary: string): string {
  return rawSummary.replace(/\s*\(v\d+\.\d+\.\d+\)\s*$/i, '').trim();
}

function sanitizeScores5d(scores: Scores5D): Scores5D {
  return {
    material: clampScore(scores.material, 0, 100),
    tactics: clampScore(scores.tactics, 0, 100),
    calculation: clampScore(scores.calculation, 0, 100),
    kingSafety: clampScore(scores.kingSafety, 0, 100),
    tempo: clampScore(scores.tempo, 0, 100),
  };
}

export function useHubController({
  api,
  lang,
  user,
  gamificationSummary: _gamificationSummary,
}: UseHubControllerParams): UseHubControllerResult {
  void _gamificationSummary;
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [phases, setPhases] = useState<CurriculumPhaseSummary[]>([]);
  const [games, setGames] = useState<GameSummary[]>([]);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [radarModalOpen, setRadarModalOpen] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);

    const gamesPromise = api.listGames
      ? api.listGames()
      : Promise.resolve<GameSummary[]>([]);

    void Promise.allSettled([api.getCurriculumPhases(), gamesPromise]).then(
      ([phasesResult, gamesResult]) => {
        if (!active) {
          return;
        }
        if (phasesResult.status === 'fulfilled') {
          setPhases(Array.isArray(phasesResult.value.phases) ? phasesResult.value.phases : []);
          setLoadError(false);
        } else {
          setPhases([]);
          setLoadError(true);
        }

        if (gamesResult.status === 'fulfilled' && Array.isArray(gamesResult.value)) {
          setGames(gamesResult.value);
        } else {
          setGames([]);
        }
        setLoading(false);
      },
    );

    return () => {
      active = false;
    };
  }, [api, reloadNonce]);

  const stats = useMemo<HubGameStats>(() => {
    const computed = computeHubGameStats(games);
    if (games.length === 0 && user.latestScores5d) {
      const sanitized = sanitizeScores5d(user.latestScores5d);
      return {
        ...computed,
        scores5d: sanitized,
        overallSkillIndex: computeOverallScore(sanitized),
      };
    }
    return computed;
  }, [games, user.latestScores5d]);

  const epics = useMemo<HubEpicCardModel[]>(() => {
    return [...phases]
      .sort((a, b) => a.phase.order - b.phase.order)
      .map((item) => {
        const totalModules = Math.max(0, item.totalModules);
        const masteredModules = Math.max(0, item.masteredModules);
        const progressPct =
          totalModules > 0 ? Math.min(100, Math.round((masteredModules / totalModules) * 100)) : 0;
        return {
          phaseId: item.phase.phaseId,
          order: item.phase.order,
          eloLabel: `${item.phase.targetEloBand.min}–${item.phase.targetEloBand.max}`,
          title: normalizePhaseTitle(item.phase.title[lang]),
          summary: normalizePhaseSummary(item.phase.summary[lang]),
          masteredModules,
          totalModules,
          progressPct,
          unlocked: item.unlocked,
        };
      });
  }, [lang, phases]);

  const openRadarModal = useCallback(() => {
    setRadarModalOpen(true);
  }, []);

  const closeRadarModal = useCallback(() => {
    setRadarModalOpen(false);
  }, []);

  const reload = useCallback(() => {
    setReloadNonce((prev) => prev + 1);
  }, []);

  return {
    loading,
    loadError,
    stats,
    epics,
    radarModalOpen,
    openRadarModal,
    closeRadarModal,
    reload,
  };
}
