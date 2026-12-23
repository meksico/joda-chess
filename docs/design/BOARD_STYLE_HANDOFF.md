# JodaChess — Chess Board & Pieces Visual Style Handoff

> **Status:** Approved design baseline ready for dev planning (`frontend/` and `backend/` untouched).  
> **Scope:** **Chess board and pieces visual style ONLY.** Do **not** redesign the surrounding JodaChess HUD, Coach's Corner, navigation, or `PortraitGuard` in this work item.

---

## 1. Golden Reference Files (Source of Truth)

| Asset | Path | Purpose |
| :--- | :--- | :--- |
| **Interactive Golden Lookbook** | [`docs/design/chessboard-style-lookbook.html`](./chessboard-style-lookbook.html) | Live offline preview of all 9 board themes, 3D Framed Tray vs. Frameless Slab, backdrop tests (`#0f172a` / mood / `#000`), and all 12 approved figurines. |
| **Approved Contact Sheet** | [`docs/design/pieces/source/contact_sheet_approved.png`](./pieces/source/contact_sheet_approved.png) | Visual QA target showing Pawn square fit, full 360° shadows, and uniform `#111318` outer contour. |
| **12 Production WebP Sprites** | [`docs/design/pieces/luxury-satin/`](./pieces/luxury-satin/) | Exact approved `216×324` transparent sprites (`wK..wP.webp`, `bK..bP.webp`). Copy directly to `frontend/public/pieces/luxury-satin/`. |
| **Master Source Sheet** | [`docs/design/pieces/source/chess_set_sprite_sheet_v3.jpg`](./pieces/source/chess_set_sprite_sheet_v3.jpg) | Unprocessed 1344×756 chroma-green 3D satin master render. |
| **Deterministic Baker Script** | [`docs/design/pieces/bake_luxury_sprites.mjs`](./pieces/bake_luxury_sprites.mjs) | Reproduces all 12 WebPs with identical scaling, stroke, and shadow constants. |

---

## 2. Non-Negotiable Visual Quality Contract

To preserve 100% of the approved look and feel during React/Tailwind implementation:

1. **Pre-baked Luxury 3D Satin WebPs ONLY:** Render `<img src="/pieces/luxury-satin/{code}.webp" />` (`wK..wP`, `bK..bP`). Never substitute Unicode glyphs (`♔♕♖`) or flat/cartoon SVG vectors.
2. **Exact Seating & Foreshortened Proportions:**
   - Sprites are baked at **`216×324`** (`bottomY = 288`, `scaleX = 0.94`, `scaleY = 0.82`) so natural height ratios stay intact.
   - Use **`.piece-wrap--luxury { position: absolute; left: 50%; bottom: -6%; width: 94%; height: auto; transform: translateX(-50%); pointer-events: none; z-index: 12; }`**
   - Result: **Pawns fit 100% inside their square** (`~10%` top margin), Rooks kiss the top border, and rank-8 King crosses gently overhang the top bezel.
   - Selected lift: `transform: translateX(-50%) translateY(-14%) scale(1.06); filter: drop-shadow(0 12px 10px rgba(0,0,0,0.34));`
3. **Approved Contour & 360° Full-Base Shadow (Already Baked In):**
   - Outer silhouette stroke: circular Euclidean contour `R = 4.5px`, `#111318`, anti-aliased — zero internal cartoon ink lines.
   - Base shadow: **symmetric full-360° Gaussian puddle** (`blur(9.5px)` + `blur(4.5px)` AO seam) centered on the true pedestal disc (`dx = 0`) so pieces stand solidly flat (never front-edge-offset!). Do **not** add an extra CSS `drop-shadow` on unselected pieces.
4. **Satin Pillowed Tiles (Never Flat Hex):** Keep the subtle `radial-gradient` highlight + edge vignette on every light/dark square.
5. **Two Authentic Board Construction Modes:**
   - **3D Framed Tray (default for themes 2–9):** Beveled outer frame (`--frame-bg`), `10px` top/right rim, thin subtle outer coordinate rails (`1..8` left, `a..h` bottom, `--coord-color`), recessed inner shadow on the grid well (`inset 0 2px 5px rgba(0,0,0,0.42)`), `8–10px` darkened 3D front slab lip (`--frame-lip`), and soft floating shadow.
   - **Frameless 3D Slab (default option for `sand`):** No outer bezel, column-aligned alternating 3D bottom lip (`--lip-light` / `--lip-dark`), and soft drop shadow.
