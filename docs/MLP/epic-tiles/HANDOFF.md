# Cold-Start Handoff — Illustrated 9-Theme Curriculum Epic Tiles (`v1.4.0` · `REQ-UX-018`)

**Parent Feature:** [`#184`](https://github.com/meksico/joda-chess/issues/184) · **Milestone:** `v1.4.0` (`Σ 7 SP`)
**Completed Asset Prep:** Story 1 [`#185`](https://github.com/meksico/joda-chess/issues/185) (`2 SP`, `DONE`)
**Next Cold-Start Target:** Story 2 [`#186`](https://github.com/meksico/joda-chess/issues/186) (`5 SP`, `READY`, SemVer `1.3.0 → 1.4.0`)
**Visual Target:** [`./design-reference-forest.jpg`](./design-reference-forest.jpg)
**Editorial Contract:** [`../UI_CONTRACT.md`](../UI_CONTRACT.md)

---

## 1. Confirmed Design Decisions (Locked — Do Not Re-Ask)

1. **Flat horizontal bottom cut:** All 54 WebP crests already crop off the lower hexagon V-point cleanly (`y=322..744` Row 1, `y=1299..1721` Row 2) so gable roofs and flat bases sit flush above the ribbon (`1:1` with `design-reference-forest.jpg`).
2. **Strict `0px` border-radius:** Sharp `0px` corners on progress bars, split swallowtail ribbon flags, and shield polygon body. `assertEditorialContract` stays locked with zero carve-outs.
3. **Placement & states:** `HubView` horizontal carousel only. All 6 epic cards stay vibrant like the reference (no locked dimming, zero backend or `useHubController.ts` logic changes).
4. **Git hygiene:** Only the 54 WebP crests are committed (`frontend/public/epic-tiles/<theme>/phase_<1..6>.webp`). Raw `39 MB` source PNGs stay local and gitignored via `docs/MLP/epic-tiles/*.png`.

---

## 2. Verified 54-Asset Inventory (`1,899.8 KB` Total)

Generated and alpha-verified by [`scripts/slice_epic_tiles.py`](../../../scripts/slice_epic_tiles.py) (`ffmpeg` `libwebp -lossless 0 -quality 88 -compression_level 6 -pix_fmt yuva420p` or `bgra` fallback):

- **Output directory:** `frontend/public/epic-tiles/<theme>/phase_<1..6>.webp` (`54` files)
- **Dimensions:** `472 × 422` px RGBA (`~2.6×` Retina for `166–182px` cards)
- **Measured total size:** `1,899.8 KB` (`~35.2 KB` average per crest)
- **Verification passed:** `RIFF....WEBP` magic bytes, decoded `472×422×4` RGBA buffer, exterior top corners `(2, 2)` and `(469, 2)` `alpha == 0`, lower crest center `(236, 415)` `alpha == 255`.
- **Visual spot-checks passed:** `forest/phase_1.webp`, `forest/phase_5.webp`, `sand/phase_6.webp`, `obsidian/phase_2.webp` (flat clean bottom cut, zero clipped artwork, clean colored outlines without white halos).

### Source PNG → Theme Mapping (Gitignored Locally)

| Source PNG (`docs/MLP/epic-tiles/`) | `BoardThemeId` |
| :--- | :--- |
| `Gemini_Generated_Image_47f0d9b58938c3f7.png` | `sand` |
| `Gemini_Generated_Image_83a20bee9e5c062d.png` | `monochrome` |
| `Gemini_Generated_Image_b0120c2148b4dec7.png` | `lavender` |
| `Gemini_Generated_Image_b2b9bac21ef54819.png` | `forest` |
| `Gemini_Generated_Image_b39dba12a3531d54.png` | `nordic` |
| `Gemini_Generated_Image_bec61e1916c2aef9.png` | `walnut` |
| `Gemini_Generated_Image_d2ded8f7698c2e04.png` | `berry` |
| `Gemini_Generated_Image_d681c678b5b4f1f3.png` | `ochre` |
| `Gemini_Generated_Image_dc13c551c30f0efe.png` | `obsidian` |

### Crop Coordinates (`472 × 422` Uniform)

- `phase_1`: `x=86, y=322`
- `phase_2`: `x=628, y=322`
- `phase_3`: `x=1170, y=322`
- `phase_4`: `x=86, y=1299`
- `phase_5`: `x=628, y=1299`
- `phase_6`: `x=1170, y=1299`

---

## 3. 9-Theme Ribbon Token Table (WCAG AAA Verified)

Add these 3 custom properties to `:root` (default `forest`) and all 9 `[data-board-theme="..."]` blocks in `frontend/src/index.css`:

| Theme | `--epic-ribbon-elo-bg` | `--epic-ribbon-elo-ink` | Contrast (`elo`) | `--epic-ribbon-fold` |
| :--- | :---: | :---: | :---: | :---: |
| `sand` | `#2B4B45` | `#F4F1EA` | `8.48:1` | `#9B7A2C` |
| `forest` | `#B7CEBC` | `#172A1A` | `9.09:1` | `#1D4223` |
| `nordic` | `#BDD4E7` | `#122334` | `10.44:1` | `#173B5B` |
| `lavender` | `#D0C3E8` | `#231436` | `10.33:1` | `#3C1B63` |
| `walnut` | `#D8C7B4` | `#2B1B12` | `10.05:1` | `#4B2B15` |
| `monochrome` | `#D6D6D6` | `#111111` | `12.99:1` | `#000000` |
| `ochre` | `#DFCE98` | `#2E2208` | `9.95:1` | `#543803` |
| `berry` | `#E0BECB` | `#2D1420` | `10.06:1` | `#5F1934` |
| `obsidian` | `#2E3238` | `#F1F3F5` | `11.59:1` | `#9BA3AE` |

The left phase flag uses existing `var(--accent)` background and `var(--accent-ink)` text (`>= 6.68:1` across all 9 themes).

---

## 4. Story 2 (`#186`) Component & CSS Spec

### Files to Create / Modify
1. **`[MODIFY] frontend/src/shared/boardThemes.ts`**
   - Export `EPIC_TILE_PHASE_ORDERS = [1, 2, 3, 4, 5, 6] as const`, `EpicTilePhaseOrder`, `EPIC_TILE_WIDTH = 472`, `EPIC_TILE_HEIGHT = 422`.
   - Export `getEpicTileUrl(theme: BoardThemeId, phaseOrder: number): string` returning `/epic-tiles/${theme}/phase_${clamped}.webp`.
2. **`[NEW] frontend/src/hooks/useBoardTheme.ts` + `useBoardTheme.test.ts`**
   - Reads initial value from `document.documentElement.dataset.boardTheme` (validated via `isBoardThemeId`), falling back to `readBoardTheme()`.
   - Subscribes to `subscribeBoardStylePreference((pref) => setTheme(pref.theme))`.
   - Attaches a `MutationObserver` on `document.documentElement` (`attributes: true, attributeFilter: ['data-board-theme']`) so Playwright E2E direct `dataset.boardTheme` mutations also switch `<img src>` immediately.
   - Cleans up both subscription and observer on unmount.
3. **`[NEW] frontend/src/components/EpicShieldCard.tsx` + `EpicShieldCard.test.tsx`**
   - Exports `EpicShieldCard` and `EpicShieldCardSkeleton`.
   - Outer `<button type="button" data-phase-id={epic.phaseId} data-epic-theme={theme} className="editorial-shield-card">` must have **no `clip-path`** (prevents clipping `:focus-visible` outline and `4px` ribbon overhangs).
   - Inside `<button>`:
     1. `.editorial-shield-card__art-wrap` -> `<img className="editorial-shield-card__art" src={getEpicTileUrl(theme, epic.order)} width={472} height={422} alt="" decoding="async" />`
     2. `.editorial-shield-card__ribbon` -> left flag `.editorial-shield-card__ribbon-phase` (`PHASE N` / `ЕТАП N`) + right flag `.editorial-shield-card__ribbon-elo.editorial-tabular` (`0–800`) + `::before` / `::after` `4×5px` dark fold triangles using `--epic-ribbon-fold`.
     3. `.editorial-shield-card__body-frame` -> `.editorial-shield-card__inner` (V-bottom `clip-path`, `1.5px` `--border-strong`, `.editorial-display` title, 3-line clamped summary, sharp `0px` progress bar).
4. **`[MODIFY] frontend/src/components/HubView.tsx` + `HubView.test.tsx`**
   - Call `const boardTheme = useBoardTheme();` and render `<EpicShieldCard />` / `<EpicShieldCardSkeleton />`.
   - Keep `useHubController.ts`, routing, `SkillIndexClashCard`, KPI strip, and `AI SPARRING` CTA untouched.
5. **`[MODIFY] frontend/src/index.css`**
   - Add 3 `--epic-ribbon-*` tokens in `:root` and all 9 `[data-board-theme="..."]` blocks.
   - Replace `.editorial-shield-card*` styles with the 3-layer anatomy:
     - `.editorial-epics-track`: `gap: 4px; padding: 2px 0 6px;`
     - `.editorial-shield-card`: `flex: 0 0 182px; padding: 0 4px; background: transparent; border: 0; text-align: left; cursor: pointer;` (`hover`: `translateY(-2px)`, disabled under `prefers-reduced-motion: reduce`).
     - `.editorial-shield-card__art-wrap`: `margin: 0 4px 3px; line-height: 0;`
     - `.editorial-shield-card__art`: `width: 100%; height: auto; aspect-ratio: 472 / 422; object-fit: contain; pointer-events: none; user-select: none;`
     - `.editorial-shield-card__ribbon`: `height: 22px; z-index: 2;` with split chevron `clip-path` flags and `4×5px` fold triangles.
     - `.editorial-shield-card__body-frame`: `margin: -22px 4px 0; padding: 0 1.5px 1.5px; background: var(--border-strong); clip-path: polygon(0 0, 100% 0, 100% calc(100% - 24px), 50% 100%, 0 calc(100% - 24px));`
     - `.editorial-shield-card__inner`: `min-height: 162px; padding: 30px 10px 32px; background: var(--surface); color: var(--ink); clip-path: polygon(0 0, 100% 0, 100% calc(100% - 23px), 50% 100%, 0 calc(100% - 23px));`
     - Responsive overrides: `@media (max-width: 350px)` -> `flex-basis: 162px`, `@media (max-height: 430px)` -> `flex-basis: 164px`.
6. **`[MODIFY] frontend/src/shared/boardThemes.test.ts`**
   - Assert all 54 WebP files exist on disk with valid `RIFF....WEBP` magic bytes.
   - Assert `getEpicTileUrl()` mapping & clamping.
   - Assert all 9 `[data-board-theme="..."]` blocks define `--epic-ribbon-elo-bg`, `--epic-ribbon-elo-ink`, and `--epic-ribbon-fold` with `wcagContrast(eloInk, eloBg) >= 4.5`.
7. **`[MODIFY] frontend/e2e/pwa-layout-routing.spec.ts`**
   - Inside the 9-theme × 9-viewport Hub audit: assert all 6 `img.editorial-shield-card__art` load (`complete && naturalWidth === 472 && naturalHeight === 422`) with exact `/epic-tiles/${meta.id}/phase_${n}.webp` URL, WCAG AA `>= 4.5:1` on both ribbon halves, `0px` border-radius everywhere, and zero horizontal/vertical overflow.
8. **Docs, Telemetry & SemVer `1.3.0 → 1.4.0`**
   - Add `REQ-UX-018`, Revision History entry, and update `Status:` header in `SRS.md`.
   - Add §8 (`Illustrated 9-Theme Curriculum Epic Tiles`) to `docs/MLP/UI_CONTRACT.md`.
   - Update `CHANGELOG.md`, `WBS.md`, and bump all 6 SemVer files (`pyproject.toml`, `backend/src/jodachess/__init__.py`, `.env.example`, `frontend/package.json`, `frontend/src/shared/version.ts`, `SRS.md`).
   - Run `wbs_token_meter.py start --issue 186 --conversation <CONV_ID>` and `finish --issue 186 --sp 5 --work-type story`.

---

## 5. Verification Checklist for Story 2 (`#186`)

```bash
.venv/bin/python scripts/quality_check.py
.venv/bin/pytest backend/tests
cd frontend && npm run typecheck && npm run lint && npm run test && npm run build
cd frontend && npx playwright test e2e/pwa-layout-routing.spec.ts e2e/mlp-editorial-core.spec.ts e2e/full-app-theme-audit.spec.ts
```

Plus visual screenshot verification of `/hub` in `forest`, `sand`, `obsidian`, and `monochrome` (mobile `390×844` / `320×568` SE + desktop `1280×800`).
