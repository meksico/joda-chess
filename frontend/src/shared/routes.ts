import type { SilmanImbalanceKey } from '../domain/selfReview';
import { SILMAN_IMBALANCE_KEYS } from '../domain/selfReview';

export type PlayMode = 'sparring' | 'rapid_training';
export type DiaryModeFilter = 'all' | 'rapid_training' | 'sparring';
export type SparringLevel = 1 | 2 | 3;
export type RapidLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type RapidTimeControl = '15+10' | '10+5';
export type RapidCheckInProtocol = 'move12';
export type EtudeId = 'etude-1' | 'etude-2' | 'etude-3' | 'etude-4' | 'etude-5';
export type AdminFilter = 'all' | 'confusing' | 'pulse';
export type PhaseId = 'phase_1' | 'phase_2' | 'phase_3' | 'phase_4' | 'phase_5' | 'phase_6';
export type LearnTab = 'lesson' | 'practice';
export type ScorecardTab = 'radar' | 'review';
export type BadgeFamilyFilter =
  | 'ALL'
  | 'PHASE_GATE'
  | 'COGNITIVE_SKILL'
  | 'CONTINUITY_PROCESS'
  | 'STREAK_CADENCE';
export type BadgeRankFilter = 'ALL' | 'BRONZE' | 'SILVER' | 'GOLD' | 'MASTER';
export type WoodpeckerCycleNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type AppRoute =
  | { name: 'hub'; settings?: 'open' }
  | { name: 'signin' }
  | { name: 'play'; mode: 'sparring'; level: SparringLevel; settings?: 'open' }
  | {
      name: 'play';
      mode: 'rapid_training';
      tc: RapidTimeControl;
      level: RapidLevel;
      checkin?: RapidCheckInProtocol;
      settings?: 'open';
    }
  | { name: 'scorecard'; gameId: string; tab?: ScorecardTab; settings?: 'open' }
  | {
      name: 'admin';
      filter: AdminFilter;
      fromDate?: string;
      limit?: number;
      settings?: 'open';
    }
  | {
      name: 'roadmap';
      phase: PhaseId;
      cycle?: WoodpeckerCycleNumber;
      settings?: 'open';
    }
  | { name: 'learn'; moduleId: string; tab: LearnTab; settings?: 'open' }
  | { name: 'mistakeVault'; moduleId?: string; settings?: 'open' }
  | {
      name: 'badges';
      family: BadgeFamilyFilter;
      rank: BadgeRankFilter;
      settings?: 'open';
    }
  | {
      name: 'diary';
      mode: DiaryModeFilter;
      imbalance?: SilmanImbalanceKey;
      qualifiedOnly?: boolean;
      settings?: 'open';
    };

export type RouteNoticeKey = 'missingGame' | 'missingModule' | 'unknownRoute';

export const ROUTE_PATHS = {
  root: '/',
  hub: '/hub',
  signin: '/signin',
  play: '/play',
  scorecardBase: '/scorecard',
  adminFeedback: '/admin/feedback',
  roadmap: '/roadmap',
  learnBase: '/learn',
  mistakeVault: '/mistake-vault',
  woodpecker: '/woodpecker',
  profileBadges: '/profile/badges',
  profileDiary: '/profile/diary',
} as const;

export const QUERY_KEYS = {
  mode: 'mode',
  level: 'level',
  tc: 'tc',
  checkin: 'checkin',
  id: 'id',
  filter: 'filter',
  fromDate: 'fromDate',
  limit: 'limit',
  phase: 'phase',
  tab: 'tab',
  moduleId: 'moduleId',
  cycle: 'cycle',
  family: 'family',
  rank: 'rank',
  imbalance: 'imbalance',
  qualified: 'qualified',
  settings: 'settings',
} as const;

export const DEFAULT_ADMIN_LIMIT = 25;
export const MAX_ADMIN_LIMIT = 100;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const RAPID_TIME_CONTROLS: readonly RapidTimeControl[] = ['15+10', '10+5'] as const;
export const RAPID_LEVELS: readonly RapidLevel[] = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export const DEFAULT_RAPID_TC: RapidTimeControl = '15+10';
export const DEFAULT_RAPID_LEVEL: RapidLevel = 4;

