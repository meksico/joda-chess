# JodaChess — Immutable Editorial UI Contract (`v1.0.0`)

**Status:** Locked Source of Truth (derived verbatim from live `v0.11.5`)  
**Applies to:** All 16 base screens + shared overlays migrated under Milestone `v1.0.0`.

---

## 1. Source-of-Truth Precedence (Anti-Drift Law)

When any visual detail disagrees across references, resolve strictly in this order:

1. **Live code & tokens:** `frontend/src/index.css`, `frontend/src/shared/boardThemes.ts`, `AppTopBar.tsx`, `EditorialBottomNav.tsx`, `EditorialArenaShell.tsx`, `EditorialPageShell.tsx`, and 3D `ChessBoard.tsx`.
2. **This contract:** `docs/MLP/UI_CONTRACT.md` (exact heights, font roles, radius carve-out, and anti-CRM guardrails).
3. **AI / concept mockups:** `docs/MLP/mockups/*.png` (**information architecture and section order ONLY**). Never copy 2D mockup chess pieces, approximated font weights, or arbitrary mockup heights.

---

## 2. Locked Geometry & Height Table (`frontend/src/index.css`)

| Element / Selector | CSS Token (Story 1) | Default | Compact Landscape (`max-height: 430px`) | Ultra-Compact (`max-height: 360px`) | Borders & Surface |
| :--- | :--- | :---: | :---: | :---: | :--- |
| Topbar (`.arena-topbar.editorial-topbar`) | `--ed-topbar-h` | `52px` | `42px` | `38px` (game) | `padding: 0 12px`, `bg: var(--bg)`, `border-bottom: 1px solid var(--border-strong)` |
| Topbar controls (`.editorial-brand-mark`, `.editorial-back-btn`, `.editorial-avatar-btn`, `.editorial-menu-btn`, `.editorial-topbar-badge`, `.editorial-streak-pill`) | `--ed-control-h` | `32px` | `32px` | `32px` | Square `32×32px` icons/avatar/brand mark, `1px solid var(--border-strong)` |
| Collapsible prompt / coach toggle (`.editorial-play-coach-toggle`) | `--ed-strip-toggle-h` | `min-height: 36px` | `min-height: 36px` | `min-height: 36px` | `padding: 0 12px`, `bg: var(--surface)`, `border-bottom: 1px solid var(--border-strong)` |
| Board status strip (`.editorial-play-status-bar`) | `--ed-status-bar-h` | `min-height: 34px` | `min-height: 26px` | `min-height: 24px` | `padding: 4px 12px`, `bg: var(--bg)` (`--surface` desktop), `border-top: 1px solid var(--border)` |
| Bottom 3-tab nav (`.editorial-bottom-nav__tab`) | `--ed-bottom-bar-h` | `min-height: 46px` | `min-height: 36px` | `min-height: 36px` | `border-top: 1px solid var(--border-strong)`, `1px solid var(--border)` vertical dividers |
| Bottom arena action bar (`.editorial-play-action-bar > .editorial-play-action-btn`) | `--ed-bottom-bar-h` | `min-height: 46px` | `min-height: 34px` | `min-height: 30px` | `border-top: 1px solid var(--border-strong)`, `1px` vertical dividers, single `.arena-btn--primary` |

### Layout Columns & Breakpoints
- **Shell (`.editorial-shell`):** `100dvh`, `overflow: hidden` (scroll strictly inside inner page regions).
- **Single-column pages & portrait arenas (`.editorial-column`):** `max-width: 430px`, horizontally centered on viewports `> 430px` with hairline side borders.
- **Wide desktop arenas (`.editorial-play-desktop-grid`, `> 1024px` landscape):** `max-width: 1120px` centered, `grid-template-columns: minmax(0, 1fr) 380px`, `gap: 24px`, `padding: 20px 24px`.
- **Bottom 3-tab nav visibility:** Shown on Hub, Roadmap, Badge Cabinet, Annotated Diary, and Admin Feedback. **Always hidden** on all 9 board arenas (`04`–`12`) and `SignInView` (`01`).

---

## 3. Locked Typography & Numerals

