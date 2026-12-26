# Joda Chess — Design System Handoff (v2)

**Direction:** High-Contrast Editorial Chess (Zero-Radius, Multi-Theme, 3D Perspective Roadmap)\
**Single-File Prototype:** `index.html`

---

## 1. Core Principles (Anti-CRM Guardrails)

1. **Zero Rounded Borders:** Global `border-radius: 0px !important`. Every card, button, badge, input, modal, and avatar uses sharp editorial corners.
2. **Low Information Density:** Never print internal developer IDs (`MG-1.3.1`, `ACH-PH-01`, `STRK-08`, etc.) or verbose rule paragraphs on primary surfaces. Use progressive disclosure (popovers, drawers, modals).
3. **Viewport-Locked Layout:** App shell is `100dvh` (`max-width: 430px` centered on desktop). Keep primary actions pinned to the bottom bar.
4. **Preserve Existing Board Art:** Keep existing 3D chess pieces, piece-value badges, and 9 board presets intact—apply the editorial theme *around* the board.
5. **Single Primary CTA per View:** Each screen has one high-contrast accent button (`Play Lesson →`, `Finish`, etc.).

---

## 2. Typography

* **Display / Headlines:** `Barlow Condensed` (`600`, `700`, `800`), uppercase, tight line-height (`0.92`), slight tracking (`0.02em`).
* **UI / Body:** `Inter` (`400`, `500`, `600`, `700`, `800`).
* **Numeric Values:** Always use `font-variant-numeric: tabular-nums` for ratings, streaks, timers, eval scores, and move counts.

---

## 3. Dynamic Theme Tokens (10-Variable Schema)

The UI binds to these CSS custom properties so switching themes updates both the chrome and the board simultaneously:

| Token | Monochrome (`mono`) | Botanical Forest (`forest`) | Classic Sand Dark (`sand`) | Rose Berry (`rose`) |
| :--- | :--- | :--- | :--- | :--- |
| `--bg` | `#FFFFFF` | `#F4F8F4` | `#152A27` | `#FCF4F7` |
| `--ink` | `#111111` | `#172A1A` | `#F4F1EA` | `#2D1420` |
| `--surface` | `#F7F7F7` | `#E5EFE6` | `#1F3A36` | `#F4E3E9` |
| `--muted` | `#6E6E6E` | `#526B56` | `#9EB3AE` | `#7A5465` |
| `--border` | `#E5E5E5` | `#C9DBC9` | `#2D4D48` | `#E5C6D2` |
| `--border-strong` | `#111111` | `#2E5E35` | `#E8C56E` | `#8B294E` |
| `--accent` | `#111111` | `#2E5E35` | `#E8C56E` | `#8B294E` |
| `--accent-ink` | `#FFFFFF` | `#FFFFFF` | `#152A27` | `#FFFFFF` |
| `--board-light` | `#FFFFFF` | `#EEF3DF` | `#EFE2C6` | `#F9E6EC` |
| `--board-dark` | `#D6D6D6` | `#7C9B66` | `#B88B58` | `#C27A94` |

---

## 4. Header & Navigation Anatomy

* **Top Header Bar (Hub):**
  * Left: Square crown brand mark (`32×32px`) + `JODA CHESS` (`Barlow Condensed`, uppercase).
  * Right (all `32px` equal height):
    * **Unified Streak & Shield control** (single bordered box: `🔥 2 | 🛡 0`).
    * **Square Google Account Avatar** (`32×32px`, matching header height).
* **Bottom Navigation:** 3-column sharp grid (`Hub`, `Roadmap`, `Play`). Active tab uses inverted `--accent` background and `--accent-ink` text. **Hidden on `screen-game`** to maximize board space.

---

## 5. Key Screen Specifications

### 1. Hub / Dashboard (`screen-hub`)

* `DASHBOARD` display headline + 1-line subtitle.
* Inverted accent **Hero Skill Card** showing `Overall Skill Index` (`59 / 100`), `View 5D Radar →` link (opens SVG radar modal), and subtle monochrome King silhouette.
* Crisp **4-column stat strip** (`Games`, `Wins`, `Draws`, `Losses`) separated by `1px` hairlines.
* Horizontal **Curriculum Epics** carousel: shield-shaped cards (`clip-path: polygon(0 0, 100% 0, 100% 78%, 50% 100%, 0 78%)`) with Phase/Elo label, Epic title, short description, and slim progress bar.
* Full-width `AI SPARRING →` action row.

### 2. 3D Perspective Zigzag Roadmap (`screen-roadmap`) — *Updated*

* **Compact Header:** Back button, active Phase label, Elo subtitle, and progress pill (`12 / 24`).
* **3D Extruded Diamond Tiles (No Chess Figures):**
  * Pure focus on the roadmap tiles (no standing chess piece figures).
  * Tile slot size: `118×118px`, transformed with `rotateX(48deg) rotateZ(45deg)`.
  * Extruded 3D slab depth built using stacked `box-shadow` layers tied to `--border-strong` / `--border`.
  * Inner content counter-rotated (`rotateZ(-45deg) rotateX(-16deg)`) to stay crisp and upright.
* **High-Density Checkerboard Zigzag Trajectory:**
  * 16 lessons arranged bottom-to-top across 3 alternating columns: `x: 24%` / `50%` / `76%`.
  * Compact vertical step: `62px` between consecutive rows (`y: 1180px` down to `250px`).
  * Surrounding **background filler diamonds** (`is-bg-only`, subtle opacity) fill adjacent empty diagonal slots for a seamless isometric lattice.
  * Total scrollable plane height: `1340px`. Initial scroll position (`scrollTop = 760`) frames the active `NEXT` tile (lesson 4) neatly toward the lower-center.
* **Perspective Map Scroll Effect:**
  * Viewport container uses `perspective: 720px; perspective-origin: 50% 24%;`.
  * On vertical scroll (`requestAnimationFrame`), each `.zigzag-slot` computes its normalized vertical position `relY` inside the viewport:
    * **Horizon narrowing:** Tiles near the top scale down (`0.62`), pull horizontally toward `50%` center, and gently fade.
    * **Foreground expansion:** Tiles approaching the bottom expand (`~1.06`) and snap to full opacity.
* **Selection Ring Fix:** `.is-selected` uses a layered border + `box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--border-strong)` instead of CSS `outline`, preventing skewed wireframe artifacts on 3D rotated tiles.
* **Floating Callout:** Sharp zero-radius `NEXT` badge pinned above the active lesson tile.
* **Pinned Bottom Action Bar:** Status badge (`DONE` / `ACTIVE` / `LOCKED`), star rating, lesson title, 1-line goal, and full-width `Play Lesson →` CTA.

### 3. Play Board (`screen-game`)

* Slim top bar: Back arrow, lesson/mode title, turn subtitle, and crisp eval badge (`+0.0`).
* **Collapsible Coach Note** strip (collapsed by default).
* Interactive `8×8` chessboard synced to `--board-light` / `--board-dark` tokens, pinned above the bottom bar with turn indicator, material diff, and move counter beneath.
* 4-column bottom action row: `Hint`, `Back`, `Reset`, and accented `Finish` (opens session summary modal).
* Bottom 3-tab navigation is hidden on this screen.