export const ETUDE_IDS: readonly EtudeId[] = [
  'etude-1',
  'etude-2',
  'etude-3',
  'etude-4',
  'etude-5',
] as const;

export const PHASE_IDS: readonly PhaseId[] = [
  'phase_1',
  'phase_2',
  'phase_3',
  'phase_4',
  'phase_5',
  'phase_6',
] as const;

export const DEFAULT_HUB_ROUTE: AppRoute = {
  name: 'hub',
};

export const DEFAULT_PLAY_ROUTE: AppRoute = {
  name: 'play',
  mode: 'sparring',
  level: 1,
};

export const DEFAULT_ROADMAP_ROUTE: AppRoute = {
  name: 'roadmap',
  phase: 'phase_1',
};

const VALID_ADMIN_FILTERS: readonly AdminFilter[] = ['all', 'confusing', 'pulse'] as const;
const VALID_LEARN_TABS: readonly LearnTab[] = ['lesson', 'practice'] as const;
const VALID_SCORECARD_TABS: readonly ScorecardTab[] = ['radar', 'review'] as const;
export const BADGE_FAMILY_FILTERS: readonly BadgeFamilyFilter[] = [
  'ALL',
  'PHASE_GATE',
  'COGNITIVE_SKILL',
  'CONTINUITY_PROCESS',
  'STREAK_CADENCE',
] as const;
export const BADGE_RANK_FILTERS: readonly BadgeRankFilter[] = [
  'ALL',
  'BRONZE',
  'SILVER',
  'GOLD',
  'MASTER',
] as const;

export const DEFAULT_BADGES_ROUTE: AppRoute = {
  name: 'badges',
  family: 'ALL',
  rank: 'ALL',
};

export const WOODPECKER_CYCLE_NUMBERS: readonly WoodpeckerCycleNumber[] = [
  1, 2, 3, 4, 5, 6, 7,
] as const;

export const DIARY_MODE_FILTERS: readonly DiaryModeFilter[] = [
  'all',
  'rapid_training',
  'sparring',
] as const;

export const DEFAULT_DIARY_ROUTE: AppRoute = {
  name: 'diary',
  mode: 'all',
};

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') {
    return '/';
  }
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed || '/';
}

function parseSparringLevel(value: string | null): SparringLevel {
  if (value === '2') {
    return 2;
  }
  if (value === '3') {
    return 3;
  }
  return 1;
}

function parseRapidLevel(value: string | null): RapidLevel {
  if (!value) {
    return DEFAULT_RAPID_LEVEL;
  }
  const parsed = Number.parseInt(value.trim(), 10);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 8) {
    return parsed as RapidLevel;
  }
  return DEFAULT_RAPID_LEVEL;
}

function parseRapidTimeControl(value: string | null): RapidTimeControl {
  if (!value) {
    return DEFAULT_RAPID_TC;
  }
  // URLSearchParams decodes '+' in query strings as space; normalize both '15+10' and '15 10'.
  const normalized = value.trim().replace(/\s+/g, '+');
  if (normalized === '10+5') {
    return '10+5';
  }
  return DEFAULT_RAPID_TC;
}

function parseRapidCheckIn(value: string | null): RapidCheckInProtocol | undefined {
  return value === 'move12' ? 'move12' : undefined;
}

function parseAdminFilter(value: string | null): AdminFilter {
  if (value !== null && (VALID_ADMIN_FILTERS as readonly string[]).includes(value)) {
    return value as AdminFilter;
  }
  return 'all';
}

function parsePhaseId(value: string | null): PhaseId {
  if (value !== null && (PHASE_IDS as readonly string[]).includes(value)) {
    return value as PhaseId;
  }
  return 'phase_1';
}

