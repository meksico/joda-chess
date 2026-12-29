export const ROADMAP_TILE_WIDTH = 184;
export const ROADMAP_TILE_HEIGHT = 144;
export const ROADMAP_STAR_BADGE_WIDTH = 148;
export const ROADMAP_STAR_BADGE_HEIGHT = 82;

export const PHASE_1_ROADMAP_MODULE_IDS = [
  'mg_1_1_1',
  'mg_1_1_2',
  'mg_1_1_3',
  'mg_1_1_4',
  'mg_1_1_5',
  'mg_1_1_6',
  'mg_1_2_1',
  'mg_1_2_2',
  'mg_1_2_3',
  'mg_1_2_4',
  'mg_1_2_5',
  'mg_1_2_6',
  'mg_1_3_1',
  'mg_1_3_2',
  'mg_1_3_3',
  'mg_1_3_4',
  'mg_1_3_5',
  'mg_1_3_6',
  'mg_1_4_1',
  'mg_1_4_2',
  'mg_1_4_3',
  'mg_1_4_4',
  'mg_1_4_5',
  'mg_1_4_6',
] as const;

export type Phase1RoadmapModuleId = (typeof PHASE_1_ROADMAP_MODULE_IDS)[number];
export type RoadmapStarCount = 1 | 2 | 3;

const ILLUSTRATED_PHASE_MODULES: Readonly<Record<string, readonly string[]>> = {
  phase_1: PHASE_1_ROADMAP_MODULE_IDS,
};

const MODULE_TO_TILE_URL: ReadonlyMap<string, string> = new Map(
  Object.entries(ILLUSTRATED_PHASE_MODULES).flatMap(([phaseId, moduleIds]) =>
    moduleIds.map((moduleId) => [moduleId, `/roadmap-tiles/${phaseId}/${moduleId}.webp`] as const),
  ),
);

const ROADMAP_LOCKED_TILE_URL = '/roadmap-tiles/shared/locked.webp';
const ROADMAP_STAR_BADGE_URLS: Readonly<Record<RoadmapStarCount, string>> = {
  1: '/roadmap-tiles/shared/stars_1.webp',
  2: '/roadmap-tiles/shared/stars_2.webp',
  3: '/roadmap-tiles/shared/stars_3.webp',
};

const preloadedRoadmapPhases = new Set<string>();
const decodedRoadmapTileImages = new Map<string, HTMLImageElement>();

export function hasIllustratedRoadmapPhase(phaseId: string): boolean {
  return Object.prototype.hasOwnProperty.call(ILLUSTRATED_PHASE_MODULES, phaseId);
}

export function getRoadmapTileUrl(moduleId: string): string | null {
  return MODULE_TO_TILE_URL.get(moduleId) ?? null;
}

export function getRoadmapLockedTileUrl(): string {
  return ROADMAP_LOCKED_TILE_URL;
}

export function getRoadmapStarBadgeUrl(stars: number): string | null {
  if (stars === 1 || stars === 2 || stars === 3) {
    return ROADMAP_STAR_BADGE_URLS[stars];
  }
  return null;
}

function getRoadmapPhaseAssetUrls(phaseId: string): string[] {
  const moduleIds = ILLUSTRATED_PHASE_MODULES[phaseId];
  if (!moduleIds) {
    return [];
  }
  const urls = moduleIds
    .map((moduleId) => MODULE_TO_TILE_URL.get(moduleId))
    .filter((url): url is string => url !== undefined);
  urls.push(
    ROADMAP_LOCKED_TILE_URL,
    ROADMAP_STAR_BADGE_URLS[1],
    ROADMAP_STAR_BADGE_URLS[2],
    ROADMAP_STAR_BADGE_URLS[3],
  );
  return urls;
}

export function preloadRoadmapPhaseTiles(phaseId: string): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return;
  }
  if (!hasIllustratedRoadmapPhase(phaseId) || preloadedRoadmapPhases.has(phaseId)) {
    return;
  }
  const urls = getRoadmapPhaseAssetUrls(phaseId);
  if (urls.length === 0) {
    return;
  }
  preloadedRoadmapPhases.add(phaseId);
  for (const url of urls) {
    if (decodedRoadmapTileImages.has(url)) {
      continue;
    }
    const img = new Image();
    img.decoding = 'async';
    const evictOnFailure = (): void => {
      if (decodedRoadmapTileImages.get(url) === img) {
        decodedRoadmapTileImages.delete(url);
        preloadedRoadmapPhases.delete(phaseId);
      }
    };
    img.onerror = evictOnFailure;
    img.src = url;
    decodedRoadmapTileImages.set(url, img);
    if (typeof img.decode === 'function') {
      void img.decode().catch(evictOnFailure);
    }
  }
}

export function getPreloadedRoadmapTileCount(): number {
  return decodedRoadmapTileImages.size;
}

export function resetRoadmapTilePreloadCache(): void {
  preloadedRoadmapPhases.clear();
  decodedRoadmapTileImages.clear();
}
