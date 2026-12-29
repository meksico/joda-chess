# Changelog

All notable changes to **JodaChess** are documented in this file following [Semantic Versioning](https://semver.org/).

## [1.9.1] - 2026-12-29

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00029-xnq`, `https://jodachess-poc-j5fou6afaq-ew.a.run.app`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) preserving live `firebase` + `firestore` + `gemini` adapters, `GEMINI_API_KEY` secret (`jodachess-gemini-api-key:latest`), and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`1.9.1`, `ok`), `/api/auth/config` (`authProvider=firebase`, `firebaseConfig` present), `GET /play` and `GET /learn/mg_1_1_3` (`200 text/html; charset=utf-8`, `cache-control: no-cache`, `1,855 B`), `GET /assets/index-BTyPO7TD.css` (`200 text/css; charset=utf-8`, `cache-control: public, max-age=31536000, immutable`, `216,182 B`, `.editorial-msg-deck__focus-window`, `.editorial-msg-deck__ticks`, `--msg-deck-drum-peak`, and `--msg-deck-rail-bg` present), and `GET /assets/index-CfSZ5Dee.js` (`200 text/javascript; charset=utf-8`, `cache-control: public, max-age=31536000, immutable`, `1,046,678 B`, `editorial-msg-deck__focus-window` and `1.9.1` present) (`Refs #230, #225, #224, #223, REQ-INFRA-001, REQ-UX-025`).

### Added
- Pure 3D cylindrical wheel & knurled dial math helpers in `frontend/src/domain/arenaMessageFeed.ts` (`WheelCardTransform`, `computeWheelCardTransform`, `computeKnurlOffsetPx`, `computeCenteredCardOffsets`) with unit tests (`Closes #230`, `Refs #223, #224, #225, REQ-UX-025`).
- 9-theme message wheel tokens in `frontend/src/index.css` (`--msg-deck-rail-bg`, `--msg-deck-drum-edge`, `--msg-deck-drum-mid`, `--msg-deck-drum-peak`, `--msg-deck-tick-minor`, `--msg-deck-tick-major`, `--msg-deck-needle-halo`, `--msg-deck-card-shadow`, `--msg-deck-card-shadow-active`) with dark metallic specular overrides for `sand`/`obsidian` while keeping exact `--msg-deck-needle` RGB values (`#D96B16` light / `#F5A623` dark).
- Direct desktop mouse grab-drag scrolling on `.editorial-msg-deck__viewport` (ignoring interactive card buttons/links/inputs, preserving native mobile touch momentum) plus unit & E2E coverage for 3D transforms, reduced-motion flattening, `20–24px` knurled dial width, continuous tick shift, and viewport mouse drag.

### Changed
- Visually revised `<EditorialMessageDeck />` (`portrait-deck` mode) across all 9 board arenas to match the approved 3D system message wheel & knurled mechanical dial prototype while preserving `0px` border-radius (`UI_CONTRACT.md`) and omitting below-board demo dots/captions to keep the `100dvh` 100%-width portrait board lock intact:
  - Centered wheel stage on `--bg` paper with dynamic `ResizeObserver` top/bottom spacers (`1/N` centered at `scrollTop = 0`), adaptive `mandatory`/`proximity` scroll-snap, dashed `.editorial-msg-deck__focus-window` brackets, and `28px` 3-stop paper fade masks (`14px` at `max-height: 600px`).
  - 60fps ref-driven per-card `perspective(680px) translateZ(...) rotateX(...) scale(...)` drum tilt (flattened under `prefers-reduced-motion: reduce` and `[data-reduced-motion="true"]`) with active card elevation shadows and `min-height: 76px; justify-content: space-between` proportions at portrait `min-height: 660px`.
  - Recessed `34px` (`32px` `<= 360px`) right rail with borderless `^`/`v` chevrons, centered `22px` (`20px` `<= 360px`, `max-height: 112px`) beveled cylindrical specular track with infinite `7px` minor / `28px` major repeating knurled ruler behind the flush needle, and tightly grouped `1/N` + `v` footer.
- Fixed a race condition where `useLayoutEffect` calling `updateWheelVisuals()` during an in-flight programmatic smooth scroll reset `scrollProgressRef` to `viewport.scrollTop`, causing immediate drum drags after `End`/`ArrowDown` to start from `0`.
- Updated `SRS.md`, `docs/MLP/UI_CONTRACT.md` Section 12, `WBS.md`, and bumped unified SemVer to `1.9.1` across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json`.

## [1.9.0] - 2026-12-29

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00028-xs4`, `https://jodachess-poc-j5fou6afaq-ew.a.run.app`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) preserving live `firebase` + `firestore` + `gemini` adapters, `GEMINI_API_KEY` secret (`jodachess-gemini-api-key:latest`), and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`1.9.0`, `ok`), `/api/auth/config` (`authProvider=firebase`, `firebaseConfig` present), `GET /play` and `GET /learn/mg_1_1_3` (`200 text/html; charset=utf-8`, `cache-control: no-cache`, `1,855 B`), `GET /assets/index-DmdtEGV1.css` (`200 text/css; charset=utf-8`, `cache-control: public, max-age=31536000, immutable`, `211,453 B`, `.editorial-msg-deck__viewport`, `.editorial-msg-deck__ticks`, and `--ed-deck-min-h` present), and `GET /assets/index-bUc2n3yp.js` (`200 text/javascript; charset=utf-8`, `cache-control: public, max-age=31536000, immutable`, `1,041,648 B`, `editorial-msg-deck` and `1.9.0` present) (`Refs #225, #224, #223, REQ-INFRA-001, REQ-UX-025`).

### Added
- Extended `<EditorialMessageDeck />` with optional `feedId` and `ariaLive` props mapped strictly to the scrollable card container (`.editorial-msg-deck__viewport` / `.editorial-msg-deck__desktop-list`) so `#coach-corner__feed` excludes `topSlot` across both Portrait and Desktop (`REQ-UX-025`, `Closes #225`, `Closes #223`).
- Automated 100%-width square portrait board invariant inside `assertEditorialContract()` (`frontend/e2e/navHelpers.ts`) verifying full column-width `.editorial-play-board-canvas` and `.cboard` across all 9 arenas.
- Dedicated unit tests for Portrait `<EditorialMessageDeck />` adoption across `CoachCorner`, `LessonCardRunner`, `PuzzleArena`, `HybridPracticeRunner`, `ImbalanceTaggerArena`, `WoodpeckerArena`, `LessonExamArena`, and `MistakeVaultView`, plus E2E vernier drum drag/keyboard scrubbing, newest-first auto-scroll, `slab`/`tray` 5-viewport board-lock, and 9-theme `--msg-deck-needle` verification.

### Changed
- Rolled out newest-first `<EditorialMessageDeck />` (`portrait-deck` + `desktop-feed`) across the remaining 8 board arenas (`PuzzleArena`, `HybridPracticeRunner`, `ImbalanceTaggerArena`, `WoodpeckerArena`, `LessonExamArena` with horizontal `.editorial-exam-nav-strip` in `topSlot`, `MistakeVaultView` with folded `.editorial-vault-grad-bar--inline`, `LessonCardRunner` restoring the single-line `.editorial-play-status-bar`, and `PlayArenaShell`/`CoachCorner` replacing the collapsible portrait accordion with an always-open deck + docked `#coach-corner__etude-bar`).
- Added `@media (orientation: portrait) and (max-height: 600px) { :root { --ed-deck-min-h: 58px; } }` and tightened `.editorial-msg-deck__rail` (`16px` buttons, `10px` min drum) so `320×568` retains 100%-width boards with docked strips.
- Updated `docs/MLP/UI_CONTRACT.md` Section 12, `SRS.md`, and `WBS.md`, and bumped unified SemVer to `1.9.0` across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json`.

## [1.8.1] - 2026-12-29

### Added
- Pure domain helper `frontend/src/domain/arenaMessageFeed.ts` (`prependFeedEvent`, `upsertFeedEventInPlace`, `clampCardIndex`, `computeScrollProgress`, `computeDrumTranslatePx`, `scrubDeltaToProgress`) and `arenaMessageFeed.test.ts` (`REQ-UX-025`, `Closes #224`, `Refs #223`).
- Shared `<EditorialMessageDeck />` (`frontend/src/components/EditorialMessageDeck.tsx` + `EditorialMessageDeck.test.tsx`): Portrait `portrait-deck` renders a fixed-height newest-first viewport (`scroll-snap-type: y proximity`, hidden scrollbar, top/bottom fade masks, auto-scroll to `1/N` on new prepend, scroll preserved on in-place updates) paired with a constant `36px` (`32px` `<= 360px`) rail featuring inline monochrome SVG `^`/`v` buttons, tabular `1/N` counter, and a mechanical vernier drum (`role="slider"`, `ArrowUp`/`ArrowDown`/`Home`/`End`, pointer drag scrubbing with `setPointerCapture` + `touch-action: none`, sliding tone-tinted ticks centered on `--msg-deck-needle`). Desktop `desktop-feed` renders the same newest-first stack without the drum rail.
- Bilingual EN/UK `editorial.msgDeck*` keys in `frontend/src/shared/i18n.ts` and `--msg-deck-needle` across `:root` and all 9 board themes (`#D96B16` light / `#F5A623` dark `sand`/`obsidian`) in `frontend/src/index.css`.

### Changed
- Wrapped `portraitTopSlot` in `.editorial-play-portrait-top` inside `EditorialArenaShell.tsx` and locked `.editorial-play-board-zone` (`flex: 0 0 auto`) + `.editorial-play-board-canvas` height (`min(min(100vw, 430px) + var(--ed-board-extra-h) + safe-area, 100dvh - chrome - var(--ed-deck-min-h))`) with `0` horizontal `.cboard-stage` padding in Portrait so square boards stay 100% column-width in both `slab` and `tray` modes across `320×568`–`768×1024`; guarded legacy `.editorial-drill-strip` / `.editorial-collapsible-strip` heights until `#225`.
- Migrated `MiniGameArena.tsx` onto `<EditorialMessageDeck />` (`#learn-arena__practice`, `#learn-arena__sandbox`/`#learn-arena__endgame`, `#learn-arena__sandbox-status`, `#learn-arena__timer`, `#learn-arena__result` preserved), accumulating newest-first events (Result → Blunder with Rewind CTA → Hint → Prompt updated in place) and resetting cleanly on restart/module change.
- Added Portrait deck accumulation unit test (`MiniGameArena.test.tsx`), shell/token contract assertions (`EditorialShells.test.tsx`), 5-viewport `slab`/`tray` 100%-width & `boardTop` stability E2E audit (`frontend/e2e/minigame-sandbox.spec.ts`), and Section 12 in `docs/MLP/UI_CONTRACT.md`.
- Bumped unified SemVer to `1.8.1` across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json`.

## [1.8.0] - 2026-12-29

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00027-xxh`, `https://jodachess-poc-j5fou6afaq-ew.a.run.app`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) preserving live `firebase` + `firestore` + `gemini` adapters, `GEMINI_API_KEY` secret (`jodachess-gemini-api-key:latest`), and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`1.8.0`, `ok`), `/api/auth/config` (`authProvider=firebase`, `firebaseConfig` present), `GET /hub` and `GET /roadmap?phase=phase_1` (`200 text/html; charset=utf-8`, `cache-control: no-cache`, `1,855 B`), `GET /assets/index-D7HamoqW.css` (`200 text/css; charset=utf-8`, `cache-control: public, max-age=31536000, immutable`, `204,121 B`, `.roadmap-zigzag-path`, `.zigzag-tile--illustrated`, and `--roadmap-path-active` present), `GET /assets/index-BSamEttX.js` (`200 text/javascript; charset=utf-8`, `cache-control: public, max-age=31536000, immutable`, `1,016,351 B`, `roadmap-zigzag-path` and `1.8.0` present), and `/roadmap-tiles/phase_1/mg_1_1_1.webp` (`10,762 B`), `/roadmap-tiles/shared/locked.webp` (`6,320 B`), and `/roadmap-tiles/shared/stars_3.webp` (`9,344 B`) (`200 image/webp`, `cache-control: public, max-age=604800, stale-while-revalidate=86400`) (`Refs #218, #217, #216, REQ-INFRA-001, REQ-UX-024`).

### Added
- Sliced 28 transparent isometric Phase 1 roadmap WebP assets (`225.3 KB` total: `mg_1_1_1..mg_1_4_6.webp` + `locked.webp` at `184×144` RGBA, `stars_1..3.webp` at `148×82` RGBA) via `scripts/slice_roadmap_tiles.py`, added typed registry & decoded preloader `frontend/src/shared/roadmapTiles.ts`, and configured 7-day HTTP caching (`public, max-age=604800, stale-while-revalidate=86400`) for `/roadmap-tiles/` (`REQ-UX-024`, `Closes #217`).
- Exported `ZIGZAG_ILLUSTRATED_ROW_STEP_PX = 104`, `ZigzagLayoutOptions`, and pure `buildZigzagEdges()` in `frontend/src/domain/roadmapGeometry.ts` with backward-compatible `computePlaneHeight()` / `buildZigzagLayout()` options and unit tests (`REQ-UX-024`, `Closes #218`, `Closes #216`).
- Added illustrated Phase 1 mode to `RoadmapZigzagMap.tsx` (wired to `preloadRoadmapPhaseTiles(selectedPhase)` in `RoadmapView.tsx`): renders 24 module sprites, `locked.webp`, floating `stars_1..3.webp` badges (`top: -28%`), warm `0px`-radius radial-gradient `3★` / `NEXT` auras (reduced-motion safe), crisp `NEXT` / `ДАЛІ` badge (`top: -22px`), and dynamic `<svg class="roadmap-zigzag-path">` above `<RoadmapTopoBackdrop />` syncing golden/muted connector lines live to horizon-pulled `tf.xPct` and `ResizeObserver` while keeping Phases 2–6 classic 3D diamonds and `#roadmap-drawer__module-card` unchanged (`Closes #218`, `Closes #216`).
- Added `--roadmap-path-active`, `--roadmap-path-active-glow`, and `--roadmap-path-locked` tokens across `:root` and all 9 board themes in `frontend/src/index.css` plus responsive illustrated tile sizes (`152×119`, `134×105` `<= 389px`, `118×92` `<= 349px`), `:focus-visible` ring, and `prefers-reduced-motion: reduce` aura disable rules.

### Changed
- Extended `RoadmapZigzagMap.test.tsx`, `RoadmapView.test.tsx`, and `frontend/e2e/roadmap-lessons.spec.ts` (verifying all 28 WebPs HTTP `200`/`image/webp`/`Cache-Control`, exact `184×144` & `148×82` dimensions, scroll-synced SVG edges, 9-theme tokens & Editorial Contract, Phase 1 + Phase 2 `#147` flat orthographic stacking), inspected live screenshots at `390×844` (`forest`, `sand`), `320×568` (`obsidian`), and `1280×800` (`monochrome`), and documented Section 11 in `docs/MLP/UI_CONTRACT.md`.
- Bumped unified SemVer to `1.8.0` across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json`.

## [1.7.1] - 2026-12-29

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00026-82v`, `https://jodachess-poc-j5fou6afaq-ew.a.run.app`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) preserving live `firebase` + `firestore` + `gemini` adapters, `GEMINI_API_KEY` secret (`jodachess-gemini-api-key:latest`), and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`1.7.1`, `ok`), `/api/auth/config` (`authProvider=firebase`, `firebaseConfig` present), `GET /hub` and `GET /play` (`200 text/html; charset=utf-8`, `cache-control: no-cache`, `1,855 B`), `GET /assets/index-Q1k9mf7X.css` (`200 text/css; charset=utf-8`, `cache-control: public, max-age=31536000, immutable`, `199,067 B`, `.editorial-shield-card__progress-count`, `.editorial-play-board-zone`, and `.editorial-toast--error` present; `.editorial-shield-card__progress-row` absent), and `GET /assets/index-CEOcyN6I.js` (`200 text/javascript; charset=utf-8`, `cache-control: public, max-age=31536000, immutable`, `1,011,863 B`, `editorial-shield-card__progress-count` and `1.7.1` present; `editorial-shield-card__progress-row` absent) (`Refs #212, #208, #207, #206, REQ-INFRA-001, REQ-UX-021, REQ-UX-022, REQ-UX-023`).

### Changed
- Removed the visible `Progress` / `Прогрес` label from `<EpicShieldCard />` (`progressLabel` prop in `frontend/src/components/EpicShieldCard.tsx`, caller prop in `frontend/src/components/HubView.tsx`, unused `hubProgressLabel` keys in `frontend/src/shared/i18n.ts`, and `.editorial-shield-card__progress-row` CSS) (`REQ-UX-023`, `Closes #212`).
- Moved `{epic.masteredModules}/{epic.totalModules}` directly below `.editorial-shield-card__bar` in a centered `.editorial-shield-card__progress-count.editorial-tabular` (`10px`, `font-weight: 700`, `line-height: 1.1`, `gap: 5px`) tucked inside the upper V-tip notch without adding vertical space.
- Reduced `.editorial-shield-card__inner` height in `frontend/src/index.css` (`min-height: 162px` → `144px`; `padding: 30px 10px 32px` → `30px 10px 14px`); `<EpicShieldCardSkeleton />` inherits the compact height automatically.
- Updated `frontend/src/components/EpicShieldCard.test.tsx`, extended the 9×9 Hub epic audit in `frontend/e2e/pwa-layout-routing.spec.ts` (asserting no visible label, bar-before-counter ordering, bar above `23px` V-shoulder, centered unclipped counter inside V-notch bounds, and `0px` radius), and updated Section 8 of `docs/MLP/UI_CONTRACT.md`.
- Bumped unified SemVer to `1.7.1` across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json`.

## [1.7.0] - 2026-12-29

### Changed
- Reordered `EditorialArenaShell.tsx` across all 9 board arenas (`REQ-UX-022`, `Closes #208`, `Closes #206`):
  - **Portrait:** `AppTopBar` → `portraitTopSlot` → *(flex-end slack)* → Action Bar (Hint/Back/Reset/Finish/etc.) → Game Informer (`statusBar`) → `ChessBoard`, bottom-anchored for one-handed thumb reach.
  - **Landscape / Desktop:** Moved Game Informer (`statusBar`) above `ChessBoard` inside the left column; kept right side-panel action buttons at the bottom.
  - **Boardless Views:** `ScorecardViewShell` and empty `MistakeVaultView` retain bottom-mounted action bars.
- Updated `frontend/src/index.css` to bottom-dock `.editorial-play-portrait-body .editorial-play-board-zone`, clamp `.editorial-play-board-canvas` (`max-height: calc(min(100vw, 430px) + 32px + env(safe-area-inset-bottom, 0px))`) while keeping definite `flex: 1 1 0%; min-height: 0` sizing for `.cboard-stage`, add `11px` compact-phone / `14px` tall-phone & tablet rank-8 figurine crown headroom, move bottom safe-area padding to `.cboard-stage` / `.editorial-toast`, and eliminate doubled hairline borders between the action bar and informer.
- Added Section 10 to `docs/MLP/UI_CONTRACT.md` and extended `assertEditorialContract()`, `EditorialShells.test.tsx`, `pwa-layout-routing.spec.ts`, and `board-visual-aids.spec.ts` to enforce the above-board ordering across all 9 arenas × 9 viewports × 9 themes.
- Bumped unified SemVer to `1.7.0` across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json`.

## [1.6.1] - 2026-12-29

### Changed
- Enforced strict error-only toast notifications (`REQ-UX-021`, `Closes #207`, `Refs #206`): `useToast()` ignores non-error calls without clearing active error toasts, and `ToastBanner.tsx` renders only when `toast.tone === 'error'`.
- Promoted 4 genuine failure warnings (`routeNotices`, `coachError`, `copyFailed`, `examCheckpointError`) from `'warning'` to `'error'`, and removed all confirmation, status, and gameplay-warning `showToast`/`onNotify` emissions across `App.tsx`, `usePlayArenaController.ts`, and all arena/review components while preserving inline banners and all existing `'error'` toasts.
- Added `frontend/src/hooks/useToast.test.ts` and updated Vitest unit tests and Playwright E2E toast assertions (including keeping 9-theme WCAG AA contrast audit on the promoted route error toast in `global-theme-overlays.spec.ts`).
- Bumped unified SemVer to `1.6.1` across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json`.

## [1.6.0] - 2026-12-28

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00025-25p`, `https://jodachess-poc-j5fou6afaq-ew.a.run.app`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) preserving live `firebase` + `firestore` + `gemini` adapters, `GEMINI_API_KEY` secret (`jodachess-gemini-api-key:latest`), and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`1.6.0`, `ok`), `/api/auth/config` (`authProvider=firebase`, config present), `GET /play` (`200 text/html; charset=utf-8`, `cache-control: no-cache`, `1,855 B`), `GET /assets/index-D4sfpJrh.css` (`200 text/css; charset=utf-8`, `cache-control: public, max-age=31536000, immutable`, `198,185 B`, `.cb-glide-layer`, `.piece-wrap--gliding`, `.cb-touch-halo`, and `.cb-move-guides` present), and `GET /assets/index-DzvwqlFX.js` (`200 text/javascript; charset=utf-8`, `cache-control: public, max-age=31536000, immutable`, `1,022,765 B`, `data-opponent-animating` and `board-touch-halo` present) (`Refs #201, #199, #200, REQ-INFRA-001, REQ-UX-020`).

### Added
- Exported `squareToGridCell()`, `SquareGridDelta`, `computeSquareDelta()`, and `detectCastlingRookMove()` in `frontend/src/domain/boardGeometry.ts` with unit tests covering standard `8×8`, flipped, `6×6` mini-boards, and all 4 castling King/Rook pairs (`Closes #201`, `Closes #199`, `REQ-UX-020`).
- Added smooth `300ms` opponent move FLIP glide animation (`cubic-bezier(0.22, 1, 0.36, 1)`) in `frontend/src/components/ChessBoard.tsx` across all 9 board arenas with zero caller prop changes: renders gliding sprites inside `.cb-glide-layer` (`z-index: 130`, `data-opponent-animating="true"`), glides King + companion Rook simultaneously on castling, cancels immediately on `pointerdown`/`click`/orientation changes, skips player tap/drag moves, initial mount, `boardId` changes, blunder rewinds/undos, cross-puzzle FEN swaps (`changedCount > 6`), and `prefers-reduced-motion: reduce` (`Closes #201`, `Closes #199`, `REQ-UX-020`).
- Added Vitest unit tests (`ChessBoard.test.tsx`) and Playwright desktop/reduced-motion/mobile `390×844` E2E coverage (`frontend/e2e/board-piece-mechanics.spec.ts`) verifying opponent glide, player-move suppression, castling, flipped synchronous puzzle auto-replies, interaction cancellation, false-animation guards, reduced motion, and zero overflow (`Closes #201`).

### Changed
- Added scoped `.cb-sq--gliding-dest`, `.cb-glide-layer`, `.cb-glide-slot`, `.piece-wrap--gliding`, `@keyframes cbOpponentGlide` (preserving `translateX(-50%)` resting anchor), and `@media (prefers-reduced-motion: reduce)` disable rule inside `.cboard-stage` in `frontend/src/index.css` (`Closes #201`, `REQ-MLP-002`, `REQ-UX-020`).
- Bumped unified SemVer across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json` to `1.6.0` and marked Feature `#199` and Milestone `v1.6.0` complete in `SRS.md` and `WBS.md`.

## [1.5.2] - 2026-12-28

### Added
- Added `MoveGuidePath`, `clientPointToSquare()`, and `computeMoveGuidePaths()` in `frontend/src/domain/boardGeometry.ts` supporting Knight `2+1` orthogonal L-paths, consolidated single-ray sliding guides (`R`/`B`/`Q`), Pawn/King direct arrows, and non-8×8 boards (`Closes #200`, `Refs #199`, `REQ-UX-020`).
- Added `<BoardMoveGuidesOverlay />` (`frontend/src/components/BoardMoveGuidesOverlay.tsx`) rendering always-on green `#22c55e` directional guide arrows via a two-pass SVG (`useId()` marker ID, rounded elbow/linecap casing pass beneath stroke pass, independent of `visualAids.arrows`) (`Closes #200`, `Refs #199`, `REQ-UX-020`).
- Added Pointer Events drag-and-drop lift, touch target halo (~`3sq` diameter + ~`1.8×` scale + ~`1sq` upward offset on `touch`; ~`1.25×` centered hover lift on `mouse`/`pen`), hovered-square highlight, ~`180ms` illegal/off-board snap-back, origin-return suppression, and ~`250ms` fade-out dismissal directly in `frontend/src/components/ChessBoard.tsx` with zero caller prop changes across all 9 arenas (`Closes #200`, `Refs #199`, `REQ-UX-020`).
- Added Vitest unit tests (`boardGeometry.test.ts`, `ChessBoard.test.tsx`) and Playwright desktop mouse + mobile `390×844` CDP touch E2E coverage (`frontend/e2e/board-piece-mechanics.spec.ts`) verifying drag lift, touch halo/offset, illegal-drop move guides with `visualAids.arrows` off, origin return, legal drop, ray consolidation, guide dismissal, tap-to-move parity, and zero overflow (`Closes #200`).