| Role | Family Token | Weight | Size | Line-Height / Case | Notes |
| :--- | :--- | :---: | :---: | :---: | :--- |
| Brand mark title | `--font-display` (`Barlow Condensed`) | `800` | `21px` (`18px` `<= 360px`) | `0.92`, uppercase | `letter-spacing: 0.03em` |
| Header title | `--font-display` | `800` | `18px` | `0.96`, uppercase | `letter-spacing: 0.02em`, ellipsis |
| Page H1 (`DASHBOARD`, etc.) | `--font-display` | `800` | `clamp(32px, 8.5vw, 42px)` | `0.92`, uppercase | Primary surface title |
| Hero score | `--font-display` | `800` | `48px` | `0.9`, tabular | Inverted `--accent-ink` |
| KPI metric value | `--font-display` | `800` | `25px` | `0.96`, tabular | Centered inside hairline cells |
| Section H2 | `--font-display` | `800` | `20px` | `0.92`, uppercase | Hairline section headers |
| Bottom nav tab | `--font-display` | `700` | `14px` | uppercase | `letter-spacing: 0.08em` |
| Arena action button | `--font-display` | `800` | `13px` (`12px` `<= 360px`) | uppercase | `letter-spacing: 0.06em` |
| Header subtitle | `--font-ui` (`Inter`) | `500` | `11px` | `1.15` | `color: var(--muted)` |
| Body / notes | `--font-ui` | `500` | `12px–13px` | `1.3` | Calm density |
| Micro / kicker label | `--font-ui` | `700` | `9.5px–11px` | uppercase | `letter-spacing: 0.06–0.08em` |

- **Tabular numerals:** Every clock, eval, rating, score, streak, move count, and percentage MUST use `.editorial-tabular` (`font-variant-numeric: tabular-nums`).

---

## 4. Board Art, Zero-Radius & Theme Invariants

- **Zero-radius rule:** Apply `border-radius: 0px !important` across all `.editorial-shell` chrome, cards, buttons, badges, inputs, modals, popovers, avatars, and progress bars.
- **Carve-out (`.cboard-stage`):** NEVER flatten internal 3D chessboard geometry, `Tray`/`Slab` frames, or circular legal-move dots.
- **Single board renderer:** `<ChessBoard />` (`frontend/src/components/ChessBoard.tsx`) renders all 9 board views using all 12 pre-baked `216×324` luxury satin WebP figurines (`/pieces/luxury-satin/{w,b}{K,Q,R,B,N,P}.webp`).
- **Single primary CTA per view:** Style with `.arena-btn--primary` (`background: var(--accent); color: var(--accent-ink)`).
- **9-Theme × 10-Token Schema:** All 9 presets (`monochrome`, `forest`, `sand`, `berry`, `nordic`, `lavender`, `walnut`, `ochre`, `obsidian`) bind UI chrome and board simultaneously to `--bg`, `--ink`, `--surface`, `--muted`, `--border`, `--border-strong`, `--accent`, `--accent-ink`, `--board-light`, and `--board-dark` with WCAG AA contrast (`>= 4.5:1`).

---

## 5. Anti-CRM & Automated Enforcement

- **Zero visible dev IDs:** Never print `MG-*`, `ST-*`, `EG-*`, `IM-*`, `WP-*`, `YU-*`, `ACH-*`, or `STRK-*` on primary surfaces. Preserve semantic `data-module-id` / `data-module-code` attributes for tests.
- **Static checks (`scripts/quality_check.py`):**
  - `_check_single_chessboard_invariant` (`ChessBoard.tsx` sole renderer across all 9 arenas).
  - `_check_single_topbar_invariant` (`AppTopBar` variants across all authenticated screens).
  - `_check_global_theme_shell_invariant` (`.arena-shell` + `.arena-btn--primary`, zero hardcoded dark slate shells).
  - `EDITORIAL_CONTRACT_SCREENS` (added in `v1.0.0` Story 1, grows incrementally to all 16 screens by Story 7).
- **E2E geometry checks (`frontend/e2e/navHelpers.ts`):** `assertEditorialContract()` asserts live topbar height, control heights, bottom bar height, `Barlow Condensed` / `Inter` computed font families, `0px` border-radius outside `.cboard-stage`, `216×324` satin WebP pieces on board arenas, zero dev IDs, and zero horizontal/vertical overflow across all 9 viewports × 9 themes.

