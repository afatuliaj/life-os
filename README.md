# Life OS (Real-Life RPG Desktop App)

[![CI](https://github.com/afatuliaj/life-os/actions/workflows/ci.yml/badge.svg)](https://github.com/afatuliaj/life-os/actions/workflows/ci.yml)

Local-first gamified desktop task calendar and RPG progression app built with **Electron 33**, **React 19**, **TypeScript**, **Vite (`electron-vite`)**, **Tailwind CSS 4**, **Zustand**, **Recharts**, **Framer Motion**, **Notion API**, **Google Calendar OAuth**, **node-cron**, and **GitHub Actions**.

Runs entirely on the desktop at zero hosting cost: unifies dual Notion task databases with read-only Google Calendar meetings in a multi-view calendar, and layers a deterministic RPG progression system (skills, XP curves, quests, streaks, wallet ledger, penalties, and unlockable rewards) on top of personal tasks.

## Interface preview

*Screenshots below use sample demo tasks and stats.*

### Tasks calendar (week view, Notion sync, read-only Google Calendar blocks, undated inbox)
![Life OS Tasks Calendar](docs/screenshots/tasks-calendar.png)

### RPG profile (4-axis skill radar, weekly quests, attribute XP bars, stats, monthly quotas)
![Life OS RPG Profile](docs/screenshots/rpg-profile.png)

## Architecture

```mermaid
flowchart TD
    UI["Renderer Process (React 19 + Tailwind 4 + Zustand + Recharts)"] <-->|"contextBridge IPC (window.api)"| Preload["Preload Bridge (contextIsolation: true, nodeIntegration: false)"]
    Preload <--> Main["Electron Main Process (Node / TypeScript)"]
    Main --> Notion["Dual Notion Sync Engine (@notionhq/client)"]
    Main --> GCal["Read-Only Google Calendar OAuth (calendar.readonly)"]
    Main --> Rules["Deterministic RPG Rules Engine (XP, Quests, Ledger, Penalties)"]
    Main --> Cron["Background Scheduler (node-cron Reconciliation & Recurrence)"]
    Main --> Store["Local JSON Store (%APPDATA%/life-os/life-os-data.json)"]
    Main --> Media["Custom media:// Protocol (Local Daily Classical Audio)"]
```

## Key engineering highlights

- **Strict Electron security boundary ([src/main/index.ts](src/main/index.ts), [src/preload/index.ts](src/preload/index.ts)):** Runs with `contextIsolation: true` and `nodeIntegration: false`. Notion API keys and Google OAuth refresh tokens are loaded strictly in the main process ([src/main/config/env.ts](src/main/config/env.ts)) and never exposed to the renderer; all UI calls cross a typed `contextBridge` IPC contract.
- **Bi-directional dual-Notion sync with read-only Calendar overlay ([src/main/notion/](src/main/notion/), [src/main/gcal/](src/main/gcal/)):** Merges a work Notion database (non-gamified) and a personal Notion database (gamified, auto-provisioned with required schema columns on first launch) alongside read-only Google Calendar blocks (`calendar.readonly` with automatic token refresh), plus drag-to-schedule, multi-view calendar rendering (day, week, month, quarter, year), and `Ctrl+Z` undo history ([src/main/undo/index.ts](src/main/undo/index.ts)).
- **Deterministic RPG rules engine and reversible ledger ([src/main/game/rulesEngine.ts](src/main/game/rulesEngine.ts), [src/shared/constants.ts](src/shared/constants.ts)):** Tracks four skills (`Intellect`, `Physical`, `Family`, `Money`) on a quadratic XP curve (`100 * L * (L - 1) / 2`), records every XP award, level credit, quest payout, penalty, and waiver in an append-only ledger with clean reversal on task deletion or reschedule, and seeds weekly quests deterministically with FNV-1a hashing (`hashStr`) without `Math.random()`.
- **Offline resilience and background reconciliation ([src/main/db/store.ts](src/main/db/store.ts), [src/main/scheduler/](src/main/scheduler/)):** Persists gamification state and task cache locally in JSON so deleting a remote Notion item never wipes earned XP; `node-cron` runs scheduled reconciliation, recurrence generation (8-week horizon), and overdue auto-fail checks.
- **Automated GitHub Actions CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)):** Runs `tsc --noEmit` and a full `electron-vite build` (main, preload, and renderer bundles) on every push.

## RPG mechanics summary

| Mechanic | Configuration |
| --- | --- |
| Gamified skills | `Intellect`, `Physical`, `Family`, `Money` (plus non-gamified `Work` and `Other` buckets) |
| XP level curve | Level `L` to `L + 1` requires `100 * L` XP; cumulative XP for level `L` is `100 * L * (L - 1) / 2` |
| Level-up reward | Credits wallet `level * 100` points and unlocks milestone rewards / confetti celebration |
| Missed task penalty | `-5` wallet points after overdue/auto-fail (`7` days); waived cleanly when a categorised reason is logged |
| Weekly quests | 5 quests selected deterministically per ISO week via FNV-1a hash over the quest pool |
| Keyword auto-fill | Typing keywords (`gym`, `padel`, `walk`, `read`) pre-fills category and default points |

## Local setup (Windows PowerShell)

1. Copy `.env.example` to `.secrets/.env` and add your Notion integration token and database IDs.
2. (Optional) Place a Google OAuth desktop client file at `.secrets/credentials/gmail_credentials.json` and run `node "scripts/gcal-auth.mjs"` once for read-only Calendar access.
3. Install dependencies and start the desktop app:

```powershell
npm install
npm run dev
```

To build production bundles or a Windows portable package:

```powershell
npm run build
npm run dist
```

*Note: this public repository uses system font fallbacks in place of licensed local desktop fonts and an SVG avatar placeholder in place of a personal photo.*