### Changed
- Added scoped `.cb-grid-well { touch-action: none; }`, `.cb-sq--dragging-origin`, `.cb-sq--drag-hover`, `.cb-drag-layer`, `.cb-touch-halo`, `.cb-drag-piece`, `.cb-snapback-piece`, `.cb-move-guides`, and `@media (prefers-reduced-motion: reduce)` CSS inside the `.cboard-stage` carve-out in `frontend/src/index.css` (`Closes #200`, `REQ-MLP-002`, `REQ-UX-020`).
- Bumped unified SemVer across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json` to `1.5.2` and synced `SRS.md` and `WBS.md`.

## [1.5.1] - 2026-12-28

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00024-dqj`, `https://jodachess-poc-j5fou6afaq-ew.a.run.app`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) preserving live `firebase` + `firestore` + `gemini` adapters, `GEMINI_API_KEY` secret (`jodachess-gemini-api-key:latest`), and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`1.5.1`, `ok`), `/api/auth/config` (`authProvider=firebase`, config present), `GET /roadmap` (`200 text/html; charset=utf-8`, `cache-control: no-cache`, `1,855 B`), `GET /assets/index-XJtgAezc.css` (`200 text/css; charset=utf-8`, `cache-control: public, max-age=31536000, immutable`, `195,396 B`, `--roadmap-topo-ink`, `.roadmap-zigzag-topo`, and WebP mask URL present), and `GET /assets/roadmap-topo-tile-CciIzdCS.webp` (`200 image/webp`, `cache-control: public, max-age=31536000, immutable`, `41,952 B`, valid `RIFF`/`WEBP`) (`Refs #196`, `Refs #193`, `REQ-INFRA-001`, `REQ-UX-019`).

### Added
- Added reproducible `scripts/build_roadmap_topo_tile.py` and gitignored `docs/MLP/roadmap-topo-source.png` (`1125×2000` RGBA) to extract one seamless repeating `562×500` tile, smooth 1px outer wrap edges, linearly interpolate baked internal seams outside the exact compass rose needle tips (`y=162..309`, `x=229..375`), normalize stroke alpha (`2.0×`, floor `<=2`) with flat white RGB, and emit lossless `frontend/src/assets/roadmap-topo-tile.webp` (`41.0 KB`, `RIFF`/`WEBP` and seam-mean verified) (`Closes #196`, `Refs #193`, `REQ-UX-019`).

### Changed
- Replaced the inline `360×360` SVG `<pattern>` in `<RoadmapTopoBackdrop />` with a plain `aria-hidden` `<div>` masked via CSS `mask-image` / `-webkit-mask-image` (`281px 250px` 2× HiDPI, `repeat`, `top center`, `alpha`) and tinted across all 9 themes with `background-color: var(--roadmap-topo-ink)` (served hashed from `/assets/` with immutable caching) (`Closes #196`, `Refs #193`, `REQ-UX-019`).
- Updated unit tests (`RoadmapTopoBackdrop.test.tsx`, `RoadmapZigzagMap.test.tsx`) and 9-theme Playwright E2E checks (`frontend/e2e/roadmap-lessons.spec.ts`) to assert zero child SVG nodes, WebP magic bytes/size cap, `200 image/webp` immutable HTTP response, and computed CSS mask/tint parity across all 9 themes.
- Bumped unified SemVer across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json` to `1.5.1` and synced `SRS.md` (`REQ-UX-019`), `docs/MLP/UI_CONTRACT.md`, and `WBS.md`.

### Removed
- Removed the inline SVG `<pattern>`, `HorizontalWrappedRidge`, `VerticalWrappedRidge`, and `useId` markup from `frontend/src/components/RoadmapTopoBackdrop.tsx` (`Closes #196`, `Refs #193`).

## [1.5.0] - 2026-12-28

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00023-2dl`, `https://jodachess-poc-j5fou6afaq-ew.a.run.app`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) preserving live `firebase` + `firestore` + `gemini` adapters, `GEMINI_API_KEY` secret (`jodachess-gemini-api-key:latest`), and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`1.5.0`, `ok`), `/api/auth/config` (`authProvider=firebase`, config present), `GET /roadmap` (`200 text/html; charset=utf-8`, `cache-control: no-cache`, `1,855 B`), and `GET /assets/index-BHBOsbMX.css` (`200 text/css; charset=utf-8`, `cache-control: public, max-age=31536000, immutable`, `195,265 B`, `--roadmap-topo-ink` and `.roadmap-zigzag-topo` present) (`Refs #193`, `REQ-INFRA-001`, `REQ-UX-019`).

### Added
- Added `<RoadmapTopoBackdrop />` (`frontend/src/components/RoadmapTopoBackdrop.tsx` + `RoadmapTopoBackdrop.test.tsx`) rendering a lightweight seamless `360×360` vector SVG `<pattern>` (`useId()` scoped, `aria-hidden="true"`, `focusable="false"`) with organic cubic Bézier contours, wrapped horizontal/vertical edge ridges, evenly dividing survey gridlines, `+`/`×` marks, winding dashed footpaths, and an intact 8-point compass rose (`Closes #193`, `REQ-UX-019`).
- Added `--roadmap-topo-ink` CSS tokens to `:root` and all 9 `[data-board-theme="..."]` blocks (`1.51:1–1.73:1` decorative contrast against `--bg`) plus `.roadmap-zigzag-topo` (`pointer-events: none`, `z-index: 0`) and `@media (forced-colors: active)` hide rules in `frontend/src/index.css` (`Closes #193`, `REQ-UX-019`).
- Added unit tests (`RoadmapTopoBackdrop.test.tsx`, `RoadmapZigzagMap.test.tsx`, `boardThemes.test.ts`) and 9-theme Playwright E2E coverage (`frontend/e2e/roadmap-lessons.spec.ts`) verifying dynamic computed tinting, full plane height coverage, flat orthographic stacking (`#147`), and zero console/page/overflow errors.

### Changed
- Wired `<RoadmapTopoBackdrop />` as the first child inside `.roadmap-zigzag-plane` (`min-height: 100%`) in `frontend/src/components/RoadmapZigzagMap.tsx` while keeping `#roadmap-drawer` and `.roadmap-zigzag-viewport` `background: var(--bg)` unchanged.
- Bumped unified SemVer across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json` to `1.5.0` and synced `SRS.md` (`REQ-UX-019`), `docs/MLP/UI_CONTRACT.md`, and `WBS.md`.

## [1.4.1] - 2026-12-28

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00022-r4p`, `https://jodachess-poc-j5fou6afaq-ew.a.run.app`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) preserving live `firebase` + `firestore` + `gemini` adapters, `GEMINI_API_KEY` secret (`jodachess-gemini-api-key:latest`), and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`1.4.1`, `ok`), `/api/auth/config` (`authProvider=firebase`, config present), `GET /hub` (`200 text/html; charset=utf-8`, `cache-control: no-cache`, `1,855 B`), and epic tile WebPs (`/epic-tiles/forest/phase_1.webp` `36,094 B`, `/epic-tiles/sand/phase_6.webp` `50,970 B` — `200 image/webp`, valid `RIFF`/`WEBP`, `cache-control: public, max-age=604800, stale-while-revalidate=86400`) (`Refs #190`, `REQ-INFRA-001`, `REQ-UX-018`).

### Fixed
- Added in-memory SWR snapshot cache keyed by `(api, user.uid)` in `frontend/src/hooks/useHubController.ts` (plus `clearHubControllerCache(api)` on sign-out in `App.tsx`) so returning to `/hub` renders cached epic cards immediately with zero `<EpicShieldCardSkeleton />` flash while revalidating silently in the background and preserving valid data on transient failures (`Closes #190`, `Refs #186`, `REQ-UX-018`).
- Added `preloadEpicTileSprites(theme)` in `frontend/src/shared/boardThemes.ts` with a 3-theme LRU cap (`<= 18` decoded `HTMLImageElement` instances via `img.decode()` and failure eviction), wired into `App.tsx` (hydration + theme change) and `HubView.tsx`, and changed `EpicShieldCard.tsx` `<img>` from `decoding="async"` to `decoding="sync"` for flicker-free frame-1 painting (`Closes #190`, `REQ-UX-018`).
- Added explicit `epic-tiles/` rule in `backend/src/jodachess/presentation/app.py` (`_resolve_static_cache_control`) serving `public, max-age=604800, stale-while-revalidate=86400` instead of falling through to `max-age=3600` (`Closes #190`, `REQ-UX-018`).
- Added unit and Playwright E2E regression tests covering SWR remounts, uid isolation, transient revalidation errors, 3-theme LRU preload/decode eviction, HTTP `Cache-Control` headers, and zero `/epic-tiles/` re-requests across `/hub -> /roadmap -> /hub` and `/hub -> /play -> /hub` (`useHubController.test.ts`, `boardThemes.test.ts`, `EpicShieldCard.test.tsx`, `HubView.test.tsx`, `App.test.tsx`, `test_container_and_deploy.py`, `pwa-layout-routing.spec.ts`).

### Changed
- Bumped unified SemVer across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json` to `1.4.1` and synced `SRS.md` (`REQ-UX-018`) and `WBS.md`.

## [1.4.0] - 2026-12-28

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00021-s67`, `https://jodachess-poc-j5fou6afaq-ew.a.run.app`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) preserving live `firebase` + `firestore` + `gemini` adapters, `GEMINI_API_KEY` secret (`jodachess-gemini-api-key:latest`), and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`1.4.0`, `ok`), `/api/auth/config`, `GET /hub` (`200 text/html`), `GET /assets/index-ClE0kd_L.css` (`200 text/css`, `194,357 B`, `--epic-ribbon-elo-bg` present, zero `cdn-uicons.flaticon.com` references), and spot-checked transparent epic WebPs (`/epic-tiles/forest/phase_1.webp` `36,094 B`, `/epic-tiles/sand/phase_6.webp` `50,970 B`, `/epic-tiles/obsidian/phase_2.webp` `25,726 B` — all `200 image/webp`, valid `RIFF`/`WEBP`) (`Refs #186`, `Refs #184`, `REQ-INFRA-001`, `REQ-UX-018`).

### Added
- Added `EPIC_TILE_PHASE_ORDERS`, `EPIC_TILE_WIDTH` (`472`), `EPIC_TILE_HEIGHT` (`422`), and clamped `getEpicTileUrl()` in `frontend/src/shared/boardThemes.ts` with 54-file WebP `RIFF`/`WEBP` magic-byte and WCAG AAA (`>= 7.0:1`) ribbon token tests (`Closes #186`, `Closes #184`, `REQ-UX-018`).
- Added reactive `useBoardTheme()` hook (`frontend/src/hooks/useBoardTheme.ts` + `useBoardTheme.test.ts`) combining `subscribeBoardStylePreference()` with a `MutationObserver` on `document.documentElement` `data-board-theme`.
- Built 3-layer `<EpicShieldCard />` and `<EpicShieldCardSkeleton />` (`frontend/src/components/EpicShieldCard.tsx` + `EpicShieldCard.test.tsx`) pairing transparent `472×422` crests, split chevron ribbons with `4×5px` fold triangles, and `1.5px` V-bottom shield polygon bodies with sharp `0px` corners and zero `clip-path` on `<button>`.
- Added `--epic-ribbon-elo-bg`, `--epic-ribbon-elo-ink`, and `--epic-ribbon-fold` custom properties to `:root` and all 9 `[data-board-theme="..."]` blocks in `frontend/src/index.css` plus `prefers-reduced-motion: reduce`, `max-width: 350px` (`162px`), and `max-height: 430px` (`164px`) responsive adjustments.
- Extended `frontend/e2e/pwa-layout-routing.spec.ts` to verify live Settings theme crest switching and 9×9 Hub checks (`472×422` loaded crests, `data-epic-theme`, WCAG AA `>= 4.5:1` on both ribbon halves, `0px` border-radius, and zero overflow).

### Changed
- Wired `useBoardTheme()` and `<EpicShieldCard />` / `<EpicShieldCardSkeleton />` into `frontend/src/components/HubView.tsx` (zero backend or `useHubController.ts` changes) and added reactive theme-switch coverage in `HubView.test.tsx`.
- Bumped unified SemVer across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json` to `1.4.0` and synced `SRS.md`, `docs/MLP/UI_CONTRACT.md`, and `WBS.md`.

## [1.3.0] - 2026-12-28

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00020-7vd`, `https://jodachess-poc-j5fou6afaq-ew.a.run.app`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) preserving live `firebase` + `firestore` + `gemini` adapters, `GEMINI_API_KEY` secret, and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`1.3.0`, `ok`), `/api/auth/config`, `GET /hub` (`200 text/html`), `GET /assets/index-BYFcT6pM.css` (`200 text/css`, `191,330 B`, zero `cdn-uicons.flaticon.com` references), and `GET /assets/uicons-thin-straight--W58XU2X.woff2` (`200`, `528,928 B`) (`Refs #179`, `Refs #177`, `REQ-INFRA-001`, `REQ-UX-017`).

### Added
- Extracted shared `frontend/src/shared/uicons.ts` registry (`UICON_NAMES`, `UIconName`) so `domain/gamification.ts` stays strictly hexagonal (`Closes #179`, `Closes #177`, `REQ-UX-017`).
- Added `BADGE_UICON_MAP` and `getBadgeIconName()` mapping all 32 Trophy Cabinet badges to 32 distinct `fi-ts-*` UIcons (fallback `'medal'`).
- Added visible `Uicons by Flaticon` attribution link (`https://www.flaticon.com/uicons`) in the Account Menu footer (`AppTopBar.tsx`) styled with touch-compliant `.editorial-menu-attribution` (`44px`, `40px` compact landscape).
- Added `_check_no_colored_emojis_invariant()` static gate in `scripts/quality_check.py` (blocking colored Unicode emojis and `U+FE0F` in non-test `frontend/src/**/*.{ts,tsx,css}` and `frontend/index.html`, allowing monochrome symbols) plus Python unit coverage in `backend/tests/test_theme_quality_guard.py`.
- Extended `unified-header-menu.spec.ts` and `global-theme-overlays.spec.ts` to assert offline `uicons-thin-straight` font loading, zero requests to `flaticon.com`, zero colored emojis in rendered DOM, and 9×9 `assertModalTouchContract()` / `assertEditorialContract()` coverage.

### Changed
- Stripped colored emoji prefixes from EN/UK `frontend/src/shared/i18n.ts` (`reactionLabels`, `navBadges`, `navSettings`, `settingsTabBoard`, `settingsTabSchedule`, `navDiary`, `cardRapidAuditChip`, `cardSingleDayLockedChip`, `transfer542Banner`, `transfer544Banner`).
- Migrated `AppTopBar`, `StreakHudPill`, `CoachCorner`, `SettingsModal`, `FatigueBanner`, `Move12CheckInModal`, `RoadmapView`, `RoadmapZigzagMap`, `HybridPracticeRunner` (including `.editorial-drill-banner__row`), and `BadgeCabinetView` (removed inline SVG `BadgeCrestIcon`) to `<UiIcon />`.
- Centered `EditorialModal` `titleIcon` wrapper with `inline-flex shrink-0 items-center`.
- Updated unit tests (`App.test.tsx`, `AppTopBar.test.tsx`, `CoachCorner.test.tsx`, `SettingsModal.test.tsx`, `GamificationUi.test.tsx`, `domain/gamification.test.ts`).
- Bumped unified SemVer across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json` to `1.3.0` and synced `SRS.md`, `docs/MLP/UI_CONTRACT.md`, and `WBS.md`.

## [1.2.1] - 2026-12-28

### Added
- Bundled self-hosted offline Flaticon UIcons `4.0.0` Thin Straight webfont (`frontend/src/assets/uicons/uicons-thin-straight.woff2`, `528,928 B`, `wOF2`) and slim curated stylesheet (`frontend/src/assets/uicons/uicons-thin-straight.css`, `46` verified `.fi-ts-*` codepoints + attribution comment) (`Refs #177`, `Closes #178`, `REQ-UX-017`).
- Added typed `<UiIcon />` React primitive (`frontend/src/components/UiIcon.tsx`) with `UICON_NAMES`, `UIconName`, `xs`/`sm`/`md`/`lg` sizes, decorative (`aria-hidden="true"`) vs labeled (`role="img"` + `aria-label`) accessibility modes, and bidirectional CSS/font parity unit tests (`frontend/src/components/UiIcon.test.tsx`).
- Imported `uicons-thin-straight.css` in `frontend/src/main.tsx` and added monochrome `.ui-icon*`, `.editorial-badge-icon-box .ui-icon`, `.editorial-drill-banner__row`, touch-compliant `.editorial-menu-attribution` (`min-height: var(--ed-touch-min)`), and timer/footer flex gaps in `frontend/src/index.css` (`border-radius: 0px` intact).
- Added optional `icon?: ReactNode` slot to `EditorialSegmentedToggle` (`tablist` and `group` modes) in `frontend/src/components/EditorialPrimitives.tsx` with accessible-name unit coverage in `EditorialShells.test.tsx`.

### Changed
- Bumped unified SemVer across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `.env.example`) plus `frontend/package-lock.json` to `1.2.1` and synced `SRS.md` (`REQ-UX-017`) / `WBS.md`.

## [1.2.0] - 2026-12-28

### Added
- Added pure 6-piece / 36-matchup selector (`frontend/src/domain/clashPair.ts` + `clashPair.test.ts`) choosing a random pair on `/hub` mount and guaranteeing a different pair on replay (`Closes #176`, `REQ-UX-016`).
- Added flat geometric Constructivist inline SVG piece renderer (`frontend/src/components/clashPieces.tsx`) covering `king`, `queen`, `rook`, `bishop`, `knight` (mirrored on Black), and `pawn` driven by `--clash-*` CSS tokens.
- Added reusable `<SkillIndexClashCard />` (`frontend/src/components/SkillIndexClashCard.tsx` + `SkillIndexClashCard.test.tsx`) featuring diagonal wedges, impact starburst + radial speedlines, `0.95s` one-shot collision animation (`approach → bang → recoil & settle`), `prefers-reduced-motion: reduce` settled pose, left-edge legibility scrim, and accessible right-side tap-to-shuffle button (`hub-clash-replay-btn`).
- Added EN/UK `editorial.hubClashReplayAria` label in `frontend/src/shared/i18n.ts` and `--clash-*` custom property palettes for all 9 board themes (7 dark-hero + light-hero `sand` and `obsidian`) in `frontend/src/index.css` with WCAG AA badge contrast assertions in `boardThemes.test.ts`.
- Extended `frontend/e2e/pwa-layout-routing.spec.ts` to cover valid piece rendering, tap-to-shuffle matchup changes, and `reducedMotion: 'reduce'` immediate settled pose.

### Changed
- Replaced the static low-opacity King silhouette in `HubView.tsx` with `<SkillIndexClashCard />` while preserving `#hub-view__hero`, sharp `0px` editorial corners, `data-testid="hub-skill-index"`, `.editorial-hub-radar-btn`, `radarTriggerRef`, and `ScorecardViewShell` shared styles.
- Bumped unified SemVer across all 6 canonical files to `1.2.0` and synced `SRS.md` / `WBS.md`.

## [1.1.0] - 2026-12-28

### Changed
- Converted all 8 remaining floating popovers and drawers onto portaled `0px`-radius `EditorialModal` backdrops with `44px` (`40px` compact landscape) touch targets and `8–10px` button gaps (`Closes #173`, `Closes #171`, `REQ-UX-015`):
  - `StreakHudPill` (`#streak-hud-popover`): stripped legacy `rounded-*` classes, `44px` close/footer buttons w/ `10px` gap.
  - `AppTopBar` menu (`#account-menu-popover`): full-width `44px` nav rows w/ `8px` gap, `44×56px` EN/UK toggle, isolated header `✕`.
  - `PlayArenaShell` mode/level switcher (`play-mode-popover`): `44px` scenario `<select>` and `>=84×44px` `Lv` button.
  - `RoadmapView` (Phase Switcher, Woodpecker Cycles/Bottleneck, Phase 6 Graduation, Module Gate Info): deleted manual capture-phase Escape/pointerdown listener, isolated `44px` close `✕` from `44px` Refresh button, converted `C1–C7` bars into horizontally scrollable `>=50×60px` touch strip (`data-scroll-x="true"`), and added header + `44px` `✕` to Gate Info modal.
  - `CoachCorner` reaction picker (`data-reaction-tray="true"`): opens on `▾` click, 👍 long-press (`350ms`), or `ArrowUp`/`ArrowDown` only (removed mouse-hover auto-open hijack); renders 5 labeled `>=44px` reaction buttons in a 2-column grid with `10px` gaps.
- Removed obsolete floating popover/drawer/tray positioning CSS rules (`.coach-reaction-tray`, `.editorial-roadmap-phase-popover`, `.editorial-roadmap-drawer`, `.editorial-roadmap-info-popover`, `.editorial-play-mode-popover`).
- Added `assertModalTouchContract()` in `frontend/e2e/navHelpers.ts` enforcing full-viewport backdrop, `role="dialog"`, `aria-modal="true"`, `0px` radius, `>=44px`/`>=40px` compact targets, `>=7.5px` separation between every pair of visible buttons, and zero overflow across 9 Playwright E2E specs.
- Updated unit tests (`AppTopBar.test.tsx`, `GamificationUi.test.tsx`, `RoadmapView.test.tsx`, `CoachCorner.test.tsx`), bumped unified SemVer across all 6 canonical files to `1.1.0`, and synced `SRS.md` / `WBS.md`.

## [1.0.2] - 2026-12-28

### Added
- Built shared `0px`-radius `EditorialModal.tsx` primitive (`portal` default `true`, `portal={false}` for root-mounted `SettingsModal`/`Move12CheckInModal`) with flat dimmed backdrop (`z-index: 200`), `44×44px` close button (`40px` compact landscape), and `EditorialModal.test.tsx` (`Refs #171`, `Closes #172`, `REQ-UX-015`).
- Extended `useDismissibleOverlay.ts` with capture-phase `Escape` (`captureEscape?`) and topmost-modal stack guarding (`topmostOnly?` checking `[data-editorial-modal="true"]`) so nested/stacked modals never leak `Escape` to page-level shortcuts.
- Added `--ed-touch-min` (`44px`/`40px`), `--ed-touch-gap` (`10px`/`8px`), and `--ed-touch-gap-sm` (`8px`) CSS custom properties and documented Section 6 in `docs/MLP/UI_CONTRACT.md`.
- Added EN/UK copy keys (`closeReactionTrayAria`, `editorial.roadmapGateInfoTitle`, `editorial.roadmapGateInfoCloseAria`) in `frontend/src/shared/i18n.ts`.

### Changed
- Migrated `SettingsModal.tsx`, `Move12CheckInModal.tsx`, and `HubView.tsx` 5D Radar modal onto `EditorialModal` with `>= 44px` (`>= 40px` compact) touch targets and `8–10px` physical gaps (2-col themes `<=380px`, 4-col rest days `<=440px`, preserved swipe-down, 60s timer, and `#hub-radar-modal` backdrop ID).
- Raised `.arena-toast.editorial-toast` from `z-index: 50` to `z-index: 220` so toasts remain visible above open modals, and mirrored `--radar-*` tokens onto `.arena-modal-card.editorial-modal`.
- Bumped unified SemVer across all 6 canonical files to `1.0.2` and synced `SRS.md` / `WBS.md`.

## [1.0.1] - 2026-12-28

### Fixed
- Converted portrait Concept Card in `LessonCardRunner.tsx` to `EditorialCollapsibleStrip` (collapsed by default on playable lessons, auto-collapsed on micro-check solve, expanded for unplayable cards, preserving `#learn-arena__lesson` / `#learn-arena__practice` tabpanel anchors for valid `aria-controls`) so portrait iOS Safari (`~680px` `dvh`) keeps a full-width chessboard with zero side gaps (`Closes #169`, `REQ-MLP-014`, `REQ-UX-013`).
- Clamped `.editorial-drill-strip` `max-height` defensively for short portrait viewports and added `-webkit-overflow-scrolling: touch` on `.editorial-collapsible-strip__body`.
- Replaced single-line flex clipping on `.editorial-play-action-btn` with locked-height (`height: var(--ed-bottom-bar-h)`) centered 2-line safe wrapping across default and compact breakpoints in `frontend/src/index.css`.
- Shortened `curriculum.microCheckContinuePracticeBtn` to `Practice →` (EN) / `До практики →` (UK) and added `editorial.lessonConceptExpandAria` / `editorial.lessonConceptCollapseAria` in `frontend/src/shared/i18n.ts`.
- Added portrait collapsible-card unit test in `LessonCardRunner.test.tsx` and `390×680` slab-frame full-width board + unclipped button E2E regression test in `frontend/e2e/roadmap-lessons.spec.ts`.
- Bumped unified SemVer across all 6 canonical files to `1.0.1` and synced `SRS.md` / `WBS.md`.

## [1.0.0] - 2026-12-27

### Added
- Enforced hard static equality `set(EDITORIAL_CONTRACT_SCREENS) == set(REQUIRED_THEME_SCREENS)` (`16/16`) inside `scripts/quality_check.py` (`_check_editorial_contract_invariant`) with regression tests in `backend/tests/test_theme_quality_guard.py` (`Closes #160`, completes Feature `#157` & Epic `#150`, `REQ-MLP-014`).
- Expanded `frontend/e2e/mlp-editorial-core.spec.ts` to audit all `4` bonus states (`SettingsModal`, `Hub` 5D Radar modal, Scorecard Self-Review tab, Rapid `15+10` Play Arena) across the full `9` viewports × `9` themes matrix alongside all `16` base screens (`WCAG AA >= 4.5:1`, `0px` radius outside `.cboard-stage`, `216×324` luxury satin WebP pieces on all 9 board views, zero visible dev IDs, zero console/page errors, zero overflow).