---

## 6. Unified Backdrop Modals & Touch Ergonomics (`REQ-UX-015`, `v1.1.0`)

Non-modal chrome above (topbar `32×32px` controls, `46px` bottom nav / action bars) stays locked verbatim. Every popup, popover, drawer, and dialog uses `EditorialModal.tsx`:

| Token / Layer | Default | Compact Landscape (`max-height: 430px`) | Rule |
| :--- | :---: | :---: | :--- |
| Backdrop (`.editorial-modal-backdrop`) | `z-index: 200` | `z-index: 200` | Flat `color-mix(in srgb, var(--ink) 55%, transparent)`, `backdrop-filter: none`, `0px` radius |
| Toast (`ToastBanner`, `.editorial-toast`) | `z-index: 220` | `z-index: 220` | Always stays above open modals |
| Touch target min (`--ed-touch-min`) | `44px` | `40px` | Applied to close `✕`, inputs, selects, tabs, chips, and all modal buttons |
| Primary button gap (`--ed-touch-gap`) | `10px` | `8px` | Footer actions, phase rows, Woodpecker CTAs, reaction grid |
| Dense grid gap (`--ed-touch-gap-sm`) | `8px` | `8px` | Segmented tabs, frame mode toggle, theme swatches, rest days, presets, imbalance chips |

---

## 7. Self-Hosted Flaticon UIcons `4.0.0` Thin Straight (`REQ-UX-017`, `v1.3.0`)

- **Asset & Offline Parity:** `frontend/src/assets/uicons/uicons-thin-straight.woff2` (`528,928 B`) + curated `uicons-thin-straight.css` (`46` verified `.fi-ts-*` codepoints). Zero CDN requests (`cdn-uicons.flaticon.com` forbidden).
- **Primitive & Registry:** Shared `UICON_NAMES` / `UIconName` live in `frontend/src/shared/uicons.ts`; `<UiIcon name="..." size="xs|sm|md|lg" />` inherits `color: currentColor`, keeps `border-radius: 0px`, and sets `aria-hidden="true"` by default (or `role="img"` + `aria-label` when labeled).
- **Size Scale:** `xs` (`11px`), `sm` (`13px`), `md` (`15px`), `lg` (`18px`). Trophy Cabinet badge cards render 32 distinct `fi-ts-*` glyphs inside `.editorial-badge-icon-box` (`18px`).
- **Attribution Link:** `#account-menu-popover` footer includes `a.editorial-menu-attribution` (`Uicons by Flaticon` -> `https://www.flaticon.com/uicons`) with `min-height: var(--ed-touch-min)` (`44px`, `40px` compact landscape) passing `assertModalTouchContract()`.
- **Static Anti-Emoji Gate:** `_check_no_colored_emojis_invariant()` in `scripts/quality_check.py` bans colored Unicode emojis and `U+FE0F` across non-test `frontend/src/**/*.{ts,tsx,css}` and `frontend/index.html` (preserving allowed monochrome typographic/chess symbols `★☆✓✕☰♔♕♖♗♘♙♚♛♜♝♞♟✹`).

---

## 8. Illustrated 9-Theme Curriculum Epic Tiles (`REQ-UX-018`, `REQ-UX-023`, `v1.7.1`)