6. **Overhang Layering & Stacking (`overflow: visible`):**
   - Grid & square buttons MUST use `overflow: visible` (never `overflow: hidden`) so overhanging crowns and base shadows are never clipped.
   - Z-index stack:
     - Row square button: `(rowIdx + 1) * 10` (`+5` when selected) so lower ranks layer cleanly in front of upper ranks.
     - Last-move tint: `z-index: 2` · Selection highlight: `z-index: 3` · Danger halo: `z-index: 4`
     - Luxury figurine `<img>`: `z-index: 12`
     - Legal move dot / capture ring: `z-index: 20`
     - Piece value badge: `z-index: 90`
     - `BoardArrowsOverlay` SVG arrows: `z-index: 120` (mounted **inside** the inner `.cb-grid-well` only!)
     - A/D inspector pill: `z-index: 150`

---

## 3. Exact Copy-Paste 9-Theme CSS Token Table

| Theme ID | Label | Ref | Default Build | `--sq-light-grad` | `--sq-dark-grad` | `--frame-bg` | `--frame-lip` | `--frame-void` | `--coord-color` | `--lip-light` / `--lip-dark` |
| :--- | :--- | :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `sand` | Classic Sand | IMG 0–1 | `slab` | `radial-gradient(circle at 50% 42%, #fff2c6 0%, #f7e6b6 72%, #e8d49e 100%)` | `radial-gradient(circle at 50% 42%, #d9c28a 0%, #d0b67e 72%, #bfa46c 100%)` | `#5b4f39` | `#3c3324` | `#4a3f2d` | `rgba(242,228,194,0.80)` | `#c0af84` / `#9c895e` |
| `forest` | Botanical Forest | IMG 2 | `tray` | `radial-gradient(circle at 50% 42%, #faf8e4 0%, #f3f1d8 72%, #e5e3c4 100%)` | `radial-gradient(circle at 50% 42%, #88a769 0%, #7a985c 72%, #68854b 100%)` | `#322d2a` | `#1c1b19` | `#292724` | `rgba(212,210,200,0.76)` | `#bcb99c` / `#4f6938` |
| `nordic` | Nordic Slate | IMG 3 | `tray` | `radial-gradient(circle at 50% 42%, #f1f0dc 0%, #e7e6cf 72%, #d8d7bd 100%)` | `radial-gradient(circle at 50% 42%, #628bb0 0%, #527a9e 72%, #436788 100%)` | `#2c445c` | `#1c2d3e` | `#263c52` | `rgba(178,204,228,0.82)` | `#bfbea5` / `#375470` |
| `lavender` | Royal Lavender | IMG 4 | `tray` | `radial-gradient(circle at 50% 42%, #ededfa 0%, #e2e1f3 72%, #d2d1e8 100%)` | `radial-gradient(circle at 50% 42%, #a68fc4 0%, #947cb5 72%, #8269a6 100%)` | `#4b1d78` | `#280944` | `#3d1564` | `rgba(214,196,238,0.82)` | `#b9b7d4` / `#6d548e` |
| `walnut` | Warm Walnut | IMG 5 | `tray` | `radial-gradient(circle at 50% 42%, #f8e4c4 0%, #f1d9b4 72%, #e3c69b 100%)` | `radial-gradient(circle at 50% 42%, #c49872 0%, #b68a64 72%, #a37852 100%)` | `#5c4134` | `#33211b` | `#4a3328` | `rgba(226,205,186,0.80)` | `#c6ab83` / `#835e3f` |
| `monochrome` | Monochrome | IMG 6 | `tray` | `radial-gradient(circle at 50% 42%, #f5f5f5 0%, #ececec 72%, #dcdcdc 100%)` | `radial-gradient(circle at 50% 42%, #ababab 0%, #9c9c9c 72%, #8a8a8a 100%)` | `#626262` | `#3c3c3c` | `#4d4d4d` | `rgba(224,224,224,0.82)` | `#c1c1c1` / `#707070` |
| `ochre` | Honey Ochre | IMG 7 | `tray` | `radial-gradient(circle at 50% 42%, #fff6cc 0%, #f9edba 72%, #ebdca0 100%)` | `radial-gradient(circle at 50% 42%, #d5a944 0%, #ca9d38 72%, #b68924 100%)` | `#7a5c12` | `#473100` | `#62490c` | `rgba(236,214,152,0.84)` | `#cbbd84` / `#916c1c` |
| `berry` | Rose Berry | IMG 8 | `tray` | `radial-gradient(circle at 50% 42%, #fff0f5 0%, #fae3ec 72%, #edd0dc 100%)` | `radial-gradient(circle at 50% 42%, #df8ca8 0%, #d57f9c 72%, #bf6886 100%)` | `#742d4d` | `#4a1a30` | `#5a213b` | `rgba(242,194,212,0.84)` | `#d2b1be` / `#9d506b` |
| `obsidian` | Obsidian Slate | IMG 9 | `tray` | `radial-gradient(circle at 50% 42%, #c2c5ca 0%, #b4b7bc 72%, #a1a5aa 100%)` | `radial-gradient(circle at 50% 42%, #767a80 0%, #6a6d73 72%, #595c62 100%)` | `#232426` | `#101112` | `#191a1c` | `rgba(164,168,174,0.78)` | `#84878d` / `#44464b` |

