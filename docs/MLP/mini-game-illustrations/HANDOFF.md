# Cold-Start Handoff — Illustrated Isometric Phase 1 Roadmap Tiles (`v1.8.0` · `REQ-UX-024`)

**Parent Feature:** [`#216`](https://github.com/meksico/joda-chess/issues/216) · **Milestone:** `v1.8.0` (`Σ 7 SP`)
**Completed Asset Prep:** Story 1 [`#217`](https://github.com/meksico/joda-chess/issues/217) (`2 SP`, `DONE`)
**Next Cold-Start Target:** Story 2 [`#218`](https://github.com/meksico/joda-chess/issues/218) (`5 SP`, `READY`, SemVer `1.7.1 → 1.8.0`)
**Visual Target:** [`./roadmap-reference.jpg`](./roadmap-reference.jpg)
**Editorial Contract:** [`../UI_CONTRACT.md`](../UI_CONTRACT.md)

---

## 1. Confirmed Design Decisions (Locked — Do Not Re-Ask)

1. **Hybrid tile & star states:** Mastered Phase 1 tiles overlay floating transparent `stars_1..3.webp` sprites from Row 5; `3★` (and `isNext`) get a warm golden aura honoring `prefers-reduced-motion: reduce`; the active lesson keeps the crisp editorial `NEXT` / `ДАЛІ` badge; locked lessons render `locked.webp`.
2. **Golden / muted SVG zigzag path:** Phase 1 replaces `.zigzag-slot--bg` grey filler diamonds (`includeFillers: false`) with a dynamic `<svg class="roadmap-zigzag-path">` above `<RoadmapTopoBackdrop />` (golden + glow for active/mastered segments, muted for locked), tracking live horizon-pulled `tf.xPct` in `applyTransforms()`.
3. **Scoped Phase 1 rollout:** Illustrated sprites apply strictly to `phase_1` via the extensible registry in `frontend/src/shared/roadmapTiles.ts`. Phases 2–6 keep existing 3D CSS diamonds unchanged, and `#roadmap-drawer__module-card` remains unchanged.
4. **Contract & stacking invariants:** Maintain `0px` border-radius on all HTML chrome (`UI_CONTRACT.md`) and flat orthographic stacking (`#147`, zero `perspective` / `preserve-3d`, `transform: none` on `.zigzag-tile--illustrated`).
5. **Git hygiene:** Only the 28 WebPs, `roadmap-reference.jpg`, and this `HANDOFF.md` are committed. Raw source PNG `docs/MLP/mini-game-illustrations/roadmap-mini-game-assets.png` stays local and gitignored via `docs/MLP/mini-game-illustrations/*.png`.

---

## 2. Verified 28-Asset Inventory (`225.3 KB` Total)

Generated and alpha-verified by [`scripts/slice_roadmap_tiles.py`](../../../scripts/slice_roadmap_tiles.py) (`ffmpeg` `libwebp -lossless 0 -quality 88 -compression_level 6 -pix_fmt yuva420p` with `bgra` fallback, `format=rgba` + `pad=...:color=0x00000000`):

- **Phase 1 tiles (`24` files):** `frontend/public/roadmap-tiles/phase_1/mg_1_1_1.webp` .. `mg_1_4_6.webp` (`184 × 144` px RGBA, shared diamond baseline `solid_bot_y = 138`, centered on `x = 92`).
- **Shared locked tile (`1` file):** `frontend/public/roadmap-tiles/shared/locked.webp` (`184 × 144` px RGBA, cropped `128×79` at `(285, 643)`, scaled `1.34×` Lanczos to `172×106`, padded at `(6, 35)` to match open board footprint at `solid_bot_y = 138`).
- **Shared star badges (`3` files):** `frontend/public/roadmap-tiles/shared/stars_1..3.webp` (`148 × 82` px RGBA, horizontally centered, bottom baseline `y = 78`).
- **Measured total size:** `225.3 KB` across all 28 WebP files (`6.3–14 KB` per tile, `3.9–9.2 KB` per star badge).
- **Automated assertions passed:** `RIFF....WEBP` magic bytes, exact decoded RGBA buffer length, all 4 exterior corners `(1, 1)` / `(w-2, 1)` / `(1, h-2)` / `(w-2, h-2)` `alpha == 0`, opaque interior probes `(92, 95)` (`alpha == 255` on tiles + `locked`) and `(74, 62)` (`alpha == 255` on `stars_1..3`), and zero caption bleed (`y = 142..143` max alpha `0` on all 24 tiles; `y = 141..143` max alpha `0` on `mg_1_4_6.webp`).
- **Visual spot-checks passed:** `mg_1_1_1.webp`, `mg_1_2_6.webp`, `mg_1_3_6.webp`, `mg_1_4_3.webp`, `mg_1_4_6.webp`, `locked.webp`, `stars_1.webp`, `stars_2.webp`, `stars_3.webp` (no clipped glows/trophies/stopwatch/wreaths/ribbons, zero caption bleed, crisp transparent edges).

### Crop & Pad Coordinates (`1344 × 756` Source PNG)

| Module ID / Sprite | Output Path | `crop=w:h:x:y` | Transform / `pad=W:H:px:py` | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `mg_1_1_1` | `phase_1/mg_1_1_1.webp` | `178:142:45:13` | `pad=184:144:4:0` | Row 1 (`y<=154`, cap@156) |
| `mg_1_1_2` | `phase_1/mg_1_1_2.webp` | `180:121:259:33` | `pad=184:144:2:21` | |
| `mg_1_1_3` | `phase_1/mg_1_1_3.webp` | `180:124:474:31` | `pad=184:144:2:18` | |
| `mg_1_1_4` | `phase_1/mg_1_1_4.webp` | `179:132:690:22` | `pad=184:144:3:10` | |
| `mg_1_1_5` | `phase_1/mg_1_1_5.webp` | `180:128:905:27` | `pad=184:144:2:14` | |
| `mg_1_1_6` | `phase_1/mg_1_1_6.webp` | `180:123:1120:31` | `pad=184:144:2:19` | |
| `mg_1_2_1` | `phase_1/mg_1_2_1.webp` | `177:130:45:181` | `pad=184:144:4:11` | Row 2 (`y<=310`, cap@313) |
| `mg_1_2_2` | `phase_1/mg_1_2_2.webp` | `180:128:259:183` | `pad=184:144:2:13` | |
| `mg_1_2_3` | `phase_1/mg_1_2_3.webp` | `180:114:474:197` | `pad=184:144:2:27` | |
| `mg_1_2_4` | `phase_1/mg_1_2_4.webp` | `179:114:690:197` | `pad=184:144:4:27` | |
| `mg_1_2_5` | `phase_1/mg_1_2_5.webp` | `179:131:905:180` | `pad=184:144:3:10` | |
| `mg_1_2_6` | `phase_1/mg_1_2_6.webp` | `180:123:1120:188` | `pad=184:144:2:18` | |
| `mg_1_3_1` | `phase_1/mg_1_3_1.webp` | `178:112:45:356` | `pad=184:144:4:29` | Row 3 (`y<=467`, cap@470) |
| `mg_1_3_2` | `phase_1/mg_1_3_2.webp` | `180:120:259:348` | `pad=184:144:2:21` | |
| `mg_1_3_3` | `phase_1/mg_1_3_3.webp` | `179:120:475:348` | `pad=184:144:4:21` | |
| `mg_1_3_4` | `phase_1/mg_1_3_4.webp` | `179:121:690:347` | `pad=184:144:4:20` | |
| `mg_1_3_5` | `phase_1/mg_1_3_5.webp` | `179:112:905:356` | `pad=184:144:4:29` | |
| `mg_1_3_6` | `phase_1/mg_1_3_6.webp` | `180:135:1120:333` | `pad=184:144:2:6` | |
| `mg_1_4_1` | `phase_1/mg_1_4_1.webp` | `161:109:53:501` | `pad=184:144:12:32` | Row 4 (`y<=609`, cap@613/614) |
| `mg_1_4_2` | `phase_1/mg_1_4_2.webp` | `161:109:268:501` | `pad=184:144:12:32` | |
| `mg_1_4_3` | `phase_1/mg_1_4_3.webp` | `168:107:480:503` | `pad=184:144:8:35` | |
| `mg_1_4_4` | `phase_1/mg_1_4_4.webp` | `169:117:694:493` | `pad=184:144:8:25` | |
| `mg_1_4_5` | `phase_1/mg_1_4_5.webp` | `162:109:913:501` | `pad=184:144:12:32` | |
| `mg_1_4_6` | `phase_1/mg_1_4_6.webp` | `172:121:1124:489` | `pad=184:144:6:20` | Hard crop `y<=609` (caption @ `614`) |
| `locked` | `shared/locked.webp` | `128:79:285:643` | `scale=172:106:flags=lanczos,pad=184:144:6:35` | `1.34×` Lanczos, `solid_bot_y=138` |
| `stars_1` | `shared/stars_1.webp` | `64:78:532:643` | `pad=148:82:42:1` | Centered, bottom `y=78` |
| `stars_2` | `shared/stars_2.webp` | `98:73:730:648` | `pad=148:82:25:6` | Centered, bottom `y=78` |
| `stars_3` | `shared/stars_3.webp` | `143:77:923:644` | `pad=148:82:2:2` | Centered, bottom `y=78` |

---

## 3. Tile Visual State Matrix, Registry API & HTTP Cache

### Visual States (`phase_1` Illustrated Mode)

| State | Base Sprite | Star Overlay | Aura / Glow | Badge / Chrome |
| :--- | :--- | :--- | :--- | :--- |
| `locked` | `shared/locked.webp` | None | None | No `NEXT` badge |
| `unlocked` / `in_progress` | `phase_1/<moduleId>.webp` | None | None | Optional `NEXT` / `ДАЛІ` if `isNext` |
| `active` (`isNext`) | `phase_1/<moduleId>.webp` | None | `.zigzag-tile-art__aura--active` | Crisp `0px` editorial `NEXT` / `ДАЛІ` badge |
| `mastered` (`1★` / `2★`) | `phase_1/<moduleId>.webp` | `shared/stars_1.webp` / `stars_2.webp` | None | None |
| `mastered` (`3★`) | `phase_1/<moduleId>.webp` | `shared/stars_3.webp` | `.zigzag-tile-art__aura--gold` (reduced-motion safe) | None |

### Frontend Registry & Preloader (`frontend/src/shared/roadmapTiles.ts`)

- Constants: `ROADMAP_TILE_WIDTH = 184`, `ROADMAP_TILE_HEIGHT = 144`, `ROADMAP_STAR_BADGE_WIDTH = 148`, `ROADMAP_STAR_BADGE_HEIGHT = 82`, `PHASE_1_ROADMAP_MODULE_IDS` (`24` IDs in backend catalog order).
- Helpers: `hasIllustratedRoadmapPhase(phaseId)`, `getRoadmapTileUrl(moduleId)`, `getRoadmapLockedTileUrl()`, `getRoadmapStarBadgeUrl(stars)`.
- Preloader: `preloadRoadmapPhaseTiles(phaseId)` caches decoded `HTMLImageElement` instances (`decoding = 'async'`, `decode()` + `onerror` eviction for retry), plus `getPreloadedRoadmapTileCount()` and `resetRoadmapTilePreloadCache()` for tests.

### Backend HTTP Cache (`backend/src/jodachess/presentation/app.py`)

- `_resolve_static_cache_control()` serves both `epic-tiles/` and `roadmap-tiles/` with:
  `Cache-Control: public, max-age=604800, stale-while-revalidate=86400`
- MIME type resolves to `image/webp` via `_resolve_static_media_type()`.

---

## 4. Integration Invariants & Story 2 (`#218`) Checklist

1. `frontend/src/domain/roadmapGeometry.ts` + tests: export `ZIGZAG_ILLUSTRATED_ROW_STEP_PX = 104`, backward-compatible `ZigzagLayoutOptions` (`rowStepPx`, `topPaddingPx`, `bottomPaddingPx`, `includeFillers`), and pure `buildZigzagEdges(nodes, modules, nextModuleId)`.
2. `RoadmapView.tsx`: call `preloadRoadmapPhaseTiles(selectedPhase)` in `useEffect`. Keep `#roadmap-drawer__module-card` unchanged.
3. `RoadmapZigzagMap.tsx`: activate illustrated mode strictly when all displayed modules resolve via `getRoadmapTileUrl()`; render `<svg className="roadmap-zigzag-path" data-testid="roadmap-zigzag-path" aria-hidden="true">` above `<RoadmapTopoBackdrop />` with zero `.zigzag-slot--bg` fillers; sync line `x1/y1/x2/y2` to live `tf.xPct` in `applyTransforms()`; keep `transform: none` on `.zigzag-tile--illustrated` and preserve all `data-*` and `aria-*` attributes.
4. `frontend/src/index.css`: add `--roadmap-path-active`, `--roadmap-path-active-glow`, and `--roadmap-path-locked` across `:root` and all 9 themes; add responsive illustrated sizing (`152×119`, `134×105 <= 389px`, `118×92 <= 349px`), `:focus-visible`, and `prefers-reduced-motion: reduce`.
5. Tests, screenshots, docs & SemVer `1.7.1 → 1.8.0`: extend `RoadmapZigzagMap.test.tsx` and `frontend/e2e/roadmap-lessons.spec.ts` (9×9 audit), inspect live screenshots (`390×844` `forest`/`sand`, `320×568` `obsidian`, `1280×800` `monochrome`), update `docs/MLP/UI_CONTRACT.md` §11, `SRS.md`, `CHANGELOG.md`, `WBS.md`, and bump all 6 canonical SemVer files + `frontend/package-lock.json`.