- **54 Crest Assets:** `frontend/public/epic-tiles/<theme>/phase_<1..6>.webp` (`472×422` RGBA WebP, `1,899.8 KB` total, flat horizontal bottom cut). Raw source PNGs stay local and gitignored via `docs/MLP/epic-tiles/*.png`.
- **3-Layer `<EpicShieldCard />` Anatomy:** Outer `<button class="editorial-shield-card">` keeps no `clip-path` (protects `:focus-visible` ring and `4px` ribbon overhangs). Layers inside: (1) `img.editorial-shield-card__art` (`472/422`, decorative `alt=""`), (2) `.editorial-shield-card__ribbon` (left `--accent`/`--accent-ink` Phase flag, right `--epic-ribbon-elo-bg`/`--epic-ribbon-elo-ink` Elo flag, `4×5px` `--epic-ribbon-fold` triangles), and (3) `.editorial-shield-card__body-frame` > `.editorial-shield-card__inner` (`1.5px` V-bottom shield polygon, `min-height: 144px; padding: 30px 10px 14px`, inherited by `<EpicShieldCardSkeleton />`, 3-line clamped summary, sharp `0px` progress bar above the `23px` V-shoulder).
- **Compact Progress Layout (`REQ-UX-023`, `v1.7.1`):** No visible `Progress` / `Прогрес` word (`progressLabel` prop and `.editorial-shield-card__progress-row` removed). `.editorial-shield-card__progress` uses `gap: 5px`, placing the centered tabular counter `.editorial-shield-card__progress-count.editorial-tabular` (`10px`, `font-weight: 700`, `line-height: 1.1`) directly below `.editorial-shield-card__bar`, tucked neatly inside the upper V-tip notch with zero clipping across all 9 viewports × 9 themes.
- **Reactive Theme Sync & Contrast:** `useBoardTheme()` combines `subscribeBoardStylePreference()` with a `MutationObserver` on `document.documentElement` (`data-board-theme`). All 9 themes define `--epic-ribbon-elo-bg`, `--epic-ribbon-elo-ink`, and `--epic-ribbon-fold` with WCAG AAA (`>= 7.0:1`) contrast on the Elo flag.
- **Zero-Radius & Reduced Motion:** Every card element keeps `border-radius: 0px`; hover lift disables under `prefers-reduced-motion: reduce`; `HubView` carousel cards stay vibrant without locked dimming or backend/`useHubController.ts` changes.

---

## 9. Seamless 9-Theme Roadmap Topographic Backdrop (`REQ-UX-019`, `v1.5.1`)

- **Lossless WebP Alpha Mask & Layering:** `<RoadmapTopoBackdrop />` (plain `<div>`, zero SVG nodes) renders as the first child of `.roadmap-zigzag-plane` (`min-height: 100%`) with `pointer-events: none`, `z-index: 0`, `aria-hidden="true"`, and `@media (forced-colors: active)` hidden. The tile (`frontend/src/assets/roadmap-topo-tile.webp`, `562×500` lossless RGBA WebP, `41.0 KB`, seam-cleaned by `scripts/build_roadmap_topo_tile.py` from gitignored `docs/MLP/roadmap-topo-source.png`) tiles seamlessly at `2×` HiDPI via CSS `mask-image` / `-webkit-mask-image` (`281px 250px`, `repeat`, `top center`, `alpha`).
- **Theme Token & Flat Stacking:** Tinted solely via `background-color: var(--roadmap-topo-ink)` across `:root` and all 9 `[data-board-theme="..."]` blocks (`1.40:1–2.00:1` decorative contrast against `--bg`). Vite hashes the asset into `/assets/` for immutable caching. `.roadmap-zigzag-viewport` / `#roadmap-drawer` `background: var(--bg)` and flat orthographic stacking (`#147`) stay untouched.

---

## 10. Error-Only Toasts & Thumb-Ergonomic Above-Board Arena Controls (`REQ-UX-021`, `REQ-UX-022`, `v1.7.0`)

- **Error-Only Toast Policy (`REQ-UX-021`, `v1.6.1`):** `useToast()` rejects any `tone !== 'error'` call without clearing active error toasts; `ToastBanner.tsx` renders `#toast-banner` (`.editorial-toast--error`, `bottom: calc(10px + env(safe-area-inset-bottom, 0px))`) exclusively for `tone === 'error'`. Four genuine failures (`routeNotices`, `coachError`, `copyFailed`, `examCheckpointError`) use `'error'`; all confirmation, status, and gameplay-warning toasts are silenced while inline arena cards/banners remain intact.
- **Above-Board Controls & Game Informer (`REQ-UX-022`, `v1.7.0`):** Shared `EditorialArenaShell.tsx` governs all 9 board arenas:
  - **Portrait:** `AppTopBar` → `portraitTopSlot` → *(flex-end slack on tall viewports)* → `.editorial-play-action-bar` (`padding-bottom: 0`, `border-top/bottom: 1px solid var(--border-strong)`) → `.editorial-play-status-bar` (`border-top: 0`, `border-bottom: 1px solid var(--border)`) → `.editorial-play-board-canvas` (`flex: 1 1 0%; min-height: 0; max-height: calc(min(100vw, 430px) + 32px + env(safe-area-inset-bottom, 0px))`) with `11px` compact-phone / `14px` tall-phone & tablet rank-8 crown headroom and bottom safe-area inset on `.cboard-stage`.
  - **Landscape / Desktop:** Left column renders `.editorial-play-status-bar` above `.editorial-play-board-canvas`; right `desktopSidePanel` retains bottom action buttons.
  - **Boardless Views:** `ScorecardViewShell` and empty `MistakeVaultView` retain bottom-mounted action bars with `env(safe-area-inset-bottom, 0px)`.
  - **Automated Audit:** `assertEditorialContract()` enforces `statusBar.bottom <= board.top + 1` on all board arenas and `actionBar.bottom <= statusBar.top + 1` in Portrait across all 9 viewports × 9 themes.

