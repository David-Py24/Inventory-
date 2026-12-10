# Project context

Last reviewed: 2026-11-28

## Purpose

Inventory management web application with a React frontend and an Express/Drizzle backend.

## Workspace shape

- Workspace folder: `Inventory`.
- Main application: `Inventory`, a React + TypeScript + Vite + Express + Drizzle/PostgreSQL app with `src/`, `public/`, and app-level package manifests.
- The Express backend's shared Drizzle/PostgreSQL client reads `DATABASE_URL`; the authoritative schema and migrations live in `server/db/`.
- Offline workspace records are stored in local SQLite. Cloud backup, restore, and online account lookup use a separate `SUPABASE_DATABASE_URL` connection so a local `DATABASE_URL` cannot be mistaken for the hosted Supabase database.
- The Vercel hosted web runtime mounts the full Express auth/workspace API and persists its single configured workspace in Supabase `web_workspace_state`; each function's SQLite database is a temporary projection protected by a PostgreSQL advisory lock. Desktop operational storage remains SQLite-first. Settings supports reviewed additive snapshot imports in either direction; background synchronization is not implemented.
- The renderer detects Electron through a minimal context-isolated preload marker. Normal browser sessions, including localhost previews, use web-mode Online auth; only Electron shows the Offline/Online selector and desktop transfer settings.
- `npm run dev:web-test` runs the hosted-mode app/API locally against a separately configured Supabase test project. Its secrets belong in ignored `.env.hosted-test`; test workspace IDs are restricted to the `local-test-` prefix.
- Main workspace inventory, sales, settings, and utang ledger operate from SQLite; their PostgreSQL backup mirror is managed by Drizzle. The separate PostgreSQL `products`/`inventory_batches` starter subsystem is not yet consolidated with workspace `inventory_items`.
- Sales orders can contain multiple `sales` line rows linked by an order group ID. Supplier restock receipts update active workspace inventory; hosted movement and receipt history is preserved as sidecar data in `web_workspace_state`.
- Root `supabase/` contains the Supabase CLI project config for linking and backup commands; CLI migrations and seeding are disabled so Drizzle remains the single migration source.
- Desktop Google Drive backup support is being added as an optional manual destination for per-local-account SQLite snapshots. Supabase continues to persist the hosted web workspace; Google Drive files do not sync automatically or grant access to Supabase data. Live Drive authorization requires the app's Google OAuth desktop client configuration.
- Sibling repositories: 0 page-focused or module projects, each with its own Git history where applicable.
- Shared assets and archives: workspace-level `Assets/` and `Backups/`.
- Root `Documentation.md` is the dated progress and changelog file.

## Working assumptions

- The main app owns the integrated experience and its navigation; each module repository owns its source and standalone documentation unless specified otherwise.
- A module may have multiple copies or casing variants (`Src`/`src`, `Docs`/`docs`, backups, prototypes). Determine which copy is authoritative before editing.
- The root directory is a workspace/container, not necessarily a Git repository.
- The `.agents` tree holds curated project guidance; it does not automatically remember conversations. Root `AGENTS.md` directs agents to relevant files.

## Known unknowns

- Whether sibling module repositories will be added to this workspace.
- Whether and when to promote the working hosted workspace from Preview to Production.