Recommended default in JodaChess dark shell (`#0f172a`): **`forest` (Botanical Forest)** or **`nordic` (Nordic Slate)** in **`tray`** mode, with theme + frame switcher persisted in `localStorage` (optional later sync to `PATCH /api/me`).

---

## 4. JodaChess Codebase Integration Map & Pitfalls

### Primary Files to Touch in Dev Session
- `frontend/public/pieces/luxury-satin/*.webp` — copy all 12 approved WebPs (add `<link rel="preload" as="image">` or preload helper so first move never flickers).
- `frontend/src/index.css` — add the 9 `[data-board-theme="..."]` token blocks and `.cboard--tray` / `.cboard--slab` / `.piece-wrap--luxury` styles.
- `frontend/src/shared/boardThemes.ts` *(new small module)* — typed `BOARD_THEME_IDS`, `BOARD_FRAME_MODES`, metadata, and `localStorage` persistence helper.
- `frontend/src/components/ChessBoard.tsx` — single shared board component used by **all 8 arenas**:
  - `PlayArenaShell.tsx`, `MiniGameArena.tsx`, `PuzzleArena.tsx`, `HybridPracticeRunner.tsx`, `ImbalanceTaggerArena.tsx`, `LessonExamArena.tsx`, `MistakeVaultView.tsx`, `WoodpeckerArena.tsx`.
- `frontend/src/components/SettingsModal.tsx` (or Visual Aids popover) — compact board theme (9 swatches) + frame style (`Tray` / `Slab`) selector. (Keep zero unintended HUD redesign!)
- `SRS.md`, `CHANGELOG.md`, `WBS.md` — add `REQ-*` requirement entry, bump SemVer, log telemetry via `wbs_token_meter.py`.

### Critical E2E & Accessibility Pitfalls
1. **Preserve ALL existing DOM / ARIA / Playwright contracts in `ChessBoard.tsx`:**
   - Keep `id={boardId}`, `role="grid"`, `aria-label`, `data-board-cols`, `data-board-rows`, square button `aria-label={sq.coord}`, `aria-pressed`, `data-piece`, `data-legal-target`, `data-last-move`, `data-hanging`, `data-hanging-side`, `data-ad-role`, `data-gem`, `data-mine`, `data-key-square`, `data-danger-halo="true"`, `data-piece-value`, `#${arrowsId}`, and `#${ANCHORS.playArenaAdPill}`.
   - Keep `alt=""` and `aria-hidden="true"` on the piece `<img>` so screen readers read square coordinates + existing metadata cleanly.