---

## 11. Illustrated Isometric Phase 1 Roadmap Tiles, Hybrid Star States & Golden SVG Zigzag Path (`REQ-UX-024`, `v1.8.0`)

- **28 Transparent WebP Assets (`225.3 KB` total):** `frontend/public/roadmap-tiles/phase_1/mg_1_1_1.webp` .. `mg_1_4_6.webp` (`24` tiles, `184×144` RGBA), `shared/locked.webp` (`184×144` RGBA, `1.34×` Lanczos match), and `shared/stars_1..3.webp` (`148×82` RGBA, bottom `y = 78`), served with `Cache-Control: public, max-age=604800, stale-while-revalidate=86400`. Typed registry & preloader live in `frontend/src/shared/roadmapTiles.ts` (`preloadRoadmapPhaseTiles()` invoked on `RoadmapView` phase change). Raw source PNGs stay local and gitignored via `docs/MLP/mini-game-illustrations/*.png`.
- **Scoped Rollout & Geometry:** Illustrated mode activates strictly when all displayed modules resolve in `getRoadmapTileUrl()` (`phase_1` only; Phases 2–6 keep classic CSS 3D diamonds and `.is-bg-only` fillers unchanged, and `#roadmap-drawer__module-card` remains unchanged). Illustrated layout uses `ZIGZAG_ILLUSTRATED_ROW_STEP_PX = 104` (`planeHeightPx = 2732px` for 24 modules, `includeFillers: false`), responsive sizing (`152×119` default, `134×105` `<= 389px`, `118×92` `<= 349px`), and flat orthographic stacking (`#147` — zero `perspective`/`preserve-3d`, `transform: none` on `.zigzag-tile--illustrated`).
- **Dynamic Golden / Muted SVG Zigzag Path:** `<svg class="roadmap-zigzag-path" data-testid="roadmap-zigzag-path" aria-hidden="true">` renders as the second child of `.roadmap-zigzag-plane` (`z-index: 2`, directly above `<RoadmapTopoBackdrop />` at `z-index: 0`), synced live in `applyTransforms()` (plus `ResizeObserver` + `window.resize`) to horizon-pulled `tf.xPct` and diamond-center Y anchors. All 9 themes + `:root` define `--roadmap-path-active`, `--roadmap-path-active-glow`, and `--roadmap-path-locked` (rich darker gold on light themes, bright gold on dark `sand`/`obsidian`).
- **Hybrid States, Zero-Radius Aura & Reduced Motion:** Locked modules render `locked.webp`; mastered modules overlay floating `stars_1..3.webp` (`top: -28%`, `width: 58%`, `z-index: 3`); `3★` and `isNext` render `0px`-radius `radial-gradient` auras (`inset: 0`, opacity-only pulse disabled under `prefers-reduced-motion: reduce` and `[data-reduced-motion="true"]`); active `NEXT` / `ДАЛІ` badge sits crisp at `top: -22px` above the figurine crown.

---

## 12. Portrait 100%-Width Board Lock & 3D Cylindrical `<EditorialMessageDeck />` Wheel (`REQ-UX-025`, `v1.9.1` Across All 9 Arenas)