### Changed
- Refreshed all `40` live `v1.0.0` PNG captures (`20` mobile `390×844` @2x + `20` desktop `1280×800` @1x, `forest` / `tray`) in `docs/MLP/screenshots/` and updated `docs/MLP/screenshots/manifest.json`, `docs/MLP/base-screens-lookbook.html`, and `docs/MLP/README.md` to `16 / 16 EDITORIAL SHIPPED (v1.0.0)` with zero broken images.
- Sanitized visible `STRK-07` dev IDs in `rapid.welcomeText` and `rapid.strk07Qualified` (EN/UK) in `frontend/src/shared/i18n.ts` surfaced by the new `Play Rapid 15+10` 9×9 editorial audit (and recaptured `20-play-rapid.png`).
- Updated `README.md` top version banner to `1.0.0` and linked `docs/MLP/UI_CONTRACT.md` and `docs/MLP/base-screens-lookbook.html`.
- Bumped unified SemVer across all 6 canonical files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `SRS.md`, `.env.example`, `frontend/package.json` + `package-lock.json`, `frontend/src/shared/version.ts`) to `1.0.0` and synced `SRS.md` / `WBS.md`.

## [0.12.5] - 2026-12-27

### Added
- Migrated Screen `14` (`BadgeCabinetView.tsx`), Screen `15` (`AnnotatedDiaryView.tsx`), and Screen `16` (`AdminFeedbackShell.tsx`) onto `EditorialPageShell` + `EditorialPrimitives` + `EditorialBottomNav` with zero backend/schema/logic changes (`Closes #159`, `REQ-MLP-013`).
- Widened `EditorialBottomNav` `activeTab` to optional `EditorialBottomNavTab | null` so secondary hubs keep all 3 primary tabs neutral without `aria-current="page"`.
- Added `formatEditorialBadgeDescription()` in `frontend/src/domain/gamification.ts` with clean EN/UK copy for `ACH-PH-01..08` plus regex sanitization stripping dev IDs from displayed badge descriptions while keeping `data-badge-id` attributes and backend `badges.json` unchanged.
- Added EN/UK editorial copy (`badgeCabinetHeading`, `badgeCabinetSubKicker`, `diarySubtitle`, `diaryNewRapidCta`, `diaryKpiAvg5d`, `adminSubtitle`) in `frontend/src/shared/i18n.ts` and scoped `#159` editorial CSS in `frontend/src/index.css` (2-col badge grid `>= 360px`, sharp hairline diary cards, 4-col admin KPI strip collapsing `2×2` on `<= 430px`, sharp rectangular distribution bars, desktop-landscape `>= 900px` 2-col split preserving `768×1024` portrait stacking).
- Registered `BadgeCabinetView.tsx`, `AnnotatedDiaryView.tsx`, and `AdminFeedbackShell.tsx` in `EDITORIAL_CONTRACT_SCREENS` (`16/16`, matching `REQUIRED_THEME_SCREENS`) in `scripts/quality_check.py` and expanded `mlp-editorial-core.spec.ts` to audit all `16` base screens × `9` viewports × `9` themes (`REQ-MLP-014`).

### Changed
- Sanitized visible `STRK-08`, `YU-6.3.18`, and `ACH-PH-04` dev IDs from `diary` strings (`EN`/`UK`) in `frontend/src/shared/i18n.ts` and omitted visible `{badge.badgeId}` on `BadgeCabinetView` cards.
- Scoped legacy portrait `#badge-cabinet`, `#annotated-diary`, and `#admin-feedback` rules with `:not(.editorial-shell)` in `frontend/src/index.css`.
- Harmonized unit tests (`gamification.test.ts`, `EditorialBottomNav.test.tsx`, `GamificationUi.test.tsx`, `AnnotatedDiaryView.test.tsx`, `AdminFeedbackShell.test.tsx`) and E2E specs (`gamification-badges.spec.ts`, `annotated-diary.spec.ts`, `admin-feedback-dashboard.spec.ts`, `profile-postgame-theme.spec.ts`, `full-app-theme-audit.spec.ts`, `unified-header-menu.spec.ts`, `mlp-editorial-core.spec.ts`).
- Bumped unified SemVer to `0.12.5` across all 6 single-source files and synced `SRS.md` / `WBS.md`.

## [0.12.4] - 2026-12-27

### Added
- Migrated Screen `01` (`SignInView.tsx`) onto `EditorialPageShell` (`.editorial-signin-topbar` with `32×32px` crown mark, `JODA CHESS`, sharp `v0.12.4` badge, `32px` `EN / UK` toggle, bold condensed display headline, 3 hairline feature rows, sharp `--surface` member card with subtle king silhouette, full-width `--accent` Google CTA with square `G` badge, hidden bottom nav) preserving Firebase/dev auth flows and accessible config alerts verbatim (`Closes #158`, `REQ-MLP-012`).
- Aligned all 4 shared overlays (`SettingsModal.tsx`, `Move12CheckInModal.tsx`, `FatigueBanner.tsx`, `ToastBanner.tsx`) to self-contained `0px` editorial chrome, `Barlow Condensed` / `Inter` typography, `32px`/`46px` control heights, tabular numerals, and opaque WCAG AA contrast across all 9 themes while preserving `useDismissibleOverlay`, swipe-down dismissal, 60s Move-12 auto-pause/resume, timezone canonicalization, rest-day validation, and live 9-theme swatch preview.
- Added EN/UK editorial Sign-In copy (`signinHeadline`, `signinKicker`, `signinCardHeading`) in `frontend/src/shared/i18n.ts` and scoped `#158` editorial CSS (plus global `0px` radius coverage for overlays outside `.editorial-shell`) in `frontend/src/index.css`.
- Registered `SignInView.tsx` in `EDITORIAL_CONTRACT_SCREENS` (`13/16`) in `scripts/quality_check.py`, added `requireDisplayFont?` & `.editorial-signin-topbar` support in `frontend/e2e/navHelpers.ts`, and wired `assertEditorialContract()` across `auth-signin-gate.spec.ts`, `global-theme-overlays.spec.ts`, `phase4-imbalances.spec.ts`, and `mlp-editorial-core.spec.ts` (`13` screens × `9` viewports × `9` themes) (`REQ-MLP-014`).

### Changed
- Scoped legacy portrait `#signin-view` scroll rule to `#signin-view:not(.editorial-shell)` in `frontend/src/index.css` so `EditorialPageShell` owns inner scrolling.
- Sanitized visible `IM-4.4.5` prefix from `move12.modalTitle` (`EN`/`UK`) in `frontend/src/shared/i18n.ts`.
- Updated `SignInView.test.tsx`, `SettingsModal.test.tsx`, `Move12CheckInModal.test.tsx`, and `GamificationUi.test.tsx` with editorial contract assertions (incl. `ToastBanner`).
- Bumped unified SemVer to `0.12.4` across all 6 single-source files and synced `SRS.md` / `WBS.md`.

## [0.12.3] - 2026-12-27

### Added
- Migrated Screen `09` (`ImbalanceTaggerArena.tsx`), Screen `10` (`WoodpeckerArena.tsx`), Screen `11` (`LessonExamArena.tsx`), and Screen `12` (`MistakeVaultView.tsx`) onto `EditorialArenaShell` (`AppTopBar variant="editorial-game"`, preserved 3D `ChessBoard` `216×324` luxury satin WebP pieces & `Tray`/`Slab` frames, sharp 7-imbalance chip grid & 3-way favored-side bar, `EditorialKpiStrip` flush readout & batch strip, inverted tabular exam clock & `6`/`12`-col question stepper grid, horizontal `data-scroll-x` Mistake Vault queue tabs & `1/2` graduation bar, centered `0px` empty/loading/error state, hidden bottom nav, zero visible dev IDs) with zero backend or logic changes (`Closes #156`, completes Feature `#154`, `REQ-MLP-011`).
- Extended `EditorialArenaShell.tsx` additively with optional `mainDataAttrs` and `emptyState` props and added `#156` editorial CSS rules in `frontend/src/index.css` (inverted/danger/interactive `32px` topbar badges, imbalance chips/plans, exam stepper grid, vault queue tabs, empty-state containment, compact portrait strip height caps for near full-bleed boards across `320×568`/`375×667`, and wrapping `.editorial-tag`).
- Registered `ImbalanceTaggerArena.tsx`, `WoodpeckerArena.tsx`, `LessonExamArena.tsx`, and `MistakeVaultView.tsx` in `EDITORIAL_CONTRACT_SCREENS` (`12/16` — all 9 board arenas locked) in `scripts/quality_check.py` and wired `assertEditorialContract()` across `phase4-imbalances.spec.ts`, `phase5-woodpecker.spec.ts`, `phase6-yusupov.spec.ts`, `learn-mood-layout.spec.ts`, and `mlp-editorial-core.spec.ts` (`12` screens × `9` viewports × `9` themes) (`REQ-MLP-014`).

### Changed
- Added EN/UK editorial subtitles, KPI labels, exam chapter formatters, and vault labels in `frontend/src/shared/i18n.ts` and sanitized visible `IM-4.4.6`, `STRK-06` (`Sprint Exempt`), `WP-5.2.2`/`5.3.3`/`5.4.5`/`5.4.6`, `YU-6.3.18`, and `ACH-PH-07`/`08` dev IDs across the 4 migrated arenas.
- Migrated `frontend/e2e/learn-mood-layout.spec.ts` from retired floating rounded card assertions to full Editorial Contract verification; skipped `#streak-hud-pill` on editorial-game `/mistake-vault` in `unified-header-menu.spec.ts`.
- Added editorial contract unit tests to `ImbalanceTaggerArena.test.tsx`, `WoodpeckerArena.test.tsx`, `LessonExamArena.test.tsx`, and `MistakeVaultView.test.tsx`.
- Bumped unified SemVer to `0.12.3` across all 6 single-source files and synced `SRS.md` / `WBS.md`.

## [0.12.2] - 2026-12-27

### Added
- Migrated Screen `06` (`MiniGameArena.tsx`), Screen `07` (`PuzzleArena.tsx`), and Screen `08` (`HybridPracticeRunner.tsx`) onto `EditorialArenaShell` (`AppTopBar variant="editorial-game"`, preserved 3D `ChessBoard` `216×324` luxury satin WebP pieces & `Tray`/`Slab` frames, `3px` sharp progressbar on `PuzzleArena`, `.editorial-play-status-bar`, `EditorialArenaActionBar`, `EditorialSegmentedToggle`, `EditorialTag`, hidden bottom nav, zero visible dev IDs) with zero logic or backend changes (`Closes #155`, `REQ-MLP-011`).
- Added shared editorial drill CSS classes (`.editorial-topbar-badge-group`, `.editorial-drill-strip`, `.editorial-drill-progress-track`/`-fill`, `.editorial-drill-side-body`, `.editorial-drill-card`, `.editorial-drill-banner*`, `.editorial-drill-result*`, `.editorial-drill-pills`/`-pill*`) and EN/UK subtitles + compact status labels in `frontend/src/shared/i18n.ts`.
- Registered `MiniGameArena.tsx`, `PuzzleArena.tsx`, and `HybridPracticeRunner.tsx` in `EDITORIAL_CONTRACT_SCREENS` (`8/16`) in `scripts/quality_check.py` and wired `assertEditorialContract()` across `minigame-sandbox.spec.ts`, `puzzle-runner.spec.ts`, `phase3-endgames.spec.ts`, and `mlp-editorial-core.spec.ts` (`8` screens × `9` viewports × `9` themes) (`REQ-MLP-014`).

### Changed
- Sanitized visible `WP-5.4.2` / `WP-5.4.4` dev IDs in `woodpecker.transfer542Banner` and `woodpecker.transfer544Banner` (`EN`/`UK`) in `frontend/src/shared/i18n.ts`.
- Removed migrated Phase 1–3 arenas from legacy `LEARN_ARENAS` in `frontend/e2e/learn-mood-layout.spec.ts`.
- Added editorial contract unit tests to `MiniGameArena.test.tsx`, `PuzzleArena.test.tsx`, and `HybridPracticeRunner.test.tsx`.
- Bumped unified SemVer to `0.12.2` across all 6 single-source files and synced `SRS.md` / `WBS.md`.

## [0.12.1] - 2026-12-27

### Added
- Migrated Screen `05` (`LessonCardRunner.tsx`) onto `EditorialArenaShell` with `AppTopBar variant="editorial-game"`, compact `LESSON | PRACTICE` `EditorialSegmentedToggle`, editorial concept card, preserved 3D `ChessBoard` (`216×324` luxury satin WebP pieces), `34px` portrait micro-check status strip (and desktop micro-check card), and `46px` 3-col action bar (`HINT | RESET | START PRACTICE →`) (`Closes #153`, `REQ-MLP-010`).
- Migrated Screen `13` / bonus `19` (`ScorecardViewShell.tsx`, `SelfReviewPanel.tsx`, `RadarChart5D.tsx`) onto `EditorialPageShell` with `RADAR | REVIEW` toggle, inverted hero result card, crisp 5D radar + 5-col `EditorialKpiStrip`, `5-SECOND PULSE` bar, sharp `0px` self-review form (preserving `completedBeforeEngine`, Move-12 prefill, and badge unlock flows), and `46px` dual bottom bar (`SELF-REVIEW | PLAY AGAIN →`).
- Added `LessonCardRunner.tsx` and `ScorecardViewShell.tsx` to `EDITORIAL_CONTRACT_SCREENS` (`5/16`) in `scripts/quality_check.py` and wired `assertEditorialContract()` across `roadmap-lessons.spec.ts`, `scorecard-pulse.spec.ts`, and `mlp-editorial-core.spec.ts` (full 9-viewport × 9-theme matrix on 5 screens + 9-theme Review tab check) (`REQ-MLP-014`).
- Refreshed all 6 live pilot screenshots (`05-lesson-card`, `13-scorecard`, `19-scorecard-review`, mobile + desktop) in `docs/MLP/screenshots/` and updated `docs/MLP/screenshots/manifest.json` + `docs/MLP/base-screens-lookbook.html`.

### Changed
- Added optional `ariaLabel` on `EditorialSegmentOption` in `EditorialPrimitives.tsx` and broadened `.editorial-shell .editorial-play-action-bar` scope in `frontend/src/index.css` so `EditorialPageShell` pages share locked `46px`/`36px` action-bar styling (`REQ-MLP-009`).
- Sanitized visible `STRK-08`, `ACH-PR-02`, and `IM-4.4.5` dev IDs in `frontend/src/shared/i18n.ts` and contextual `LessonCardRunner` banners with EN/UK editorial copy.
- Harmonized legacy E2E specs (`learn-mood-layout`, `profile-postgame-theme`, `full-app-theme-audit`, `unified-header-menu`) and unit tests (`LessonCardRunner.test.tsx`, `ScorecardViewShell.test.tsx`).
- Bumped unified SemVer to `0.12.1` across all 6 single-source files and synced `SRS.md` / `WBS.md`.

## [0.12.0] - 2026-12-27

### Added
- Implemented `#152` (Parent Feature `#151`, Epic `#150`, Milestone `v1.0.0` — Shared Editorial Layout Shells, Primitives, Height Tokens & Geometry Contract): added the 5 locked `--ed-*` CSS height tokens (`--ed-topbar-h: 52px`, `--ed-control-h: 32px`, `--ed-bottom-bar-h: 46px`, `--ed-status-bar-h: 34px`, `--ed-strip-toggle-h: 36px` plus compact/ultra-compact overrides) in `frontend/src/index.css` (`REQ-MLP-009`).
- Created shared `EditorialPageShell.tsx`, `EditorialArenaShell.tsx` (with `EditorialCollapsibleStrip` & `EditorialArenaActionBar`), and `EditorialPrimitives.tsx` (`EditorialKpiStrip`, `EditorialFilterRow`, `EditorialSegmentedToggle`, `EditorialTag`) plus unit and CSS-contract tests in `frontend/src/components/EditorialShells.test.tsx`.
- Added `assertEditorialContract()` and `EDITORIAL_DEV_ID_PATTERN` (including `ST-*`) in `frontend/e2e/navHelpers.ts` and wired it across `/hub`, `/roadmap`, and `/play` in `frontend/e2e/mlp-editorial-core.spec.ts` (including the 9-viewport × 9-theme matrix) (`REQ-MLP-014`).
- Added opt-in `EDITORIAL_CONTRACT_SCREENS` enforcement (seeded with `HubView.tsx`, `RoadmapView.tsx`, `PlayArenaShell.tsx`) and `--ed-*` token checks in `scripts/quality_check.py`, plus unit tests in `backend/tests/test_theme_quality_guard.py`.

### Changed
- Adopted `EditorialPageShell`, `EditorialArenaShell`, and `EditorialKpiStrip` in `HubView.tsx`, `RoadmapView.tsx`, and `PlayArenaShell.tsx` with zero visual or behavioral regression and zero edits to controller hooks, `ChessBoard.tsx`, `RoadmapZigzagMap.tsx`, `gameStore.ts`, or backend runtime code.
- Updated `scripts/quality_check.py` `_check_global_theme_shell_invariant` to accept shared editorial shell imports (`EditorialPageShell` / `EditorialArenaShell`) while verifying the shells themselves carry `arena-shell` and `editorial-shell`.
- Bumped unified SemVer to `0.12.0` across all 6 single-source files and synced `SRS.md` / `WBS.md`.

## [0.11.5] - 2026-12-27

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00016-94q`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) with `firebase` + `firestore` + `gemini` adapters, `GEMINI_API_KEY` secret, and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`0.11.5`, `ok`), `/api/auth/config`, `/manifest.webmanifest` (`start_url: "/hub"`, `orientation: "any"`), `/pieces/luxury-satin/wK.webp` (`200 image/webp`), `/`, `/hub`, `/roadmap`, `/play` (`200 text/html`), and `/assets/index-DQj4TpaU.css` (orthographic `transform-style:flat` on `.roadmap-zigzag-plane`/`.zigzag-slot`, no viewport `perspective`) (`Refs #147`, `REQ-INFRA-001`, `REQ-MLP-006`).

### Fixed
- Fixed iOS Safari and iOS Chrome (WebKit) 3D roadmap tile distortion, overlap, and buried `NEXT` badge below the `55%` scroll threshold by removing viewport `perspective` / `perspective-origin` from `.roadmap-zigzag-viewport`, setting `transform-style: flat` on `.roadmap-zigzag-plane` and `.zigzag-slot`, and trimming `will-change: transform, opacity` in `frontend/src/index.css` so all browsers render identical orthographic `rotateX(48deg) rotateZ(45deg)` tiles (`1.494:1` ratio) with JS `rAF` horizon scaling/pull/fade (`Closes #147`, `Refs #138`, `REQ-MLP-006`).
- Added CSS contract regression test in `frontend/src/components/RoadmapZigzagMap.test.tsx` and live scroll aspect-ratio / `NEXT`-badge Playwright regression test (stripping `will-change` inline to simulate WebKit) in `frontend/e2e/roadmap-lessons.spec.ts`.
- Bumped unified SemVer to `0.11.5` across all 6 single-source files and synced `SRS.md` / `WBS.md`.

## [0.11.4] - 2026-12-26

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00015-rpp`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) with `firebase` + `firestore` + `gemini` adapters and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`0.11.4`), `/api/auth/config`, `/manifest.webmanifest` (`start_url: "/hub"`, `orientation: "any"`), `/pieces/luxury-satin/wK.webp` (`200 image/webp`), `/`, `/hub`, `/roadmap`, `/play`, `/mistake-vault`, `/profile/diary`, `/profile/badges`, `/admin/feedback`, `/scorecard/demo-game` (`200 text/html`), and `/assets/index-Co5lgFyt.css` (`editorial-shell`, `editorial-play-shell`, `roadmap-zigzag-viewport` live) (`Refs #139`, `REQ-INFRA-001`, `REQ-MLP-001..008`).

### Added
- Implemented `#139` (Closes Feature `#134`, Epic `#133`, Milestone `v0.11.0` — Minimalist Editorial Play Arena & Full 9×9 MLP E2E Audit): exported sharp 4-column `CoachActionBar` (`HINT | BACK | RESET | FINISH` in Sparring; `PAUSE | M12 | RESIGN | FINISH` in Rapid) with optional `collapsible` and `hideFooter` props on `CoachCorner.tsx` (`REQ-MLP-007`).
- Added bilingual `EN`/`UK` editorial Play Arena strings in `frontend/src/shared/i18n.ts` and unit tests covering portrait collapse, blunder auto-expand, Mode/Level popover, Rapid action bar, and desktop layout in `CoachCorner.test.tsx` and `App.test.tsx`.
- Created `frontend/e2e/mlp-editorial-core.spec.ts` auditing `/hub`, `/roadmap`, and `/play` across all 9 viewports × 9 themes (243 checks: WCAG AA `>= 4.5:1`, `0px` chrome radius, `.cboard-stage` carve-out, zero visible dev IDs, zero overflow, zero console/page errors) (`REQ-MLP-008`).

### Changed
- Refactored `frontend/src/components/PlayArenaShell.tsx` and `frontend/src/components/CoachCorner.tsx` into pure presentation on frozen `usePlayArenaController.ts` (`0` edits; `gameStore.ts` & `ChessBoard.tsx` untouched) with slim `AppTopBar variant="editorial-game"` (`←` to `/hub`, dismissible Mode/Level popover preserving `#play-arena__scenario-select` & `Lv`, turn subtitle, `+0.0` eval / Rapid clock badge), collapsed-by-default portrait `COACH NOTE` strip (`+`/`−`, auto-expands on `pendingBlunder`), crisp `#play-arena__board-bar`, hidden bottom 3-tab nav on `/play`, and adaptive 2-column desktop stage (`<= 1120px` centered; `380px` zero-radius expanded `COACH NOTE` right) (`REQ-MLP-007`).
- Added scoped `.editorial-play-shell` CSS at the bottom of `frontend/src/index.css` preserving all 8 Learn Arenas untouched.
- Harmonized affected legacy E2E specs (`board-visual-aids`, `coach-corner`, `engine-worker`, `full-app-theme-audit`, `gamification-badges`, `phase4-imbalances`, `pwa-layout-routing`, `rapid-training`, `sparring-calibrator`, `unified-header-menu`).
- Bumped unified SemVer to `0.11.4` across all 6 single-source files (completes Milestone `v0.11.0`).

## [0.11.3] - 2026-12-26

### Added
- Implemented `#138` (Parent Feature `#134`, Epic `#133`, Milestone `v0.11.0` — 3D Perspective Zigzag Isometric Roadmap, Horizon Scroll Effect, Phase 5/6 Progressive Disclosure Drawers & Anti-CRM Cleanup): added pure geometry domain `frontend/src/domain/roadmapGeometry.ts` + `roadmapGeometry.test.ts` (`[50, 24, 50, 76]` zigzag columns, `62px` row step, dynamic plane heights `1766px` / `1394px`, safe-bounded `is-bg-only` fillers, `computeHorizonTransform`, `getReducedMotionHorizonTransform`, `computeInitialScrollTop`, `resolveNextModuleId`, `formatEditorialPhaseTitle`) (`REQ-MLP-006`).
- Created `frontend/src/components/RoadmapZigzagMap.tsx` + `RoadmapZigzagMap.test.tsx` rendering `118×118px` extruded 3D diamond tiles (`rotateX(48deg) rotateZ(45deg)`, stacked `box-shadow` slab depth, counter-rotated upright content, layered `.is-selected` ring without CSS `outline`, sharp `NEXT` callout badge, `rAF` horizon perspective with `prefers-reduced-motion: reduce` guard, and safe mobile sizing down to `320px`).
- Registered `roadmapZigzagViewport`, `roadmapWoodpeckerDrawer`, and `roadmapGraduationDrawer` BEM anchors (`anchors.ts`, `anchors.test.ts`) and added clean bilingual `EN`/`UK` editorial Roadmap copy in `i18n.ts`.

### Changed
- Refactored `frontend/src/components/RoadmapView.tsx` into pure presentation on frozen `useRoadmapController.ts` (zero edits) inside a `430px` centered `.editorial-column` with `AppTopBar variant="editorial-roadmap"` (`←` to `/hub`, Phase/Elo switcher popover, `X / Y` progress pill), capture-phase `Escape` overlay guard, slim Phase 5 `C1..C7` + `CYCLES & METRICS ▸` drawer, Phase 6 `ORANGE | BLUE | GREEN` book tabs + `GRADUATION ▸` drawer, pinned bottom action bar (`PLAY LESSON →` + `ⓘ` gate info popover), `EditorialBottomNav activeTab="roadmap"`, and zero visible internal dev IDs (`data-module-id`/`data-module-code` preserved) (`REQ-MLP-006`, `REQ-MLP-002`).
- Removed legacy portrait `#roadmap-drawer__phase-list` horizontal row override from `frontend/src/index.css` and added editorial 3D zigzag styles with short-landscape (`<= 430px` height) compact breakpoints.
- Updated `RoadmapView.test.tsx` and E2E suites (`roadmap-lessons.spec.ts`, `curriculum-hub-theme.spec.ts`, `phase5-woodpecker.spec.ts`, `phase6-yusupov.spec.ts`, `phase3-endgames.spec.ts`, `phase4-imbalances.spec.ts`, `unified-header-menu.spec.ts`, `full-app-theme-audit.spec.ts`).
- Bumped unified SemVer to `0.11.3` across all 6 single-source files.

## [0.11.2] - 2026-12-26

