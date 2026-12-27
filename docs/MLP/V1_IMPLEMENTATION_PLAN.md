# Implementation Plan — JodaChess `v1.0.0` Full 16-Screen MLP Editorial UI

> **Status:** **TICKETED & READY (`#150`–`#160`, `39 SP`)** — start any new session with **`"please do next dev item"`** to pick up Story 1 (`#152`) automatically.  
> **Milestone:** [`v1.0.0` (`#12`)](https://github.com/meksico/joda-chess/milestone/12) · **Epic:** [`#150`](https://github.com/meksico/joda-chess/issues/150)  
> **Locked Contract:** [`docs/MLP/UI_CONTRACT.md`](./UI_CONTRACT.md) *(always overrides AI mockups)* · **Lookbook:** [`docs/MLP/base-screens-lookbook.html`](./base-screens-lookbook.html)

---

## 1. Goal & Anti-Drift Strategy

Scale JodaChess's live High-Contrast Editorial Chess system (`v0.11.5`: Hub `02`, 3D Roadmap `03`, Play Arena `04`) across all **16 base screens + shared overlays** with **zero drift in board style, font weights, or element heights**.

Instead of throwaway prototypes or trusting AI mockup pixels:
1. **Lock metrics in code:** Extract `--ed-*` CSS tokens and shared `EditorialArenaShell` / `EditorialPageShell` / `EditorialPrimitives` from live `v0.11.5`.
2. **Prove on 2 real screens first:** Migrate 1 board arena (`LessonCardRunner` `05`) + 1 non-board page (`ScorecardViewShell` `13`) and verify live screenshots before scaling out.
3. **Enforce mechanically:** Add `EDITORIAL_CONTRACT_SCREENS` (`scripts/quality_check.py`) and `assertEditorialContract()` (`frontend/e2e/navHelpers.ts`) so every migrated screen stays mathematically locked across 9 viewports × 9 themes.

---

## 2. Rollout Architecture

```mermaid
flowchart TB
  subgraph Contract["LOCKED SOURCE OF TRUTH (UI_CONTRACT.md + v0.11.5)"]
    TOK["index.css (--ed-* heights, 0px radius) + boardThemes.ts (9x10 tokens)"]
    CB["ChessBoard.tsx (216x324 satin WebP + Tray/Slab)"]
    BAR["AppTopBar.tsx + EditorialBottomNav.tsx"]
  end

  subgraph F1["Feature #151 — Shells & 2-Screen Pilot (13 SP)"]
    S1["#152: EditorialArenaShell, EditorialPageShell & Primitives (5 SP)"]
    S2["#153: Pilot — LessonCard (05) + Scorecard/Review (13) (8 SP)"]
  end

  subgraph F2["Feature #154 — 7 Board Arenas (13 SP)"]
    S3["#155: MiniGame (06), Puzzle (07), HybridEndgame (08) (5 SP)"]
    S4["#156: Imbalance (09), Woodpecker (10), Exam (11), Vault (12) (8 SP)"]
  end

  subgraph F3["Feature #157 — Auth, Profile, Admin & GA (13 SP)"]
    S5["#158: SignIn (01) + Settings/Move12/Fatigue/Toast Overlays (5 SP)"]
    S6["#159: Badges (14), Diary (15), Admin (16) (5 SP)"]
    S7["#160: 16x9x9 Geometry Audit, Lookbook Refresh & v1.0.0 GA (3 SP)"]
  end

  Contract --> S1 --> S2
  S2 --> S3 --> S4
  S2 --> S5 --> S6 --> S7
  S4 --> S7
```

---

## 3. WBS Story Sequence (`39 SP` Total · `0.12.0` → `1.0.0`)

| # | Issue | Story | SP | SemVer | Screens Covered | Gate |
| :---: | :---: | :--- | :---: | :---: | :--- | :--- |
| **1** | [`#152`](https://github.com/meksico/joda-chess/issues/152) | Shared Editorial Shells, Primitives & E2E Helper | `5` | `0.12.0` | `02`, `03`, `04` (0 visual diff) | `--ed-*` tokens, `EDITORIAL_CONTRACT_SCREENS` (3/16), `assertEditorialContract()` |
| **2** | [`#153`](https://github.com/meksico/joda-chess/issues/153) | Live 2-Screen Editorial Pilot + Visual Checkpoint | `8` | `0.12.1` | `05`, `13` (+ `19` Review tab) | Pilot PNGs refreshed in `docs/MLP/screenshots/`, 5/16 locked |
| **3** | [`#155`](https://github.com/meksico/joda-chess/issues/155) | Phase 1–3 Board Arenas Rollout | `5` | `0.12.2` | `06`, `07`, `08` | Dual-rule / `hold_draw` / `EG-3.3.6` intact, 8/16 locked |
| **4** | [`#156`](https://github.com/meksico/joda-chess/issues/156) | Phase 4–6 & Vault Board Arenas Rollout | `8` | `0.12.3` | `09`, `10`, `11`, `12` | Imbalance / Woodpecker / 24-pt Exam / Vault intact, 12/16 locked |
| **5** | [`#158`](https://github.com/meksico/joda-chess/issues/158) | Sign-In Gate & Shared Overlays Alignment | `5` | `0.12.4` | `01` (+ `17` Settings, Move12, Fatigue, Toast) | Auth/overlay flows intact, 13/16 locked |
| **6** | [`#159`](https://github.com/meksico/joda-chess/issues/159) | Profile & Admin Editorial Pages Rollout | `5` | `0.12.5` | `14`, `15`, `16` | Filters/pagination/RBAC intact, **16/16 locked** |
| **7** | [`#160`](https://github.com/meksico/joda-chess/issues/160) | Full 16×9×9 GA Audit & Lookbook Refresh | `3` | **`1.0.0`** | All 16 + 4 bonus | `EDITORIAL_CONTRACT_SCREENS == REQUIRED_THEME_SCREENS`, full E2E green |

---

## 4. Cold-Start Runbook (`"please do next dev item"`)

Every GitHub story (`#152`–`#160`) is self-contained with inline live screenshots, IA mockup references, the Anti-Drift precedence block, and acceptance criteria:

1. Check `WBS.md` Section 1 for the top `READY` story (`#152` first).
2. Read `docs/MLP/UI_CONTRACT.md`, this plan, and the target GitHub issue (`gh issue view <ID>`).
3. Start telemetry: `python3 ~/.gemini/config/roles/dev/skills/wbs-telemetry/scripts/wbs_token_meter.py start --issue <ID>` and set label `status:in-progress`.
4. Implement UI migration inside the shared shells without changing game logic, backend endpoints, or Firestore schemas.
5. Run full gates:
   ```bash
   .venv/bin/python scripts/quality_check.py && .venv/bin/pytest backend/tests -q
   cd frontend && npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e
   ```
6. Bump unified SemVer across all 6 canonical files, sync `SRS.md`/`WBS.md`/`CHANGELOG.md`, run `wbs_token_meter.py finish --issue <ID> --sp <SP> --work-type feature`, merge PR via `gh pr merge --merge --delete-branch`, advance `WBS.md` Active Target, mark issue `status:done`, and fast-forward local `main`.
