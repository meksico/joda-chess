export const ROADMAP_TOPO_TILE_WIDTH = 562;
export const ROADMAP_TOPO_TILE_HEIGHT = 500;
export const ROADMAP_TOPO_DISPLAY_WIDTH = 281;
export const ROADMAP_TOPO_DISPLAY_HEIGHT = 250;

/**
 * Decorative seamless WebP alpha-mask topographic map backdrop for RoadmapZigzagMap.
 * Tinted purely via CSS `background-color: var(--roadmap-topo-ink)` across all 9 themes.
 */
export function RoadmapTopoBackdrop() {
  return (
    <div
      className="roadmap-zigzag-topo"
      data-testid="roadmap-topo-backdrop"
      aria-hidden="true"
    />
  );
}