### Added
- Implemented `#137` (Parent Feature `#134`, Epic `#133`, Milestone `v0.11.0` — Editorial Hub Dashboard, 5D Radar Modal, W/D/L Strip, Shield Epics & Root Routing): added `frontend/src/hooks/useHubController.ts` + `useHubController.test.ts` fetching `getCurriculumPhases()` and `listGames()` in parallel with unmount cancellation, empty-state safety (0 games, no `NaN`), `user.latestScores5d` fallback, EN/UK phase title/summary normalization, and error retry (`REQ-MLP-005`).
- Built `frontend/src/components/HubView.tsx` + `HubView.test.tsx` in a `430px` centered `.editorial-column` featuring `AppTopBar variant="editorial-hub"`, `DASHBOARD` display header, inverted Hero Skill Card (`OVERALL SKILL INDEX`, `ACTIVE` badge, King SVG silhouette, `VIEW 5D RADAR →` dismissible modal wrapping `RadarChart5D.tsx`), 4-column hairline `GAMES/WINS/DRAWS/LOSSES` strip, snap-scroll two-layer shield-clipped `CURRICULUM EPICS` carousel (`clip-path: polygon(0 0, 100% 0, 100% 78%, 50% 100%, 0 78%)`), full-width `AI SPARRING →` card with `VS` badge, and `EditorialBottomNav activeTab="hub"` (`REQ-MLP-005`, `REQ-MLP-002`, `REQ-MLP-004`).
- Registered `hubView`, `hubHeroCard`, `hubStatsStrip`, `hubEpicsCarousel`, `hubSparringCta`, and `hubRadarModal` BEM anchors, added bilingual `EN`/`UK` Hub strings in `i18n.ts`, mapped `--radar-*` tokens inside `.editorial-shell`, and registered `HubView.tsx` in `scripts/quality_check.py`.
- Added Hub E2E flows and a 9-viewport × 9-theme WCAG AA / `0px`-radius / zero-overflow Hub audit in `frontend/e2e/pwa-layout-routing.spec.ts`.

### Changed
- Added `/hub` route (`DEFAULT_HUB_ROUTE`), mapped `/` and PWA `manifest.webmanifest` `start_url` to `/hub`, redirected unknown routes and post-sign-in defaults to `/hub`, and added the Hub item to `AppTopBar` menu Group 1.
- Updated `routes.test.ts`, `anchors.test.ts`, `AppTopBar.test.tsx`, `App.test.tsx`, `auth-signin-gate.spec.ts`, `production-monolith.spec.ts`, and `pwa-layout-routing.spec.ts`.
- Bumped unified SemVer to `0.11.2` across all 6 single-source files.

## [0.11.1] - 2026-12-26

### Added
- Implemented `#136` (Parent Feature `#134`, Epic `#133`, Milestone `v0.11.0` — Editorial Design System, `AppTopBar` Variants & `EditorialBottomNav`): bundled `@fontsource/barlow-condensed` (`600, 700, 800`) and `@fontsource/inter` (`400–800`) offline in `frontend/src/main.tsx` (`REQ-MLP-002`, `REQ-MLP-003`).
- Added the 9-theme × 10-token editorial schema (`--bg`, `--ink`, `--surface`, `--muted`, `--border`, `--border-strong`, `--accent`, `--accent-ink`, `--board-light`, `--board-dark`) in `frontend/src/shared/boardThemes.ts` (`EditorialThemeTokens`, `EDITORIAL_TOKEN_CSS_VARS`, `getEditorialThemeTokens`) and `frontend/src/index.css` — exact handoff v2 palettes for `monochrome`, `forest`, `sand`, and `berry`, plus WCAG AA (`>= 4.5:1`) mappings for `nordic`, `lavender`, `walnut`, `ochre`, and `obsidian` (`REQ-MLP-003`).
- Added scoped High-Contrast Editorial styles (`.editorial-shell`, `.editorial-column`, `.editorial-display`, `.editorial-tabular`, `.editorial-popover`) enforcing `border-radius: 0px !important` with an explicit `.cboard-stage` carve-out preserving 3D board art and circular legal-move dots (`REQ-MLP-002`).
- Created `frontend/src/components/EditorialBottomNav.tsx` (sharp 3-column `HUB | ROADMAP | PLAY` grid with inverted active tab and `hidden` support) + `EditorialBottomNav.test.tsx` (`REQ-MLP-004`).
- Registered `ANCHORS.editorialBottomNav` and added bilingual `EN`/`UK` `editorial` copy in `frontend/src/shared/i18n.ts`.
- Extended `boardThemes.test.ts` (handoff exactness, WCAG AA contrast across all 63 pairs, `index.css` token/carve-out sync), `AppTopBar.test.tsx`, `anchors.test.ts`, and `frontend/e2e/full-app-theme-audit.spec.ts` (live 9-theme CSS variable audit).

### Changed
- Extended `AppTopBar.tsx` with `variant?: 'default' | 'editorial-hub' | 'editorial-roadmap' | 'editorial-game'` (crown mark + `JODA CHESS`, sharp `StreakHudPill` + `32×32px` square initials Avatar opening `#account-menu-popover`, slim back/title/subtitle/rightSlot headers) and `StreakHudPill.tsx` with `variant?: 'default' | 'editorial'` (`32px` sharp `🔥 N | 🛡 N`), leaving `default` rendering unchanged (`REQ-MLP-004`).
- Bumped unified SemVer to `0.11.1` across all 6 single-source files.

## [0.11.0] - 2026-12-26

### Added
- Implemented `#135` (Parent Feature `#134`, Epic `#133`, Milestone `v0.11.0` — Logic Lockdown & Baseline): extracted verbatim controller hooks `frontend/src/hooks/usePlayArenaController.ts` and `frontend/src/hooks/useRoadmapController.ts` (including read-only derived metrics `evalBadgeText`, `turnLabel`, and `fullMoveNumber`, `coachProps`, and `actions`) before any editorial UI redesign (`REQ-MLP-001`).
- Added pure Hub domain helpers (`frontend/src/domain/hubStats.ts`: `computeHubGameStats`, `deriveAvatarInitials`, `formatEvalBadge`).
- Added optional read-only `ApiPort.listGames()` over existing `GET /api/games` with `401`/`403` error propagation and offline `localGames` fallback sorted newest-first (`frontend/src/ports/apiPort.ts`, `frontend/src/adapters/httpApiAdapter.ts`).
- Added unit tests: `hubStats.test.ts`, `httpApiAdapter.test.ts`, `usePlayArenaController.test.ts`, and `useRoadmapController.test.ts`.

### Changed
- Rewired `PlayArenaShell.tsx` and `RoadmapView.tsx` onto `usePlayArenaController` and `useRoadmapController` with zero visual or behavioral diff vs. `v0.10.2`; kept `state/gameStore.ts`, `index.css`, and backend runtime files untouched.
- Bumped unified SemVer to `0.11.0` across all 6 single-source files.

## [0.10.2] - 2026-12-26

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00014-lnw`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) with `firebase` + `firestore` + `gemini` adapters and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`0.10.2`), `/api/auth/config`, `/manifest.webmanifest` (`orientation: "any"`), `/pieces/luxury-satin/wK.webp` (`200 image/webp`), `/play`, `/roadmap`, `/mistake-vault`, `/profile/diary`, `/profile/badges`, `/admin/feedback`, `/scorecard/demo-game` (`200 text/html`), and `/assets/index-C_g0T0xM.css` (Option B `max-width:600px` / `181px` / badge inset rules live) (`Refs #130`, `REQ-INFRA-001`, `REQ-UX-001`, `REQ-UX-013`).

### Changed
- Implemented `#130` (Milestone `v0.10.0`, Option B — Near Full-Bleed Portrait Chessboard): reduced portrait `.arena-stage` horizontal padding to `4px` and `.arena-board-zone .cboard-stage` horizontal padding to `0` (`8px` top / `2px` bottom) across all 9 board arenas (`frontend/src/index.css`), expanding square touch targets significantly on portrait phones (`REQ-UX-001`, `REQ-UX-013`).
- Replaced the portrait phone `56%`/`58%` vertical track cap with `@media (orientation: portrait) and (max-width: 600px)` definite tracks (`min(calc(100vw + 12px), calc(100% - 181px))`, or `+ 40px` with `#play-arena__board-bar`) guaranteeing a `175px` minimum Coach/Learn panel floor; widened portrait tablet (`601px–1024px`) caps to `66%`/`68%`.
- Inset portrait `.cb-val-badge` (`top: 1px; right: 1px`) so `h`-file piece value badges stay cleanly inside `100vw`, and slimmed narrow-phone (`<= 480px`) Tray frame chrome (`4px` pad, `13px` rails, `8px` coords).
- Expanded `frontend/e2e/pwa-layout-routing.spec.ts` (added `393×660` iOS Safari tray & `slab` checks) and `frontend/e2e/learn-mood-layout.spec.ts` (asserted `boardWidth >= vp.width - 12` across all 8 learn arenas on narrow portrait phones).

## [0.10.1] - 2026-12-25

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00013-trd`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) with `firebase` + `firestore` + `gemini` adapters and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`0.10.1`), `/api/auth/config`, `/manifest.webmanifest` (`orientation: "any"`), `/pieces/luxury-satin/wK.webp` (`200 image/webp`), `/play`, `/roadmap`, `/mistake-vault`, `/profile/diary`, `/profile/badges`, `/admin/feedback`, and `/scorecard/demo-game` (`200 text/html`) (`REQ-INFRA-001`, `REQ-UX-013`, `REQ-UX-014`).

### Added
- Implemented `#126` (Closes Feature `#124`, Milestone `v0.10.0`): portrait hub layouts for `RoadmapView`, `ScorecardViewShell`, `BadgeCabinetView`, `AnnotatedDiaryView`, `AdminFeedbackShell`, and `SignInView` on `orientation: portrait` & `<= 1024px` (`REQ-UX-014`).
- Added shared `NINE_VIEWPORTS` and scroll-strip-aware `assertZeroOverflow` helper in `frontend/e2e/navHelpers.ts` (skips descendants inside active horizontal `[data-scroll-x="true"]` strips while enforcing bounds on the strip itself and on landscape/desktop).
- Added portrait unit assertions in `RoadmapView.test.tsx` (`data-scroll-x="true"`) and `ScorecardViewShell.test.tsx` (`.scorecard-radar-layout`, `.scorecard-highlights-grid`, `scorecard-main-panel`, `scorecard-dim-bars`).

### Changed
- Converted `RoadmapView` `#roadmap-drawer__phase-list` on portrait viewports from a 3/6-column grid into a single-row horizontally scrollable phase pill bar (`scroll-snap-type: x proximity`, explicit `overflow-x-hidden` on landscape/desktop) with active-pill `scrollIntoView`.
- Stacked `ScorecardViewShell` main panel above `#scorecard-view__pulse`, `RadarChart5D` above 5D bars (`<= 1024px` portrait), and Best Move / Turning Point highlight cards (`<= 480px` portrait).
- Adapted `BadgeCabinetView`, `AnnotatedDiaryView` (with responsive select `max-w-full sm:max-w-[180px]`), and `AdminFeedbackShell` into single-column inner-scroll portrait layouts with zero horizontal or document-level vertical overflow.
- Expanded hub/global Playwright E2E specs (`admin-feedback-dashboard`, `auth-signin-gate`, `curriculum-hub-theme`, `profile-postgame-theme`, `global-theme-overlays`, `full-app-theme-audit`, `scorecard-pulse`) to full 9/10-viewport coverage with portrait stacking checks, and migrated `roadmap-lessons`, `gamification-badges`, `annotated-diary`, `phase3-endgames`, `phase4-imbalances`, `phase5-woodpecker`, `phase6-yusupov`, and `production-monolith` to shared `assertZeroOverflow`.

## [0.10.0] - 2026-12-25

### Added
- Implemented `#125` (Parent Feature `#124`, Milestone `v0.10.0`): responsive 2-part portrait layout across all 9 board arenas (`PlayArenaShell`, `LessonCardRunner`, `MiniGameArena`, `PuzzleArena`, `HybridPracticeRunner`, `ImbalanceTaggerArena`, `WoodpeckerArena`, `LessonExamArena`, `MistakeVaultView`) on `orientation: portrait` & `<= 1024px` (`frontend/src/hooks/usePortraitLayout.ts`, `frontend/src/index.css`) with zero `100dvh` page scroll and definite bottom track height so `.cboard-stage` (`container-type: size`) never collapses (`REQ-UX-013`).
- Added portrait board-top status strip (`#play-arena__board-bar`) in `PlayArenaShell` hosting Material/Captured or Rapid Clocks alongside an inline `BoardAdPill` (`#play-arena__ad-pill`, `hideAdPill` prop on `ChessBoard.tsx`) so `AppTopBar` stays uncrowded at `320–430px` and rank 1 is never covered (`REQ-VIS-004`, `REQ-UX-013`).
- Added unit tests (`usePortraitLayout.test.ts`, `ChessBoard.test.tsx` `hideAdPill`, `App.test.tsx` portrait arena check) and expanded 11 Playwright E2E specs (`pwa-layout-routing`, `coach-corner`, `board-visual-aids`, `learn-mood-layout`, `rapid-training`, `minigame-sandbox`, `puzzle-runner`, `phase3-endgames`, `phase4-imbalances`, `phase5-woodpecker`, `phase6-yusupov`) to audit portrait layouts with zero overflow (`REQ-QA-002`).

### Changed
- Set PWA `manifest.webmanifest` `"orientation": "any"` and updated description (`REQ-UX-001`).
- Compacted `CoachCorner` top chrome on portrait viewports (`.coach-top-chrome` merges `#coach-corner__header` and `#coach-corner__etude-bar` into 1 slim row while keeping the 4 thumb-reachable action buttons above the board).
- Replaced the 5 inline feedback chips in `CoachCorner` across **all viewports** with a Facebook-style unified reaction control: quick tap toggles `👍 Helpful`, while `350ms` touch long-press, mouse hover, or compact chevron opens a portaled 5-icon multi-toggle tray (`👍`, `✨`, `🎯`, `🔥`, `❓`) with active icon badges (`REQ-FDBK-001`, `REQ-UX-013`).
- Updated `backend/tests/test_container_and_deploy.py` and `scripts/quality_check.py` (`REQUIRED_THEME_SCREENS`) for `PortraitGuard` removal.

### Removed
- Deleted `frontend/src/components/PortraitGuard.tsx`, `frontend/src/hooks/useLandscapeGuard.ts`, `ANCHORS.portraitGuard`, and `guardAria`/`guardTitle`/`guardDesc` i18n keys.

