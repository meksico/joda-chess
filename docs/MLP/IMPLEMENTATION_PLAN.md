# Implementation Plan — JodaChess MLP Editorial UI Core (`v0.11.0`)

> **Status:** **APPROVED & TICKETED (`v0.11.0` SDLC Setup Complete)** — ready for execution starting with **Story 1 (`#135`)** in a new conversation.  
> **Target Milestone:** [`v0.11.0`](https://github.com/meksico/joda-chess/milestone/11) (`28 SP` across 5 strict-Fibonacci stories under Epic [`#133`](https://github.com/meksico/joda-chess/issues/133) / Feature [`#134`](https://github.com/meksico/joda-chess/issues/134); reserves `v1.0.0` for the full 14-screen MLP).  
> **Skills Approved:** `responsive-design` + `wbs-telemetry`.  
> **Design Inputs:** [handoff v2](./joda-chess-design-system-handoff-v2.md) · [Hub PNG](./Screenshot%202026-12-26%20at%2011.34.13.png) · [Roadmap PNG](./Screenshot%202026-12-26%20at%2012.00.02.png) · [Roadmap MOV](./Screen%20Recording%202026-12-26%20at%2012.00.32.mov) · [Play PNG](./Screenshot%202026-12-26%20at%2012.03.41.png) *(referenced `index.html` prototype intentionally ignored per user confirmation)*.

---

## 1. Goal & Approved Decisions

Redesign JodaChess's **core 3 screens** from a high-density CRM/dashboard look into a **minimalistic, game-styled, High-Contrast Editorial Chess UI** (`0px` border-radius, `Barlow Condensed` + `Inter` typography, 10-token dynamic theme schema, and 3D perspective isometric roadmap), strictly preserving all existing functionality, logic, 3D board art, and 9 board presets.

| Decision | Approved Value |
| :--- | :--- |
| **Rollout Scope** | Core 3 screens first: Design System + Hub (`/hub`) + 3D Roadmap (`/roadmap`) + Play Arena (`/play`) |
| **Default Landing Route** | `/` and PWA `manifest.webmanifest` `start_url` → **`/hub`** |
| **Milestone SemVer** | **`v0.11.0`** (`v0.11.0`–`v0.11.4` across Stories 1–5; `v1.0.0` reserved for full 14-screen MLP) |
| **Theme System** | Keep all **9 existing board presets** + `Tray`/`Slab` frames + 12 luxury 3D satin WebP pieces, mapped into the 10-variable editorial token schema |
| **Desktop Layout (`> 430px`)** | `430px` centered editorial column (`100dvh`) for Hub, Roadmap, and mobile/portrait Play; adaptive 2-column editorial stage on wide desktop (`> 1024px` landscape) for Play/Learn arenas |
| **Logic Lockdown** | **Lock down logic first:** extract hooks verbatim before any JSX/CSS changes; do not alter state hooks, handlers, `gameStore.ts`, or data flow |
| **Backend Changes** | **Zero backend/Firestore schema changes** — reuse existing `GET /api/games` (`list_games`) via read-only `ApiPort.listGames()` |

---

## 2. Architecture: Logic Lockdown vs. Presentation Layer

```mermaid
flowchart TB
  subgraph FrozenLogic["LOCKED LOGIC LAYER (Frozen in Story 1 — Untouched in Stories 2–5)"]
    GS["state/gameStore.ts (Unchanged)"]
    DOM["domain/* (+ hubStats.ts, roadmapGeometry.ts)"]
    API["ports/apiPort.ts + adapters/httpApiAdapter.ts (+ read-only listGames)"]
    CTRL_P["hooks/usePlayArenaController.ts (Extracted verbatim from PlayArenaShell)"]
    CTRL_R["hooks/useRoadmapController.ts (Extracted verbatim from RoadmapView)"]
    CTRL_H["hooks/useHubController.ts (Read-only Hub data hook)"]
  end

  subgraph EditorialUI["PURE PRESENTATION LAYER (Editorial JSX / CSS)"]
    SYS["shared/boardThemes.ts + index.css (9 Themes × 10 Tokens + 0px Radius)"]
    CHROME["AppTopBar.tsx (editorial variants) + EditorialBottomNav.tsx"]
    HUB["HubView.tsx + 5D Radar Modal"]
    ROAD["RoadmapView.tsx + RoadmapZigzagMap.tsx"]
    PLAY["PlayArenaShell.tsx + CoachCorner.tsx + preserved 3D ChessBoard.tsx"]
  end

  GS --> CTRL_P
  DOM --> CTRL_P & CTRL_R & CTRL_H
  API --> CTRL_P & CTRL_R & CTRL_H
  CTRL_P --> PLAY
  CTRL_R --> ROAD
  CTRL_H --> HUB
  SYS --> CHROME & HUB & ROAD & PLAY
  CHROME --> HUB & ROAD & PLAY
```

### Logic Lockdown Guarantee
- **Story 1 completes and passes 100% of existing tests BEFORE any CSS or JSX redesign starts.**
- `usePlayArenaController.ts` extracts lines `148–1479` of `frontend/src/components/PlayArenaShell.tsx` verbatim (state, refs, Stockfish/Coach effects, Rapid clock, Move-12 triggers, save/finish orchestration).
- `useRoadmapController.ts` extracts lines `160–465` of `frontend/src/components/RoadmapView.tsx` verbatim (phase/Woodpecker loading, countdown ticking, color-tier grouping, `inspectedModule` resolution).
- `gameStore.ts`, `ChessBoard.tsx` 3D sprites/pieces/visual aids, `BoardArrowsOverlay.tsx`, `Move12CheckInModal.tsx`, and backend domain/storage files remain unchanged in behavior.

---

## 3. WBS Milestone & Story Plan (`v0.11.0` — `28 SP` Total)

| # | Issue | Story | SP | Scope & Deliverable | Merge Gate |
| :---: | :---: | :--- | :---: | :--- | :--- |
| **1** | [`#135`](https://github.com/meksico/joda-chess/issues/135) | **Logic Lockdown & Baseline** | `5` | Extract `usePlayArenaController.ts` & `useRoadmapController.ts` verbatim; add pure `hubStats.ts` + read-only `ApiPort.listGames()` *(governance docs `SRS.md`/`WBS.md`/`docs/MLP/` already merged)* | 100% existing Vitest + Playwright + `quality_check.py` pass with **0 visual/behavioral diff** |
| **2** | [`#136`](https://github.com/meksico/joda-chess/issues/136) | **Editorial Design System & Chrome** | `5` | Bundle `Barlow Condensed` + `Inter`; map all **9 themes** to 10-token schema; `0px` radius tokens (carve out `.cboard-stage`); `EditorialBottomNav`; `AppTopBar` editorial variants + sharp `StreakHudPill` & square Avatar | All 9 themes WCAG AA (`>= 4.5:1`), `quality_check.py` single-topbar & global-theme gates green |
| **3** | [`#137`](https://github.com/meksico/joda-chess/issues/137) | **Editorial Hub / Dashboard (`/hub`)** | `5` | `useHubController`, `HubView` (Hero 5D Skill Index + Radar modal, 4-col W/D/L strip, shield-clipped Epics carousel, `AI SPARRING →`), `/` & `start_url` → `/hub` | Unit + E2E across 9 viewports × 9 themes, zero overflow |
| **4** | [`#138`](https://github.com/meksico/joda-chess/issues/138) | **3D Perspective Zigzag Roadmap** | `8` | `roadmapGeometry.ts`, `RoadmapZigzagMap.tsx` (118×118 extruded 3D diamonds, `rAF` horizon perspective, safe-bounded filler lattice, `NEXT` callout), pinned bottom action bar, Phase 5/6 progressive disclosure drawers | Smooth 60fps scroll perspective, `prefers-reduced-motion` safe, zero overflow (`320–1280px`), zero visible dev IDs |
| **5** | [`#139`](https://github.com/meksico/joda-chess/issues/139) | **Minimalist Play Arena & Full Audit** | `5` | Slim eval topbar (`+0.0`), collapsed-by-default `COACH NOTE` strip (auto-expand on blunder), status strip + 4-col action bar on portrait/mobile (bottom nav hidden), adaptive 2-col desktop stage, preserved 3D `ChessBoard`, `mlp-editorial-core.spec.ts` | Full `quality_check.py`, `pytest`, `typecheck`, `lint`, `vitest`, `build`, and all Playwright E2E specs 100% green |

---

## 4. Proposed Changes by Component

### Component 1 — Logic Lockdown & Pure Domain Helpers (Story 1 · `5 SP`)

- **[NEW]** `frontend/src/hooks/usePlayArenaController.ts` — Verbatim extraction of `frontend/src/components/PlayArenaShell.tsx` (L148–1479). Exposes frozen state, derived display metrics (`evalBadgeText`, `turnLabel`, `fullMoveNumber`, `materialText`, `materialRatioPct`, `activeRapidClock`, `showInlineAdPill`), `coachProps`, and `actions`.
- **[NEW]** `frontend/src/hooks/useRoadmapController.ts` — Verbatim extraction of `frontend/src/components/RoadmapView.tsx` (L160–465). Exposes frozen curriculum, Phase 5 Woodpecker, Phase 6 Yusupov color-tier, graduation, and `inspectedModule` state + loaders.
- **[NEW]** `frontend/src/domain/hubStats.ts` & `hubStats.test.ts` — Pure helpers: `computeHubGameStats(games)`, `deriveAvatarInitials(displayName, email)`, and `formatEvalBadge(tacticalSummary)`.
- **[MODIFY]** `frontend/src/ports/apiPort.ts` & `frontend/src/adapters/httpApiAdapter.ts` — Add optional read-only `listGames?(): Promise<GameSummary[]>` calling existing `GET /api/games` with offline fallback returning `Array.from(this.localGames.values())`.
- **[MODIFY]** `SRS.md` & `WBS.md` — *Already updated and merged in `chore/v0110-mlp-sdlc-setup` (`REQ-MLP-001`..`REQ-MLP-008`, Milestone `v0.11.0`, Issues `#133`–`#139`, `docs/MLP/` assets).* Story `#135` focuses cleanly on Logic Lockdown code extraction & tests.

---

### Component 2 — Editorial Design System & Shared Chrome (Story 2 · `5 SP`)

- **[MODIFY]** `frontend/package.json` & `frontend/src/main.tsx` — Install and import `@fontsource/barlow-condensed/{600,700,800}.css` and `@fontsource/inter/{400,500,600,700,800}.css` for offline PWA bundling and deterministic Playwright rendering.
- **[MODIFY]** `frontend/src/shared/boardThemes.ts` & `frontend/src/index.css` — Add 10-variable editorial tokens across all 9 presets (table in Section 5). Add `.editorial-shell` (`100dvh; overflow: hidden`), `.editorial-column` (`max-width: 430px; margin: 0 auto` with subtle side hairlines on `> 430px`), and `.editorial-display` (`Barlow Condensed`, uppercase, `line-height: 0.92`, `letter-spacing: 0.02em`). Scope `border-radius: 0px !important` across editorial shells/controls while carving out `.cboard-stage` internals.
- **[NEW]** `frontend/src/components/EditorialBottomNav.tsx` & `EditorialBottomNav.test.tsx` — Sharp 3-column grid (`HUB` | `ROADMAP` | `PLAY`), inverted `--accent`/`--accent-ink` active tab, hidden on `/play`.
- **[MODIFY]** `frontend/src/components/AppTopBar.tsx` & `frontend/src/components/StreakHudPill.tsx` — Add `variant?: 'default' | 'editorial-hub' | 'editorial-roadmap' | 'editorial-game'` so all authenticated screens continue using the single `AppTopBar` component.
  - `editorial-hub`: `32×32px` crown SVG mark + `JODA CHESS` on left; `32px`-tall sharp bordered `StreakHudPill` (`🔥 2 | 🛡 0`) + `32×32px` square initials Avatar button opening `#account-menu-popover` on right.
  - `editorial-roadmap` & `editorial-game`: slim sharp header with `←` back button, uppercase title + 1-line subtitle on left, and right slot (`12 / 24` progress pill or `+0.0` eval / Rapid clock pill) with compact menu/settings access.

---

### Component 3 — Editorial Hub / Dashboard (Story 3 · `#137` · `5 SP`)

- **[NEW]** `frontend/src/hooks/useHubController.ts` — Fetches `api.getCurriculumPhases()` and `api.listGames?.()` in parallel; derives `scores5d`, `overallSkillIndex`, `gameStats`, 6 formatted `epics`, and `radarModalOpen`.
- **[NEW]** `frontend/src/components/HubView.tsx` & `HubView.test.tsx` — Wrapped in `<main id={ANCHORS.hubView} className="arena-shell editorial-shell">` with `.editorial-column`:
  1. `<AppTopBar variant="editorial-hub" />`
  2. Scrollable editorial content: `DASHBOARD` display heading + subtitle, inverted Hero Skill Card (`OVERALL SKILL INDEX`, `ACTIVE` badge, tabular score `/ 100`, subtle monochrome King SVG silhouette, `VIEW 5D RADAR →`), 4-col hairline `GAMES / WINS / DRAWS / LOSSES` strip, horizontal snap-scroll shield-clipped `CURRICULUM EPICS` carousel (two-layer `clip-path: polygon(0 0, 100% 0, 100% 78%, 50% 100%, 0 78%)` for crisp 5-edge border), full-width `AI SPARRING →` card with inverted `VS` square.
  3. `<EditorialBottomNav activeTab="hub" />`
  4. Sharp `0px` 5D Radar modal wrapping `frontend/src/components/RadarChart5D.tsx` + 5 dimension rows (`useDismissibleOverlay`).
- **[MODIFY]** `frontend/src/shared/routes.ts`, `frontend/src/App.tsx`, `frontend/src/shared/anchors.ts`, `frontend/public/manifest.webmanifest`, `scripts/quality_check.py` — Add `/hub` route, map `/` & `start_url` → `/hub`, register `HubView.tsx` in `REQUIRED_THEME_SCREENS` & `REQUIRED_TOPBAR_SCREENS`.

---

### Component 4 — 3D Perspective Zigzag Roadmap (Story 4 · `8 SP`)

- **[NEW]** `frontend/src/domain/roadmapGeometry.ts` & `roadmapGeometry.test.ts` — Zigzag column cycle `[50, 24, 50, 76]`, `62px` vertical row step, dynamic plane height `340 + (count - 1) * 62`, safe-bounded background filler diamonds (`is-bg-only`), `computeHorizonTransform(relY, baseXPct)` (`scale: 0.62→1.06`, inward pull toward `50%`, opacity fade), and `computeInitialScrollTop()` framing active `NEXT` tile lower-center.
- **[NEW]** `frontend/src/components/RoadmapZigzagMap.tsx` & **[MODIFY]** `frontend/src/components/RoadmapView.tsx` — Pure presentation consuming frozen `useRoadmapController(props)`:
  - Compact `AppTopBar variant="editorial-roadmap"` (`←` to `/hub`, Phase title + Elo subtitle, `12 / 24` pill, Phase 1–6 switcher popover).
  - Slim progressive-disclosure sub-strip: Phase 5 Woodpecker `C1..C7` + `CYCLES & METRICS ▸` drawer; Phase 6 Yusupov `ORANGE · 18 | BLUE · 18 | GREEN · 18` tabs + `GRADUATION ▸` drawer.
  - `#roadmap-zigzag-viewport` (`perspective: 720px; perspective-origin: 50% 24%`) with `requestAnimationFrame` scroll transform (skips distortion on `prefers-reduced-motion: reduce`), `118×118px` extruded diamond tiles (`rotateX(48deg) rotateZ(45deg)`), stacked `box-shadow` slab extrusion, counter-rotated upright content (`rotateZ(-45deg) rotateX(-16deg)`), `.is-selected` layered `box-shadow` ring (never CSS `outline`), sharp `NEXT` callout badge, semantic `data-module-id`/`data-module-code`/`data-status` (zero visible dev IDs).
  - Pinned bottom action bar (`#roadmap-drawer__module-card`): status badge + stars + optional `ⓘ` gate info, uppercase lesson title, 1-line goal, full-width `PLAY LESSON →` CTA.
  - `<EditorialBottomNav activeTab="roadmap" />`.

---

### Component 5 — Minimalist Play Arena Presentation (Story 5 · `5 SP`)

- **[MODIFY]** `frontend/src/components/PlayArenaShell.tsx` & `frontend/src/components/CoachCorner.tsx` — Pure presentation consuming frozen `usePlayArenaController(props)`:
  - **Portrait / Mobile (`<= 1024px` portrait):**
    1. Slim `AppTopBar variant="editorial-game"` (`←` to `/hub`, mode/level selector popover preserving `#play-arena__scenario-select` & `Lv` cycler, turn subtitle, `+0.0` eval / Rapid clock badge, compact menu/settings trigger).
    2. Collapsible `COACH NOTE` strip (collapsed by default on new game; auto-expands on `gameState.pendingBlunder`).
    3. Preserved 3D `<ChessBoard />` (12 satin WebP pieces, piece values, danger halos, SVG arrows, A/D pill, 9 themes, `Tray`/`Slab`).
    4. Crisp footer strip (`#play-arena__board-bar`): `□ White to move` / `■ Black to move`, inline `BoardAdPill`, `Mat: 0`, `Move 1`.
    5. Sharp 4-column bottom action bar (`#coach-corner__footer`): Sparring (`HINT` | `BACK` | `RESET` | accented `FINISH`); Rapid (`PAUSE` | `M12` | `RESIGN` | accented `FINISH`). Bottom 3-tab nav is **hidden**.
  - **Wide Desktop (`> 1024px` landscape):** Adaptive 2-column editorial stage (max-width `1120px` centered): full-height 3D `<ChessBoard />` + status strip left; `380px` sharp bordered expanded `COACH NOTE` panel right with 4-column action bar pinned at bottom.
- **[NEW]** `frontend/e2e/mlp-editorial-core.spec.ts` + update legacy E2E specs (`pwa-layout-routing.spec.ts` for `/` → `/hub`, `roadmap-lessons.spec.ts`, `phase5-woodpecker.spec.ts`, `phase6-yusupov.spec.ts` to assert semantic titles / `data-module-code` instead of visible dev IDs).

---

## 5. 9-Theme × 10-Token Editorial Palette Matrix (Story 2)

| Theme ID | `--bg` | `--ink` | `--surface` | `--muted` | `--border` | `--border-strong` | `--accent` | `--accent-ink` | `--board-light` | `--board-dark` | Polarity |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| `monochrome` *(handoff exact)* | `#FFFFFF` | `#111111` | `#F7F7F7` | `#6E6E6E` | `#E5E5E5` | `#111111` | `#111111` | `#FFFFFF` | `#FFFFFF` | `#D6D6D6` | light |
| `forest` *(handoff exact)* | `#F4F8F4` | `#172A1A` | `#E5EFE6` | `#526B56` | `#C9DBC9` | `#2E5E35` | `#2E5E35` | `#FFFFFF` | `#EEF3DF` | `#7C9B66` | light |
| `sand` *(handoff exact)* | `#152A27` | `#F4F1EA` | `#1F3A36` | `#9EB3AE` | `#2D4D48` | `#E8C56E` | `#E8C56E` | `#152A27` | `#EFE2C6` | `#B88B58` | dark |
| `berry` *(handoff exact)* | `#FCF4F7` | `#2D1420` | `#F4E3E9` | `#7A5465` | `#E5C6D2` | `#8B294E` | `#8B294E` | `#FFFFFF` | `#F9E6EC` | `#C27A94` | light |
| `nordic` *(WCAG AA)* | `#F3F7FB` | `#122334` | `#E4EEF7` | `#4A647D` | `#C4D7E8` | `#255885` | `#255885` | `#FFFFFF` | `#E7E6CF` | `#527A9E` | light |
| `lavender` *(WCAG AA)* | `#F7F5FC` | `#231436` | `#ECE7F7` | `#614E7A` | `#D4C9EB` | `#5B2E91` | `#5B2E91` | `#FFFFFF` | `#E2E1F3` | `#947CB5` | light |
| `walnut` *(WCAG AA)* | `#FAF6F0` | `#2B1B12` | `#EFE7DC` | `#6E5645` | `#DCD0C0` | `#6E4122` | `#6E4122` | `#FFFFFF` | `#F1D9B4` | `#B68A64` | light |
| `ochre` *(WCAG AA)* | `#FCF9EE` | `#2E2208` | `#F4ECD2` | `#6E5B2B` | `#E3D4A6` | `#7D5406` | `#7D5406` | `#FFFFFF` | `#F9EDBA` | `#CA9D38` | light |
| `obsidian` *(WCAG AA)* | `#111214` | `#F1F3F5` | `#1C1E21` | `#9BA1A6` | `#2E3136` | `#DCE1E7` | `#DCE1E7` | `#111214` | `#B4B7BC` | `#6A6D73` | dark |

---

## 6. Static Invariants & Key Pitfalls

- **`scripts/quality_check.py` gates:**
  - Single-board invariant (`ChessBoard.tsx` only).
  - Global-theme invariant (`.arena-shell` + `.arena-btn--primary`, zero `bg-slate-900/950`, register `HubView.tsx`).
  - Single-topbar invariant (`AppTopBar` variants across all authenticated screens; zero raw `arena-topbar` classes outside `AppTopBar.tsx`).
  - SemVer parity across `pyproject.toml`, `backend/src/jodachess/__init__.py`, `SRS.md`, `.env.example`, `frontend/package.json`, and `frontend/src/shared/version.ts`.
  - PEP-8 `<= 100` chars & 100% Python type annotations.
- **Zero-radius carve-out:** `border-radius: 0px !important` MUST explicitly exempt `.cboard-stage` internal 3D board art (legal-move dots, rings, Tray/Slab frame geometry).
- **3D Roadmap horizontal bounds:** Filler diamonds MUST stay inside safe horizontal bounds so E2E `assertZeroOverflow` (`rect.left >= -0.5 && rect.right <= vw + 0.5`) passes at all widths (`320px–1280px`).
- **Anti-CRM dev IDs:** Never print `MG-1.3.1`, `EG-3.3.6`, `WP-5.1.1`, `ACH-PH-01`, or `STRK-06` visibly on primary surfaces; keep `data-module-id` / `data-module-code` attributes and update legacy roadmap E2E assertions.

---

## 7. Verification Commands (Per Story PR)

```bash
.venv/bin/python scripts/quality_check.py && .venv/bin/pytest backend/tests -q
cd frontend && npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e
```

---

## 8. Kickoff Prompt for New Conversation

Start the next conversation with:
> Execute **Story 1 (`#135` — Logic Lockdown & Baseline, `5 SP`)** from `docs/MLP/IMPLEMENTATION_PLAN.md` (`v0.11.0`, Epic `#133`, Feature `#134`). Start `wbs_token_meter.py`, keep zero visual/behavioral diff, run all gates, and open/merge the Story 1 PR.