function parseLearnTab(value: string | null): LearnTab {
  if (value !== null && (VALID_LEARN_TABS as readonly string[]).includes(value)) {
    return value as LearnTab;
  }
  return 'lesson';
}

function parseScorecardTab(value: string | null): ScorecardTab | undefined {
  if (value !== null && (VALID_SCORECARD_TABS as readonly string[]).includes(value)) {
    return value as ScorecardTab;
  }
  return undefined;
}

function parseBadgeFamilyFilter(value: string | null): BadgeFamilyFilter {
  if (value !== null && (BADGE_FAMILY_FILTERS as readonly string[]).includes(value)) {
    return value as BadgeFamilyFilter;
  }
  return 'ALL';
}

function parseBadgeRankFilter(value: string | null): BadgeRankFilter {
  if (value !== null && (BADGE_RANK_FILTERS as readonly string[]).includes(value)) {
    return value as BadgeRankFilter;
  }
  return 'ALL';
}

function parseSettingsParam(value: string | null): 'open' | undefined {
  return value === 'open' ? 'open' : undefined;
}

function parseDiaryModeFilter(value: string | null): DiaryModeFilter {
  if (value !== null && (DIARY_MODE_FILTERS as readonly string[]).includes(value)) {
    return value as DiaryModeFilter;
  }
  return 'all';
}

function parseDiaryImbalanceFilter(value: string | null): SilmanImbalanceKey | undefined {
  if (!value) {
    return undefined;
  }
  const normalized = value.trim().toLowerCase();
  if ((SILMAN_IMBALANCE_KEYS as readonly string[]).includes(normalized)) {
    return normalized as SilmanImbalanceKey;
  }
  return undefined;
}

function parseDiaryQualifiedOnly(value: string | null): boolean | undefined {
  return value === 'true' || value === '1' ? true : undefined;
}

function parseWoodpeckerCycle(value: string | null): WoodpeckerCycleNumber | undefined {
  if (!value) {
    return undefined;
  }
  const parsed = Number.parseInt(value.trim(), 10);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 7) {
    return parsed as WoodpeckerCycleNumber;
  }
  return undefined;
}

function parseAdminFromDate(value: string | null): string | undefined {
  if (!value) {
    return undefined;
  }
  const trimmed = value.trim();
  if (!ISO_DATE_RE.test(trimmed)) {
    return undefined;
  }
  const [year, month, day] = trimmed.split('-').map((part) => Number.parseInt(part, 10));
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return undefined;
  }
  return trimmed;
}

function parseAdminLimit(value: string | null): number | undefined {
  if (!value) {
    return undefined;
  }
  const parsed = Number.parseInt(value.trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_ADMIN_LIMIT) {
    return undefined;
  }
  if (parsed === DEFAULT_ADMIN_LIMIT) {
    return undefined;
  }
  return parsed;
}