- **Portrait 100%-Width Board Lock (`EditorialArenaShell.tsx`, `index.css`, `navHelpers.ts`):** `portraitTopSlot` is wrapped in `.editorial-play-portrait-top` (`flex: 1 1 0%; min-height: 0; overflow: hidden`). `.editorial-play-board-zone` is locked at `flex: 0 0 auto`, and `.editorial-play-board-canvas` uses `height: min(calc(min(100vw, 430px) + var(--ed-board-extra-h, 28px) + env(safe-area-inset-bottom, 0px)), calc(100dvh - var(--ed-topbar-h) - var(--ed-bottom-bar-h) - var(--ed-status-bar-h) - var(--ed-deck-min-h, 80px)))` (`--ed-board-extra-h: 22px` at portrait `max-height: 699px`, `28px` otherwise; `--ed-deck-min-h: 58px` at portrait `max-height: 600px`) with `0` horizontal `.cboard-stage` padding. `assertEditorialContract()` enforces full column-width square portrait boards across all 9 arenas in both `slab` and `tray` across `320×568`, `375×667`, `390×680`, `390×844`, and `768×1024`. Boardless `emptyState` views remain unchanged; no below-board demo dots/captions are rendered.
- **3D Message Wheel & Knurled Mechanical Dial (`arenaMessageFeed.ts`, `EditorialMessageDeck.tsx`):**
  - **All 9 Board Arenas Migrated:** `MiniGameArena`, `PuzzleArena`, `HybridPracticeRunner`, `ImbalanceTaggerArena`, `WoodpeckerArena`, `LessonExamArena` (horizontal `.editorial-exam-nav-strip` in `topSlot` on Portrait), `MistakeVaultView` (graduation bar folded inline inside prompt card via `.editorial-vault-grad-bar--inline`), `LessonCardRunner` (always-open deck + restored single-line status bar), and `PlayArenaShell`/`CoachCorner` (always-open deck with `#coach-corner__etude-bar` docked in `topSlot` and `#coach-corner__feed` mapped via `feedId`).
  - **Portrait 3D Wheel (`portrait-deck`, `v1.9.1` `#230`):** 2-column grid `minmax(0, 1fr) 34px` (`32px` at `<= 360px`) on `--bg` paper with dynamic `ResizeObserver` centering spacers (`1/N` dead-center at `scrollTop = 0`), adaptive `mandatory`/`proximity` center-snap (`proximity` when `vpH < 115px` or card taller than `vpH`), dashed `.editorial-msg-deck__focus-window` brackets, `28px` 3-stop `--bg` top/bottom fade masks (`14px` at `max-height: 600px`), and 60fps ref-driven per-card `perspective(680px) translateZ(...) rotateX(...) scale(...)` drum tilt (flattened to `none` under `prefers-reduced-motion: reduce` and `[data-reduced-motion="true"]`). Cards cast `--msg-deck-card-shadow` upgrading to `--msg-deck-card-shadow-active` when active (`min-height: 76px; justify-content: space-between` at portrait `min-height: 660px`). Default cards keep `--bg` fill + `1px solid var(--border-strong)`; semantic banners retain status tints. Direct desktop mouse grab-drag ignores interactive controls (`button, a, input, select, textarea, [role="button"]`) and preserves native touch momentum.
  - **Knurled Specular Dial Rail:** Recessed `--msg-deck-rail-bg` rail with borderless inline monochrome SVG `^`/`v` chevrons (`16px` at `max-height: 600px`), grouped `1/N` tabular counter directly above `v`, and a centered `22px` (`20px` at `<= 360px`, `max-height: 112px`) beveled cylindrical specular track (`--msg-deck-drum-edge/mid/peak`, `inset` top/bottom shadows, `role="slider"`). Continuous repeating knurled ticks (`7px` minor / `28px` major) wrap seamlessly behind a flush `2px` `--msg-deck-needle` hairline (`#D96B16` light / `#F5A623` dark `sand`/`obsidian`) with `--msg-deck-needle-halo`. Strict `0px` border-radius and zero colored emojis.
  - **Desktop (`desktop-feed`):** Same newest-first card stack inside `.editorial-drill-side-body` / `#coach-corner` with standard scrolling and no dial rail.
- **Rollout History:** `MiniGameArena.tsx` pilot in `#224` (`v1.8.1`), remaining 8 arenas in `#225` (`v1.9.0`), and 3D cylindrical wheel + knurled mechanical dial overhaul across all 9 arenas in `#230` (`v1.9.1`).
