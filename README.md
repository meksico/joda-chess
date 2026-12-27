# JodaChess — The Open-Mind AI Chess Coach

> **Version:** `1.0.0` (`v1.0.0` GA — Full 16-Screen MLP Editorial UI & Contract-Locked Rollout complete; `16/16` screens locked across 9 viewports × 9 themes)  
> **Target Audience:** Beginners through intermediate club players (`Unrated → 1550+ Rapid` live in `v0.3.0`; `2100+` in `v0.4.0`).  
> **Deployment Target:** Google Cloud Run (`europe-west1` Always-Free) + Firebase Auth + Firestore.

## Overview

Most chess apps pair beginners against silent engines or static puzzles without explaining *why*. **JodaChess** turns every move into a plain-language micro-lesson:
- **Open-Mind Inner Monologue:** Grounded in client-side `chess.js` + `stockfish.wasm` tactical math, narrated by **Gemini Flash** in **English (`EN`)** or **Ukrainian (`UK`)** across two switchable personas (**Patient Academy Coach** & **Witty Park Hustler**).
- **Full Beginner Visual Assist Pack:** Piece point badges (`1/3/3/5/9`), live Material Balance bar, hanging-piece danger halos, SVG tactical arrows, and tap-to-inspect Attacker vs. Defender math.
- **Mobile Landscape-Only Arena:** Side-by-side split screen (Board left, Coach's Corner right) with a friendly portrait rotate-device guard.
- **5 Curated Academy Etudes + Street Sparring:** *Free Lunch*, *Count Before You Bite*, *Save Your Queen*, *Back-Rank Rescue*, and *Your First Fork*, plus full sparring with Socratic Blunder Alerts, 5D Skill Scorecard, and embedded user feedback capture.

---

## Quickstart — Preview the Clickable UI/UX Prototype

Zero dependencies required. Open [`docs/prototype/index.html`](docs/prototype/index.html) directly in any browser or serve locally on `127.0.0.1`:

```bash
python3 -m http.server 4173 --bind 127.0.0.1 --directory docs/prototype
# Open http://127.0.0.1:4173/index.html
```

Use the top prototype bar to switch simulated devices (`568×320` iPhone SE Landscape, `844×390` iPhone 14 Landscape, `390×844` Portrait Guard, `1180×700` Desktop) and test all 4 screens (Sign-In, Play Arena, 5D Scorecard & Pulse, Admin Feedback).

---

## Backend Quickstart (Local Offline Mode)

```bash
/opt/homebrew/bin/python3.14 -m venv .venv
.venv/bin/pip install -e ".[dev]"
.venv/bin/python scripts/quality_check.py
.venv/bin/pytest -v
.venv/bin/python -m jodachess --version
.venv/bin/python -m jodachess
# Inspect diagnostics at http://127.0.0.1:8000/api/health
```

---

## Frontend Quickstart (React + TypeScript + Tailwind PWA)

```bash
cd frontend
npm install
npm run lint
npm run typecheck
npm test
npm run build
npm run dev
# Open http://127.0.0.1:5173/play?mode=sparring&level=1
```

---

## Repository Documentation

- **GitHub Repository:** [`meksico/JodaChess`](https://github.com/meksico/JodaChess) *(Private)*
- **GitHub Project (v2):** [JodaChess v0.1 POC](https://github.com/users/meksico/projects/7)
- [`SRS.md`](SRS.md) — Software Requirements Specification (`v0.4.0`, `REQ-*` IDs, Scoring Formulas & Canonical FENs)
- [`ARCHITECTURE.md`](ARCHITECTURE.md) — Neuro-Symbolic flow, Hexagonal ports/adapters, API schemas, `anchors.ts`/`routes.ts`, `568×320` budget & GCP Free-Tier guardrails
- [`docs/DEPLOY.md`](docs/DEPLOY.md) — Cloud Run `europe-west1` deploy runbook, Secret Manager, Firebase Authorized Domains & `$1`/`$5` Billing Budget alerts
- [`WBS.md`](WBS.md) — Live Work Breakdown Structure, Story Points, Token Telemetry & Executive Summary Card
- [`docs/MLP/UI_CONTRACT.md`](docs/MLP/UI_CONTRACT.md) — Immutable `v1.0.0` Editorial UI Contract (heights, typography, `0px` radius carve-out & 9-theme tokens)
- [`docs/MLP/base-screens-lookbook.html`](docs/MLP/base-screens-lookbook.html) — Interactive `v1.0.0` 16-screen + 4-bonus-state lookbook (40 live Chromium captures)
- [`CHANGELOG.md`](CHANGELOG.md) — Semantic version release history
- [`docs/prototype/index.html`](docs/prototype/index.html) — Clickable interactive mobile-landscape UI/UX prototype