export function buildRouteUrl(route: AppRoute): string {
  switch (route.name) {
    case 'hub': {
      const params = new URLSearchParams();
      if (route.settings === 'open') {
        params.set(QUERY_KEYS.settings, 'open');
      }
      const qs = params.toString();
      return qs ? `${ROUTE_PATHS.hub}?${qs}` : ROUTE_PATHS.hub;
    }
    case 'signin':
      return ROUTE_PATHS.signin;
    case 'play': {
      const params = new URLSearchParams();
      params.set(QUERY_KEYS.mode, route.mode);
      if (route.mode === 'rapid_training') {
        params.set(QUERY_KEYS.tc, route.tc);
        params.set(QUERY_KEYS.level, String(route.level));
        if (route.checkin === 'move12') {
          params.set(QUERY_KEYS.checkin, 'move12');
        }
      } else {
        params.set(QUERY_KEYS.level, String(route.level));
      }
      if (route.settings === 'open') {
        params.set(QUERY_KEYS.settings, 'open');
      }
      return `${ROUTE_PATHS.play}?${params.toString()}`;
    }
    case 'scorecard': {
      const base = `${ROUTE_PATHS.scorecardBase}/${encodeURIComponent(route.gameId)}`;
      const params = new URLSearchParams();
      if (route.tab === 'review' || route.tab === 'radar') {
        params.set(QUERY_KEYS.tab, route.tab);
      }
      if (route.settings === 'open') {
        params.set(QUERY_KEYS.settings, 'open');
      }
      const qs = params.toString();
      return qs ? `${base}?${qs}` : base;
    }
    case 'admin': {
      const params = new URLSearchParams();
      params.set(QUERY_KEYS.filter, route.filter);
      const validFromDate = parseAdminFromDate(route.fromDate ?? null);
      if (validFromDate) {
        params.set(QUERY_KEYS.fromDate, validFromDate);
      }
      const validLimit =
        route.limit !== undefined ? parseAdminLimit(String(route.limit)) : undefined;
      if (validLimit !== undefined) {
        params.set(QUERY_KEYS.limit, String(validLimit));
      }
      if (route.settings === 'open') {
        params.set(QUERY_KEYS.settings, 'open');
      }
      return `${ROUTE_PATHS.adminFeedback}?${params.toString()}`;
    }
    case 'roadmap': {
      const params = new URLSearchParams();
      params.set(QUERY_KEYS.phase, route.phase);
      if (route.phase === 'phase_5' && route.cycle !== undefined) {
        params.set(QUERY_KEYS.cycle, String(route.cycle));
      }
      if (route.settings === 'open') {
        params.set(QUERY_KEYS.settings, 'open');
      }
      return `${ROUTE_PATHS.roadmap}?${params.toString()}`;
    }
    case 'learn': {
      const params = new URLSearchParams();
      params.set(QUERY_KEYS.tab, route.tab);
      if (route.settings === 'open') {
        params.set(QUERY_KEYS.settings, 'open');
      }
      return `${ROUTE_PATHS.learnBase}/${encodeURIComponent(route.moduleId)}?${params.toString()}`;
    }
    case 'mistakeVault': {
      const params = new URLSearchParams();
      const moduleId = route.moduleId?.trim();
      if (moduleId) {
        params.set(QUERY_KEYS.moduleId, moduleId);
      }
      if (route.settings === 'open') {
        params.set(QUERY_KEYS.settings, 'open');
      }
      const qs = params.toString();
      return qs ? `${ROUTE_PATHS.mistakeVault}?${qs}` : ROUTE_PATHS.mistakeVault;
    }
    case 'badges': {
      const params = new URLSearchParams();
      if (route.family !== 'ALL') {
        params.set(QUERY_KEYS.family, route.family);
      }
      if (route.rank !== 'ALL') {
        params.set(QUERY_KEYS.rank, route.rank);
      }
      if (route.settings === 'open') {
        params.set(QUERY_KEYS.settings, 'open');
      }
      const qs = params.toString();
      return qs ? `${ROUTE_PATHS.profileBadges}?${qs}` : ROUTE_PATHS.profileBadges;
    }
    case 'diary': {
      const params = new URLSearchParams();
      if (route.mode !== 'all') {
        params.set(QUERY_KEYS.mode, route.mode);
      }
      if (route.imbalance) {
        params.set(QUERY_KEYS.imbalance, route.imbalance);
      }
      if (route.qualifiedOnly) {
        params.set(QUERY_KEYS.qualified, 'true');
      }
      if (route.settings === 'open') {
        params.set(QUERY_KEYS.settings, 'open');
      }
      const qs = params.toString();
      return qs ? `${ROUTE_PATHS.profileDiary}?${qs}` : ROUTE_PATHS.profileDiary;
    }
  }
}