## [0.9.1] - 2026-12-25

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00012-rd9`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) with `firebase` + `firestore` + `gemini` adapters and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`0.9.1`), `/api/auth/config`, `/pieces/luxury-satin/wK.webp` (`200 image/webp`), `/play`, `/roadmap`, `/mistake-vault`, `/profile/diary`, `/profile/badges`, and `/play?mode=etude` (`200 text/html`) (`REQ-INFRA-001`, `REQ-UX-012`).

### Added
- Implemented `#120` (Closes Feature `#118`, Milestone `v0.9.0`): unified `AppTopBar` (`AppChromeProvider`, `useAppChrome`) across all 14 authenticated screens with invariant right block (`[🔥·🛡️ StreakHudPill]` + `[☰]`) and scrollable 4-group `#account-menu-popover` (`Play [lastPlayRoute] · Roadmap · Mistake Vault` | `Annotated Diary · Trophy Cabinet` | `Settings ['board'] · inline EN | UK segmented toggle without closing · conditional Admin` | `email · vX.Y.Z · Sign Out`, highlighting `aria-current="page"`).
- Added static `_check_single_topbar_invariant` guard in `scripts/quality_check.py` (with unit tests in `backend/tests/test_theme_quality_guard.py`) enforcing `AppTopBar` across all 14 screens and banning legacy headers and raw `arena-topbar` classes outside `AppTopBar.tsx`.
- Added smart `← Back` in `ScorecardViewShell` (returns to `Diary`/`Admin` when opened from there, else game's `rapid_training`/`sparring` mode & level).
- Added `AppTopBar.test.tsx`, `frontend/e2e/navHelpers.ts`, and `frontend/e2e/unified-header-menu.spec.ts` (9-viewport audit incl. open `#account-menu-popover` & `#settings-modal` at `568×320`).

### Changed
- Migrated `PlayArenaShell` (`[Mode <select>][LvN][Clock|Material]`), `LessonCardRunner` (both loading and lesson states), `MiniGameArena`, `PuzzleArena`, `HybridPracticeRunner`, `ImbalanceTaggerArena`, `WoodpeckerArena` (preserving cycle), `LessonExamArena` (preserving `#learn-arena__timer`), `MistakeVaultView` (conditional `← Module`, always-visible filter clear chip, `↻ Refresh`), `RoadmapView`, `BadgeCabinetView`, `AnnotatedDiaryView`, `ScorecardViewShell`, and `AdminFeedbackShell` to `AppTopBar`.
- Aligned `FatigueBanner` inside side panels across all 8 board arenas (and below `AppTopBar` on hubs and empty/loading `MistakeVaultView` states), and guarded `Escape` listeners on `MistakeVaultView`, `RoadmapView`, `BadgeCabinetView`, `AnnotatedDiaryView`, and `ChessBoard` against open topbar overlays.
- Renamed `StreakHudPill` popover settings action to `⚙️ Schedule` / `⚙️ Розклад` to clearly indicate Tab 2 (`Schedule`).

### Removed
- Deleted `ArenaHudBar.tsx`; trimmed `LearnArenaTopBar` and `AppPageTopBar` from `LearnArenaChrome.tsx`; removed `visualAidsPopover` anchor and deprecated topbar i18n keys (`navScorecard`, `aidsBtn`, `aidsTitle`, `closeVisualAids`, `visualAidsSettings`, `roadmapBtnShort`, `openRoadmapAria`, `switchPersonaAria`, `backBoard`).
- Removed `5D Scorecard` / `demo-game` entry from `#account-menu-popover` and duplicate cross-nav buttons from all topbars (`REQ-UX-012` finalized, superseding `REQ-UX-007`).

## [0.9.0] - 2026-12-25

### Added
- Implemented `#119` (Parent `#118`, Milestone `v0.9.0`): persisted Visual Aids & Sound toggles in `localStorage` (`frontend/src/shared/visualAidsStorage.ts`, key `jodachess.visualAids`, cross-tab sync) and hydrated/persisted `preferredLang` + `preferredPersona` via `PATCH /api/me` (`App.tsx`, `httpApiAdapter.ts`, fixing the `getMe()` language-toggle race).
- Added universal `?settings=open` parse/build parity across all 8 authenticated routes (`play`, `roadmap`, `learn`, `mistakeVault`, `badges`, `diary`, `scorecard`, `admin`).
- Reorganized `SettingsModal.tsx` into 2 compact tabs — `Board & Play` (board themes/frame, 5 visual aids/sound toggles with zero-hint note, AI coach persona) and `Schedule` (timezone, rest days, daily goal, fatigue cap) — with `StreakHudPill`/`FatigueBanner` opening `Schedule` directly and topbar triggers opening `Board & Play`.
- Added unit tests (`visualAidsStorage.test.ts`, `SettingsModal.test.tsx`).

### Changed
- Removed `Mode B:` prefix from Street Sparring label and cleaned stale `v0.1 POC` wording in `SignInView`.
- Converted `/play?mode=etude` into a silent canonical redirect to `/roadmap?phase=phase_1` (preserving historical `mode="etude"` DB rendering in `ScorecardViewShell` and `AdminFeedbackShell` via `legacyEtudeTitles`).

### Removed
- Removed unreachable frontend `Etude 1..5` UI and dead code (`etudes.ts`, `etudes.test.ts`, `academy-etudes-audio.spec.ts`, etude branches in `gameStore.ts`, `scorecard5d.ts`, `boardGeometry.ts`, `PlayArenaShell.tsx`, `CoachCorner.tsx`, `ArenaHudBar.tsx`, and `coachCornerEtudeResult` anchor) (`REQ-UX-012`, superseding `REQ-ACAD-001..003`).

## [0.8.0] - 2026-12-24

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00011-g7g`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) with `firebase` + `firestore` + `gemini` adapters and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`0.8.0`), `/api/auth/config`, `/pieces/luxury-satin/wK.webp` (`200 image/webp`), `/woodpecker`, and `/roadmap?phase=phase_5` (`200 text/html`) (`REQ-INFRA-001`, `REQ-UX-011`).

### Changed
- Implemented `#115` (Milestone `v0.8.0` — Unified Single-Roadmap Hub & Phase 5 Woodpecker Consolidation, Option A): eliminated the duplicate `/woodpecker` dashboard (`WoodpeckerDashboardView.tsx` + tests), removed `navWoodpecker` from `#account-menu-popover` (`ArenaHudBar.tsx`), and removed duplicate "Woodpecker Hub" buttons from `WoodpeckerArena`, `HybridPracticeRunner`, and `LessonCardRunner` so all 6 phases live inside one consistent `RoadmapView` (`REQ-UX-011`).
- Kept `/woodpecker` (with optional `?cycle=1..7&settings=open`) as a silent legacy alias in `frontend/src/shared/routes.ts` that canonicalizes to `/roadmap?phase=phase_5[&cycle=1..7][&settings=open]`.
- Updated `frontend/src/shared/anchors.ts` (replaced `woodpeckerDashboard*` with `roadmapDrawerWoodpeckerStrip`, `roadmapDrawerWoodpeckerCycles`, `roadmapDrawerWoodpeckerBottleneck`), `frontend/src/shared/i18n.ts` (EN/UK unified Phase 5 keys), and `scripts/quality_check.py` (removed `WoodpeckerDashboardView.tsx` from `REQUIRED_THEME_SCREENS`).

### Added
- Embedded a lazy-loaded, theme-adaptive Phase 5 Woodpecker 7-cycle compression strip (`#roadmap-drawer__woodpecker-strip`) inside `RoadmapView.tsx` with 4 KPI tiles, interactive `C1..C7` bars, `STRK-06` badge, Cycle 1 batch chips, Bottleneck Queue counts/launchers, and inline telemetry chips across Phase 5 tier cards (`0` extra `/api/woodpecker/cycles` reads on Phases 1–4 & 6).
- Auto-synthesized `wp_5_3_6` mastery (`>=85`, `>=2★`) and unlocked `wp_5_4_1` in `backend/src/jodachess/domain/progression_gate.py` (with `app.py` single-module fetch parity) when `wp_5_3_5` is mastered and Cycle 6/7 `>=85%` is verified in `woodpecker_cycles`, removing the redundant 700-puzzle gate duplication (`backend/tests/test_woodpecker_api.py`).
- Updated unit and Playwright E2E suites (`RoadmapView.test.tsx`, `WoodpeckerArena.test.tsx`, `routes.test.ts`, `anchors.test.ts`, `phase5-woodpecker.spec.ts`, `curriculum-hub-theme.spec.ts`, `full-app-theme-audit.spec.ts`, `production-monolith.spec.ts`).

## [0.7.3] - 2026-12-24

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00010-xqf`, `min=0`/`max=3`, `1` vCPU, `512Mi`, Always-Free guardrails) with `firebase` + `firestore` + `gemini` adapters and `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; verified `/api/health` (`0.7.3`), `/api/auth/config`, and `/pieces/luxury-satin/wK.webp` (`REQ-INFRA-001`, `REQ-VIS-010`).

### Added
- Implemented `#108` (Parent `#104`, completes `v0.7.0` — Global Board-Driven Theme System Option A): extended `frontend/src/index.css` with `.arena-progress-fill--info|purple`, `.arena-code-block`, and responsive `.arena-admin-scroll`; refactored `AdminFeedbackShell.tsx` (with `AppPageTopBar` and `⚙️` Settings wired from `App.tsx`, frosted `.arena-hub-panel` filter/KPI/distribution/feed/transcript cards, `.arena-input` controls, `.arena-code-block` FEN/PGN blocks, and zero hardcoded Tailwind palette classes); harmonized primary CTAs and topbar pills across all 9 board arenas (`CoachCorner`, `ArenaHudBar`, `LessonCardRunner`, `MiniGameArena`, `PuzzleArena`, `HybridPracticeRunner`, `ImbalanceTaggerArena`, `WoodpeckerArena`, `LessonExamArena`, `MistakeVaultView`) onto `.arena-btn--primary` and `.arena-topbar-pill--accent|warning`; added static theme-shell regression guard (`_check_global_theme_shell_invariant`) to `scripts/quality_check.py` with `backend/tests/test_theme_quality_guard.py`; added unit tests (`AdminFeedbackShell.test.tsx`, `CoachCorner.test.tsx`) and `frontend/e2e/full-app-theme-audit.spec.ts` verifying all 9 themes (exact mood surface, accents, WCAG AA `>= 4.5:1` contrast) and 9 viewports (`3` portrait + `6` landscape) with zero overflow (`REQ-VIS-010`).

## [0.7.2] - 2026-12-24

### Added
- Implemented `#107` (Parent `#104`, `v0.7.0` Story 3 — Profile & Post-Game Screens Global Board Theme Alignment): extended `frontend/src/index.css` with `.arena-progress-fill--warning`, `.arena-surface-card--success|accent`, `.arena-rank--bronze|silver|gold|master`, and responsive `.arena-scorecard-grid` helpers; refactored `RadarChart5D.tsx` (CSS-var `--radar-*` SVG rings, spokes, polygon, dots, and labels), `ScorecardViewShell.tsx` (with `AppPageTopBar` and `⚙️` Settings trigger wired from `App.tsx`), `SelfReviewPanel.tsx`, `BadgeCabinetView.tsx` (dual-polarity Bronze/Silver/Gold/Master rank badges), and `AnnotatedDiaryView.tsx` (journal cards, themed `<select>`, semantic Win/Draw/Loss badges) onto `.arena-shell`, floating frosted panels, and adaptive light/dark + per-theme accent tokens with zero hardcoded Tailwind palette classes; added unit tests (`ScorecardViewShell.test.tsx`, `GamificationUi.test.tsx`, `AnnotatedDiaryView.test.tsx`) and `frontend/e2e/profile-postgame-theme.spec.ts` verifying live morphing and zero overflow across 5 landscape viewports in light & dark moods (`REQ-VIS-010`).

## [0.7.1] - 2026-12-24

### Added
- Implemented `#106` (Parent `#104`, `v0.7.0` Story 2 — Curriculum Hub Screens Global Board Theme Alignment): extended `frontend/src/index.css` with `.arena-hub-grid`, `.arena-hub-panel`, `.arena-card--selected`, `.arena-text-orange`, `.arena-btn--orange`, and `.arena-progress-fill--success|danger|muted` utilities plus compact landscape padding rules; refactored `RoadmapView.tsx` (including Phase 6 Orange/Blue/Green color tiers) and `WoodpeckerDashboardView.tsx` (7-cycle rail, KPI tiles, compression chart, bottleneck & transfer cards) onto `.arena-shell`, `AppPageTopBar` with `⚙️` Settings access, floating frosted full-height 2-pane hub layout, and adaptive light/dark + per-theme accent tokens with zero hardcoded Tailwind palette classes; added unit tests (`RoadmapView.test.tsx`, `WoodpeckerDashboardView.test.tsx`) and `frontend/e2e/curriculum-hub-theme.spec.ts` verifying live theme morphing and zero horizontal overflow across 5 landscape viewports (`REQ-VIS-010`).

## [0.7.0] - 2026-12-24

### Added
- Implemented `#105` (Parent `#104`, `v0.7.0` Story 1 — Global Board-Palette Theme Engine & Overlay Alignment): extended `frontend/src/shared/boardThemes.ts` with typed per-theme `accent` metadata (`solid`, `onSolid`, `text`) across all 9 themes; extended `frontend/src/index.css` with Option A **Full Palette Harmony** tokens (`--theme-accent-*`, `--overlay-backdrop`, `--input-*`, `--progress-track-bg`, `--radar-*`, `--rank-*`), root `color-scheme` polarity and `--mood-bg` canvas, `--panel-accent-text` harmonized to `--theme-accent-text`, and reusable `.arena-modal-backdrop`, `.arena-modal-card`, `.arena-popover-card`, `.arena-input`, `.arena-btn--primary`, `.arena-btn--accent`, `.arena-chip--selected`, `.arena-progress-track/fill`, `.arena-page-stage`, `.arena-toast`, and `.arena-topbar-pill--*` classes; exported reusable `AppPageTopBar` from `frontend/src/components/LearnArenaChrome.tsx`; aligned 6 global overlays and 2 gate screens (`SettingsModal`, `Move12CheckInModal`, `ArenaHudBar` popovers, `StreakHudPill`, `ToastBanner`, `SignInView`, `PortraitGuard`) onto adaptive mood surfaces and per-theme accents; added unit tests and `frontend/e2e/global-theme-overlays.spec.ts` verifying live light/dark polarity morphing and zero overflow across viewports (`REQ-VIS-010`).

## [0.6.1] - 2026-12-24

### Added
- Implemented `#101` (Parent `#99`, completes `v0.6.0`): extended `frontend/src/index.css` with adaptive `--panel-orange-*`, `--panel-star-text`, and reusable `.arena-surface-*`, `.arena-panel-card--centered`, `.arena-tab*`, `.arena-btn--info/purple`, `.arena-option-card*`, `.arena-code-pill`, `.arena-divider`, and `.arena-text*` tokens/helpers; added shared `frontend/src/components/LearnArenaChrome.tsx` (`LearnArenaTopBar` + `LearnArenaPanelTabs`) with unit tests (`LearnArenaChrome.test.tsx`); migrated all 8 learn arenas (`LessonCardRunner`, `MiniGameArena`, `PuzzleArena`, `HybridPracticeRunner`, `ImbalanceTaggerArena`, `WoodpeckerArena`, `LessonExamArena`, `MistakeVaultView`) onto `.arena-shell`, full-width `#0b0e14` `.arena-topbar`, `.arena-stage`/`.arena-stage__grid`/`.arena-board-zone` with direct `<ChessBoard>` mounting, and floating rounded frosted adaptive `.arena-panel-card` surfaces across all 7 light and 2 dark moods; added `frontend/e2e/learn-mood-layout.spec.ts` verifying Lookbook proportions, mood polarity parity, empty + populated Mistake Vault, and 9-viewport zero overflow (`REQ-VIS-009`).

## [0.6.0] - 2026-12-24

### Added
- Implemented `#100` (Parent `#99`, `v0.6.0`): added exact Lookbook `moodBg` and `moodSurface` (`7` light, `2` dark: `sand`, `obsidian`) metadata plus `applyBoardStyleToDocument` / `hydrateBoardStylePreference` in `frontend/src/shared/boardThemes.ts` (hydrated in `main.tsx` and `App.tsx`); added `--mood-bg`, `--topbar-*`, light/dark adaptive `--panel-*` tokens, and reusable `.arena-*` responsive layout classes in `frontend/src/index.css`; unified `ArenaHudBar.tsx` into a full-width `#0b0e14` dark top bar holding both arena and global controls; refactored `PlayArenaShell.tsx` with balanced 4-side board breathing room and `CoachCorner.tsx` / `FatigueBanner.tsx` into a floating rounded frosted card adapting surface polarity and semantic colors to the active board mood; added unit and 5-viewport Playwright E2E + visual verification (`REQ-VIS-009`).

## [0.5.2] - 2026-12-23

### Fixed
- Fixed `#97` (Parent `#90`): migrated `frontend/src/components/LessonCardRunner.tsx` (all `174` curriculum Lesson tabs — the sole remaining inline flat 2D Unicode board) onto shared `ChessBoard.tsx` via `buildLessonTacticalSummary` (`frontend/src/domain/lessonBoard.ts`) and `lessonHighlightSquares` (`data-lesson-highlight`) in `ChessBoard.tsx` / `index.css`; added static single-board invariant check to `scripts/quality_check.py` ensuring only `ChessBoard.tsx` renders `role="grid"`, `PIECE_GLYPHS`, or `<BoardArrowsOverlay` and all `9` board views import it; added compact `⚙️` Settings triggers across learn/practice/vault headers (`LessonCardRunner`, `MiniGameArena`, `PuzzleArena`, `HybridPracticeRunner`, `ImbalanceTaggerArena`, `WoodpeckerArena`, `LessonExamArena`, `MistakeVaultView`) (`REQ-VIS-007`, `REQ-VIS-008`).

## [0.5.1] - 2026-12-23

### Added
- Implemented `#93` (Parent `#90`, completes `v0.5.0`): added a compact **Board Style** picker (9 theme swatches + `3D Tray` / `Slab` frame-mode toggle) inside `frontend/src/components/SettingsModal.tsx` outside the schedule `<form>`, with BEM anchors in `frontend/src/shared/anchors.ts`, single-sourced EN/UK copy in `frontend/src/shared/i18n.ts`, instant live preview across mounted `ChessBoard` instances, `localStorage` persistence (zero backend changes), and Vitest + Playwright E2E tests covering reload persistence, EN/UK parity, and 9-viewport zero overflow (`REQ-VIS-008`).

## [0.5.0] - 2026-12-23

### Added
- Implemented `#92` (Parent `#90`, `v0.5.0`): upgraded shared `ChessBoard.tsx` (inherited by all 8 arenas) to render the 12 approved pre-baked `216×324` luxury 3D satin WebP figurines (`frontend/public/pieces/luxury-satin/*.webp`, preloaded in `frontend/index.html`, with `image/webp` MIME and `public, max-age=86400` cache headers in `backend/src/jodachess/presentation/app.py`), added `frontend/src/shared/boardThemes.ts` with 9 typed themes and `localStorage` persistence (`forest` + `tray` default), added 9 `[data-board-theme]` CSS token blocks, `.cboard-stage` stacking isolation + container-query square sizing, `.cboard--tray` / `.cboard--slab`, and exact `.piece-wrap--luxury` seating in `frontend/src/index.css`, raised `BoardArrowsOverlay.tsx` to `z-[120]` strictly inside `.cb-grid-well`, preserved all existing ARIA/`data-*` selectors, and verified unit, backend, and 5-viewport Playwright E2E checks including `568×320` zero overflow (`REQ-VIS-007`).

## [0.4.11] - 2026-12-15

### Fixed
- Fixed `#86` (`[BUG] Timezone settings save error`, Parent `#46`): added `"tzdata>=2024.1"` to `pyproject.toml` dependencies, canonicalized legacy IANA backward-link timezone identifiers (`Europe/Kiev` → `Europe/Kyiv`, `Asia/Calcutta` → `Asia/Kolkata`, `America/Buenos_Aires` → `America/Argentina/Buenos_Aires`, etc.) in `backend/src/jodachess/domain/models.py` (`LEGACY_IANA_TIMEZONE_ALIASES`, `canonicalize_iana_timezone`, `_validate_iana_timezone`) and `backend/src/jodachess/domain/streak_engine.py` (`resolve_zone_info`), mirrored canonicalization in `frontend/src/domain/gamification.ts` (`normalizeIanaTimezone`, `detectBrowserTimezone`, `buildTimezoneOptions`), `SettingsModal.tsx`, and `HttpApiAdapter.patchMe` (also surfacing FastAPI array `422` `detail` errors cleanly without swallowing HTTP errors into offline dev fallback), and added backend, Vitest, and Playwright E2E regression tests (`REQ-USER-002`, `REQ-GAM-001`, `REQ-UX-008`).

## [0.4.10] - 2026-12-15

### Fixed
- Fixed `#87` in `frontend/src/domain/miniGameEngine.ts` (`applyMiniGameMove`, `negamaxSearch`, `computeMiniGameHint`, `buildMiniGameTacticalSummary`) and `frontend/src/shared/i18n.ts`: blocked kingless pawn deadlocks (`MG-1.1.2` `kingless_pawns`, `promotion` win condition) now adjudicate as `{ status: 'lost', reason: 'blocked_stalemate' }` (`0/100`) instead of falsely reporting `'won'` / `'eliminate_all'`, `eliminate_all` blockades avoid turn soft-locks when the player still has legal moves, and hint/minimax evaluation no longer treats blocking deadlocks as winning lines; added unit & `MiniGameArena` regression tests (`REQ-CURR-002`, `REQ-CURR-003`).

## [0.4.9] - 2026-12-09

### Deployed
- Live on Cloud Run `jodachess-poc` (`europe-west1`, revision `jodachess-poc-00006-wst`, `min=0`/`max=3`, Always-Free guardrails) with `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0`; created Firestore composite index #7 `woodpecker_cycles` (all 7 indexes `READY`); `/api/health` reports `0.4.9` (`#85`, `REQ-INFRA-001`).

### Changed
- Activated `v0.4.0` in the default `ACTIVE_PLAYABLE_RELEASES` (`backend/src/jodachess/domain/progression_gate.py`, `frontend/src/shared/releases.ts`, `.env.example`, `scripts/deploy_cloud_run.sh`) so all `6` phases / `174` modules are playable at GA (`#85`, `REQ-INFRA-001`).
- Bumped unified SemVer to `0.4.9` across backend, frontend, `pyproject.toml`, `.env.example`, `SRS.md`, `README.md`, and `ARCHITECTURE.md` (`#85`).

### Added
- Extended `frontend/e2e/production-monolith.spec.ts` (`/api/health` version parity, `174/174` playable modules, Phase 5/6 module payloads, new deep-links, `9`-viewport zero-overflow audit of `/roadmap?phase=phase_6`, `/woodpecker`, `/profile/diary`) (`#85`, `REQ-QA-002`).
- Pre-GA `v0.2.0 + v0.3.0` pinned-release gating regression and GA default assertions in `backend/tests/test_curriculum_api.py`; GA default release check in `backend/tests/test_container_and_deploy.py` (`#85`).

## [0.4.8] - 2026-12-09

### Added
- Added paginated `GET /api/games/diary` endpoint (`backend/src/jodachess/domain/game_diary.py`, `AnnotatedDiaryResponse` & `DiaryModeFilter` in `domain/models.py`, `list_annotated_games` across `StoragePort`, `InMemoryStorageAdapter`, and `FirestoreStorageAdapter` reusing Composite Index #1 `uid ASC, createdAt DESC` with 100% parity) filtering games with completed `selfReview`, supporting `limit`, opaque cursor pagination, `mode`, Silman Move-12 `imbalance`, and `qualifiedOnly` (`STRK-08`) filters plus `qualifiedCount` and `move12Count` progress KPIs (`#84`, `REQ-UX-010`, `REQ-NFR-001`).
- Registered canonical `/profile/diary` deep-link route (`mode`, `imbalance`, `qualified`, `settings`) in `frontend/src/shared/routes.ts` and BEM anchors (`annotated-diary`, `annotated-diary__summary`, `annotated-diary__filters`, `annotated-diary__list`, `annotated-diary__pagination`) in `frontend/src/shared/anchors.ts`; wired `getAnnotatedDiary` in `ApiPort` and `HttpApiAdapter` with offline fallback (`#84`, `REQ-UX-010`).
- Built bilingual (`EN`/`UK`) `frontend/src/components/AnnotatedDiaryView.tsx` displaying annotated Rapid & Sparring games, `STRK-08` / `YU-6.3.18` & Move-12 / `ACH-PH-04` progress counters, Move-12 Silman imbalance chips, turning points, expandable unassisted notes, compact 5D skill breakdown, cursor pagination, and direct `5D Scorecard` / `Edit Review` navigation links wired from the Account Menu and Badge Cabinet (`#84`, `REQ-UX-010`).
- Added comprehensive end-to-end 32-badge HTTP integration test (`ACH-PH/CG/PR/ST-01..08`, asserting `32/32` unlocked via live FastAPI routes) in `backend/tests/test_achievement_engine.py`, diary parity & lazy-catalog benchmark tests in `backend/tests/test_annotated_diary.py`, Vitest coverage in `frontend/src/components/AnnotatedDiaryView.test.tsx`, and 9-viewport Playwright E2E audit in `frontend/e2e/annotated-diary.spec.ts` (`#84`, `REQ-GAM-003`, `REQ-UX-010`).

### Changed
- Optimized `StaticJsonCatalogAdapter` and `domain/curriculum_catalog.py` with thread-safe per-phase (and per-Phase-6 Orange/Blue/Green tier) lazy/cached lesson & exercise pool loading plus fast zero-parse raw-bytes bundle ETag hashing (`compute_dir_bundle_etag`), slashing cold-start initialization from `~262ms` to `~26ms` (`<250ms` CI budget, `0` eager exercise JSON parses on metadata routes, `<=512Mi` Cloud Run RSS memory ceiling) (`#84`, `REQ-NFR-001`, `REQ-UX-010`).

## [0.4.7] - 2026-12-09

### Added
- Built pure Phase 6 Yusupov Mastery Exam domain engine (`frontend/src/domain/lessonExam.ts`) mirroring `progression_gate.py` (`0/1/2` partial credit on 12-puzzle chapter exams, `0/1` on 24-puzzle synthesis exams, `>=17/24` / `>=18/24` + 10 annotated Rapid games for `YU-6.3.18`, `21d`/`30d` cooldowns, mandatory block resets on `<=12/24` / `<=13/24`, multi-ply UCI auto-replies without mid-exam spoilers, resumable session hydration, and Orange/Blue/Green + Books 1–9 grouping helpers) (`#81`, `REQ-YUS-003`, `REQ-GAM-003`).
- Registered canonical BEM landmarks `learn-arena__exam`, `learn-arena__exam-nav`, `learn-arena__exam-breakdown`, and `exam-cooldown-banner` in `frontend/src/shared/anchors.ts`; extended `frontend/src/shared/types.ts`, `ports/apiPort.ts` (`ExamCooldownActiveError`, `getExamSession`, `putExamSession`, `deleteExamSession`), and `adapters/httpApiAdapter.ts` (`GET/PUT/DELETE /api/curriculum/exams/{moduleId}/session` + `403 EXAM_COOLDOWN_ACTIVE` handling with offline fallback); added 100% bilingual `EN`/`UK` copy in `frontend/src/shared/i18n.ts` (`#81`, `REQ-YUS-003`, `REQ-UX-010`).
- Built zero-hint `frontend/src/components/LessonExamArena.tsx` wired into `LessonCardRunner.tsx`: 60–180 minute resumable clock synced to `PUT /api/curriculum/exams/{moduleId}/session`, `1..12`/`1..24` question navigator, active `21d`/`30d` `#exam-cooldown-banner` with countdown & clickable remedial lesson links, post-exam 24-point partial-credit breakdown with board inspection & remedial links, mandatory 4-chapter/block reset notice on `<=12/24`, and `ACH-PH-08` celebration toast (`#81`, `REQ-YUS-003`, `REQ-GAM-003`).
- Upgraded `frontend/src/components/RoadmapView.tsx` with Phase 6 Orange / Blue / Green Color-Tier grouping, Books 1–9 sub-groups, color-tier filter strip, active cooldown countdown chips, and `ACH-PH-08` Grand Graduation readiness indicator (`54` modules, `YU-6.3.18 >= 18/24`, `10` annotated Rapid games) — completing Feature `#80` & Epic `#74` (`#81`, `REQ-YUS-003`, `REQ-GAM-003`).
- Verified with `eslint-plugin-jsx-a11y` strict (`--max-warnings 0`), TypeScript strict (`tsc --noEmit`), Vitest (`44` files / `205` tests including `lessonExam.test.ts` replaying all `756` Phase 6 catalog exams to `24/24`, `LessonExamArena.test.tsx`, `RoadmapView.test.tsx`, `anchors.test.ts`), Playwright 9-viewport E2E (`frontend/e2e/phase6-yusupov.spec.ts` + `roadmap-lessons.spec.ts`, `15/15` passing with zero bounding-box overflow), `scripts/quality_check.py`, and `pytest` (`110/110`) (`#81`, `REQ-YUS-003`, `REQ-UX-010`).

## [0.4.6] - 2026-12-08

### Added
- Generated validated Phase 6 Green-Tier exam catalog `backend/src/jodachess/catalog/v1/exercises_p6_green.json` (`11.5 KB` gzip, `252` globally distinct Candidate-Master `2000–2260` Elo positions across all `18` Green-Tier modules `YU-6.3.1..6.3.18` / Books 7–9) via 5 dedicated high-level generators in `scripts/phase6_exercises_data.py` (5-ply Queen-sacrifice calculation, Queen+Bishop diagonal batteries, Knight-unmasked X-ray discovered checks, Queen 8th-rank skewers, and 3-ply Rook-deflection promotion checkmates) plus Green-Tier CC0 Lichess CSV ingestion (`1951–2350` Elo): `15 × 12`-puzzle `2`-pt chapter exams with FIDE-verified `1`-pt `partialCreditLines`, `2 × 24`-puzzle Book 7/8 synthesis exams, and the `24`-puzzle `YU-6.3.18` Grand Graduation Exam (`180 min` / `450s` per puzzle, balanced 5-pillar draw, and cross-tier Orange/Blue/Green remedial links spanning all 9 books) — completing Feature `#77` (`#79`, `REQ-YUS-002`, `REQ-NFR-004`).
- Optimized static catalog cold-start loading and deterministic ETag computation in `backend/src/jodachess/domain/curriculum_catalog.py` using Pydantic v2 Rust-backed `model_validate_json` and streaming `model_dump_json(by_alias=True)` SHA-256 hashing, reducing full 16-bundle / 174-module / 2,313-exercise cold-start load to `~84–111ms` (over 2× faster than the `<250ms` CI budget) (`#79`, `REQ-UX-010`).
- Enforced full 6-phase / 174-module / 756-exam catalog integrity and `yu_6_3_18` Grand Graduation capstone contracts across `backend/src/jodachess/domain/catalog_validator.py`, `scripts/seed_curriculum.py` (16-bundle writer + mandatory 756-item Phase 6 Node `chess.js` legality cross-check), `backend/tests/test_curriculum_catalog.py` (including `<250ms` cold-start benchmark, Green partial-credit & Grand Graduation scoring, ETag mutation, missing-bundle rejection, and CC0 Green CSV ingestion), and `backend/tests/test_container_and_deploy.py` (`110/110` pytest, `scripts/quality_check.py`, `353.5 KB` total gzip) (`#79`, `REQ-YUS-002`, `REQ-NFR-004`).

## [0.4.5] - 2026-12-08

### Added
- Authored all `54` original bilingual (`EN`/`UK`) Phase 6 Soviet/Yusupov master-concept lesson cards (`scripts/phase6_lessons_data.py` → `backend/src/jodachess/catalog/v1/lessons_p6.json`, `31.1 KB` gzip, `45` `CONCEPT_CARD` chapter cards + `9` `ANNOTATED_GAME` Book/Tier synthesis cards) with verified standard 8×8 FENs, square highlights, green arrows, and 1-move interactive `microCheck` drills across Books 1–9 (`YU-6.1.1..6.3.18`) (`#78`, `REQ-YUS-002`, `REQ-NFR-004`).
- Built deterministic verified exam generator and optional CC0 Lichess CSV ingestor (`scripts/phase6_exercises_data.py` → `backend/src/jodachess/catalog/v1/exercises_p6_orange.json` & `exercises_p6_blue.json`, `11.3 KB` gzip each, `504` globally distinct FENs with zero overlap against Phases 2–5) covering all `36` Orange (`1500–1700`, Books 1–3) and Blue (`1800–1950`, Books 4–6) modules: `30 × 12`-puzzle `2`-pt chapter exams with FIDE-verified `1`-pt `partialCreditLines` secondary UCI moves and `6 × 24`-puzzle `1`-pt synthesis/tier-final exams with targeted Phase 6 `remedialModuleId` mappings (`#78`, `REQ-YUS-002`, `REQ-NFR-002`, `REQ-NFR-004`).
- Extended `backend/src/jodachess/domain/curriculum_catalog.py` and `adapters/static_catalog.py` with `list_phase6_exams(color_tier, book_number)`, canonical `examSlot` ordering per module, and `colorTier == subTier` referential enforcement; extended `domain/catalog_validator.py` and `scripts/seed_curriculum.py` (including Node `chess.js` cross-verification of all Phase 6 lessons, main lines, and `partialCreditLines`, plus publisher copyright leak guards) (`#78`, `REQ-YUS-002`, `REQ-NFR-004`).
- Expanded `backend/tests/test_curriculum_catalog.py` and `backend/tests/test_container_and_deploy.py` to verify all `174` lessons, `2,061` exercises (`342.0 KB` total gzip across `15` static bundles), live `2/2` / `1/2` / `0/2` `progression_gate` partial-credit grading, synthesis remedial linking, negative validator checks, CC0 CSV ingestion, and Node `chess.js` parity (`109/109` pytest, `scripts/quality_check.py`) (`#78`, `REQ-YUS-002`).

## [0.4.4] - 2026-12-08

### Added
- Upgraded `backend/src/jodachess/domain/progression_gate.py` for full Phase 6 Yusupov `LESSON_EXAM` grading: `0/1/2` partial credit on 12-puzzle chapter exams (supporting authoritative `ExamExerciseSpec` UCI `uciMoves`/`altWinningMoves`/`partialCreditLines` matching plus explicit and fallback scoring), `0/1` per-item clamped scoring on 24-puzzle synthesis exams against a fixed 24-point denominator, duplicate/excess attempt anti-gaming guards, pass at `>= 17/24` (`>= 18/24` + `>= 10` annotated Rapid games via `valid_self_reviews_count` for `YU-6.3.18` without penalizing unmet Rapid count), `21`-day cooldown (`13–16/24`) and `30`-day cooldown (`14–17/24` on `YU-6.3.18`) with automatic zero-write cooldown expiry projection, and mandatory module / Book block reset (`exitGate.resetBlockModuleIds`) on `<= 12/24` (`<= 13/24` on `YU-6.3.18`) with idempotent replay preservation (`#76`, `REQ-YUS-001`).
- Added `UserExamSession`, `ExamSessionAnswer`, `ExamSessionUpsertRequest`, `ExamSessionResponse`, `ExamSessionDeleteResponse`, `format_exam_session_doc_id`, `CooldownActiveError`, and structured `ErrorResponse.code`/`details` fields in `backend/src/jodachess/domain/models.py` and `domain/exceptions.py`, plus `get_exam_session`, `upsert_exam_session`, and `delete_exam_session` across `StoragePort`, `InMemoryStorageAdapter`, and `FirestoreStorageAdapter` (`user_exam_sessions/{uid}__{moduleId}`, 100% parity) (`#76`, `REQ-YUS-001`, `REQ-NFR-001`, `REQ-NFR-003`).
- Exposed zero-write `GET /api/curriculum/exams/{moduleId}/session`, checkpointing `PUT /api/curriculum/exams/{moduleId}/session`, and cleanup `DELETE /api/curriculum/exams/{moduleId}/session` in `backend/src/jodachess/presentation/app.py`, rejecting locked or active-cooldown (`cooldownUntil > now`) exam checkpoints and `POST /api/curriculum/sessions` submissions with structured HTTP `403` `EXAM_COOLDOWN_ACTIVE` details and automatically clearing saved checkpoints upon exam grading (`#76`, `REQ-YUS-001`, `REQ-NFR-001`).
- Added comprehensive unit and HTTP test suite `backend/tests/test_yusupov_exam.py` verifying 24-pt partial credit, synthesis block resets, `YU-6.3.18` Grand Graduation thresholds, 21d/30d cooldown lockouts & expiry, `InMemoryStorageAdapter` vs `FirestoreStorageAdapter` parity, Firestore cost ceilings, and Phase 6 unlock via `woodpecker_cycles` (`108/108` pytest, `scripts/quality_check.py`) — completing Feature `#75` (`#76`, `REQ-YUS-001`, `REQ-NFR-003`).

## [0.4.3] - 2026-12-08

### Added
- Enforced the `WP-5.4.6` Cycle 6/7 `>=85%` graduation prerequisite across backend domain and HTTP layers (`is_single_day_sprint_verified` in `woodpecker_engine.py`, `is_phase_5_single_day_verified` / `resolve_effective_module_progress` / `is_phase_unlocked` / `plan_curriculum_session` in `progression_gate.py`, `phase_5_sprint_gate` in `achievement_engine.py`, and cost-gated cycle lookups in `presentation/app.py`) so `WP-5.4.6` (30 unseen puzzles, 10 min, `>=85%` = 26/30, 0 hints) unlocks **Phase 6 (`yu_6_1_1`)** and **`ACH-PH-07`** only once Cycle 6/7 `>=85%` is verified via either `woodpecker_cycles` or `WP-5.3.6` mastery (`#73`, `REQ-WP-004`, `REQ-GAM-003`).
- Wired all Tier 5.4 Practical Transfer drills into the landscape arena: `WP-5.4.2` 10 × 3:00 timed middlegame clock-economy segments with live per-segment countdown enforcement & banked-time telemetry and `WP-5.4.4` 6 × Lv 7 (~1650) conversion sparring in `HybridPracticeRunner.tsx`; `WP-5.4.5` 8-game Rapid Speed-vs-Calculation Self-Review Audit launcher (`STRK-07`/`STRK-08` counters + `10+5` Rapid Training CTA) in `LessonCardRunner.tsx`, `WoodpeckerArena.tsx`, and `App.tsx`; and `WP-5.4.6` 30-puzzle / 10-min Unseen Transfer Boss countdown enforcement (`applyWoodpeckerModuleTimeout`), Cycle 6/7 gate banner, `ACH-PH-06`/`ACH-PH-07` unlock badges, and Phase 6 graduation celebration in `WoodpeckerArena.tsx` (`#73`, `REQ-WP-004`, `REQ-UX-010`).
- Added the `woodpecker-dashboard__transfer` BEM landmark (`frontend/src/shared/anchors.ts`) and Tier 5.4 Practical Transfer launch grid inside `/woodpecker` (`WoodpeckerDashboardView.tsx`) with full EN/UK bilingual parity (`frontend/src/shared/i18n.ts`) and stabilized `WoodpeckerArena` hydration so post-session `onProgressUpdated` re-renders never wipe result screens (`#73`, `REQ-UX-010`).
- Expanded backend (`test_woodpecker_api.py`, `100/100` pytest), Vitest (`42/42` files, `195/195` tests), and 9-viewport Playwright E2E coverage (`frontend/e2e/phase5-woodpecker.spec.ts`, `4/4` passing across all 9 viewports on 6 Phase 5 & Tier 5.4 routes) — completing Feature `#71` and Epic `#67` Phase 5 (`#73`, `REQ-QA-002`).

## [0.4.2] - 2026-12-08

### Added
- Registered deep-link route `/woodpecker?cycle=1..7` in `frontend/src/shared/routes.ts` and BEM landmarks (`woodpecker-dashboard`, `woodpecker-dashboard__cycles`, `woodpecker-dashboard__metrics`, `woodpecker-dashboard__bottleneck`, `learn-arena__woodpecker`, `learn-arena__woodpecker-status`, `learn-arena__woodpecker-batch-bar`) in `frontend/src/shared/anchors.ts` (`#72`, `REQ-UX-010`).
- Implemented pure Woodpecker sprint runner & dynamic Bottleneck Queue engine (`frontend/src/domain/woodpeckerRunner.ts`) with resumable 25-puzzle batch checkpointing, anti-guessing penalty (`<1.5s` wrong spam, `-10 pts`, streak alert at `>=3`), dynamic Bottleneck Queue assembly (`WP-5.2.2` slowest 15% + missed; `WP-5.3.3` `>15s` outliers), speed-compression ratios vs Cycle 1, and `sessionType="woodpecker_sprint"` emission on Cycle 6/7 (`WP-5.3.2`, `WP-5.3.4`, `WP-5.3.6`) exercising `STRK-06` fatigue-cap exemption (`#72`, `REQ-WP-003`, `REQ-GAM-001`).
- Built bilingual (`EN`/`UK`) `WoodpeckerDashboardView.tsx` and `WoodpeckerArena.tsx`, wired `getWoodpeckerCycles` / `submitWoodpeckerBatch` in `ApiPort` & `HttpApiAdapter` (with offline fallback), integrated `/woodpecker` into `App.tsx`, `LessonCardRunner.tsx`, `RoadmapView.tsx`, and `CoachCorner.tsx`, and added live backend bottleneck prioritization (`resolve_bottleneck_priority_ids`, `priority_exercise_ids`) for `GET /api/curriculum/modules/wp_5_2_2` and `wp_5_3_3` (`#72`, `REQ-WP-003`, `REQ-UX-010`).
- Added comprehensive Vitest suites (`woodpeckerRunner.test.ts`, `WoodpeckerDashboardView.test.tsx`, `WoodpeckerArena.test.tsx`, `193/193` tests), backend bottleneck API test (`test_woodpecker_api.py`, `99/99` pytest), and full-stack Playwright 9-viewport E2E audit (`frontend/e2e/phase5-woodpecker.spec.ts`, `25/25`) (`#72`, `REQ-QA-002`).

## [0.4.1] - 2026-12-08

### Added
- Authored 24 original bilingual (`EN`/`UK`) Phase 5 Woodpecker Method concept cards (`scripts/phase5_lessons_data.py` → `backend/src/jodachess/catalog/v1/lessons_p5.json`, `13.8 KB` gzip) with verified FIDE-legal interactive `microCheck` puzzles (`#70`, `REQ-WP-002`, `REQ-NFR-004`).
- Built deterministic pure-Python tactical synthesis & CC0 Lichess Open Puzzle DB CSV ingestion pipeline (`scripts/phase5_exercises_data.py`, `scripts/seed_curriculum.py` → `backend/src/jodachess/catalog/v1/exercises_p5.json`, `31.9 KB` gzip) generating `934` globally distinct, FIDE-legal and tactically verified Phase 5 exercises (`700`-puzzle Core Deck across Batch A `1..200`, Batch B `201..450`, Batch C `451..700` + `234` disjoint unseen `1500–1750` transfer, Zwischenzug, Boss, and `Lv 7` conversion drills) (`#70`, `REQ-WP-002`, `REQ-NFR-004`).
- Extended `Phase5ExerciseMode` with `PUZZLE_GUIDED` (re-exporting `catalog/schemas/exercises_p5.schema.json`), added zero-read `list_woodpecker_core_deck` / `list_woodpecker_transfer_exercises` helpers to `CurriculumCatalog` and `StaticJsonCatalogAdapter`, and wired virtual full-deck & bottleneck drawing in `progression_gate.py` so Cycles 2–7 reuse the 700-puzzle deck with zero JSON duplication (`288.3 KB` total gzip across 12 bundles, `137.5 ms` cold-start) (`#70`, `REQ-WP-002`, `REQ-NFR-001`).
- Extended `backend/src/jodachess/domain/catalog_validator.py` and `scripts/seed_curriculum.py` Node `chess.js` cross-checking to verify 100% of all `120` lessons and `1,557` exercises, backed by expanded tests in `test_curriculum_catalog.py`, `test_curriculum_api.py`, and `test_container_and_deploy.py` (`98/98` pytest, `scripts/quality_check.py`) (`#70`, `REQ-NFR-003`).

## [0.4.0] - 2026-12-08

### Added
- Added `WoodpeckerCycleRecord`, `WoodpeckerPuzzleAttempt`, `WoodpeckerBatchCreateRequest`, `WoodpeckerWindowSpec`, `WoodpeckerBatchResponse`, and `WoodpeckerCyclesListResponse` domain models in `backend/src/jodachess/domain/models.py` (`#69`, `REQ-WP-001`).
- Implemented pure deterministic 7-cycle compression engine `backend/src/jodachess/domain/woodpecker_engine.py` covering window validation (`672h → 336h → 168h → 84h → 48h → 24h → 6h`), live deadline/expiration projection, accuracy & speed compression ratio vs Cycle 1 baseline, `<1.5s` blind-guessing spam detection, slowest-15% + missed bottleneck extraction capped at `<= 150` IDs, and `batchId` idempotency (`#69`, `REQ-WP-001`, `REQ-NFR-001`).
- Extended `StoragePort` (`backend/src/jodachess/ports/storage.py`) with `get_woodpecker_cycle`, `list_woodpecker_cycles`, and `upsert_woodpecker_cycle` across `InMemoryStorageAdapter` and `FirestoreStorageAdapter` with 100% parity (`woodpecker_cycles/{uid}__c{1..7}`) and added Composite Index #7 (`woodpecker_cycles`: `uid ASC, cycleNumber DESC`) to `firestore.indexes.json` (`#69`, `REQ-WP-001`, `REQ-NFR-003`).
- Exposed zero-write `GET /api/woodpecker/cycles` and idempotent `POST /api/woodpecker/cycles/{cycleNumber}/batch` (`<= 2` writes/batch, `<= 20` writes per 700-puzzle cycle, `0` writes on replay) in `backend/src/jodachess/presentation/app.py`, verified by `backend/tests/test_woodpecker_api.py`, `backend/tests/test_firebase_and_firestore.py`, `backend/tests/test_v020_contracts.py` (`97/97` pytest), and `scripts/quality_check.py` (`#69`, `REQ-WP-001`, `REQ-NFR-001`, `REQ-NFR-003`).

## [0.3.10] - 2026-12-08

### Added
- Synchronized unified SemVer `0.3.10` across `pyproject.toml`, `backend/src/jodachess/__init__.py` (`models.APP_VERSION`), `.env.example`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`, `CHANGELOG.md`, and `README.md` (`#66`, `REQ-INFRA-001`, `REQ-QA-002`).
- Wired explicit `ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0` propagation in `scripts/deploy_cloud_run.sh` and added static catalog wheel-packaging verification (`10` `catalog/v1/*.json` bundles + `11` `catalog/schemas/*.schema.json`) in `backend/tests/test_container_and_deploy.py` (`#66`, `REQ-INFRA-001`).
- Expanded `frontend/e2e/production-monolith.spec.ts` to verify `/api/health`, `/api/auth/config`, `/api/curriculum/phases` (`96/174` playable modules across Phases 1–4), Phase 3 (`eg_3_1_1`) & Phase 4 (`im_4_1_1`) module contracts, SPA deep-links, WASM/manifest headers, and zero bounding-box overflow across all 9 required viewports (`320×568`..`1280×800`) on Rapid Training, Roadmap, Phase 3 Endgame, Phase 4 Imbalance Tagger, and Badge Cabinet (`#66`, `REQ-QA-002`).
- Executed full-stack regression verification (`pytest`, `scripts/quality_check.py`, Vitest, ESLint strict, production-monolith 9-viewport Playwright E2E) and deployed the verified `v0.3.10` monolith to Google Cloud Run (`jodachess-poc`, `europe-west1`), completing Feature `#63`, Epic `#60`, and the full `v0.3.0` MVP 2 Milestone (`65/65 SP`, `195/260 SP` cumulative) (`#66`, `REQ-INFRA-001`, `REQ-QA-002`).

## [0.3.9] - 2026-12-07

### Added
- Registered `move12-checkin-modal`, `move12-checkin-modal__plan`, and `play-arena__move12-trigger` in `frontend/src/shared/anchors.ts` and view-scoped `?checkin=move12` on Rapid Training routes in `frontend/src/shared/routes.ts` (`#65`, `REQ-IMB-003`, `REQ-UX-009`).
- Created pure domain module `frontend/src/domain/move12CheckIn.ts` (canonical-to-Silman imbalance key normalization, top-2 selection cap, configurable Move 10–12 trigger detection, bilingual plan formatting, and `sessionStorage` draft persistence) and bilingual (`EN`/`UK`) `Move12CheckInModal.tsx` with 60-second countdown, click-outside/`Escape` dismissal (`RULE-OVERLAY-DISMISS`), and mobile swipe-down drag-tracking dismissal (`RULE-BOTTOM-SHEET-SWIPE`) (`#65`, `REQ-IMB-003`).
- Wired automatic Rapid clock pause/resume at configured Move 10–12, `M12` toggle + trigger-move selector in `CoachCorner.tsx` / `PlayArenaShell.tsx`, `IM-4.4.5` Lesson CTA (`Start Move-12 Rapid (15+10)` + live `ACH-PH-04` counter) in `LessonCardRunner.tsx`, and automatic pre-population of captured Move-12 imbalances and strategic plan into `ScorecardViewShell.tsx` / `SelfReviewPanel.tsx` persisted to `games.selfReview.move12Imbalances` (`#65`, `REQ-IMB-003`, `REQ-RAPID-001`).
- Enforced the `ACH-PH-04` + Phase 5 dual gate (`IM-4.4.6 >= 80%` AND 10 Move-12 Rapid games in either completion order) across `progression_gate.py`, `achievement_engine.py`, `models.py` (`GameCreateResponse.unlockedPhaseIds`), and `presentation/app.py`, verified by expanded `backend/tests/test_achievement_engine.py` (`87/87` pytest), Vitest (`39` files / `184` tests), and 9-viewport Playwright E2E `frontend/e2e/phase4-imbalances.spec.ts` (`12/12` passing) (`#65`, `REQ-GAM-003`, `REQ-UX-009`).

## [0.3.8] - 2026-12-07

### Added
- Created deterministic Phase 4 scoring engine `frontend/src/domain/imbalanceTagger.ts` covering top-2 canonical 7-imbalance matching (`0..40` pts), favored-side diagnosis (`0..20` pts), strategic plan/board-move commitment (`0..40` pts), tactical safety refutation penalty (`-20` pts + `blundered` telemetry), guided hint deduction (`-10` pts), 0–3 star rubric mapping, visual feedback arrows, and backend-parity session gate evaluation (`#64`, `REQ-IMB-002`).
- Registered `learn-arena__imbalance` in `frontend/src/shared/anchors.ts`, extended `frontend/src/shared/types.ts` with Phase 4 `ImbalanceExerciseSpec` / `Phase4ExerciseSpec` contracts and `isImbalanceExercise` guard, added optional `highlightSquares` key-square rendering to `ChessBoard.tsx`, and added full bilingual (`EN`/`UK`) Phase 4 Imbalance Tagger copy in `frontend/src/shared/i18n.ts` (`#64`, `REQ-IMB-002`, `REQ-UX-009`).
- Built accessible bilingual `frontend/src/components/ImbalanceTaggerArena.tsx` (zero div-soup, `aria-pressed` 7-imbalance chips, favored-side buttons, plan option cards + direct board-move commitment, 60s per-item & module diagnostic clocks, zero-hint lockout on `IM-4.1.6`/`4.2.6`/`4.3.6`/`4.4.5`/`4.4.6`, `IM-4.4.6` 15-item Synthesis Boss HUD, and seamless inline hybrid `SANDBOX_DRILL`/`PUZZLE_GUIDED` sequencing in one idempotent `POST /api/curriculum/sessions` call) wired into `LessonCardRunner.tsx` (`#64`, `REQ-IMB-002`, `REQ-UX-009`).
- Added comprehensive Vitest suites (`imbalanceTagger.test.ts` validating all `277` Phase 4 catalog exercises & `ImbalanceTaggerArena.test.tsx`) and 9-viewport Playwright E2E suite `frontend/e2e/phase4-imbalances.spec.ts` (`11/11` passing with zero overflow across all 9 viewports and zero vertical overflow at `568×320`) (`#64`, `REQ-UX-009`).

## [0.3.7] - 2026-12-07

### Added
- Authored `scripts/phase4_lessons_data.py` and generated `backend/src/jodachess/catalog/v1/lessons_p4.json` with 24 original bilingual (`EN`/`UK`) Phase 4 Imbalance-Based Thinking `IMBALANCE_GUIDE` concept cards (`IM-4.1.1`..`4.4.6`) featuring verified standard 8x8 FENs, highlight squares, strategic arrows, and 1-move interactive `microCheck` drills (`#62`, `REQ-IMB-001`, `REQ-NFR-002`, `REQ-NFR-004`).
- Authored `scripts/phase4_exercises_data.py`, `scripts/phase4_tier12_data.py`, and `scripts/phase4_tier34_data.py`, generating `backend/src/jodachess/catalog/v1/exercises_p4.json` with 277 globally distinct-FEN exercises across all 24 Phase 4 modules (`206` `IMBALANCE_TAGGER` with ground-truth top-2 canonical 7-Imbalance tags, favored side, 3 bilingual plan options with candidate/refutation UCI moves & tactical safety checks; `37` `SANDBOX_DRILL` live sparring drills; `34` `PUZZLE_GUIDED` multi-ply strategic/tactical puzzles), including the 10-item `IM-4.4.5` Move-12 Rapid Check-In pool and 15-item zero-hint `IM-4.4.6` Grand Imbalances Synthesis Boss covering all 7 canonical imbalances (`#62`, `REQ-IMB-001`, `REQ-NFR-004`).
- Extended `backend/src/jodachess/domain/curriculum_catalog.py`, `backend/src/jodachess/adapters/static_catalog.py`, `backend/src/jodachess/domain/catalog_validator.py`, and `scripts/seed_curriculum.py` with `list_phase_lessons` / `list_phase_exercises`, `CANONICAL_SEVEN_IMBALANCES` enforcement, global Phase 4 FEN distinctness checks, pure-Python FIDE + Node `chess.js` cross-verification of all Phase 4 lessons/plans/refutations/tactical-safety UCI moves, and expanded `pytest` suites (`test_curriculum_catalog.py`, `test_curriculum_api.py`), completing Feature `#61` (`8/8 SP`) (`#62`).

## [0.3.6] - 2026-12-07

### Added
- Upgraded `backend/src/jodachess/domain/progression_gate.py` (`evaluate_exit_gate`) to evaluate multi-round `consecutive_clears` trials across ordered session attempts with instant reset-on-failure while preserving `best_streak` and single-attempt `mg_1_4_6` parity (`#59`, `REQ-ENDG-003`).
- Implemented the `EG-3.3.6` 6-round zero-hint Lucena & Philidor Streak HUD (`Streak X/6 · 0 hints`, `Lucena X/3 · Philidor Y/3`), strict zero-hint/zero-rewind/zero-visual-aid enforcement, instant reset-on-failure banner + Mistake Vault recording + `Restart Trial (0/6)` flow, `EG-3.4.6` 15-minute mixed clock + `Boss Mix` (`8 Diag · 4 Spar`) HUD, Phase 4 unlock celebration, and Roadmap streak/hybrid badges across `HybridPracticeRunner.tsx`, `MiniGameArena.tsx`, `RoadmapView.tsx`, `endgameJudge.ts`, and `i18n.ts` (`#59`, `REQ-ENDG-003`, `REQ-UX-009`).
- Added full-stack backend gate & badge tests in `backend/tests/test_curriculum_api.py` verifying `EG-3.2.6` -> `ACH-PH-03`, `EG-3.3.6` 6-round streak -> `ACH-PH-05`, and `EG-3.4.6` -> `phase_4` + `im_4_1_1` unlock, plus expanded Vitest coverage (`endgameJudge.test.ts`, `HybridPracticeRunner.test.tsx`) (`#59`, `REQ-ENDG-003`, `REQ-GAM-003`).
- Added 9-viewport Playwright E2E suite `frontend/e2e/phase3-endgames.spec.ts` verifying Lesson -> Practice -> Draw-Hold -> Streak Gate -> Mistake Vault & Back/Forward history with zero overflow across all 9 viewports (`#59`, `REQ-UX-009`).

## [0.3.5] - 2026-12-07

### Added
- Implemented `frontend/src/domain/endgameJudge.ts` with pure win-conversion (`promotion`, `checkmate`) and `hold_draw` adjudication against Stockfish `Lv 6–8` (stalemate, 3-fold repetition via 4-field FIDE position-key history, 50-move rule, insufficient material, or surviving `>= 20` moves within the `±0.5` pawn eval band), plus deterministic seeded file mirroring, safe pawn-class-preserving file shifts, and White/Black side inversion for Lucena, Philidor, and K+P drills (`#58`, `REQ-ENDG-002`).
- Registered `learn-arena__endgame` in `frontend/src/shared/anchors.ts`, extended `frontend/src/shared/types.ts` with `SandboxWinCondition = 'hold_draw'`, `Phase3ExerciseSpec`, `SandboxExerciseSpec`, `PuzzleExerciseSpec`, and widened type guards, and added full bilingual (`EN`/`UK`) endgame HUD and draw-hold copy in `frontend/src/shared/i18n.ts` (`#58`, `REQ-ENDG-002`, `REQ-UX-009`).
- Built `frontend/src/components/HybridPracticeRunner.tsx` and upgraded `frontend/src/components/LessonCardRunner.tsx`, `frontend/src/components/MiniGameArena.tsx`, `frontend/src/components/PuzzleArena.tsx`, `frontend/src/domain/miniGameEngine.ts`, and `frontend/src/domain/puzzleRunner.ts` to orchestrate hybrid Puzzle+Sparring arrays (`EG-3.1.1`, `3.1.6`, `3.2.5`, `3.4.5`, `3.4.6`) and multi-round endgame sparring seamlessly in one idempotent `POST /api/curriculum/sessions` submission with Black-perspective board orientation and live draw-hold eval meters (`#58`, `REQ-ENDG-002`, `REQ-UX-009`).
- Added comprehensive Vitest suites (`endgameJudge.test.ts` validating all 218 Phase 3 exercises & 47 randomized setups, `HybridPracticeRunner.test.tsx`, expanded `MiniGameArena.test.tsx`, and `anchors.test.ts`) verified alongside `eslint-plugin-jsx-a11y` strict mode (`--max-warnings 0`), `tsc -b && vite build`, and `scripts/quality_check.py` (`#58`).

## [0.3.4] - 2026-12-07

### Added
- Authored `scripts/phase3_lessons_data.py` and generated `backend/src/jodachess/catalog/v1/lessons_p3.json` with 24 original bilingual (`EN`/`UK`) Phase 3 Endgame concept cards (`EG-3.1.1`..`EG-3.4.6`) featuring verified standard 8x8 FENs, square highlights, directional arrows, and interactive 1-move `microCheck` prompts (`#56`, `REQ-ENDG-001`, `REQ-NFR-002`, `REQ-NFR-004`).
- Authored `scripts/phase3_exercises_data.py` and generated `backend/src/jodachess/catalog/v1/exercises_p3.json` with 218 distinct-FEN Phase 3 exercises covering all 24 endgame modules (Rule of the Square, Outside Passers, Stalemates, Basic Mates, Rook vs. Pawn, Direct & Distant Opposition, Key Squares, K+P Win/Draw, Rook Pawns, Tarrasch's Rule, Cutoffs, Lucena, Philidor, Wrong-Colored Bishop Draws, Simplification, King Centralization, Wing Pawn Majorities, Bishop vs. Knight, 7th-Rank Rook Activity, `EG-3.3.6` 6-round alternating Lucena/Philidor streak trial vs. `Lv 7`, and `EG-3.4.6` 8-diagnostic + 4-sparring Boss Gauntlet) (`#56`, `REQ-ENDG-001`, `REQ-NFR-004`).
- Extended `backend/src/jodachess/domain/curriculum_catalog.py`, `backend/src/jodachess/adapters/static_catalog.py`, `backend/src/jodachess/domain/catalog_validator.py`, and `scripts/seed_curriculum.py` with `loaded_bundles` tracking, hybrid mode cross-file integrity validation, deterministic ETag coverage over Phase 3 bundles, pure-Python FIDE + Node `chess.js` cross-verification of all Phase 3 FENs/micro-checks/UCI lines, and expanded `pytest` suites (`test_curriculum_catalog.py`, `test_curriculum_api.py`), completing Feature `#55` (`8/8 SP`) (`#56`).

## [0.3.3] - 2026-12-07

### Added
- Added view-scoped `?tab=review|radar` deep-link routing on `/scorecard/:gameId` in `frontend/src/shared/routes.ts` and registered `scorecard-view__self-review` (plus accessible form field anchors) in `frontend/src/shared/anchors.ts` (`#53`, `REQ-UX-009`).
- Implemented pure self-review domain helpers (`frontend/src/domain/selfReview.ts`) enforcing `STRK-08` (`completedBeforeEngine` AND `>= 200` words OR `>= 3` candidate variation lines) with deduplicated turning-point tags and Silman Move-12 imbalance keys (`#53`, `REQ-REVIEW-001`).
- Built bilingual (`EN`/`UK`) `SelfReviewPanel.tsx` and tabbed `ScorecardViewShell.tsx` locked prior to Engine Debrief reveal (`completedBeforeEngine=true`), featuring live word & variation line counters, preset + custom turning-point tag chips, optional Move-12 imbalance pills, early-reveal anti-gaming downgrade (`completedBeforeEngine=false`), in-place `POST /api/games` attachment without duplicating the game record, `ACH-PR-02` badge unlock toast, automatic Engine Debrief unlock after save, and direct `?tab=review` entry from finished Rapid Training games (`#53`, `REQ-REVIEW-001`, `REQ-UX-009`).
- Added backend zero-duplication post-game attachment regression test (`backend/tests/test_api_endpoints.py`), Vitest suites (`selfReview.test.ts`, expanded `ScorecardViewShell.test.tsx`, `routes.test.ts`, `anchors.test.ts`), and full-stack + 9-viewport Playwright E2E audit (`frontend/e2e/scorecard-pulse.spec.ts`), completing Feature `#51` (`13/13 SP`) and Epic `#47` (`21/21 SP`) (`#53`).

## [0.3.2] - 2026-12-06

### Added
- Extended `frontend/src/shared/routes.ts` with view-scoped `mode='rapid_training'`, `tc` (`'15+10' | '10+5'`), and `level` (`1..8`) query parameters (normalizing both `+` and `%2B`), and registered `play-arena__clock` in `frontend/src/shared/anchors.ts` (`#52`, `REQ-UX-009`).
- Implemented pure Fischer increment clock engine (`frontend/src/domain/rapidClock.ts`) supporting `15+10` and `10+5` specs, active-turn decrement, `+increment` on move commit, White/Black flag detection, pause/resume, clock-trouble detection (`<= 2:00`), and pre-increment `minClockRemainingSec` low-water tracking (`#52`, `REQ-RAPID-001`).
- Wired live Rapid Training Mode across `GameStore`, `PlayArenaShell.tsx`, `ArenaHudBar.tsx`, `CoachCorner.tsx`, `ScorecardViewShell.tsx`, and `HttpApiAdapter` (`POST /api/games/session` server-issued `gameId` allocation + full `POST /api/games` telemetry persistence: `mode='rapid_training'`, `timeControl`, `level 1..8`, `result`, `movesCount`, `resignedAtMove`, `minClockRemainingSec`, `durationSec`) with Pause/Resume, Resign (including early-resign `< move 15` `STRK-07` warning), and bilingual EN/UK `role="status"` toasts (`#52`, `REQ-RAPID-001`, `REQ-GAME-001`).
- Added Vitest unit & component suites (`rapidClock.test.ts`, `RapidTraining.test.tsx`, extended `routes.test.ts`) and 9-viewport Playwright E2E + layout audit (`frontend/e2e/rapid-training.spec.ts`) verifying live Stockfish Lv5 play, clock/telemetry persistence, and zero horizontal/vertical overflow at `568×320` (`#52`, `REQ-UX-009`).

## [0.3.1] - 2026-12-06

### Added
- Synced all 126 Phase 3–6 module specifications (`scripts/phase3_6_specs.py`, `scripts/seed_curriculum.py`, `backend/src/jodachess/catalog/v1/modules.json`, `phases.json`) 1:1 with the reference spreadsheet: exact EN/UK titles and objectives, hybrid `secondaryModes`, deterministic canonical 5D `skillWeights` (`sum=1.0`), release tags (`48` `v0.2.0` + `48` `v0.3.0` + `78` `v0.4.0`), and exact exit gates (`EG-3.3.6` 6-round Lucena & Philidor streak, `EG-3.4.6` 12-item hybrid boss, `IM-4.4.5` Move-12 Rapid Check-In, `IM-4.4.6` 15-item boss, `WP-5.3.6`/`WP-5.4.6` Woodpecker sprint & transfer boss, and all 54 `YU-6.1.1`..`6.3.18` Yusupov modules with 24-puzzle synthesis gates on every 6th module and `YU-6.3.18` `18/24` + 30d cooldown) (`#50`, `REQ-CURR-004`).
- Reconciled `badges.json`, `backend/src/jodachess/domain/achievement_engine.py`, and `frontend/src/domain/gamification.ts` under ratified Option A: preserved all 26 live `v0.2.0` badge IDs (`REQ-NFR-005`) while aligning `ACH-PH-03..08` (`ACH-PH-03 -> eg_3_2_6`, `ACH-PH-04 -> im_4_4_6 + 10 Move-12 audits`, `ACH-PH-05 -> eg_3_3_6 6-round streak`, `ACH-PH-06 -> wp_5_1_6`, `ACH-PH-07 -> wp_5_3_6 + wp_5_4_6`, `ACH-PH-08 -> 54 Yusupov modules + yu_6_3_18 >= 18/24 + 10 annotated Rapid games`) (`#50`, `REQ-GAM-003`).
- Replaced hardcoded `playable_in_release == "v0.2.0"` / `=== "v0.3.0"` checks with configurable active-release gating (`ACTIVE_PLAYABLE_RELEASES`, defaulting to `v0.2.0,v0.3.0`) across `domain/progression_gate.py`, `config.py`, `presentation/app.py`, `CurriculumPhasesResponse.activeReleases`, `frontend/src/shared/releases.ts`, `RoadmapView.tsx`, `LessonCardRunner.tsx`, and `BadgeCabinetView.tsx`, keeping `v0.4.0` phases and badges cleanly tagged `Coming in v0.4.0` (`#50`, `REQ-CURR-004`).

### Changed
- Updated `backend/src/jodachess/domain/catalog_validator.py`, `backend/tests/test_curriculum_catalog.py`, `backend/tests/test_achievement_engine.py`, `backend/tests/test_curriculum_api.py`, `frontend/src/components/RoadmapView.test.tsx`, and `frontend/e2e/roadmap-lessons.spec.ts` to verify all 126 synced modules, Option A badge alignment, and configurable multi-release gating, completing Feature `#48` (`8/8 SP`) (`#50`).

## [0.3.0] - 2026-12-06

### Added
- Authored `v0.3.0`–`v0.4.0` Database Design ([docs/MVP 2/DB_DESIGN.md](docs/MVP%202/DB_DESIGN.md)) covering the full 16-bundle static JSON catalog topology (`0` Firestore catalog reads), `v0.4.0` Firestore collection additions (`woodpecker_cycles`, `user_exam_sessions`), Composite Index #7 (`woodpecker_cycles: uid ASC, cycleNumber DESC`), and Always-Free batching budgets (`#49`, `REQ-CURR-004`, `REQ-NFR-001`).
- Extended `backend/src/jodachess/domain/catalog_schemas.py` with `ReleaseTag` (`v0.2.0 | v0.3.0 | v0.4.0`), `SandboxWinCondition` `"hold_draw"` (+ `drawEvalBandCp`, `drawSurviveMoves`, `randomizeOrientation` on `SandboxConfig`), `ModuleSpec.secondaryModes` for hybrid multi-mode modules, Yusupov `GateRule` exam thresholds (`minExamPoints`, `partialMinExamPoints`, `resetBlockModuleIds`), and typed Phase 3–6 exercise contracts (`Phase3ExerciseSpec`/`ExercisesPhase3CatalogFile`, `ImbalanceExerciseSpec`/`ImbalanceTaggerConfig`/`ImbalancePlanOption`/`ExercisesPhase4CatalogFile`, `WoodpeckerExerciseSpec`/`ExercisesPhase5CatalogFile`, and `ExamExerciseSpec`/`ExamPartialCreditLine`/`ExercisesPhase6CatalogFile`) (`#49`, `REQ-CURR-004`, `REQ-NFR-003`).
- Extended `backend/src/jodachess/domain/curriculum_catalog.py` with the 6-phase `ExerciseItem` union, `get_module_exercise_modes` / `is_hybrid_module` hybrid helpers, `resetBlockModuleIds` cross-file validation, and automatic optional Phase 3–6 bundle discovery in `load_curriculum_catalog_from_dir` (`#49`, `REQ-CURR-004`, `REQ-NFR-003`).
- Re-exported all 11 draft-2020-12 JSON Schemas under `backend/src/jodachess/catalog/schemas/` (`phases`, `modules`, `lessons_p1_p2`, `lessons`, `exercises_p1`..`exercises_p6`, `badges`) via `scripts/export_catalog_schemas.py` and expanded contract verification in `backend/tests/test_v020_contracts.py` (`#49`).

## [0.2.10] - 2026-12-06

### Added
- Registered `/profile/badges` (with view-scoped `?family=` and `?rank=` filters plus URL-addressable `?settings=open` overlay deep-linking) in `frontend/src/shared/routes.ts` and registered 14 canonical BEM landmarks (`streak-hud-pill`, `streak-hud-popover`, `streak-hud-popover__cadence`, `fatigue-banner`, `settings-modal*`, `badge-cabinet*`) in `frontend/src/shared/anchors.ts` (`#46`, `REQ-UX-008`).
- Extended `ApiPort` and `HttpApiAdapter` with `patchMe` (`PATCH /api/me`) and `getGamificationSummary` (`GET /api/gamification/summary`) plus pure domain helpers & 32-badge offline preview fallback in `frontend/src/domain/gamification.ts` (`#46`, `REQ-GAM-001`, `REQ-GAM-002`).
- Built ultra-compact `StreakHudPill.tsx` (landscape header streak/shield pill + dismissible popover showing today's qualification status, 14-day shield bank, Rebound Week recovery progress, and 50/30/20 weekly loop cadence bar), `FatigueBanner.tsx` (60-min soft warning & 90-min daily credit cap guardrails), and accessible `SettingsModal.tsx` (IANA `timezone` with browser detection, 1–2 weekly `restDays` validation, `dailyGoalMin` presets, `fatigueCapMin`, closing on click-outside & `Escape`) (`#46`, `REQ-GAM-001`, `REQ-UX-008`, `REQ-NFR-002`).
- Built bilingual (`EN`/`UK`) `BadgeCabinetView.tsx` at `/profile/badges` displaying all 32 catalog badges with family & tier rank (`Bronze`/`Silver`/`Gold`/`Master`) filtering, accessible progress bars, `Coming in v0.3.0` tags, browser Back/Forward history parity, and `role="status"` unlock celebration toasts wired into settings save, game completion, Phase 1 sandbox drills, Phase 2 puzzles, and Mistake Vault re-drills (`#46`, `REQ-GAM-002`, `REQ-NFR-002`).
- Added Vitest suites (`gamification.test.ts`, `GamificationUi.test.tsx`, extended `routes.test.ts`) and 9-viewport Playwright bounding-box E2E suite (`frontend/e2e/gamification-badges.spec.ts`), completing Feature `#45` (`5/5 SP`), Epic `#41` Phase C (`18/18 SP`), and the full `v0.2.0` MVP 1 Milestone (`65/65 SP`, `130/130 SP` cumulative) (`#46`).

## [0.2.9] - 2026-12-06

### Added
- Implemented deterministic 32-badge achievement catalog evaluator (`backend/src/jodachess/domain/achievement_engine.py`) with exact 1:1 coverage across all 32 static `badges.json` definitions (`ACH-PH-01..08`, `ACH-CG-01..08`, `ACH-PR-01..08`, `ACH-ST-01..08`), monotonic progress reconciliation, zero-write stability for untouched and already-unlocked badges, and full anti-gaming enforcement (`STRK-06` fatigue credit freeze with Woodpecker sprint exemption, `ACH-PH-02` zero-hint `ST-2.4.6` check, `ACH-CG-01..06/08` duplicate-submission and `voidDisconnect` guards + `STRK-07` 30+ move Rapid win rule, `ACH-PR-02` `STRK-08` unassisted self-review gate, `ACH-PR-03` genuine Mistake Vault graduations, `ACH-PR-06` `>= 2★` filter, and `ACH-PR-08` `>= 70%` accuracy floor) (`#44`, `REQ-GAM-002`, `REQ-NFR-001`).
- Added `NewlyUnlockedBadge` and `LocalizedBadgeText` contracts to `CurriculumSessionResponse` (`POST /api/curriculum/sessions`) and `GameCreateResponse` (`POST /api/games`) so the UI can emit bilingual EN/UK `role="status"` celebration toasts with zero extra API calls, and wired `ACH-ST-08` evaluation into `PATCH /api/me` settings updates (`#44`, `REQ-GAM-002`).
- Extended `StoragePort`, `InMemoryStorageAdapter`, and `FirestoreStorageAdapter` with O(1) `get_achievement` and atomic batch `upsert_achievements` persisting only touched/unlocked `{uid}__{badgeId}` documents (`#44`, `REQ-NFR-001`, `REQ-NFR-003`).
- Added comprehensive 32-badge unit, anti-gaming, HTTP integration, and `InMemoryStorageAdapter` vs `FirestoreStorageAdapter` batch-parity test suite in `backend/tests/test_achievement_engine.py`, completing Feature `#42` (`13/13 SP`) (`#44`).

## [0.2.8] - 2026-12-06

### Added
- Implemented deterministic timezone-aware streak engine (`backend/src/jodachess/domain/streak_engine.py`) and canonical `user_streak_states` / `user_achievements` domain schemas (`domain/models.py`): `03:59` local logical-date cutoff via `zoneinfo.ZoneInfo` with DST spring-forward/fall-back safety, `STRK-01` (`OR` rule: `>= 1` Lesson/Module or `>= 10` calibrated puzzles @ `>= 70%`), `STRK-02` (rolling 14-day shield bank: 1 per 7 qualified days, max 2, auto-consume on unscheduled miss), `STRK-03` (1–2 weekly rest days freeze without draining shields), `STRK-04` (soft reset to `{0, 7, 14, 30, 60}` milestone floor + 5/7-day Rebound Week restoring `pausedPeakStreak`), `STRK-05` (rolling 7-day active-minute 50/30/20 cadence ratio + Phase 1 novice grace + rolling 30-day `dailyBuckets` pruning), `STRK-06` (60-min soft warning, 90-min credit cap with Woodpecker Cycle 6/7 `woodpecker_sprint` exemption), `STRK-07` (`15+10`/`10+5` Rapid validity, `>= 30` moves, no resign `< 15`, 1 void disconnect/week), and `STRK-08` (`completedBeforeEngine` + `>= 200` words or `>= 3` variations) (`#43`, `REQ-GAM-001`).
- Extended `StoragePort`, `InMemoryStorageAdapter`, and `FirestoreStorageAdapter` with `get_streak_state`, `upsert_streak_state` (full-document replace so pruned 30-day buckets drop cleanly), `list_achievements`, and `upsert_achievement` (`#43`, `REQ-NFR-001`, `REQ-NFR-003`).
- Exposed zero-write `GET /api/gamification/summary` (returning projected `UserStreakState` + all 32 static catalog badges hydrated with stored `user_achievements`, `X-Catalog-ETag`, `0` catalog reads) and wired `STRK-01..08` evaluation hooks with `streakDelta` responses into `POST /api/curriculum/sessions` (preserving zero-write idempotent replays) and `POST /api/games` (`#43`, `REQ-GAM-001`, `REQ-NFR-001`).
- Added comprehensive DST, boundary, `STRK-01..08`, zero-write, and 100% `InMemoryStorageAdapter` vs `FirestoreStorageAdapter` parity pytest suite in `backend/tests/test_streak_engine.py` (`#43`).

## [0.2.7] - 2026-12-06

### Added
- Built pure TypeScript Phase 2 Steps Method Puzzle Runner domain engine (`frontend/src/domain/puzzleRunner.ts`) validating multi-ply UCI solution trees with forced opponent auto-replies, `altWinningMoves` on ply 0, pawn promotion resolution, per-item solve time, first-try accuracy, slow-solve (`>=85%` of limit / `45s`) & manual Mistake Vault flagging, deterministic 100-pt / `0–3★` scoring, and gate pass/reset evaluation matching `progression_gate.py` (`#40`, `REQ-CURR-002`, `REQ-CURR-003`).
- Built bilingual (`EN`/`UK`) `PuzzleArena.tsx` plugged into `LessonCardRunner.tsx`'s `Practice` tab for all 24 Phase 2 modules: renders `PUZZLE_GUIDED` (bilingual theme tags visible, max 1 hint/puzzle with green SVG hint arrow, retry + reveal/skip) and `PUZZLE_DIAGNOSTIC` (`ST-2.1.6`–`ST-2.4.6`: theme tags hidden, hints disabled, danger halos suppressed, strict 1-try accuracy, dual 15:00 module + 00:45 item countdown timers, `GATE PASSED` / `GATE RESET` status, remedial module links, and idempotent `POST /api/curriculum/sessions` submission) (`#40`, `REQ-CURR-002`, `REQ-CURR-003`, `REQ-UX-008`, `REQ-NFR-002`).
- Built bilingual (`EN`/`UK`) `MistakeVaultView.tsx` mapped to canonical deep-link route `/mistake-vault` (with view-scoped `?moduleId=` filter in `routes.ts`), wired `ApiPort.getMistakeVault` (`GET /api/curriculum/mistake-vault`) with interactive re-drill board, `0/2 -> 2/2` spaced-repetition graduation, Escape dismissal, and entry points from `RoadmapView` and `PuzzleArena` (`#40`, `REQ-CURR-003`, `REQ-UX-008`).
- Registered BEM landmarks (`learn-arena__puzzle`, `learn-arena__puzzle-status`, `mistake-vault`, `mistake-vault__list`, `mistake-vault__board`, `mistake-vault__arrows`) in `frontend/src/shared/anchors.ts`, added Vitest suites (`puzzleRunner.test.ts`, `PuzzleArena.test.tsx`, `MistakeVaultView.test.tsx`), and added 9-viewport Playwright E2E suite (`frontend/e2e/puzzle-runner.spec.ts`), completing Feature `#37` (`21/21 SP`) and Epic `#33` Phase B (`34/34 SP`) (`#40`).

## [0.2.6] - 2026-12-06

### Added
- Built pure TypeScript Phase 1 Mini-Games Dual-Rule Sandbox Engine (`frontend/src/domain/miniGameEngine.ts`) supporting all 24 Phase 1 catalog drills across all 8 engine types: `standard_8x8`, kingless 8v8 pawn clashes (`MG-1.1.2`), Rook Gem Maze with mine path-blocking and optimal BFS hint search (`MG-1.1.3`), scripted advancing pawns (`MG-1.1.4`), Queen/2-Rook vs 8 pawns (`MG-1.3.2`, `1.3.3`), `6×6` Los Alamos micro-chess (`MG-1.4.1`, `1.4.2`, `1.4.5`), and `4×8` half-boards (`MG-1.4.3`, `1.4.4`), plus 30-move `MG-1.4.6` Zero-Hang Gauntlet evaluation and move par/max-limit enforcement (`#39`, `REQ-CURR-002`).
- Extended `chess.js` + Stockfish MultiPV calibrator (`frontend/src/domain/calibrator.ts`) from `Lv 1–3` to unified `Lv 1–6` (`600–2200` Elo, plus `Lv 7–8` profiles) for standard `8×8` Phase 1 drills (`#39`, `REQ-CURR-002`).
- Extended `ChessBoard.tsx`, `BoardArrowsOverlay.tsx`, and `boardGeometry.ts` with custom board dimensions (`6×6`, `4×8`, `8×8`) and accessible gem (`data-gem`) & mine (`data-mine`) hazard tiles while preserving 100% Play Arena visual aids parity (`#39`, `REQ-UX-008`).
- Built bilingual (`EN`/`UK`) `MiniGameArena.tsx` plugged directly into `LessonCardRunner.tsx`'s `Practice` tab for all `SANDBOX_DRILL` modules, featuring live elapsed/countdown timer (`#learn-arena__timer`), move par/limit & zero-hang badges, consecutive-win streak gate progression (`Streak X/3`), 1-tap `Rewind`, `Hint` SVG arrows, Web Audio sound effects, and idempotent `POST /api/curriculum/sessions` submission (`ApiPort` / `HttpApiAdapter` with graceful `403` locked preview handling) + `role="status"` toasts (`#39`, `REQ-CURR-003`, `REQ-NFR-002`).
- Added BEM landmarks (`learn-arena__sandbox`, `learn-arena__sandbox-status`, `learn-arena__timer`, `learn-arena__result`) in `frontend/src/shared/anchors.ts`, Vitest unit suites (`miniGameEngine.test.ts` validating all 24 real Phase 1 catalog drills, `MiniGameArena.test.tsx`, extended `calibrator.test.ts`), and 9-viewport Playwright E2E suite (`frontend/e2e/minigame-sandbox.spec.ts`) (`#39`).

## [0.2.5] - 2026-12-06

### Added
- Registered view-scoped deep-link routes `/roadmap?phase=phase_1..phase_6` and `/learn/:moduleId?tab=lesson|practice` in `frontend/src/shared/routes.ts` plus canonical `v0.2.0` BEM landmarks (`roadmap-drawer*`, `learn-arena*`) in `frontend/src/shared/anchors.ts` with cold-load, browser Back/Forward history parity, and safe `missingModule` recovery (`#38`, `REQ-UX-008`).
- Extended `ApiPort` and `HttpApiAdapter` with `getCurriculumPhases` and `getCurriculumModule` wired to `GET /api/curriculum/phases` and `GET /api/curriculum/modules/{moduleId}` (`0` Firestore catalog reads) (`#38`).
- Built pure lesson domain helpers (`frontend/src/domain/lessonBoard.ts`, `frontend/src/domain/lessonMarkdown.ts`) supporting interactive move validation across both standard FIDE FENs and kingless Phase 1 variant FENs plus safe Markdown-to-JSX rendering (`#38`, `REQ-CURR-002`).
- Built bilingual (`EN`/`UK`) mobile-landscape `RoadmapView.tsx` displaying all 6 phases, 4 tiers per phase (Phases 1–2 unlocked/playable; Phases 3–6 marked `Coming in v0.3.0`), `0–3★` ratings, gate rules, module inspector card, and `Escape` dismissal, accessible from both Play Arena HUD and Account Menu (`#38`, `REQ-UX-008`, `REQ-NFR-002`).
- Built interactive `LessonCardRunner.tsx` rendering `LessonBlock` Markdown cards, board square highlights, SVG tactical arrows (`BoardArrowsOverlay`), 1-move `microCheck` validation with hints/retries/toasts, and `Lesson` / `Practice` deep-link tabs (`#38`, `REQ-CURR-002`, `REQ-NFR-002`).
- Added Vitest unit tests (`lessonBoard.test.ts`, `RoadmapView.test.tsx`, `LessonCardRunner.test.tsx`, updated `routes.test.ts` & `anchors.test.ts`) and full-stack 9-viewport Playwright E2E suite (`frontend/e2e/roadmap-lessons.spec.ts`) (`#38`).

## [0.2.4] - 2026-12-05

### Added
- Built automated curriculum seed & validation pipeline (`scripts/seed_curriculum.py` + `backend/src/jodachess/domain/catalog_validator.py`) with pure-Python FIDE FEN/UCI legality verification, optional CC0 Lichess Open Puzzle DB CSV ingestion (`--lichess-csv`), Node `chess.js` cross-checking (`--check-chessjs`), bilingual EN/UK Cyrillic parity checks, and anti-placeholder/copyright leak scanning (`#36`).
- Generated and committed all 6 versioned static JSON catalog bundles under `backend/src/jodachess/catalog/v1/` (`0` Firestore catalog reads): `phases.json` (6 phases), `modules.json` (174 modules with canonical 5D `skillWeights` sum=1.0: 48 playable `v0.2.0` + 126 `v0.3.0`), `lessons_p1_p2.json` (48 bilingual concept cards with legal 1-move micro-checks), `exercises_p1.json` (24 Dual-Rule Mini-Games: 14 `standard_8x8` + 10 variant drills), `exercises_p2.json` (104 verified Phase 2 Steps Method guided & unlabeled diagnostic puzzles across ratings `750–1250` with `remedialModuleId` routing), and `badges.json` (32 accredited EN/UK badges across 4 families) (`#36`).
- Added comprehensive catalog integrity, FIDE legality, CC0 CSV ingestion, and `chess.js` cross-verification tests in `backend/tests/test_curriculum_catalog.py`, completing Feature `#34` (`13 / 13 SP`) (`#36`).

## [0.2.3] - 2026-12-05

### Added
- Implemented curriculum domain models (`CurriculumPhase`, `Module`, `LessonBlock`, `ExerciseItem`, `UserModuleProgress`, `UserExerciseState`, `CurriculumExerciseAttempt`, `CurriculumSessionCreateRequest`, `CurriculumSessionResponse`, `CurriculumPhasesResponse`, `CurriculumModuleDetailResponse`, `MistakeVaultResponse`) with mandatory bilingual `{ en, uk }` text and canonical 5D `skillWeights` summing to `1.0` (`domain/models.py`, `domain/curriculum_catalog.py`) (`#35`).
- Added hexagonal `CatalogPort` (`ports/catalog.py`) and `StaticJsonCatalogAdapter` (`adapters/static_catalog.py`) loading all 6 static JSON catalog bundles once at startup with cross-file referential integrity validation, deterministic `X-Catalog-ETag`, optional `CATALOG_DIR` override (`config.py`), and bilingual bootstrap fallback prior to `#36` seeding (`0` Firestore catalog reads, `REQ-CURR-001`, `REQ-NFR-001`) (`#35`).
- Implemented pure deterministic scoring, progression gate, and Mistake Vault engine (`domain/progression_gate.py`) supporting the 100-pt / `0–3★` rubric, all 6 `GateRule` types (`none`, `min_score`, `consecutive_clears`, `diagnostic_accuracy` with zero-hint lockout & remedial links, `exam_points` cooldown, `woodpecker_sprint`), zero-write read-path unlock hydration, spaced-repetition Mistake Vault write-gating (persisting `user_exercise_states` ONLY for missed/slow/flagged/in-vault items), and `lastSessionId` idempotency (`0` duplicate writes on replay) (`#35`).
- Extended `StoragePort` (`get_module_progress`, `list_module_progress`, `upsert_module_progress`, `get_exercise_state`, `list_mistake_vault`, `upsert_exercise_state`) with 100% parity across `InMemoryStorageAdapter` and `FirestoreStorageAdapter` backed by Composite Indexes #2 and #3 (`#35`).
- Registered `GET /api/curriculum/phases`, `GET /api/curriculum/modules/{moduleId}`, `GET /api/curriculum/mistake-vault`, and idempotent `POST /api/curriculum/sessions` in `presentation/app.py`, verified with end-to-end adapter parity and Firestore cost-ceiling tests in `backend/tests/test_curriculum_api.py` (`#35`).

## [0.2.2] - 2026-12-05

### Added
- Paginated `GET /api/admin/feedback` with `limit` (default `25`, max `100`), opaque base64url `cursor` / `nextCursor`, and `fromDate` (`YYYY-MM-DD` or UTC ISO-8601) query bounds across `domain/feedback_analytics.py`, `ports/storage.py`, `adapters/memory_storage.py`, `adapters/firestore_storage.py`, and `presentation/app.py` with `InvalidQueryError` (`HTTP 422`) validation and preserved `403` admin RBAC (`#32`).
- Added atomic `system_counters/admin_feedback` aggregate counter document (`totalEvents`, `reactionCounts`, `pulseDistribution`, `totalGames`, `updatedAt`) updated via `firestore.Increment(1)` on `save_game` (new games only), `log_feedback_event`, and `log_pulse`, with safe one-time lazy backfill for legacy `v0.1.15` databases and full `InMemoryStorageAdapter` parity (`#32`).
- Upgraded Admin Feedback UI (`AdminFeedbackShell.tsx`, `routes.ts`, `anchors.ts`, `httpApiAdapter.ts`, `i18n.ts`) with view-scoped deep-linkable `fromDate` & `limit` controls and bilingual (`EN`/`UK`) cursor-backed `Prev` / `Next` pagination bar, verified across Vitest, ESLint strict, and 5-viewport Playwright E2E (`#32`).

### Changed
- Eliminated full-collection `.stream()` scans from `FirestoreStorageAdapter.list_admin_feedback`, replacing them with bounded composite-indexed queries (`createdAt DESC, __name__ ASC` / `reaction ASC, createdAt DESC, __name__ ASC`) plus targeted `games` and `users` point lookups (`REQ-ADMIN-001`, `REQ-NFR-001`), completing Feature `#31` and Epic `#27` (Phase A) (`#32`).

## [0.2.1] - 2026-12-05

### Added
- Implemented `PATCH /api/me` (`UserProfilePatchRequest`, `UserSettings`, `UserSettingsPatch` in `backend/src/jodachess/domain/models.py` and `presentation/app.py`) validating `preferredLang`, `preferredPersona`, `activePhaseId`, `activeModuleId`, and partial nested `settings` (`timezone` IANA validation, 1–2 unique `restDays`, `dailyGoalMin`, `fatigueCapMin`) while rejecting client-supplied `role`/`isAdmin` and unknown fields (`#30`).
- Implemented server-issued game session allocation (`POST /api/games/session` -> `GameSessionResponse`) and extended `GameCreateRequest`, `GameRecord`, `CoachCommentRequest`, and `AdminGameTranscript` with `sandbox`/`rapid_training` modes, unified calibrator `level` `1..8`, `moduleId`, `timeControl`, `result`, `movesCount`, `resignedAtMove`, `minClockRemainingSec`, `voidDisconnect`, cross-user `gameId` ownership protection, and `SelfReviewPayload` (`#30`).
- Extended `StoragePort` (`get_user`, `update_user_profile`, `issue_game_session`) with 100% parity across `InMemoryStorageAdapter` and `FirestoreStorageAdapter`, plus `v0.1.15` Firestore document backward-compatible deserialization defaults and Firebase Custom Claims (`admin`/`role`) RBAC support (`#30`).

### Changed
- Removed unconditional `upsert_user` writes from read-only endpoints (`GET /api/me` on existing profiles, `GET /api/games`, `GET /api/games/{gameId}`, `GET /api/admin/feedback`, `POST /api/coach/comment`, `POST /api/games/session`), creating/updating `users/{uid}` only on first sign-in or explicit write mutations (`REQ-USER-002`, `REQ-NFR-001`) (`#30`).

## [0.2.0] - 2026-12-05

### Added
- Authored `v0.2.0` MVP 1 Database Design ([docs/MVP 1/DB_DESIGN.md](docs/MVP%201/DB_DESIGN.md)) and updated [ARCHITECTURE.md](ARCHITECTURE.md) to reflect the ratified 8 user-state Firestore collections (`users`, `games`, `feedback_events`, `pulses`, `user_module_progress`, `user_exercise_states`, `user_streak_states`, `user_achievements`) + `system_counters/admin_feedback` + Static JSON Catalog v1 (`0` Firestore catalog reads) (`#29`).
- Created [firestore.indexes.json](firestore.indexes.json) defining all 6 required Firestore composite indexes across `games`, `user_module_progress`, `user_exercise_states`, `feedback_events`, and `pulses` (`#29`).
- Implemented Pydantic v2 contract schemas (`backend/src/jodachess/domain/catalog_schemas.py`) and exported 6 draft-2020-12 JSON Schema files (`backend/src/jodachess/catalog/schemas/*.schema.json` via `scripts/export_catalog_schemas.py`) covering `phases.json`, `modules.json`, `lessons_p1_p2.json`, `exercises_p1.json`, `exercises_p2.json`, and `badges.json`, with full contract verification in `backend/tests/test_v020_contracts.py` (`#29`).

## [0.1.15] - 2026-12-01

### Changed
- Updated default `GEMINI_MODEL` from retired `gemini-2.5-flash` (which returned `HTTP 404` for new AI Studio projects) to pinned `gemini-3.5-flash-lite` (`~0.7s–1.0s` grounded EN/UK responses) in `backend/src/jodachess/config.py`, `backend/src/jodachess/adapters/gemini_coach.py`, `.env.example`, `scripts/deploy_cloud_run.sh`, `docs/DEPLOY.md`, and live Cloud Run service `jodachess-poc` (`europe-west1`).

## [0.1.14] - 2026-12-01

### Fixed
- Resolved production Google Sign-In button hanging permanently disabled on `Restoring your Google session…` (`#26`): added `resolve.dedupe` for `@firebase/app`, `@firebase/auth`, `@firebase/component`, and `@firebase/util` in `frontend/vite.config.ts` so `firebase/app` and `firebase/auth` share a single component registry in Vite production bundles instead of throwing `Component auth has not been registered yet`.
- Hardened `FirebaseAuthClient` and `RuntimeAuthAdapter` (`frontend/src/adapters/firebaseAuthAdapter.ts`, `frontend/src/ports/authPort.ts`) with error recovery (`initError` state + retryable `initPromise`) and a 10s initial-session timeout guard so `SignInView` never stalls indefinitely in `loading` state (`#26`).
- Deferred initial `/api/me` fetch in `frontend/src/App.tsx` until `auth.initialize()` settles, eliminating spurious cold-load `401` console errors in Firebase Auth mode, surfaced `authState.initError` in `SignInView`'s `role="alert"` banner, and added Vitest regression coverage (`#26`).

## [0.1.13] - 2026-12-01

### Added
- Created multi-stage Cloud Run monolith `Dockerfile` (Node 22 frontend builder + Python 3.12 slim non-root runtime serving `/app/static` with `HEALTHCHECK` on `/api/health`) and secret-safe `.dockerignore` (`#25`).
- Extended `Settings.from_env()` (`backend/src/jodachess/config.py`) to honor Cloud Run's `$PORT` fallback when `APP_PORT` is unset, and enhanced FastAPI SPA static serving (`backend/src/jodachess/presentation/app.py`) with explicit `application/wasm` & `application/manifest+json` MIME types plus `immutable`/`no-cache` `Cache-Control` headers (`#25`).
- Authored repeatable Cloud Run deployment script (`scripts/deploy_cloud_run.sh`) targeting `europe-west1` (`--min-instances=0`, `--max-instances=3`, `--memory=512Mi`, `--cpu=1`, Secret Manager `GEMINI_API_KEY` mount, `--dry-run`, and post-deploy smoke checks) and operator runbook (`docs/DEPLOY.md`) including `$1`/`$5` GCP Billing Budget alerts (`#25`).
- Added container/deploy pytest coverage (`backend/tests/test_container_and_deploy.py`) and production monolith static/MIME/9-viewport Playwright E2E audit (`frontend/e2e/production-monolith.spec.ts`), completing all 14 stories (`65 / 65 SP`) of Milestone `v0.1.0` (`#25`).

## [0.1.12] - 2026-12-01

### Added
- Implemented server-side Firebase ID JWT authentication adapter (`backend/src/jodachess/adapters/firebase_auth.py`) with `FirebaseAdminTokenVerifier`, verified-email & `ALLOWED_EMAILS`/`ADMIN_EMAILS` RBAC enforcement, token redaction, and strict rejection of local dev headers when `AUTH_PROVIDER=firebase` (`#24`).
- Implemented Cloud Firestore Native Mode persistence adapter (`backend/src/jodachess/adapters/firestore_storage.py`) persisting `users`, `games`, `feedback_events`, and `pulses`, plus shared `build_admin_feedback_response` domain analytics (`backend/src/jodachess/domain/feedback_analytics.py`) and DI wiring (`dependencies.py`, `config.py`, `diagnostics.py`, `pyproject.toml`, `.env.example`) (`#24`).
- Added public `GET /api/auth/config` endpoint exposing runtime `authProvider` (`dev` | `firebase`) and non-secret Firebase Web SDK config (`FirebaseWebConfig`, `AuthConfigResponse`) (`#24`).
- Built frontend `AuthPort` (`frontend/src/ports/authPort.ts`), `RuntimeAuthAdapter`, `FirebaseAuthClient` (Google popup with redirect fallback + `onIdTokenChanged` live token refresh), and `DevAuthClient` (`frontend/src/adapters/firebaseAuthAdapter.ts`), wired bearer tokens into `HttpApiAdapter`, and upgraded `SignInView.tsx` + `App.tsx` for upfront Firebase Sign-In Gate and seamless local dev mode (`#24`).
- Added mocked SDK unit & integration tests (`backend/tests/test_firebase_and_firestore.py`, `frontend/src/adapters/firebaseAuthAdapter.test.ts`, `frontend/src/components/SignInView.test.tsx`) and 5-viewport Playwright E2E coverage (`frontend/e2e/auth-signin-gate.spec.ts`) with zero committed credentials (`#24`).

## [0.1.11] - 2026-11-30

### Added
- Extended backend `GET /api/admin/feedback` contracts (`backend/src/jodachess/domain/models.py`, `adapters/memory_storage.py`) with full `reactionCounts` across all 5 chips, `pulseDistribution` (`tooEasy`/`justRight`/`brainFried`), `userEmail` attribution on events/pulses, `kpis.totalGames`, and enriched `games` PGN/5D transcript summaries (`#21`).
- Added pure frontend admin analytics helpers (`frontend/src/domain/adminAnalytics.ts`) for PGN move-pair parsing, reaction & pulse percentage breakdowns, per-game feedback filtering, and UTC timestamp formatting (`#21`).
- Upgraded `AdminFeedbackShell.tsx` (`#admin-feedback__kpis`, `#admin-feedback__distributions`, `#admin-feedback__list`, `#admin-feedback__transcript`) with KPI cards, 5s Pulse Distribution & Reaction Breakdown bars, filterable per-move feedback transcripts (`All`, `Confusing`, `Pulses` + per-game filter), PGN Game Transcript Review with `Copy FEN`/`Copy PGN` and `5D Scorecard →` deep-linking, full `EN`/`UK` bilingual parity, and an accessible `403 Forbidden` access guard (`AdminForbiddenError`) (`#21`).
- Synchronized initial user profile on mount in `App.tsx`, added pytest coverage (`test_api_endpoints.py`, `test_ports_and_adapters.py`), Vitest suites (`adminAnalytics.test.ts`, `AdminFeedbackShell.test.tsx`), and 5-viewport Playwright E2E tests (`admin-feedback-dashboard.spec.ts`) (`#21`).

## [0.1.10] - 2026-11-30

### Added
- Implemented deterministic Post-Game 5D Skill Scorecard formulas and match telemetry extractor (`frontend/src/domain/scorecard5d.ts`) computing *Material Discipline*, *Tactical Vision*, *Calculation Depth*, *King Safety & Defense*, and *Tempo & Initiative* (`0–100`), overall score, strongest/focus dimensions, *Best Move*, *Biggest Turning Point*, and PGN for both Street Sparring and Curated Academy Etudes (`#20`).
- Built accessible 5-axis SVG pentagon radar chart (`frontend/src/components/RadarChart5D.tsx`) and upgraded `ScorecardViewShell.tsx` with overall/strongest/focus badges, bilingual `EN`/`UK` toggle, Debrief Coach Recap (`REQ-COACH-006`), and live 5-second Post-Game Pulse submission (`POST /api/feedback/pulse`, `REQ-FDBK-002`) (`#20`).
- Wired `PlayArenaShell.tsx`, `CoachCorner.tsx`, `App.tsx`, `ApiPort`, and `HttpApiAdapter` to persist completed sessions via `POST /api/games`, deep-link to `/scorecard/:gameId`, and update `UserProfile.latestScores5d` (`REQ-SCORE-003`) (`#20`).
- Extended backend `UserProfile` (`latestScores5d`), `InMemoryStorageAdapter.save_game` profile updates, and `GET /api/games` endpoint (`backend/src/jodachess/`), plus Vitest (`scorecard5d.test.ts`, `ScorecardViewShell.test.tsx`), pytest, and 5-viewport Playwright E2E coverage (`scorecard-pulse.spec.ts`) (`#20`).

## [0.1.9] - 2026-11-30

### Added
- Built modular `CoachCorner.tsx` component (`frontend/src/components/CoachCorner.tsx`) with live `EN`/`UK` language switching, *Academy Coach* / *Park Hustler* persona switching, automatic re-narration of the latest comment on switch, `Live`/`Debrief` mode toggle (`REQ-COACH-006`), and `Hint`, `Why?`, `Rewind`, `Finish` controls (`#18`).
- Wired `PlayArenaShell.tsx`, `HttpApiAdapter`, `ApiPort`, and `tacticalFacts.ts` (`positionSummaryToBackendFacts`, full 13-field `BackendTacticalFactsPayload`) to `POST /api/coach/comment` for AI moves, blunder alerts, selective player triggers (`missed`, `brilliant`), `Hint`, and `Why?` with deterministic bilingual offline fallback (`#18`).
- Added 5 accessible micro-feedback reaction chips (`Helpful`, `Simpler`, `Show arrows`, `Harder`, `Confusing`) on coach cards, blunder alerts, etude results, and welcome cards, persisting FEN-grounded feedback to `POST /api/feedback/reaction` with inline `Simpler` expansion, board arrow drawing, and `role="status"` toasts (`#18`).
- Updated `frontend/playwright.config.ts` to run E2E suites against the FastAPI monolith serving `frontend/dist`, and added `CoachCorner.test.tsx` (Vitest) plus 5-viewport `coach-corner.spec.ts` (Playwright) (`#18`).

## [0.1.8] - 2026-11-29

### Added
- Implemented neuro-symbolic coach trigger, square-grounding, and bilingual parity policy (`backend/src/jodachess/domain/coach_policy.py`) supporting selective `routine` move skipping, threshold promotion (`blunder`, `missed`, `brilliant`), and hallucination/language-mismatch guards (`#17`).
- Built `GeminiFlashCoachAdapter` and `HttpxGeminiTransport` (`backend/src/jodachess/adapters/gemini_coach.py`) calling Gemini Flash structured JSON generation via `x-goog-api-key` header with automatic deterministic fallback on missing keys, HTTP 429 rate limits, timeouts, upstream errors, invalid JSON, ungrounded squares, or EN/UK language drift (`#17`).
- Extended `CoachCommentResponse` and `TacticalFacts` (`backend/src/jodachess/domain/models.py`), upgraded `DeterministicCoachAdapter` (`generate_fallback` + selective skip), wired `COACH_PROVIDER=gemini` in `dependencies.py` and `Settings` (`GEMINI_TIMEOUT_SECONDS`, `GEMINI_API_BASE_URL`), promoted `httpx` to core dependencies in `pyproject.toml`, and added `httpx` probe to `/api/health` (`#17`).
- Added comprehensive pytest coverage in `backend/tests/test_coach_proxy.py` plus updates to `test_ports_and_adapters.py`, `test_health_and_diagnostics.py`, and `test_cli_and_config.py` (`#17`).

## [0.1.7] - 2026-11-29

### Added
- Implemented 5 Curated Academy Taste-Test Etudes (*Free Lunch*, *Count Before You Bite*, *Save Your Queen*, *Back-Rank Rescue*, *Your First Fork*) in `frontend/src/domain/etudes.ts` using canonical `SRS.md` Appendix A FENs with deterministic win/trap/try-again evaluation and curated SVG feedback arrows (`#14`).
- Added zero-dependency Web Audio synthesizer (`frontend/src/audio/soundFx.ts`) generating distinct `move`, `capture`, `blunder`, and `win` chimes controlled live by the Visual Aids `Tactile Sound Effects` toggle (`#14`).
- Extended `GameStore` and `PlayArenaShell` with interactive etude move handling, `Retry Etude`, `Rewind`, sequential `Next Etude →` progression, `0/5`..`5/5 ✓` mastery tracker, `#coach-corner__etude-bar` and `#coach-corner__etude-result` BEM anchors, and bilingual EN/UK Academy & Hustler feedback (`#14`).
- Added Vitest unit suites (`etudes.test.ts`, `soundFx.test.ts`, plus `gameStore.test.ts` and `boardGeometry.test.ts` coverage) and 5-viewport Playwright E2E coverage (`academy-etudes-audio.spec.ts`) verifying all 5 etudes, Web Audio oscillator synthesis/muting, and zero overflow down to `568×320` (`#14`).

## [0.1.6] - 2026-11-29

### Added
- Extracted pure board geometry, vector arrow trimming, scenario-relative captured piece counting, and arrow precedence resolution into `frontend/src/domain/boardGeometry.ts` (`#13`).
- Built modular landscape board components `ChessBoard.tsx`, `BoardArrowsOverlay.tsx`, and `ArenaHudBar.tsx` with inward-pulsing hanging-piece danger halos (`player` & `opponent`), piece value badges (`1/3/3/5/9`), directional color-coded SVG tactical & A/D inspection arrows (`#play-arena__arrows`), scenario-relative captured pieces strip (`#play-arena__captured-strip`), and trade-outcome A/D inspection pill with `✕` and `Escape` dismissal (`#13`).
- Wired live Stockfish `Hint` green SVG arrow drawing, `GameStore.clearSelection()`, and new BEM anchors (`playArenaMaterialBar`, `playArenaCapturedStrip`, `playArenaArrows`) in `anchors.ts` and `ARCHITECTURE.md` (`#13`).
- Added Vitest suites (`boardGeometry.test.ts`, `ChessBoard.test.tsx`) and 5-viewport Playwright E2E coverage (`board-visual-aids.spec.ts`) verifying live Visual Aids toggles, danger halos, SVG arrows, A/D inspection, and zero overflow down to `568×320` (`#13`).

## [0.1.5] - 2026-11-29

### Added
- Implemented 3-level beginner move calibrator (`Lv1`–`Lv3` weighted MultiPV sampling and `Lv1` self-mate-in-1 filter) and deterministic blunder evaluator (`cpDelta <= -200`, valuable hanging piece `>= 3`, or allowing mate-in-1) in `frontend/src/domain/calibrator.ts` (`#11`).
- Added framework-agnostic `GameStore` and `useGameStore` React hook (`frontend/src/state/gameStore.ts`) managing Street Sparring turns, full-strength blunder evaluation (`skillLevel: 20` with bounded FEN cache), level cycling without losing board state, and 1-tap `Rewind` / `Keep Move` flows (`#11`).
- Wired interactive Street Sparring board moves, legal-target dots, last-move highlights, blunder danger rings, `#coach-corner__blunder-alert`, and EN/UK localized coach feed & toasts in `PlayArenaShell.tsx` (`#11`).
- Added Vitest suites (`calibrator.test.ts`, `gameStore.test.ts`) and Chromium Playwright E2E coverage (`sparring-calibrator.spec.ts`) verifying Street Sparring, mid-game difficulty cycling, blunder rewind, and `568×320` zero overflow (`#11`).

## [0.1.4] - 2026-11-29

### Added
- Integrated `chess.js` (`1.4.0`) and Stockfish 19 (`19.0.1` `lite-single` WASM) in a dedicated Web Worker (`frontend/src/engine/stockfishWorker.ts`) via `ChessEnginePort` (`frontend/src/ports/chessEnginePort.ts`) with zero COOP/COEP headers (`#10`).
- Added automated asset sync script (`frontend/scripts/sync-stockfish.mjs`) copying `stockfish-19-lite-single.js` and `.wasm` into gitignored `frontend/public/engine/` on `postinstall`, `predev`, `prebuild`, and `prepreview` (`#10`).
- Implemented pure UCI parser (`frontend/src/domain/uciParser.ts`) and deterministic tactical facts & Static Exchange Evaluation (SEE) analyzer (`frontend/src/domain/tacticalFacts.ts`) computing `hangingSquares`, `attackerDefenderMap`, `cpDelta`, `motif`, fork targets, SVG arrows, and FastAPI `TacticalFacts` payloads (`#10`).
- Wired live Material Balance, live Attacker vs. Defender inspection pill, and asynchronous Web Worker `Hint` analysis into `PlayArenaShell.tsx` with EN/UK localization (`#10`).
- Added Vitest suites for UCI parsing, tactical math across starting position + all 5 Academy Etudes, and worker lifecycle, plus Chromium Playwright E2E verification of the real Stockfish 19 WASM worker (`#10`).

## [0.1.3] - 2026-11-29

### Added
- Scaffolded React 19 + TypeScript + Vite + Tailwind CSS v4 landscape-only PWA under `frontend/` with `manifest.webmanifest` (`orientation: "landscape"`) and SVG app icon (`#7`).
- Centralized BEM landmark IDs in `frontend/src/shared/anchors.ts` and view-scoped deep-link routing (`parseRoute`, `buildRouteUrl`, `popstate` history parity, safe missing-resource fallback) in `frontend/src/shared/routes.ts` (`#7`).
- Implemented `PortraitGuard` (`<= 900px` portrait rotate overlay), `SignInView`, `PlayArenaShell`, `ScorecardViewShell`, `AdminFeedbackShell`, `ToastBanner` (`role="status"`), and click-outside + `Escape` overlay dismissal (`#7`).
- Configured `eslint-plugin-jsx-a11y` strict mode, Vitest unit tests, multi-viewport Playwright E2E suite (`320×568`..`1280×800`), and extended `scripts/quality_check.py` SemVer parity checks to `frontend/` (`#7`).

## [0.1.2] - 2026-11-29

### Added
- Scaffolded hexagonal FastAPI backend under `backend/src/jodachess/` (`domain/`, `ports/`, `adapters/`, `presentation/`) with `pyproject.toml` and CLI `python -m jodachess` (`#6`).
- Implemented `AuthPort`, `StoragePort`, and `CoachPort` alongside offline local adapters (`DevAuthAdapter`, `InMemoryStorageAdapter`, `DeterministicCoachAdapter`) supporting EN/UK bilingual parity and `academy`/`hustler` personas (`#6`).
- Added `/api/health` runtime & dependency diagnostics, structured timestamped logging, full traceback capture on unhandled errors, and REST endpoints (`/api/me`, `/api/coach/comment`, `/api/games`, `/api/feedback/reaction`, `/api/feedback/pulse`, `/api/admin/feedback`) (`#6`).
- Added `scripts/quality_check.py` static gate (AST, PEP-8 `<= 100`, 100% type annotations, hexagonal boundary enforcement, SemVer parity, secret scan) and `backend/tests/` suite (`#6`).

## [0.1.1] - 2026-11-29

### Fixed & Added
- Upgraded clickable prototype (`docs/prototype/index.html`) with 100% chess-legal moves & Etude 2 position (`Ne3xg4` vs. `c6/e6` pawn guards on `d5`), real AI replies + last-move highlights + captured pieces strip in Street Sparring, Missed Opportunity coaching, Live vs. Debrief toggle, `🔥 Harder` chip, 100% `EN`/`UK` translation across all 4 screens, in-app Account menu + Etude `0/5` progress + `Next Etude →` CTA, SVG 5D Radar, Admin FEN & filter chips, toast `✕` dismiss, and live viewport constraint inspector + Gemini fallback simulator.
- Enriched `SRS.md` (`v0.1.1`) with `REQ-VIS-006`, `REQ-COACH-006`, `REQ-UX-007`, exact Beginner Calibrator & 5D Scorecard formulas (Section 2.9), and Appendix A canonical etude FENs.
- Enriched `ARCHITECTURE.md` (`v0.1.1`) with FastAPI JSON schemas, `anchors.ts`/`routes.ts` catalogs, and Cloud Run `europe-west1` Always-Free flags.

## [0.1.0] - 2026-11-29

### Added
- Initialized governed project baseline: `SRS.md` (`v0.1.0`), `ARCHITECTURE.md`, `README.md`, `.env.example`, `.gitignore`, and `.github/` Epic/Feature/Story/Bug/PR templates.
- Built standalone clickable mobile-landscape UI/UX prototype (`docs/prototype/index.html`) covering Google Sign-In, Portrait Rotate Guard, Landscape Split Play Arena (Street Sparring + 5 Curated Academy Etudes, Piece Values, Danger Halos, SVG Arrows, Attacker/Defender Pill, EN/UK toggle, Academy/Hustler personas, Web Audio feedback), Post-Game 5D Scorecard & 5s Pulse, and live Admin Feedback Dashboard.
- Initialized 3-level GitHub WBS (`Epic -> Feature -> User Story`) and `.wbs/` token telemetry tracking.