2. **`568×320` SE Landscape `assertZeroOverflow` trap (`frontend/e2e/board-visual-aids.spec.ts`):**
   - Switching `#${boardId}` from `overflow-hidden` to `overflow-visible` allows rank-8 King crosses to extend slightly above the board top edge.
   - Reserve explicit top/bottom padding inside the flex board wrapper (`pt-2 pb-1` on short viewports `<= 360px`, scaled rails) and verify `getBoundingClientRect()` stays strictly within `[0, vw]` and `scrollHeight <= clientHeight` across all 5 landscape viewports (`568×320`, `667×375`, `844×390`, `1024×768`, `1280×800`).
3. **`BoardArrowsOverlay` Alignment:**
   - Mount `BoardArrowsOverlay` strictly inside the inner `.cb-grid-well` (square cells only), **NOT** over the outer tray bezel or coordinate rails, so SVG arrow endpoints keep exact square-center alignment.
4. **Unit Tests (`frontend/src/components/ChessBoard.test.tsx`):**
   - Check if any assertion reads Unicode glyph text content inside buttons; keep `data-piece` assertions intact and update glyph assertions cleanly to check `img[src="/pieces/luxury-satin/...webp"]`.
5. **Re-baking If Any Piece Tweak Is Ever Requested:**
   - Never manually re-edit individual WebPs; tweak `CONFIG` inside `docs/design/pieces/bake_luxury_sprites.mjs` and re-run it so all 12 pieces stay mathematically identical.

---

## 5. Tracked WBS Breakdown (`v0.5.0` · Parent Feature `#90`, `Σ 11 SP`)

| Issue | Scope | Est. SP | Status |
| :-: | :--- | :-: | :---: |
| [`#91`](https://github.com/meksico/joda-chess/issues/91) | Design Luxury 3D Satin Chess Pieces, 9-Theme Lookbook & Dev Handoff Package (`docs/design/`). | **3 SP** | `DONE` |
| [`#92`](https://github.com/meksico/joda-chess/issues/92) | Copy 12 WebPs to `frontend/public/pieces/luxury-satin/`, add 9-theme CSS tokens + `boardThemes.ts`, upgrade `ChessBoard.tsx` (`Tray` + `Slab`, luxury WebP figurines, `overflow: visible`, compact short-viewport rails), update `ChessBoard.test.tsx`, `SRS.md`, and run full Playwright E2E + screenshot comparison across 5 landscape viewports. | **5 SP** | `READY` |
| [`#93`](https://github.com/meksico/joda-chess/issues/93) | Add compact **Board Theme (9 swatches) + Frame (`Tray` / `Slab`)** picker in `SettingsModal.tsx` (EN/UK labels + `localStorage` persistence; optional `PATCH /api/me` sync only if requested). | **3 SP** | `READY` |

### Acceptance Visual Checklist (Run Before Closing `#92` PR)
- [ ] Side-by-side Playwright screenshots (`forest` tray, `nordic` tray, `sand` slab, `obsidian` tray) match `docs/design/chessboard-style-lookbook.html` and `contact_sheet_approved.png`.
- [ ] Rank-2 and rank-7 Pawns fit 100% inside their squares with crisp top margin.
- [ ] Full 360° shadows ground every piece flat (no floating or front-edge balance).
- [ ] `#111318` outer contour looks smooth and crisp on both light and dark squares.
- [ ] `npm run typecheck && npm run lint && npm run test && npm run build && npm run test:e2e` pass 100% (including `568×320` zero-overflow check).

---

## 6. Copy-Paste Kickoff Prompt for Next Dev Session

```text
Start JodaChess issue #92 (5 SP, parent Feature #90, milestone v0.5.0): implement the approved luxury 3D satin chess board & pieces style strictly following docs/design/BOARD_STYLE_HANDOFF.md.
Visual source of truth: docs/design/chessboard-style-lookbook.html and docs/design/pieces/luxury-satin/*.webp (contact sheet: docs/design/pieces/source/contact_sheet_approved.png).
Scope: ChessBoard.tsx, 9 board themes (tray + slab), and tests/SRS only (#93 handles SettingsModal picker) — do NOT redesign surrounding app UI, HUD, Coach's Corner, or PortraitGuard.
Start with read-only primary analysis of ChessBoard.tsx, ChessBoard.test.tsx, index.css, and board-visual-aids.spec.ts, then propose the plan for confirmation.
```