export function parseRoute(
  pathname: string,
  search: string,
): { route: AppRoute; notice?: RouteNoticeKey; canonicalUrl: string } {
  const path = normalizePathname(pathname);
  const params = new URLSearchParams(search);

  if (path === ROUTE_PATHS.root || path === ROUTE_PATHS.hub) {
    const settings = parseSettingsParam(params.get(QUERY_KEYS.settings));
    const route: AppRoute = {
      name: 'hub',
      ...(settings ? { settings } : {}),
    };
    return {
      route,
      canonicalUrl: buildRouteUrl(route),
    };
  }

  if (path === ROUTE_PATHS.signin) {
    const route: AppRoute = { name: 'signin' };
    return {
      route,
      canonicalUrl: buildRouteUrl(route),
    };
  }

  if (path === ROUTE_PATHS.play) {
    const rawMode = params.get(QUERY_KEYS.mode);
    const settings = parseSettingsParam(params.get(QUERY_KEYS.settings));
    if (rawMode === 'etude') {
      // Legacy POC alias (#119): silently redirect ?mode=etude to Phase 1 Roadmap.
      const route: AppRoute = {
        name: 'roadmap',
        phase: 'phase_1',
        ...(settings ? { settings } : {}),
      };
      return { route, canonicalUrl: buildRouteUrl(route) };
    }

    if (rawMode === 'rapid_training') {
      const checkin = parseRapidCheckIn(params.get(QUERY_KEYS.checkin));
      const route: AppRoute = {
        name: 'play',
        mode: 'rapid_training',
        tc: parseRapidTimeControl(params.get(QUERY_KEYS.tc)),
        level: parseRapidLevel(params.get(QUERY_KEYS.level)),
        ...(checkin ? { checkin } : {}),
        ...(settings ? { settings } : {}),
      };
      return { route, canonicalUrl: buildRouteUrl(route) };
    }

    const route: AppRoute = {
      name: 'play',
      mode: 'sparring',
      level: parseSparringLevel(params.get(QUERY_KEYS.level)),
      ...(settings ? { settings } : {}),
    };
    return { route, canonicalUrl: buildRouteUrl(route) };
  }

  if (path === ROUTE_PATHS.scorecardBase || path.startsWith(`${ROUTE_PATHS.scorecardBase}/`)) {
    const rawSegment = path.slice(ROUTE_PATHS.scorecardBase.length).replace(/^\/+/, '');
    let decodedSegment = '';
    try {
      decodedSegment = decodeURIComponent(rawSegment).trim();
    } catch {
      decodedSegment = '';
    }
    if (!decodedSegment || decodedSegment.includes('/')) {
      return {
        route: DEFAULT_PLAY_ROUTE,
        notice: 'missingGame',
        canonicalUrl: buildRouteUrl(DEFAULT_PLAY_ROUTE),
      };
    }
    const parsedTab = parseScorecardTab(params.get(QUERY_KEYS.tab));
    const settings = parseSettingsParam(params.get(QUERY_KEYS.settings));
    const route: AppRoute = {
      name: 'scorecard',
      gameId: decodedSegment,
      ...(parsedTab ? { tab: parsedTab } : {}),
      ...(settings ? { settings } : {}),
    };
    return { route, canonicalUrl: buildRouteUrl(route) };
  }

  if (path === ROUTE_PATHS.adminFeedback) {
    const parsedFromDate = parseAdminFromDate(params.get(QUERY_KEYS.fromDate));
    const parsedLimit = parseAdminLimit(params.get(QUERY_KEYS.limit));
    const settings = parseSettingsParam(params.get(QUERY_KEYS.settings));
    const route: AppRoute = {
      name: 'admin',
      filter: parseAdminFilter(params.get(QUERY_KEYS.filter)),
      ...(parsedFromDate ? { fromDate: parsedFromDate } : {}),
      ...(parsedLimit !== undefined ? { limit: parsedLimit } : {}),
      ...(settings ? { settings } : {}),
    };
    return { route, canonicalUrl: buildRouteUrl(route) };
  }

  if (path === ROUTE_PATHS.roadmap) {
    const phase = parsePhaseId(params.get(QUERY_KEYS.phase));
    const cycle = phase === 'phase_5' ? parseWoodpeckerCycle(params.get(QUERY_KEYS.cycle)) : undefined;
    const settings = parseSettingsParam(params.get(QUERY_KEYS.settings));
    const route: AppRoute = {
      name: 'roadmap',
      phase,
      ...(cycle !== undefined ? { cycle } : {}),
      ...(settings ? { settings } : {}),
    };
    return { route, canonicalUrl: buildRouteUrl(route) };
  }

  if (path === ROUTE_PATHS.profileBadges) {
    const settings = parseSettingsParam(params.get(QUERY_KEYS.settings));
    const route: AppRoute = {
      name: 'badges',
      family: parseBadgeFamilyFilter(params.get(QUERY_KEYS.family)),
      rank: parseBadgeRankFilter(params.get(QUERY_KEYS.rank)),
      ...(settings ? { settings } : {}),
    };
    return { route, canonicalUrl: buildRouteUrl(route) };
  }

  if (path === ROUTE_PATHS.profileDiary) {
    const settings = parseSettingsParam(params.get(QUERY_KEYS.settings));
    const imbalance = parseDiaryImbalanceFilter(params.get(QUERY_KEYS.imbalance));
    const qualifiedOnly = parseDiaryQualifiedOnly(params.get(QUERY_KEYS.qualified));
    const route: AppRoute = {
      name: 'diary',
      mode: parseDiaryModeFilter(params.get(QUERY_KEYS.mode)),
      ...(imbalance ? { imbalance } : {}),
      ...(qualifiedOnly ? { qualifiedOnly } : {}),
      ...(settings ? { settings } : {}),
    };
    return { route, canonicalUrl: buildRouteUrl(route) };
  }

  if (path === ROUTE_PATHS.learnBase || path.startsWith(`${ROUTE_PATHS.learnBase}/`)) {
    const rawSegment = path.slice(ROUTE_PATHS.learnBase.length).replace(/^\/+/, '');
    let decodedSegment = '';
    try {
      decodedSegment = decodeURIComponent(rawSegment).trim();
    } catch {
      decodedSegment = '';
    }
    if (!decodedSegment || decodedSegment.includes('/')) {
      return {
        route: DEFAULT_ROADMAP_ROUTE,
        notice: 'missingModule',
        canonicalUrl: buildRouteUrl(DEFAULT_ROADMAP_ROUTE),
      };
    }
    const settings = parseSettingsParam(params.get(QUERY_KEYS.settings));
    const route: AppRoute = {
      name: 'learn',
      moduleId: decodedSegment,
      tab: parseLearnTab(params.get(QUERY_KEYS.tab)),
      ...(settings ? { settings } : {}),
    };
    return { route, canonicalUrl: buildRouteUrl(route) };
  }

  if (path === ROUTE_PATHS.mistakeVault) {
    const rawModuleId = params.get(QUERY_KEYS.moduleId)?.trim() || undefined;
    const validModuleId =
      rawModuleId && /^[a-zA-Z0-9_-]{2,48}$/.test(rawModuleId) ? rawModuleId : undefined;
    const settings = parseSettingsParam(params.get(QUERY_KEYS.settings));
    const route: AppRoute = {
      name: 'mistakeVault',
      ...(validModuleId ? { moduleId: validModuleId } : {}),
      ...(settings ? { settings } : {}),
    };
    return { route, canonicalUrl: buildRouteUrl(route) };
  }

  // Legacy alias (#115): silently redirect /woodpecker to unified Phase 5 Roadmap.
  if (path === ROUTE_PATHS.woodpecker) {
    const cycle = parseWoodpeckerCycle(params.get(QUERY_KEYS.cycle));
    const settings = parseSettingsParam(params.get(QUERY_KEYS.settings));
    const route: AppRoute = {
      name: 'roadmap',
      phase: 'phase_5',
      ...(cycle !== undefined ? { cycle } : {}),
      ...(settings ? { settings } : {}),
    };
    return { route, canonicalUrl: buildRouteUrl(route) };
  }

  return {
    route: DEFAULT_HUB_ROUTE,
    notice: 'unknownRoute',
    canonicalUrl: buildRouteUrl(DEFAULT_HUB_ROUTE),
  };
}
