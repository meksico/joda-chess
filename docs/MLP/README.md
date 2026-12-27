# JodaChess — MLP (Minimal Lovable Product)

Central design-review, UI contract, and implementation folder for the **MLP Editorial UI (`v0.11.0` core + `v1.0.0` full 16-screen rollout)**.

## Design Contracts & Plans (`v1.0.0`)
- **[`UI_CONTRACT.md`](./UI_CONTRACT.md)** — **Immutable source of truth** locking shipped `v0.11.5` heights, font roles, `0px` radius carve-out, 3D board art, and precedence rules over AI mockups.
- **[`V1_IMPLEMENTATION_PLAN.md`](./V1_IMPLEMENTATION_PLAN.md)** — approved `v1.0.0` rollout plan (Milestone `#12`, Epic `#150`, Stories `#152`–`#160`, `39 SP`: Shared Shells → 2-Screen Pilot → 7 Arenas → Auth/Profile/Admin → GA Audit).
- [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md) — completed `v0.11.0` core editorial rollout plan.
- [`joda-chess-design-system-handoff-v2.md`](./joda-chess-design-system-handoff-v2.md) — 10-token editorial design system handoff.

## Base Screens Gallery (`16 / 16 EDITORIAL SHIPPED — v1.0.0`)
- **Interactive Lookbook:** [`base-screens-lookbook.html`](./base-screens-lookbook.html) — browsable gallery of all 16 shipped editorial base screens + 4 bonus modals/states with Side-by-Side, Mobile, Desktop, and Editorial Vision modes plus a 4-theme switcher.
- **Live Screenshots:** [`screenshots/`](./screenshots/) — 40 fresh `v1.0.0` Chromium PNGs (`20` mobile `390×844` @2x + `20` desktop `1280×800` @1x, `forest` / `tray`) indexed in [`screenshots/manifest.json`](./screenshots/manifest.json).
- **Archived Editorial Concept Mockups (IA Reference Only):** [`mockups/`](./mockups/) — 13 Botanical Forest editorial mockups retained for historical before/after IA comparison (`01`, `05`–`16`). Mockups `01` and `05`–`15` were generated via `image-generator` (JPG→PNG via Chromium canvas); `16-admin-feedback-editorial.png` was rendered via Playwright editorial HTML with bundled `Barlow Condensed` + `Inter` fonts due to `image-generator` HTTP 429 quota.

> Note: `docs/` is excluded from Docker builds via `.dockerignore`. Local `docs/MLP/*.zip` archives are gitignored.
