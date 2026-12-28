# Work Breakdown Structure (WBS) — JodaChess (`v0.1.0` → `v1.0.0`)

**Repository:** [`meksico/joda-chess`](https://github.com/meksico/joda-chess)
**GitHub Project (v2):** [JodaChess v0.1 POC](https://github.com/users/meksico/projects/7)
**Milestones:** `v0.1.0` (`65 SP` · Done) + `v0.2.0` (`65 SP` · Done) + `v0.3.0` (`65 SP` · Done) + `v0.4.0` (`65 SP` · Done) + `v0.5.0` (`14 SP` · Done) + `v0.6.0` (`10 SP` · Done) + `v0.7.0` (`18 SP` · Done) + `v0.8.0` (`8 SP` · Done) + `v0.9.0` (`13 SP` · Done) + `v0.10.0` (`15 SP` · Done) + `v0.11.0` (`30/30 SP` · Done) + `v1.0.0` (`39/39 SP` · Done) + `v1.1.0` (`8/8 SP` · Done) + `v1.2.0` (`3/3 SP` · Done) + `v1.3.0` (`8/8 SP` · Done) + `v1.4.0` (`7/7 SP` · Done) + Bug `#190` (`2 SP` · `v1.4.1` · Done) + `v1.5.0` (`3/3 SP` · Done) + `v1.5.1` (`3/3 SP` · Done) + `v1.6.0` (`5/5 SP` · Done) — **`446 SP` cumulative** (`446 SP` Done, `0 SP` Remaining)

---

<!-- WBS-SUMMARY-CARD:START -->
## 0. Project Executive Summary Card

> **Project:** `JodaChess` · **Archetype:** `fullstack-web` · **Status:** `ACTIVE` · **Milestone:** `v1.6.0`  
> **Navigation:** [Global Portfolio (`PORTFOLIO.md`)](https://github.com/meksico/agentic-library/blob/main/PORTFOLIO.md) · [SRS Baseline](./SRS.md) · [Telemetry Ledger](./.wbs/telemetry.jsonl) · **Last Synced:** `2026-12-28 20:38 UTC`

| Delivery & Velocity | Value | PM / PO Health Score | Value | Band |
| :--- | :--- | :--- | :---: | :---: |
| **Progress (`SP`)** | `██████████` `100.0%` (`439 / 439 SP` · `84/84` stories) | **Value Delivery Ratio (`VDR`)** | `77.9%` | `GREEN` |
| **Active Speed** | `26.0 min/SP` (`2.31 SP/hr`) | **Governance Overhead Tax (`OHT`)** | `10.5%` | `GREEN` |
| **Unit Economics** | Pure `~$0.44/SP` · Loaded TCO `~$0.47/SP` | **Rework Ratio (`RWR`)** | `12.4%` | `GREEN` |
| **Total Spend (TCO)** | `647.39M` tok (`37.75M/603.77M/5.87M`) · `~$206.71` · Cache `94.1%` | **Cost Perf. Index (`CPI`)** | `1.00` | `GREEN` |
| **Remaining Forecast** | Completed | **Calibration Source** | `Completed` | `RED` |

| Cost Decomposition Bucket | Absolute Tokens | API-Eq. USD | Share (`%`) | Distribution | Band |
| :--- | :---: | :---: | :---: | :--- | :---: |
| **1. Planning & Discovery** *(SRS, arch, reading, plans)* | `295.01M` | `~$84.11` | `40.7%` | `████░░░░░░` | `RED` |
| **2. Delivery & Coding** *(production code, UI, first-pass tests)* | `193.08M` | `~$76.90` | `37.2%` | `███▌░░░░░░` | `AMBER` |
| **3. Verification & Rework** *(QA runs, test-fix loops, bugs)* | `96.41M` | `~$23.90` | `11.6%` | `█░░░░░░░░░` | `GREEN` |
| **4. Governance & Ops** *(global rules, WBS/GitHub sync, git)* | `62.89M` | `~$21.80` | `10.5%` | `█░░░░░░░░░` | `GREEN` |
| **Total Project TCO (`Direct + Overhead`)** | **`647.39M`** | **`~$206.71`** | `100.0%` | `██████████` | **`RED`** |
<!-- WBS-SUMMARY-CARD:END -->

---

## 1. Executive Status Board (Cold-Start Fast Track)

1. **Active Target:** None — Milestone `v1.6.0` Complete (`5/5 SP`, Feature [`#199`](https://github.com/meksico/joda-chess/issues/199) DONE, `REQ-UX-020`).
2. **Cold-Start Autopilot (`"please do next dev item"`):**
   - Milestone `v1.6.0` is complete; confirm Cloud Run `v1.6.0` deploy or queue the next milestone.
3. **Ready Queue (`v1.6.0` · `5/5 SP`):**
   - None — Milestone `v1.6.0` Complete.
4. **Completed Queue (`v1.6.0` Complete `5/5 SP` · `v1.5.1` Complete `3/3 SP` · `v1.5.0` Complete `3/3 SP` · `v1.4.0` Complete `7/7 SP` + Bug `#190` `v1.4.1` · `v1.3.0` Complete `8/8 SP` · `v1.2.0` Complete `3/3 SP` · `v1.1.0` Complete `8/8 SP` · `v1.0.0` Complete `39/39 SP` · `v0.11.0` Complete `30/30 SP`):**
   - [`#201`](https://github.com/meksico/joda-chess/issues/201) — Implement Smooth Opponent Move Glide Animation (Castling & Reduced Motion) Across All 9 Arenas (`2 SP`, `P1`, `DONE` — shipped `1.6.0`, Closes `#199`)
   - [`#200`](https://github.com/meksico/joda-chess/issues/200) — Implement ChessBoard Pointer Drag-and-Drop Lift, Touch Target Halo & Invalid-Drop Move-Guide Arrows (`3 SP`, `P1`, `DONE` — shipped `1.5.2`, Parent `#199`)
   - [`#196`](https://github.com/meksico/joda-chess/issues/196) — Replace SVG Roadmap Topographic Backdrop with Seamless 9-Theme WebP Alpha Mask (`3 SP`, `P1`, `DONE` — shipped `1.5.1`, Refs `#193`)
   - [`#193`](https://github.com/meksico/joda-chess/issues/193) — Add Seamless 9-Theme Vector Topographic Map Background to `RoadmapZigzagMap` (`3 SP`, `P1`, `DONE` — shipped `1.5.0`)
   - [`#190`](https://github.com/meksico/joda-chess/issues/190) — Bug: Roadmap epic tile illustrations reload on every section switch (`2 SP`, `P1`, `DONE` — fixed in `v1.4.1`)
   - [`#186`](https://github.com/meksico/joda-chess/issues/186) — Implement Illustrated 9-Theme `<EpicShieldCard />` with Split Chevron Ribbon, Reactive Theme Hook & 9×9 E2E Audit in `HubView` (`5 SP`, `P1`, `DONE` — Parent Feature `#184`, `REQ-UX-018`, shipped `1.4.0`)
   - [`#185`](https://github.com/meksico/joda-chess/issues/185) — Slice 54 Transparent 9-Theme Epic Crest WebP Assets (`472×422`, `1,899.8 KB`), Design Reference & Cold-Start Handoff Package (`2 SP`, `P1`, `DONE` — Parent Feature `#184`, `v1.4.0`)
   - [`#179`](https://github.com/meksico/joda-chess/issues/179) — Migrate All Colored Emojis (Nav, Overlays, Arenas & All 32 Trophy Badges) to `<UiIcon />`, Add `44px` Flaticon Attribution, Anti-Emoji Gate & 9×9 E2E Audit (`5 SP`, `P1`, `DONE` — shipped `1.3.0`)
   - [`#178`](https://github.com/meksico/joda-chess/issues/178) — Bundle Self-Hosted Flaticon UIcons `4.0.0` Thin Straight Asset, Build Typed `<UiIcon />` Primitive, CSS Alignment & Segmented Toggle Icon Slot (`3 SP`, `P1`, `DONE` — shipped `1.2.1`)
   - [`#176`](https://github.com/meksico/joda-chess/issues/176) — Build Dynamic Geometric `SkillIndexClashCard` Hero Enhancement Across All 9 Themes (`3 SP`, `P1`, `DONE` — shipped `1.2.0`)
   - [`#173`](https://github.com/meksico/joda-chess/issues/173) — Convert All 8 Floating Popovers & Drawers to Backdrop Modals & Run 9×9 Touch E2E Audit (`5 SP`, `P1`, `DONE` — shipped `1.1.0`)
   - [`#172`](https://github.com/meksico/joda-chess/issues/172) — Shared `EditorialModal` Primitive, Topmost `Escape` Guard, Touch Tokens & Core Modals (`3 SP`, `P1`, `DONE` — shipped `1.0.2`)
   - [`#169`](https://github.com/meksico/joda-chess/issues/169) — Bug: Portrait lesson board side gaps & clipped bottom-right action button text (`2 SP`, `P1`, `DONE` — fixed in `v1.0.1`)
   - [`#160`](https://github.com/meksico/joda-chess/issues/160) — Story 7: Full 16×9×9 GA Audit, Fresh Lookbook Refresh & `v1.0.0` Release (`3 SP`, `P1`, `DONE` — shipped `v1.0.0`)
   - [`#159`](https://github.com/meksico/joda-chess/issues/159) — Story 6: `BadgeCabinet` (`14`), `AnnotatedDiary` (`15`), `AdminFeedback` (`16`) (`5 SP`, `P1`, `DONE` — shipped `v0.12.5`)
   - [`#158`](https://github.com/meksico/joda-chess/issues/158) — Story 5: `SignInView` (`01`), `SettingsModal`, `Move12CheckInModal` & Shared Overlays (`5 SP`, `P1`, `DONE` — shipped `v0.12.4`)
   - [`#156`](https://github.com/meksico/joda-chess/issues/156) — Story 4: Phase 4–6 & Vault Board Arenas (`Imbalance`, `Woodpecker`, `LessonExam`, `MistakeVault` — `09–12`) (`8 SP`, `P1`, `DONE` — shipped `v0.12.3`)
   - [`#155`](https://github.com/meksico/joda-chess/issues/155) — Story 3: Phase 1–3 Board Arenas (`MiniGame`, `Puzzle`, `HybridEndgame` — `06, 07, 08`) (`5 SP`, `P1`, `DONE` — shipped `v0.12.2`)
   - [`#153`](https://github.com/meksico/joda-chess/issues/153) — Story 2: Live 2-Screen Pilot (`LessonCardRunner` `05` + `ScorecardViewShell`/`SelfReviewPanel` `13`/`19`) (`8 SP`, `P1`, `DONE` — shipped `v0.12.1`)
   - [`#152`](https://github.com/meksico/joda-chess/issues/152) — Story 1: Shared Editorial Shells, Primitives & Geometry E2E Helper (`5 SP`, `P1`, `DONE` — shipped `v0.12.0`)
   - [`#135`](https://github.com/meksico/joda-chess/issues/135) — Story 1: Logic Lockdown & Baseline (`5 SP`, `P1`, `DONE` — shipped `v0.11.0`)
   - [`#136`](https://github.com/meksico/joda-chess/issues/136) — Story 2: Editorial Design System, `AppTopBar` Variants & `EditorialBottomNav` (`5 SP`, `P1`, `DONE` — shipped `v0.11.1`)
   - [`#137`](https://github.com/meksico/joda-chess/issues/137) — Story 3: Editorial Hub Dashboard (`/hub`), 5D Radar Modal, W/D/L Strip & Shield Epics (`5 SP`, `P1`, `DONE` — shipped `v0.11.2`)
   - [`#138`](https://github.com/meksico/joda-chess/issues/138) — Story 4: 3D Perspective Zigzag Roadmap, Horizon Scroll & Phase 5/6 Drawers (`8 SP`, `P1`, `DONE` — shipped `v0.11.3`)
   - [`#139`](https://github.com/meksico/joda-chess/issues/139) — Story 5: Minimalist Play Arena (Portrait + Adaptive Desktop) & Full 9×9 E2E Audit (`5 SP`, `P1`, `DONE` — shipped `v0.11.4`)
   - [`#147`](https://github.com/meksico/joda-chess/issues/147) — Bug: iOS Safari/Chrome 3D Roadmap perspective distortion & tile overlap (`2 SP`, `P1`, `DONE` — shipped `v0.11.5`)
3. **Last Completed (`DONE` — `5/5 SP` in `v1.6.0` · `3/3 SP` in `v1.5.1` · `3/3 SP` in `v1.5.0` · `7/7 SP` in `v1.4.0` + `2 SP` in `v1.4.1` · `8/8 SP` in `v1.3.0` · `39/39 SP` in `v1.0.0` · `30/30 SP` in `v0.11.0` · `v0.10.0` Complete `15/15 SP`):**
   - [`#201`](https://github.com/meksico/joda-chess/issues/201) — **Implement Smooth Opponent Move Glide Animation (Castling & Reduced Motion) Across All 9 Arenas** (`2 SP`, `P1`, Feature `#199` DONE, `v1.6.0` — shipped `1.6.0`)
   - [`#196`](https://github.com/meksico/joda-chess/issues/196) — **Replace SVG Roadmap Topographic Backdrop with Seamless 9-Theme WebP Alpha Mask** (`3 SP`, `P1`, `v1.5.1` — shipped `1.5.1`, Refs `#193`)
   - [`#193`](https://github.com/meksico/joda-chess/issues/193) — **Add Seamless 9-Theme Vector Topographic Map Background to `RoadmapZigzagMap`** (`3 SP`, `P1`, `v1.5.0` — shipped `1.5.0`)
   - [`#190`](https://github.com/meksico/joda-chess/issues/190) — **[BUG] Roadmap epic tile illustrations reload on every section switch** (`2 SP`, `P1`, `v1.4.1` — fixed in `v1.4.1`)
   - [`#186`](https://github.com/meksico/joda-chess/issues/186) — **Implement Illustrated 9-Theme `<EpicShieldCard />` with Split Chevron Ribbon, Reactive Theme Hook & 9×9 E2E Audit in `HubView`** (`5 SP`, `P1`, Feature `#184` DONE, `v1.4.0` — shipped `1.4.0`)
   - [`#169`](https://github.com/meksico/joda-chess/issues/169) — **[BUG] Portrait lesson board side gaps and clipped bottom-right action button text** (`2 SP`, `P1`, `v1.0.1` — fixed in `v1.0.1`)
   - [`#160`](https://github.com/meksico/joda-chess/issues/160) — **Full 16-Screen × 9-Viewport × 9-Theme Editorial Geometry Audit, Fresh Lookbook Refresh & `v1.0.0` GA Release** (`3 SP`, `P1`, Feature `#157` DONE, Epic `#150` DONE, `v1.0.0` — shipped `v1.0.0`)
   - [`#159`](https://github.com/meksico/joda-chess/issues/159) — **Profile & Admin Pages Editorial Rollout (`BadgeCabinetView`, `AnnotatedDiaryView`, `AdminFeedbackShell` — Screens `14, 15, 16`)** (`5 SP`, `P1`, Feature `#157`, Epic `#150`, `v1.0.0` — shipped `v0.12.5`, **`16/16` locked**)
   - [`#158`](https://github.com/meksico/joda-chess/issues/158) — **SignInView (`01`), `SettingsModal`, `Move12CheckInModal` & Shared Overlays Editorial Alignment (`SignInView`, `SettingsModal`, `Move12CheckInModal`, `FatigueBanner`, `ToastBanner`)** (`5 SP`, `P1`, Feature `#157`, Epic `#150`, `v1.0.0` — shipped `v0.12.4`)
   - [`#156`](https://github.com/meksico/joda-chess/issues/156) — **Phase 4–6 & Mistake Vault Board Arenas Editorial Rollout (`ImbalanceTaggerArena`, `WoodpeckerArena`, `LessonExamArena`, `MistakeVaultView` — Screens `09, 10, 11, 12`)** (`8 SP`, `P1`, Feature `#154` DONE, Epic `#150`, `v1.0.0` — shipped `v0.12.3`)
   - [`#155`](https://github.com/meksico/joda-chess/issues/155) — **Phase 1–3 Board Arenas Editorial Rollout (`MiniGameArena`, `PuzzleArena`, `HybridPracticeRunner` — Screens `06, 07, 08`)** (`5 SP`, `P1`, Feature `#154`, Epic `#150`, `v1.0.0` — shipped `v0.12.2`)
   - [`#153`](https://github.com/meksico/joda-chess/issues/153) — **Live 2-Screen Editorial Pilot (`LessonCardRunner` `05` + `ScorecardViewShell`/`SelfReviewPanel` `13`/`19`)** (`8 SP`, `P1`, Feature `#151`, Epic `#150`, `v1.0.0` — shipped `v0.12.1`)
   - [`#152`](https://github.com/meksico/joda-chess/issues/152) — **Extract Shared `EditorialArenaShell`, `EditorialPageShell`, `EditorialPrimitives` & Geometry E2E Helper** (`5 SP`, `P1`, Feature `#151`, Epic `#150`, `v1.0.0` — shipped `v0.12.0`)
   - [`#147`](https://github.com/meksico/joda-chess/issues/147) — **[BUG] iOS Safari/Chrome 3D Roadmap tiles distort, overlap & hide `NEXT` badge below 55% scroll threshold** (`2 SP`, `P1`, Feature `#134`, `Refs #138`, `v0.11.0` — fixed in `v0.11.5`)
   - [`#139`](https://github.com/meksico/joda-chess/issues/139) — **Refactor `PlayArenaShell` & `CoachCorner` to Minimalist Editorial Layout (Portrait Collapsed Coach + Adaptive Desktop) & Run Full 9×9 MLP E2E Audit** (`5 SP`, `P1`, Feature `#134`, `v0.11.0` — shipped `v0.11.4`)
   - [`#138`](https://github.com/meksico/joda-chess/issues/138) — **Build 3D Perspective Zigzag Isometric Roadmap, Horizon Scroll Effect, Phase 5/6 Progressive Disclosure Drawers & Anti-CRM Cleanup** (`8 SP`, `P1`, Feature `#134`, `v0.11.0` — shipped `v0.11.3`)
   - [`#137`](https://github.com/meksico/joda-chess/issues/137) — **Build Editorial Hub Dashboard (`/hub`), Hero 5D Skill Index & Radar Modal, W/D/L Stat Strip, Shield-Clipped Epics Carousel & Root Routing** (`5 SP`, `P1`, Feature `#134`, `v0.11.0` — shipped `v0.11.2`)
   - [`#136`](https://github.com/meksico/joda-chess/issues/136) — **Build High-Contrast Editorial Design System (`Barlow Condensed` + `Inter`, 9-Theme 10-Token Schema, `0px` Radius), `AppTopBar` Variants & `EditorialBottomNav`** (`5 SP`, `P1`, Feature `#134`, `v0.11.0` — shipped `v0.11.1`)
   - [`#135`](https://github.com/meksico/joda-chess/issues/135) — **Decouple & Lock Down `PlayArena` and `Roadmap` Logic into Controller Hooks, Add Hub Stats Domain Helpers & Read-Only `ApiPort.listGames`** (`5 SP`, `P1`, Feature `#134`, `v0.11.0` — shipped `v0.11.0`)
   - [`#130`](https://github.com/meksico/JodaChess/issues/130) — **Optimize Portrait Board Width to Near Full-Bleed (`4px` Side Gutter & `175px` Panel Floor) Across All 9 Arenas** (`2 SP`, `P1`, `v0.10.0` — shipped `v0.10.2`)
   - [`#126`](https://github.com/meksico/JodaChess/issues/126) — **Adapt `RoadmapView` & Non-Board Hub Screens for Portrait and Run Full 17-Spec 9-Viewport E2E Audit** (`5 SP`, `P1`, Feature `#124`, `v0.10.0` — shipped `v0.10.1`)
   - [`#125`](https://github.com/meksico/JodaChess/issues/125) — **Remove Forced Landscape, Build 2-Part Portrait Split for All 9 Board Arenas, Compact `CoachCorner`, Status/A-D Strip & Unified Reaction Tray** (`8 SP`, `P1`, Feature `#124`, `v0.10.0` — shipped `v0.10.0`)
   - [`#120`](https://github.com/meksico/JodaChess/issues/120) — **Roll Out Unified `AppTopBar` & Global `☰` Menu Across All 14 Screens, Harmonize `FatigueBanner` & Run 9-Viewport E2E Audit** (`8 SP`, `P1`, Feature `#118`, `v0.9.0` — shipped `v0.9.1`)
   - [`#119`](https://github.com/meksico/JodaChess/issues/119) — **Build 2-Tab SettingsModal, Persist Preferences, Universal `?settings=open`, SignIn Cleanup & Etude Deprecation** (`5 SP`, `P1`, Feature `#118`, `v0.9.0` — shipped `v0.9.0`)
   - [`#115`](https://github.com/meksico/joda-chess/issues/115) — **Unify Phase 5 Woodpecker Method into Single Curriculum Roadmap & Deprecate `/woodpecker`** (`8 SP`, `P1`, `v0.8.0` — shipped `v0.8.0`)
   - [`#108`](https://github.com/meksico/joda-chess/issues/108) — **Align `AdminFeedbackShell`, Harmonize Arena CTAs, Add Static Theme Guard & Full-App 9-Theme E2E Audit** (`3 SP`, `P2`, Feature `#104`, `v0.7.0` — shipped `v0.7.3`)
   - [`#107`](https://github.com/meksico/joda-chess/issues/107) — **Align Profile & Post-Game Screens (`Scorecard`, `SelfReview`, `RadarChart5D`, `Badges` & `Diary`) with Global Board Theme** (`5 SP`, `P1`, Feature `#104`, `v0.7.0` — shipped `v0.7.2`)
   - [`#106`](https://github.com/meksico/joda-chess/issues/106) — **Align Curriculum Hub Screens (`RoadmapView` & `WoodpeckerDashboardView`) with Global Board Theme** (`5 SP`, `P1`, Feature `#104`, `v0.7.0` — shipped `v0.7.1`)
   - [`#105`](https://github.com/meksico/joda-chess/issues/105) — **Build Global Board-Palette Theme Engine, Shared App Top Bar & Align 6 Global Overlays + `SignInView`/`PortraitGuard`** (`5 SP`, `P1`, Feature `#104`, `v0.7.0` — shipped `v0.7.0`)
   - [`#101`](https://github.com/meksico/joda-chess/issues/101) — **Roll Out Unified Mood Stage, Dark Top Bar & Floating Adaptive Side Panel to All 8 Learn Arenas** (`5 SP`, `P1`, Feature `#99`, `v0.6.0` — shipped `v0.6.1`)
   - [`#100`](https://github.com/meksico/joda-chess/issues/100) — **Implement Board-Matched Mood Stage, Unified Dark Top Bar, 4-Side Board Breathing Room & Floating Adaptive `CoachCorner` in `PlayArena`** (`5 SP`, `P1`, Feature `#99`, `v0.6.0` — shipped `v0.6.0`)
   - [`#97`](https://github.com/meksico/joda-chess/issues/97) — **[BUG] Unify `LessonCardRunner` onto shared 3D `ChessBoard` & add Settings access in learn arenas** (`3 SP`, `P1`, Feature `#90`, `v0.5.0` — shipped `v0.5.2`)
   - [`#93`](https://github.com/meksico/joda-chess/issues/93) — **Add Board Theme (9 Swatches) & Frame Mode (Tray/Slab) Picker in Settings** (`3 SP`, `P2`, Feature `#90`, `v0.5.0` — shipped `v0.5.1`)
   - [`#92`](https://github.com/meksico/joda-chess/issues/92) — **Implement 9-Theme 3D Framed/Slab Board & 12 Luxury Satin WebP Pieces in `ChessBoard.tsx`** (`5 SP`, `P1`, Feature `#90`, `v0.5.0` — shipped `v0.5.0`)
   - [`#91`](https://github.com/meksico/joda-chess/issues/91) — **Design Luxury 3D Satin Chess Pieces, 9-Theme Lookbook & Dev Handoff Package** (`3 SP`, `P1`, Feature `#90`, `v0.5.0` — `docs/design/`)
   - [`#86`](https://github.com/meksico/JodaChess/issues/86) — **[BUG] Timezone settings save error** (`2 SP`, `P1`, Parent `#46`, `v0.2.0` — fixed in `v0.4.11`)
   - [`#87`](https://github.com/meksico/JodaChess/issues/87) — **[BUG] White pawns wrongly won being blocked by black** (`2 SP`, `P1`, Parent `#39`, `v0.2.0` — fixed in `v0.4.10`)
   - [`#85`](https://github.com/meksico/JodaChess/issues/85) — **Run Full 6-Phase 9-Viewport Regression Audit, Deploy 7 Firestore Indexes & Ship `v0.4.0` GA to Cloud Run** (`5 SP`, `P2`, Feature `#83`, Epic `#82`, `v0.4.0` — shipped `v0.4.9`)

---

## 2. Milestones

| Milestone | Scope | Target Outcome | Total SP | Completed SP |
| --- | --- | --- | --- | --- |
| `v0.1.0` | POC Baseline + Landscape UX Prototype + Playable Core + Gemini Coach + 5D/Feedback + Cloud Run `europe-west1` | Live shareable POC URL collecting real beginner feedback at $0/near-$0 GCP cost | 65 | 65 |
| `v0.2.0` | Platform Hardening + Phase 1–2 Playable Curriculum (Static JSON Catalog + Dual-Rule Engine) + Streaks & 32-Badge Telemetry | MVP 1 vertical slice with 48 playable curriculum modules, `0` Firestore catalog reads, and full `STRK-01..08` / `ACH-*` loop | 65 | 65 |
| `v0.3.0` | Live Rapid Training (`15+10`/`10+5`) + Unassisted Self-Review + Phase 3 Endgames (`24` mod) + Phase 4 Imbalances (`24` mod) | MVP 2 intermediate Silman arc (`1150→1550 Rapid`), `96/174` playable modules, Move-12 Check-In & Lucena/Philidor 6-round gate | 65 | 65 |
| `v0.4.0` | Phase 5 Woodpecker (`woodpecker_cycles`, 700-puzzle CC0 bank, 7 Cycles) + Phase 6 Yusupov (`54` mod, 24-pt exams, cooldowns) + GA | Complete `174/174` playable curriculum (`Unrated→2100+`), Annotated Diary, all 32 badges verified & Cloud Run GA | 65 | 65 |
| `v0.5.0` | Luxury 3D Satin Chessboard & 9-Theme Style System (single board across all 9 views) | 12 satin WebP figurines, 9 themes (`Tray` + `Slab`) across all 9 views incl. 174 Lesson tabs & Settings picker | 14 | 14 |
| `v0.6.0` | Board-Matched Mood Stage, Unified Dark Top Bar & Floating Adaptive Arena Layout | Always-on mood canvas, full-width `#0b0e14` top bar, 4-side board breathing room & floating adaptive side panel (`PlayArena` + 8 learn arenas) | 10 | 10 |
| `v0.7.0` | Global Board-Driven Theme System Across All Modules (Option A: Full Palette Harmony) | Single board-driven theme cascade across all 17 screens & 6 global overlays + per-theme WCAG AA accents + static theme guard | 18 | 18 |
| `v0.8.0` | Single-Roadmap Phase 5 Woodpecker Unification (Option A) | Unified 6-phase `RoadmapView` with inline Cycle 1–7 compression strip, `/woodpecker` redirect & `wp_5_3_6` auto-sync | 8 | 8 |
| `v0.9.0` | Unified `AppTopBar`, Global `☰` Menu, 2-Tab Settings & POC Cleanup | Single topbar across 14 screens, global 4-group `☰` menu, 2-tab `SettingsModal`, persisted prefs & etude deprecation | 13 | 13 |
| `v0.10.0` | Mobile Portrait Redesign (No Forced Landscape, 2-Part Arena Split, Near Full-Bleed Board, Unified Reactions & Portrait Hubs) | Responsive portrait phones/tablets (`orientation: "any"`), 9 near full-bleed vertical arenas, board-top strip, Facebook-style reaction tray & portrait hubs | 15 | 15 |
| `v0.11.0` | MLP Editorial UI Core (Logic Lockdown, 9-Theme 10-Token Design System, Hub `/hub`, 3D Zigzag Roadmap & Minimalist Play Arena) | Locked controller hooks, `0px` editorial system (`Barlow Condensed` + `Inter`), `/hub` landing, 3D isometric roadmap & calm Play Arena across 9×9 audit | 30 | 30 |
| `v1.0.0` | Full 16-Screen MLP Editorial UI & Contract-Locked Rollout (Shared Shells, 2-Screen Pilot, All 13 Remaining Screens & 16×9×9 GA Audit) | All 16 base screens + shared overlays locked to `docs/MLP/UI_CONTRACT.md`, `EDITORIAL_CONTRACT_SCREENS` 16/16, fresh lookbook & `v1.0.0` GA | 39 | 39 |
| `v1.1.0` | Unified Backdrop Modals & Finger-Friendly Touch Ergonomics (`REQ-UX-015`) | All 11 popups/popovers/drawers unified on `EditorialModal` backdrop with `44px`/`40px` touch targets & `8–10px` gaps | 8 | 8 |
| `v1.2.0` | Dynamic Geometric `SkillIndexClashCard` Hub Hero (`REQ-UX-016`) | 6 flat geometric chess pieces (36 matchups), tap-to-shuffle clash animation, reduced-motion pose & 9-theme `--clash-*` tokens | 3 | 3 |
| `v1.3.0` | Self-Hosted Flaticon UIcons `4.0.0` Thin Straight (`REQ-UX-017`) | Offline UIcons `4.0.0` (`fi-ts-*`), `<UiIcon />`, full emoji & 32-badge migration, `44px` attribution, anti-emoji gate & 9×9 audit | 8 | 8 |
| `v1.4.0` | Illustrated 9-Theme Curriculum Epic Tiles (`REQ-UX-018`) | 54 transparent `472×422` WebP crests, split chevron ribbon `<EpicShieldCard />`, `useBoardTheme()`, WCAG AAA tokens & 9×9 Hub E2E audit | 7 | 7 |
| `v1.5.0` | Seamless 9-Theme Vector Topographic Map Backdrop (`REQ-UX-019`) | Lightweight `360×360` SVG `<pattern>` on `RoadmapZigzagMap`, wrapped contours, intact compass rose, `--roadmap-topo-ink` tokens & 9-theme E2E audit | 3 | 3 |
| `v1.5.1` | Seamless 9-Theme WebP Alpha-Mask Topographic Backdrop (`REQ-UX-019`) | Seam-cleaned lossless `562×500` WebP mask (`41.0 KB`), CSS `mask-image` `2×` HiDPI repeat, 9-theme `--roadmap-topo-ink` tinting & E2E verification | 3 | 3 |
| `v1.6.0` | Interactive ChessBoard Drag-and-Drop Lift, Move Guides & Opponent Move Animation (`REQ-UX-020`) | Pointer drag lift (touch halo/offset vs mouse hover), snap-back + always-on L/ray move-guide arrows, and 300ms opponent glide animation (castling + reduced motion) across all 9 arenas | 5 | 5 |

---

## 3. Master WBS Hierarchy

| Issue | Title & Scope | WBS Level | Priority | SP | Status | Actual Spend | Milestone |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [`#1`](https://github.com/meksico/JodaChess/issues/1) | **[EPIC] JodaChess v0.1 POC Governance, UX Prototype & Foundation** | Epic | P0 - Critical | Σ 16 | DONE | — | v0.1.0 |
| [`#2`](https://github.com/meksico/JodaChess/issues/2) | **[FEAT] Project Baseline, SRS & Clickable Landscape UX Prototype** *(Parent: #1)* | Feature | P0 - Critical | Σ 8 | DONE | — | v0.1.0 |
| [`#3`](https://github.com/meksico/JodaChess/issues/3) | Author SRS v0.1.0, ARCHITECTURE, README, CHANGELOG & GitHub Templates *(Parent: #2)* | Story | P0 - Critical | 3 | DONE | — | v0.1.0 |
| [`#4`](https://github.com/meksico/JodaChess/issues/4) | Build Clickable Landscape UI/UX Prototype & Constraint Validator *(Parent: #2)* | Story | P0 - Critical | 5 | DONE | — | v0.1.0 |
| [`#5`](https://github.com/meksico/JodaChess/issues/5) | **[FEAT] Hexagonal FastAPI + React/TS/Tailwind PWA Scaffold & Quality Gates** *(Parent: #1)* | Feature | P0 - Critical | Σ 8 | DONE | — | v0.1.0 |
| [`#6`](https://github.com/meksico/JodaChess/issues/6) | Scaffold FastAPI Backend, Hexagonal Ports, Local Adapters & `/api/health` Diagnostics *(Parent: #5)* | Story | P0 - Critical | 3 | DONE | — | v0.1.0 |
| [`#7`](https://github.com/meksico/JodaChess/issues/7) | Scaffold React/TS/Tailwind PWA, BEM Anchors, Deep-Link Routes & Landscape Guard *(Parent: #5)* | Story | P0 - Critical | 5 | DONE | — | v0.1.0 |
| [`#8`](https://github.com/meksico/JodaChess/issues/8) | **[EPIC] Playable Chess Arena, Beginner Visual Aids & Curated Academy Etudes** | Epic | P0 - Critical | Σ 21 | DONE | — | v0.1.0 |
| [`#9`](https://github.com/meksico/JodaChess/issues/9) | **[FEAT] Client-Side Chess Engine & Beginner-Friendly Sparring Calibrator** *(Parent: #8)* | Feature | P0 - Critical | Σ 8 | DONE | — | v0.1.0 |
| [`#10`](https://github.com/meksico/JodaChess/issues/10) | Integrate `chess.js` + `stockfish.wasm` Web Worker & Structured Tactical Analyzer *(Parent: #9)* | Story | P0 - Critical | 5 | DONE | — | v0.1.0 |
| [`#11`](https://github.com/meksico/JodaChess/issues/11) | Implement 3-Level Beginner Move Calibrator & Blunder Takeback Flow *(Parent: #9)* | Story | P0 - Critical | 3 | DONE | — | v0.1.0 |
| [`#12`](https://github.com/meksico/JodaChess/issues/12) | **[FEAT] Full Beginner Assist Pack & 5 Curated Academy Etudes** *(Parent: #8)* | Feature | P0 - Critical | Σ 13 | DONE | — | v0.1.0 |
| [`#13`](https://github.com/meksico/JodaChess/issues/13) | Build Landscape Board UI with Piece Values, Danger Halos, SVG Arrows & A/D Pill *(Parent: #12)* | Story | P0 - Critical | 8 | DONE | — | v0.1.0 |
| [`#14`](https://github.com/meksico/JodaChess/issues/14) | Implement 5 Curated Academy Taste-Test Etudes & Web Audio Feedback *(Parent: #12)* | Story | P1 - High | 5 | DONE | — | v0.1.0 |
| [`#15`](https://github.com/meksico/JodaChess/issues/15) | **[EPIC] Open-Mind Gemini Coach, 5D Scorecard & Tester Feedback Loop** | Epic | P0 - Critical | Σ 18 | DONE | — | v0.1.0 |
| [`#16`](https://github.com/meksico/JodaChess/issues/16) | **[FEAT] Grounded Neuro-Symbolic Coach (Gemini Flash + EN/UK + 2 Personas)** *(Parent: #15)* | Feature | P0 - Critical | Σ 10 | DONE | — | v0.1.0 |
| [`#17`](https://github.com/meksico/JodaChess/issues/17) | Build Grounded Gemini Flash Coach Proxy, Selective Triggers & Deterministic Fallback *(Parent: #16)* | Story | P0 - Critical | 5 | DONE | — | v0.1.0 |
| [`#18`](https://github.com/meksico/JodaChess/issues/18) | Build Coach's Corner UI with EN/UK Toggle, 2 Personas & Micro-Feedback Chips *(Parent: #16)* | Story | P0 - Critical | 5 | DONE | — | v0.1.0 |
| [`#19`](https://github.com/meksico/JodaChess/issues/19) | **[FEAT] Deterministic 5D Skill Scorecard & Admin Feedback Dashboard** *(Parent: #15)* | Feature | P1 - High | Σ 8 | DONE | — | v0.1.0 |
| [`#20`](https://github.com/meksico/JodaChess/issues/20) | Implement Deterministic Post-Game 5D Scorecard, Highlight Move & 5s Feedback Pulse *(Parent: #19)* | Story | P1 - High | 5 | DONE | — | v0.1.0 |
| [`#21`](https://github.com/meksico/JodaChess/issues/21) | Build Admin Feedback & Game Transcript Review Dashboard *(Parent: #19)* | Story | P1 - High | 3 | DONE | — | v0.1.0 |
| [`#22`](https://github.com/meksico/JodaChess/issues/22) | **[EPIC] Google Cloud Free-Tier Deployment & E2E Production Readiness** | Epic | P1 - High | Σ 10 | DONE | — | v0.1.0 |
| [`#23`](https://github.com/meksico/JodaChess/issues/23) | **[FEAT] Firebase Auth, Firestore Persistence & Cloud Run Deployment** *(Parent: #22)* | Feature | P1 - High | Σ 10 | DONE | — | v0.1.0 |
| [`#24`](https://github.com/meksico/JodaChess/issues/24) | Wire Firebase Auth (Google Sign-In) & Cloud Firestore Native Persistence Adapters *(Parent: #23)* | Story | P1 - High | 5 | DONE | — | v0.1.0 |
| [`#25`](https://github.com/meksico/JodaChess/issues/25) | Containerize Cloud Run Monolith, Configure `europe-west1` Deploy & Run Multi-Viewport E2E *(Parent: #23)* | Story | P1 - High | 5 | DONE | — | v0.1.0 |
| [`#27`](https://github.com/meksico/JodaChess/issues/27) | **[EPIC] Core Platform Hardening, Profile API & Admin Scalability (Phase A)** | Epic | P0 - Critical | Σ 13 | DONE | `13.94M (549k/13.19M/197k) · ~$6.74 ~est` | v0.2.0 |
| [`#28`](https://github.com/meksico/JodaChess/issues/28) | **[FEAT] Profile Mutations, Auth Read-Path Hardening & Extended Game Telemetry** *(Parent: #27)* | Feature | P0 - Critical | Σ 8 | DONE | `4.59M (277k/4.21M/103k) · ~$2.68 ~est` | v0.2.0 |
| [`#29`](https://github.com/meksico/JodaChess/issues/29) | Author v0.2.0 Architecture Blueprint, Updated DB Design, Firestore Indexes & Seed Schema *(Parent: #28)* | Story | P0 - Critical | 3 | DONE | `1.55M (103k/1.41M/40k) · ~$0.97 ~est` | v0.2.0 |
| [`#30`](https://github.com/meksico/JodaChess/issues/30) | Implement PATCH /api/me, Read-Path Auth Optimization, Extended games/selfReview & StoragePort Parity *(Parent: #28)* | Story | P0 - Critical | 5 | DONE | `3.04M (174k/2.80M/62k) · ~$1.71 ~est` | v0.2.0 |
| [`#31`](https://github.com/meksico/JodaChess/issues/31) | **[FEAT] Bounded Admin Feedback Pagination & Pre-Aggregated Counters** *(Parent: #27)* | Feature | P1 - High | Σ 5 | DONE | `9.35M (273k/8.98M/94k) · ~$4.06 ~est` | v0.2.0 |
| [`#32`](https://github.com/meksico/JodaChess/issues/32) | Paginate GET /api/admin/feedback with Date Bounds, Cursors & Aggregate Counter Doc *(Parent: #31)* | Story | P1 - High | 5 | DONE | `9.35M (273k/8.98M/94k) · ~$4.06 ~est` | v0.2.0 |
| [`#33`](https://github.com/meksico/JodaChess/issues/33) | **[EPIC] Curriculum Engine, Phase 1 Mini-Games & Phase 2 Steps Method (Phase B)** | Epic | P0 - Critical | Σ 34 | DONE | `41.94M (1.24M/40.28M/419k) · ~$18.22 ~est` | v0.2.0 |
| [`#34`](https://github.com/meksico/JodaChess/issues/34) | **[FEAT] Bilingual Static JSON Catalog, CC0 Seed Pipeline & Session Evaluation API** *(Parent: #33)* | Feature | P0 - Critical | Σ 13 | DONE | `4.84M (212k/4.56M/72k) · ~$2.40 ~est` | v0.2.0 |
| [`#35`](https://github.com/meksico/JodaChess/issues/35) | Implement Curriculum Domain Models, Static JSON Catalog Loader, user_module_progress & Idempotent POST /api/curriculum/sessions *(Parent: #34)* | Story | P0 - Critical | 8 | DONE | `4.84M (212k/4.56M/72k) · ~$2.40 ~est` | v0.2.0 |
| [`#36`](https://github.com/meksico/JodaChess/issues/36) | Build Validated CC0 Lichess Seed Pipeline & Bilingual (EN/UK) Phase 1–2 Catalog JSON Bundles *(Parent: #34)* | Story | P0 - Critical | 5 | DONE | — | v0.2.0 |
| [`#37`](https://github.com/meksico/JodaChess/issues/37) | **[FEAT] Playable Phase 1 (24 Mini-Games) & Phase 2 (24 Steps Method) Landscape Arena & Roadmap UI** *(Parent: #33)* | Feature | P0 - Critical | Σ 21 | DONE | `30.55M (898k/29.39M/264k) · ~$12.87 ~est` | v0.2.0 |
| [`#38`](https://github.com/meksico/JodaChess/issues/38) | Build Mobile-Landscape Roadmap Drawer, Deep-Link Routes (/roadmap, /learn/:moduleId) & Interactive Lesson Cards *(Parent: #37)* | Story | P0 - Critical | 5 | DONE | `8.10M (262k/7.75M/81k) · ~$3.54 ~est` | v0.2.0 |
| [`#39`](https://github.com/meksico/JodaChess/issues/39) | Implement Phase 1 Mini-Games Dual-Rule Sandbox Engine (8x8 Stockfish Lv 1–6 + 6x6/Kingless/Gem-Maze TS Variant Engine) *(Parent: #37)* | Story | P0 - Critical | 8 | DONE | `12.11M (341k/11.68M/93k) · ~$4.97 ~est` | v0.2.0 |
| [`#40`](https://github.com/meksico/JodaChess/issues/40) | Implement Phase 2 Guided & Unlabeled Mix Diagnostic Puzzle Runner, Timer, 100-Pt 3★ Rubric & Mistake Vault *(Parent: #37)* | Story | P0 - Critical | 8 | DONE | `10.34M (295k/9.95M/90k) · ~$4.36 ~est` | v0.2.0 |
| [`#41`](https://github.com/meksico/JodaChess/issues/41) | **[EPIC] Streaks, Forgiveness Mechanics & 32-Badge Telemetry Engine (Phase C)** | Epic | P1 - High | Σ 18 | DONE | `21.37M (755k/20.38M/226k) · ~$9.52 ~est` | v0.2.0 |
| [`#42`](https://github.com/meksico/JodaChess/issues/42) | **[FEAT] Streak Engine (STRK-01..08), Rolling Daily Buckets & 32-Badge Evaluator** *(Parent: #41)* | Feature | P1 - High | Σ 13 | DONE | `5.85M (247k/5.53M/78k) · ~$2.80 ~est` | v0.2.0 |
| [`#43`](https://github.com/meksico/JodaChess/issues/43) | Implement user_streak_states, 03:59 Local Cutoff, Rolling 14d Shields, Rest Days, Soft Reset, 50/30/20 Buckets & Fatigue Cap *(Parent: #42)* | Story | P1 - High | 8 | DONE | `5.85M (247k/5.53M/78k) · ~$2.80 ~est` | v0.2.0 |
| [`#44`](https://github.com/meksico/JodaChess/issues/44) | Implement 32-Badge Catalog Evaluator (user_achievements) & Session/Game Completion Hooks *(Parent: #42)* | Story | P1 - High | 5 | DONE | — | v0.2.0 |
| [`#45`](https://github.com/meksico/JodaChess/issues/45) | **[FEAT] Streak HUD, Settings Controls, Fatigue Guardrail & Badge Cabinet UI** *(Parent: #41)* | Feature | P1 - High | Σ 5 | DONE | `11.34M (306k/10.95M/85k) · ~$4.63 ~est` | v0.2.0 |
| [`#46`](https://github.com/meksico/JodaChess/issues/46) | Build Streak/Shield HUD, Timezone/Rest-Day Settings, Fatigue Banner & /profile/badges Cabinet with 9-Viewport E2E Audit *(Parent: #45)* | Story | P1 - High | 5 | DONE | `11.34M (306k/10.95M/85k) · ~$4.63 ~est` | v0.2.0 |
| [`#47`](https://github.com/meksico/JodaChess/issues/47) | **[EPIC] Rapid Training Arena, Unassisted Self-Review & Phase 3–6 Catalog Alignment** | Epic | P0 - Critical | Σ 21 | DONE | `39.34M (1.39M/37.64M/308k) · ~$16.49 ~est` | v0.3.0 |
| [`#48`](https://github.com/meksico/JodaChess/issues/48) | **[FEAT] v0.3.0–v0.4.0 Blueprint, Catalog Schema Extensions & 126-Module Metadata Sync** *(Parent: #47)* | Feature | P0 - Critical | Σ 8 | DONE | `2.81M (171k/2.58M/59k) · ~$1.60 ~est` | v0.3.0 |
| [`#49`](https://github.com/meksico/JodaChess/issues/49) | Author v0.3.0–v0.4.0 DB Design, Extend catalog_schemas.py & Export JSON Schemas *(Parent: #48)* | Story | P0 - Critical | 3 | DONE | `2.81M (171k/2.58M/59k) · ~$1.60 ~est` | v0.3.0 |
| [`#50`](https://github.com/meksico/JodaChess/issues/50) | Sync All 126 Phase 3–6 Modules (modules.json), Align ACH-PH-03..08 & Multi-Release Gates *(Parent: #48)* | Story | P0 - Critical | 5 | DONE | — | v0.3.0 |
| [`#51`](https://github.com/meksico/JodaChess/issues/51) | **[FEAT] Live Rapid Training Arena (15+10 / 10+5) & Unassisted Post-Game Self-Review Journal** *(Parent: #47)* | Feature | P0 - Critical | Σ 13 | DONE | `17.84M (542k/17.16M/138k) · ~$7.38 ~est` | v0.3.0 |
| [`#52`](https://github.com/meksico/JodaChess/issues/52) | Build Live Rapid Training Mode (15+10 / 10+5 Fischer Clock, Lv 1–8 & Telemetry) in PlayArenaShell *(Parent: #51)* | Story | P0 - Critical | 8 | DONE | `10.39M (298k/10.02M/75k) · ~$4.22 ~est` | v0.3.0 |
| [`#53`](https://github.com/meksico/JodaChess/issues/53) | Build Unassisted Post-Game Self-Review & Annotation Journal UI in ScorecardViewShell *(Parent: #51)* | Story | P0 - Critical | 5 | DONE | `7.45M (244k/7.15M/64k) · ~$3.16 ~est` | v0.3.0 |
| [`#54`](https://github.com/meksico/JodaChess/issues/54) | **[EPIC] Phase 3: Endgame-First Curriculum (EG-3.1.1..3.4.6, Silman Parts 1–3 + Conversion)** | Epic | P0 - Critical | Σ 21 | DONE | `16.79M (604k/15.97M/213k) · ~$7.84 ~est` | v0.3.0 |
| [`#55`](https://github.com/meksico/JodaChess/issues/55) | **[FEAT] Bilingual Phase 3 Lessons & CI-Validated Endgame Exercise Catalog** *(Parent: #54)* | Feature | P0 - Critical | Σ 8 | DONE | `8.03M (274k/7.63M/119k) · ~$3.90 ~est` | v0.3.0 |
| [`#56`](https://github.com/meksico/JodaChess/issues/56) | Extend Seed Pipeline & Generate Validated Bilingual lessons_p3.json & exercises_p3.json (24 Modules) *(Parent: #55)* | Story | P0 - Critical | 8 | DONE | `8.03M (274k/7.63M/119k) · ~$3.90 ~est` | v0.3.0 |
| [`#57`](https://github.com/meksico/JodaChess/issues/57) | **[FEAT] Hybrid Endgame Arena, Theoretical Draw-Hold Judge & Lucena/Philidor 6-Round Gate** *(Parent: #54)* | Feature | P0 - Critical | Σ 13 | DONE | `8.77M (330k/8.34M/94k) · ~$3.94 ~est` | v0.3.0 |
| [`#58`](https://github.com/meksico/JodaChess/issues/58) | Implement Hybrid Puzzle+Sparring Sequencing, hold_draw Judge vs Lv 6–8 & Randomized Endgame Setups *(Parent: #57)* | Story | P0 - Critical | 8 | DONE | `8.77M (330k/8.34M/94k) · ~$3.94 ~est` | v0.3.0 |
| [`#59`](https://github.com/meksico/JodaChess/issues/59) | Implement EG-3.3.6 6-Round Lucena & Philidor Streak Trial, EG-3.4.6 Boss & 9-Viewport E2E *(Parent: #57)* | Story | P0 - Critical | 5 | DONE | — | v0.3.0 |
| [`#60`](https://github.com/meksico/JodaChess/issues/60) | **[EPIC] Phase 4: Imbalance-Based Thinking (IM-4.1.1..4.4.6, Silman Parts 1–5) & v0.3.0 Rollout** | Epic | P1 - High | Σ 23 | DONE | `17.01M (580k/16.11M/317k) · ~$8.89 ~est` | v0.3.0 |
| [`#61`](https://github.com/meksico/JodaChess/issues/61) | **[FEAT] Bilingual Phase 4 Lessons & Validated Imbalances Exercise Pool** *(Parent: #60)* | Feature | P1 - High | Σ 8 | DONE | `9.46M (303k/8.93M/232k) · ~$5.47 ~est` | v0.3.0 |
| [`#62`](https://github.com/meksico/JodaChess/issues/62) | Generate Validated Bilingual lessons_p4.json (24 Cards) & Distinct-FEN exercises_p4.json (24 Modules) *(Parent: #61)* | Story | P1 - High | 8 | DONE | `9.46M (303k/8.93M/232k) · ~$5.47 ~est` | v0.3.0 |
| [`#63`](https://github.com/meksico/JodaChess/issues/63) | **[FEAT] Interactive IMBALANCE_TAGGER Runner, Move-12 Rapid Check-In & v0.3.0 Cloud Run Deploy** *(Parent: #60)* | Feature | P1 - High | Σ 15 | DONE | `7.54M (277k/7.18M/85k) · ~$3.42 ~est` | v0.3.0 |
| [`#64`](https://github.com/meksico/JodaChess/issues/64) | Build ImbalanceTaggerArena UI & Scoring Engine (7 Imbalances, Plan Commitment & IM-4.4.6 Boss) *(Parent: #63)* | Story | P1 - High | 8 | DONE | `7.54M (277k/7.18M/85k) · ~$3.42 ~est` | v0.3.0 |
| [`#65`](https://github.com/meksico/JodaChess/issues/65) | Implement IM-4.4.5 Move-12 Rapid Check-In Protocol, Self-Review Linkage & ACH-PH-04 Dual Gate *(Parent: #63)* | Story | P1 - High | 5 | DONE | — | v0.3.0 |
| [`#66`](https://github.com/meksico/JodaChess/issues/66) | Run Full-Stack v0.3.0 9-Viewport Audit & Deploy v0.3.0 Monolith to Cloud Run (europe-west1) *(Parent: #63)* | Story | P1 - High | 2 | DONE | — | v0.3.0 |
| [`#67`](https://github.com/meksico/JodaChess/issues/67) | **[EPIC] Phase 5: The Woodpecker Method (WP-5.1.1..5.4.6, 7 Cycles + Rapid Transfer)** | Epic | P1 - High | Σ 26 | DONE | `45.20M (2.97M/41.89M/340k) · ~$20.10 ~est` | v0.4.0 |
| [`#68`](https://github.com/meksico/JodaChess/issues/68) | **[FEAT] woodpecker_cycles Persistence Layer & 700-Puzzle CC0 Tactical Bank** *(Parent: #67)* | Feature | P1 - High | Σ 13 | DONE | `3.53M (158k/3.33M/50k) · ~$1.73 ~est` | v0.4.0 |
| [`#69`](https://github.com/meksico/JodaChess/issues/69) | Implement woodpecker_cycles Models, StoragePort Parity, Composite Index #7 & Batched Cycle API *(Parent: #68)* | Story | P1 - High | 5 | DONE | `3.53M (158k/3.33M/50k) · ~$1.73 ~est` | v0.4.0 |
| [`#70`](https://github.com/meksico/JodaChess/issues/70) | Build CC0 Lichess Seed Pipeline for lessons_p5.json (24 Cards) & exercises_p5.json (700-Puzzle Bank + Transfer Pools) *(Parent: #68)* | Story | P1 - High | 8 | DONE | — | v0.4.0 |
| [`#71`](https://github.com/meksico/JodaChess/issues/71) | **[FEAT] Woodpecker Compression Sprint Engine, Bottleneck Queue & Rapid Transfer Gate** *(Parent: #67)* | Feature | P1 - High | Σ 13 | DONE | `32.20M (1.07M/30.94M/190k) · ~$12.83 ~est` | v0.4.0 |
| [`#72`](https://github.com/meksico/JodaChess/issues/72) | Build WoodpeckerArena & /woodpecker Dashboard (Cycles 1–7 Timers, Bottleneck Queue & STRK-06 Exemption) *(Parent: #71)* | Story | P1 - High | 8 | DONE | `13.24M (580k/12.55M/102k) · ~$5.63 ~est` | v0.4.0 |
| [`#73`](https://github.com/meksico/JodaChess/issues/73) | Implement Tier 5.4 Practical Transfer (Clock Economy, Lv 7 Sparring, WP-5.4.6 Boss) & 9-Viewport E2E *(Parent: #71)* | Story | P1 - High | 5 | DONE | `18.96M (493k/18.38M/88k) · ~$7.20 ~est` | v0.4.0 |
| [`#74`](https://github.com/meksico/JodaChess/issues/74) | **[EPIC] Phase 6: Soviet School / Yusupov 9-Book Mastery (YU-6.1.1..6.3.18, 54 Modules / 216 Chapters)** | Epic | P1 - High | Σ 29 | DONE | `17.33M (566k/16.59M/180k) · ~$7.65 ~est` | v0.4.0 |
| [`#75`](https://github.com/meksico/JodaChess/issues/75) | **[FEAT] Yusupov 24-Pt Exam Engine, Cooldowns, 4-Chapter Reset & Resumable Sessions** *(Parent: #74)* | Feature | P1 - High | Σ 8 | DONE | — | v0.4.0 |
| [`#76`](https://github.com/meksico/JodaChess/issues/76) | Upgrade progression_gate.py & StoragePort for LESSON_EXAM (24-Pt Partial Credit, 21d/30d Cooldown, 4-Chapter Reset & user_exam_sessions) *(Parent: #75)* | Story | P1 - High | 8 | DONE | — | v0.4.0 |
| [`#77`](https://github.com/meksico/JodaChess/issues/77) | **[FEAT] Bilingual 54-Module Yusupov Static Catalog (Orange, Blue & Green Tiers)** *(Parent: #74)* | Feature | P1 - High | Σ 13 | DONE | `7.85M (293k/7.46M/93k) · ~$3.61 ~est` | v0.4.0 |
| [`#78`](https://github.com/meksico/JodaChess/issues/78) | Author Original Bilingual lessons_p6.json (54 Cards) & Validated exercises_p6_orange + exercises_p6_blue (36 Modules) *(Parent: #77)* | Story | P1 - High | 8 | DONE | `7.85M (293k/7.46M/93k) · ~$3.61 ~est` | v0.4.0 |
| [`#79`](https://github.com/meksico/JodaChess/issues/79) | Generate Validated exercises_p6_green.json (18 Modules + Grand Graduation Pool) & Cross-Bundle CI Suite *(Parent: #77)* | Story | P1 - High | 5 | DONE | — | v0.4.0 |
| [`#80`](https://github.com/meksico/JodaChess/issues/80) | **[FEAT] LessonExamArena UI, Cooldown Lockout UX & Color-Tier Roadmap Progression** *(Parent: #74)* | Feature | P1 - High | Σ 8 | DONE | — | v0.4.0 |
| [`#81`](https://github.com/meksico/JodaChess/issues/81) | Build LessonExamArena (60–180m Clock, 24-Pt Breakdown, Cooldown Banner, Color-Tier UX) & 9-Viewport E2E *(Parent: #80)* | Story | P1 - High | 8 | DONE | — | v0.4.0 |
| [`#82`](https://github.com/meksico/JodaChess/issues/82) | **[EPIC] Full-Curriculum Analytics, Bundle Optimization & v0.4.0 GA Production Release** | Epic | P2 - Medium | Σ 10 | DONE | `22.16M (413k/21.65M/101k) · ~$8.24 ~est` | v0.4.0 |
| [`#83`](https://github.com/meksico/JodaChess/issues/83) | **[FEAT] Annotated Diary, Lazy Catalog Optimization & v0.4.0 Cloud Run GA Rollout** *(Parent: #82)* | Feature | P2 - Medium | Σ 10 | DONE | `22.16M (413k/21.65M/101k) · ~$8.24 ~est` | v0.4.0 |
| [`#84`](https://github.com/meksico/JodaChess/issues/84) | Add /profile/diary Annotated Rapid Journal, Optimize Per-Phase Catalog Caching & Verify All 32 Badges *(Parent: #83)* | Story | P2 - Medium | 5 | DONE | `22.16M (413k/21.65M/101k) · ~$8.24 ~est` | v0.4.0 |
| [`#85`](https://github.com/meksico/JodaChess/issues/85) | Run Full 6-Phase 9-Viewport Regression Audit, Deploy 7 Firestore Indexes & Ship v0.4.0 GA to Cloud Run *(Parent: #83)* | Story | P2 - Medium | 5 | DONE | `8.35M (873k/7.44M/38k) · ~$5.41` | v0.4.0 |
| [`#90`](https://github.com/meksico/joda-chess/issues/90) | **[FEAT] Luxury 3D Satin Chessboard & 9-Theme Style System** | Feature | P1 - High | Σ 14 | DONE | — | v0.5.0 |
| [`#91`](https://github.com/meksico/joda-chess/issues/91) | Design Luxury 3D Satin Chess Pieces, 9-Theme Lookbook & Dev Handoff Package *(Parent: #90)* | Story | P1 - High | 3 | DONE | — | v0.5.0 |
| [`#92`](https://github.com/meksico/joda-chess/issues/92) | Implement 9-Theme 3D Framed/Slab Board & 12 Luxury Satin WebP Pieces in ChessBoard.tsx *(Parent: #90)* | Story | P1 - High | 5 | DONE | — | v0.5.0 |
| [`#93`](https://github.com/meksico/joda-chess/issues/93) | Add Board Theme (9 Swatches) & Frame Mode (Tray/Slab) Picker in Settings *(Parent: #90)* | Story | P2 - Medium | 3 | DONE | — | v0.5.0 |
| [`#97`](https://github.com/meksico/joda-chess/issues/97) | [BUG] Unify LessonCardRunner onto shared 3D ChessBoard & add Settings access in learn arenas *(Parent: #90)* | Bug | P1 - High | 3 | DONE | — | v0.5.0 |
| [`#99`](https://github.com/meksico/joda-chess/issues/99) | **[FEAT] Board-Matched Mood Stage, Unified Top Bar & Floating Adaptive Arena Layout** | Feature | P1 - High | Σ 10 | DONE | `10.98M (765k/10.04M/178k) · ~$1.43` | v0.6.0 |
| [`#100`](https://github.com/meksico/joda-chess/issues/100) | Implement Board-Matched Mood Stage, Unified Dark Top Bar, 4-Side Board Breathing Room & Floating Adaptive CoachCorner in PlayArena *(Parent: #99)* | Story | P1 - High | 5 | DONE | `3.69M (302k/3.35M/45k) · ~$0.45` | v0.6.0 |
| [`#101`](https://github.com/meksico/joda-chess/issues/101) | Roll Out Unified Mood Stage, Dark Top Bar & Floating Adaptive Side Panel to All 8 Learn Arenas *(Parent: #99)* | Story | P1 - High | 5 | DONE | `7.28M (463k/6.69M/133k) · ~$0.97` | v0.6.0 |
| [`#104`](https://github.com/meksico/joda-chess/issues/104) | **[FEAT] Global Board-Driven Theme System Across All Modules (Full Palette Harmony)** | Feature | P1 - High | Σ 18 | DONE | `18.54M (1.70M/16.65M/191k) · ~$2.37` | v0.7.0 |
| [`#105`](https://github.com/meksico/joda-chess/issues/105) | Build Global Board-Palette Theme Engine, Shared App Top Bar & Align 6 Global Overlays + SignIn/PortraitGuard *(Parent: #104)* | Story | P1 - High | 5 | DONE | `5.84M (368k/5.43M/49k) · ~$0.64` | v0.7.0 |
| [`#106`](https://github.com/meksico/joda-chess/issues/106) | Align Curriculum Hub Screens (RoadmapView & WoodpeckerDashboardView) with Global Board Theme *(Parent: #104)* | Story | P1 - High | 5 | DONE | `1.96M (431k/1.49M/47k) · ~$0.36` | v0.7.0 |
| [`#107`](https://github.com/meksico/joda-chess/issues/107) | Align Profile & Post-Game Screens (Scorecard, SelfReview, RadarChart5D, Badges & Diary) with Global Board Theme *(Parent: #104)* | Story | P1 - High | 5 | DONE | `3.96M (288k/3.62M/49k) · ~$0.48` | v0.7.0 |
| [`#108`](https://github.com/meksico/joda-chess/issues/108) | Align AdminFeedbackShell, Harmonize Arena CTAs, Add Static Theme Guard & Full-App 9-Theme E2E Audit *(Parent: #104)* | Story | P2 - Medium | 3 | DONE | `6.77M (615k/6.11M/47k) · ~$0.90` | v0.7.0 |
| [`#115`](https://github.com/meksico/joda-chess/issues/115) | Unify Phase 5 Woodpecker Method into Single Curriculum Roadmap & Deprecate /woodpecker | Story | P1 - High | 8 | DONE | `10.58M (713k/9.79M/82k) · ~$1.48` | v0.8.0 |
| [`#118`](https://github.com/meksico/JodaChess/issues/118) | **[FEAT] Unified AppTopBar, Global Navigation Menu, 2-Tab Settings & POC Cleanup** | Feature | P1 - High | Σ 13 | DONE | `40.77M (1.94M/38.61M/223k) · ~$5.54` | v0.9.0 |
| [`#119`](https://github.com/meksico/JodaChess/issues/119) | Build 2-Tab SettingsModal, Persist Preferences, Universal ?settings=open, SignIn Cleanup & Etude Deprecation *(Parent: #118)* | Story | P1 - High | 5 | DONE | `26.10M (1.34M/24.62M/133k) · ~$3.65` | v0.9.0 |
| [`#120`](https://github.com/meksico/JodaChess/issues/120) | Roll Out Unified AppTopBar & Global ☰ Menu Across All 14 Screens, Harmonize FatigueBanner & Run 9-Viewport E2E Audit *(Parent: #118)* | Story | P1 - High | 8 | DONE | `14.67M (596k/13.98M/90k) · ~$1.89` | v0.9.0 |
| [`#124`](https://github.com/meksico/JodaChess/issues/124) | **[FEAT] Mobile Portrait Redesign: Remove Forced Landscape, 2-Part Arena Split, Unified Reactions & Portrait Hubs** | Feature | P1 - High | Σ 13 | DONE | — | v0.10.0 |
| [`#125`](https://github.com/meksico/JodaChess/issues/125) | Remove Forced Landscape, Build 2-Part Portrait Split for All 9 Board Arenas, Compact CoachCorner, Status/A-D Strip & Unified Reaction Tray *(Parent: #124)* | Story | P1 - High | 8 | DONE | — | v0.10.0 |
| [`#126`](https://github.com/meksico/JodaChess/issues/126) | Adapt RoadmapView & Non-Board Hub Screens for Portrait and Run Full 17-Spec 9-Viewport E2E Audit *(Parent: #124)* | Story | P1 - High | 5 | DONE | — | v0.10.0 |
| [`#130`](https://github.com/meksico/JodaChess/issues/130) | Optimize Portrait Board Width to Near Full-Bleed (4px Side Gutter & 175px Panel Floor) Across All 9 Arenas *(Refs: #124, #125)* | Story | P1 - High | 2 | DONE | — | v0.10.0 |
| [`#133`](https://github.com/meksico/joda-chess/issues/133) | **[EPIC] JodaChess v0.11.0 MLP Editorial UI Core (Design System, Hub, 3D Roadmap & Minimalist Play Arena)** | Epic | P1 - High | Σ 30 | DONE | `3.04M (256k/2.74M/45k) · ~$0.39` | v0.11.0 |
| [`#134`](https://github.com/meksico/joda-chess/issues/134) | **[FEAT] High-Contrast Editorial Chess Core: Logic Lockdown, 9-Theme 10-Token Design System, Hub (/hub), 3D Zigzag Roadmap & Minimalist Play Arena** *(Parent: #133)* | Feature | P1 - High | Σ 30 | DONE | `3.04M (256k/2.74M/45k) · ~$0.39` | v0.11.0 |
| [`#135`](https://github.com/meksico/joda-chess/issues/135) | Decouple & Lock Down PlayArena and Roadmap Logic into Controller Hooks, Add Hub Stats Domain Helpers & Read-Only ApiPort.listGames *(Parent: #134)* | Story | P1 - High | 5 | DONE | `3.04M (256k/2.74M/45k) · ~$0.39` | v0.11.0 |
| [`#136`](https://github.com/meksico/joda-chess/issues/136) | Build High-Contrast Editorial Design System (Barlow Condensed + Inter, 9-Theme 10-Token Schema, 0px Radius), AppTopBar Variants & EditorialBottomNav *(Parent: #134)* | Story | P1 - High | 5 | DONE | — | v0.11.0 |
| [`#137`](https://github.com/meksico/joda-chess/issues/137) | Build Editorial Hub Dashboard (/hub), Hero 5D Skill Index & Radar Modal, W/D/L Stat Strip, Shield-Clipped Epics Carousel & Root Routing *(Parent: #134)* | Story | P1 - High | 5 | DONE | — | v0.11.0 |
| [`#138`](https://github.com/meksico/joda-chess/issues/138) | Build 3D Perspective Zigzag Isometric Roadmap, Horizon Scroll Effect, Phase 5/6 Progressive Disclosure Drawers & Anti-CRM Cleanup *(Parent: #134)* | Story | P1 - High | 8 | DONE | — | v0.11.0 |
| [`#139`](https://github.com/meksico/joda-chess/issues/139) | Refactor PlayArenaShell & CoachCorner to Minimalist Editorial Layout (Portrait Collapsed Coach + Adaptive Desktop) & Run Full 9x9 MLP E2E Audit *(Parent: #134)* | Story | P1 - High | 5 | DONE | — | v0.11.0 |
| [`#147`](https://github.com/meksico/joda-chess/issues/147) | [BUG] iOS Safari/Chrome 3D Roadmap tiles distort, overlap & hide NEXT badge below 55% scroll threshold *(Parent: #134, Refs: #138)* | Bug | P1 - High | 2 | DONE | — | v0.11.0 |
| [`#150`](https://github.com/meksico/joda-chess/issues/150) | **[EPIC] JodaChess v1.0.0 Full 16-Screen MLP Editorial UI & Contract-Locked Rollout** | Epic | P1 - High | Σ 39 | DONE | `4.29M (306k/3.93M/56k) · ~$0.53` | v1.0.0 |
| [`#151`](https://github.com/meksico/joda-chess/issues/151) | **[FEAT] Shared Editorial Layout Shells, Geometry Invariants & 2-Screen Live Pilot** *(Parent: #150)* | Feature | P1 - High | Σ 13 | DONE | `4.29M (306k/3.93M/56k) · ~$0.53` | v1.0.0 |
| [`#152`](https://github.com/meksico/joda-chess/issues/152) | Extract Shared EditorialArenaShell, EditorialPageShell, EditorialPrimitives & Geometry E2E Helper (Zero Visual Regression on Hub/Roadmap/Play) *(Parent: #151)* | Story | P1 - High | 5 | DONE | `4.29M (306k/3.93M/56k) · ~$0.53` | v1.0.0 |
| [`#153`](https://github.com/meksico/joda-chess/issues/153) | Live 2-Screen Editorial Pilot: Migrate LessonCardRunner (Screen 05) & ScorecardViewShell + SelfReviewPanel (Screen 13) + Visual Checkpoint *(Parent: #151)* | Story | P1 - High | 8 | DONE | — | v1.0.0 |
| [`#154`](https://github.com/meksico/joda-chess/issues/154) | **[FEAT] Curriculum Board Arenas Editorial Rollout (7 Arenas via EditorialArenaShell)** *(Parent: #150)* | Feature | P1 - High | Σ 13 | DONE | — | v1.0.0 |
| [`#155`](https://github.com/meksico/joda-chess/issues/155) | Migrate Phase 1–3 Board Arenas (MiniGameArena, PuzzleArena, HybridPracticeRunner — Screens 06, 07, 08) onto EditorialArenaShell *(Parent: #154)* | Story | P1 - High | 5 | DONE | — | v1.0.0 |
| [`#156`](https://github.com/meksico/joda-chess/issues/156) | Migrate Phase 4–6 & Vault Board Arenas (ImbalanceTagger, Woodpecker, LessonExam, MistakeVault — Screens 09, 10, 11, 12) onto EditorialArenaShell *(Parent: #154)* | Story | P1 - High | 8 | DONE | — | v1.0.0 |
| [`#157`](https://github.com/meksico/joda-chess/issues/157) | **[FEAT] Auth, Profile, Admin, Shared Overlays & Full 16-Screen v1.0.0 GA Audit** *(Parent: #150)* | Feature | P1 - High | Σ 13 | DONE | — | v1.0.0 |
| [`#158`](https://github.com/meksico/joda-chess/issues/158) | Migrate SignInView (Screen 01), SettingsModal, Move12CheckInModal & Shared Overlays to Editorial Contract *(Parent: #157)* | Story | P1 - High | 5 | DONE | — | v1.0.0 |
| [`#159`](https://github.com/meksico/joda-chess/issues/159) | Migrate Profile & Admin Pages (BadgeCabinetView, AnnotatedDiaryView, AdminFeedbackShell — Screens 14, 15, 16) onto EditorialPageShell *(Parent: #157)* | Story | P1 - High | 5 | DONE | — | v1.0.0 |
| [`#160`](https://github.com/meksico/joda-chess/issues/160) | Full 16-Screen × 9-Viewport × 9-Theme Editorial Geometry Audit, Fresh Lookbook Refresh & v1.0.0 GA Release *(Parent: #157)* | Story | P1 - High | 3 | DONE | — | v1.0.0 |
| [`#171`](https://github.com/meksico/joda-chess/issues/171) | **[FEAT] Unified Backdrop Modals & Finger-Friendly Touch Ergonomics Across All 11 Overlays** | Feature | P1 - High | Σ 8 | DONE | — | v1.1.0 |
| [`#172`](https://github.com/meksico/joda-chess/issues/172) | Build Shared EditorialModal Primitive, Topmost Escape Guard, Touch Tokens & Migrate Core Modals (Settings, Move12, Hub Radar) *(Parent: #171)* | Story | P1 - High | 3 | DONE | — | v1.1.0 |
| [`#173`](https://github.com/meksico/joda-chess/issues/173) | Convert All 8 Floating Popovers & Drawers (Streak, Account Menu, Play Mode, 4 Roadmap Overlays, Coach Reactions) to Backdrop Modals & Run 9x9 Touch E2E Audit *(Parent: #171)* | Story | P1 - High | 5 | DONE | — | v1.1.0 |
| [`#176`](https://github.com/meksico/joda-chess/issues/176) | Build Dynamic Geometric SkillIndexClashCard Hero Enhancement Across All 9 Themes | Story | P1 - High | 3 | DONE | — | v1.2.0 |
| [`#177`](https://github.com/meksico/joda-chess/issues/177) | **[FEAT] Replace All Colored Emojis with Self-Hosted Flaticon UIcons 4.0.0 (Thin Straight fi-ts-*) Across JodaChess (REQ-UX-017)** | Feature | P1 - High | Σ 8 | DONE | — | v1.3.0 |
| [`#178`](https://github.com/meksico/joda-chess/issues/178) | Bundle Self-Hosted Flaticon UIcons 4.0.0 Thin Straight Asset, Build Typed `<UiIcon />` Primitive, CSS Alignment & Segmented Toggle Icon Slot *(Parent: #177)* | Story | P1 - High | 3 | DONE | — | v1.3.0 |
| [`#179`](https://github.com/meksico/joda-chess/issues/179) | Migrate All Colored Emojis (Nav, Overlays, Arenas & All 32 Trophy Badges) to `<UiIcon />`, Add `44px` Flaticon Attribution, Anti-Emoji Gate & 9x9 E2E Audit *(Parent: #177)* | Story | P1 - High | 5 | DONE | — | v1.3.0 |
| [`#184`](https://github.com/meksico/joda-chess/issues/184) | **[FEAT] Illustrated 9-Theme Curriculum Epic Tiles on Hub Dashboard (REQ-UX-018)** | Feature | P1 - High | Σ 7 | DONE | — | v1.4.0 |
| [`#185`](https://github.com/meksico/joda-chess/issues/185) | Slice 54 Transparent 9-Theme Epic Crest WebP Assets (472x422), Design Reference & Cold-Start Handoff Package *(Parent: #184)* | Story | P1 - High | 2 | DONE | — | v1.4.0 |
| [`#186`](https://github.com/meksico/joda-chess/issues/186) | Implement Illustrated 9-Theme `<EpicShieldCard />` with Split Chevron Ribbon, Reactive Theme Hook & 9x9 E2E Audit in `HubView` *(Parent: #184)* | Story | P1 - High | 5 | DONE | — | v1.4.0 |
| [`#193`](https://github.com/meksico/joda-chess/issues/193) | Add Seamless 9-Theme Vector Topographic Map Background to `RoadmapZigzagMap` | Story | P1 - High | 3 | DONE | — | v1.5.0 |
| [`#196`](https://github.com/meksico/joda-chess/issues/196) | Replace SVG Roadmap Topographic Backdrop with Seamless 9-Theme WebP Alpha Mask *(Refs: #193)* | Story | P1 - High | 3 | DONE | — | v1.5.1 |
| [`#199`](https://github.com/meksico/joda-chess/issues/199) | **[FEAT] Interactive Chessboard Drag-and-Drop Lift, Invalid-Drop Move Guides & Opponent Move Animation (REQ-UX-020)** | Feature | P1 - High | Σ 5 | DONE | — | v1.6.0 |
| [`#200`](https://github.com/meksico/joda-chess/issues/200) | Implement ChessBoard Pointer Drag-and-Drop Lift, Touch Target Halo & Invalid-Drop Move-Guide Arrows *(Parent: #199)* | Story | P1 - High | 3 | DONE | — | v1.6.0 |
| [`#201`](https://github.com/meksico/joda-chess/issues/201) | Implement Smooth Opponent Move Glide Animation (Castling & Reduced Motion) Across All 9 Arenas *(Parent: #199, Depends on: #200)* | Story | P1 - High | 2 | DONE | — | v1.6.0 |

---

## 4. Notes & Conventions
- All leaf stories conform to the AI-aware Fibonacci scale (`1, 2, 3, 5, 8 SP`, max `8 SP` per story).
- Story Point totals on Features and Epics (`Σ <N>`) roll up strictly from child leaf stories (no double-counting).
