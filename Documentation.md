---
Docs type: Documentation Template
DocsID: DOCS-20261125-init-INVENTORY
Module: Inventory
Repository: Inventory
Role: Main application
Stack: React, TypeScript, Vite, Express, Drizzle, PostgreSQL
Last reviewed: 2026-11-25
---

# Inventory Documentation & Progress Log

## 2026-12-05 — Add permanent deletion from Sales, Inventory, and Reports

- Added explicit permanent-delete actions for selected sales in Sales and Reports, plus batch inventory deletion. Sales deletion removes sale rows and linked sale movement rows, returns deducted stock, and blocks UTANG/PARTIAL records to protect the customer ledger. Inventory deletion removes the item, its movement history, and purchase receipt rows; historical sale snapshots remain and their inventory links are cleared.
- Kept the existing Sales void action separate and updated local state so voided records remain visible in history. Permanent deletion requires a confirmation describing affected records.
- Verification: `npm run build` passed (Vite renderer and Express bundle). `npm run lint` reports only the existing unrelated `src/pages/LandingPage.tsx:1669` error (`"changelog"` is not assignable to `LandingSection`). `git diff --check` passed; no live delete workflow was exercised.

## 2026-12-04 — Require Sales Notebooks for new sales

- Kept SQLite as the authoritative sales database. Direct and multi-item sale APIs, notebook CSV imports, POS, Quick Sale, and notebook fast entry now require a valid notebook ID; the ID and code are recorded with each sale. Notebook register views filter by ID, with a code fallback for older rows.
- Renamed the notebook workspace to Sales Notebook and retained QR archives and entry reconciliation inside it. Creating a notebook in Electron creates `Documents/Sales Notebooks/<code> - <title>`; individual QR PNG and binder PDF exports are saved there. Browser exports continue through the browser download flow.
- Verification: `npm run build` passed (Vite renderer and Express bundle). `npm run lint` still reports the existing unrelated error in `src/pages/LandingPage.tsx:1669` (`"changelog"` is not assignable to `LandingSection`). No live Electron file write or sale API interaction was exercised.

## 2026-12-04 — Include current API routes in desktop builds

- Diagnosed the batch delete 404 as a stale Electron backend bundle: the source router had `/sales/batch-void`, while `server.js` had last been generated on Dec 1 without that route.
- Added a shared `build:server` script and made both normal and desktop builds regenerate the Express bundle. Regenerated local `server.js`.
- Verification: `npm run build:server` passed; confirmed `server.js` contains `/sales/batch-void`. `git diff --check -- package.json` passed. An already running or installed app still needs a backend restart or rebuild/reinstall to load the new bundle.

## 2026-12-04 — Add batch delete and tidy Sales and sidebar controls

- Added a confirmed Delete selected action for selected sales. It follows the existing void behavior, restores deducted stock, preserves records as VOIDED, isolates notebook entries, and reports unsettled credit orders that were skipped.
- Moved selected-sale actions onto a dedicated toolbar row below the filters. Moved Landing & Docs beside Settings and changed Night mode to an icon-only control above Dashboard with a divider.
- Verification: `git diff --check` passed. `npm run lint` reports the unrelated `src/pages/LandingPage.tsx` error (`"changelog"` is not assignable to `LandingSection`). No UI interaction was exercised.

## 2026-12-04 — Filter Sales by notebook

- Added Notebook Archive to the channel filter and added an All notebooks selector populated from registered notebooks and notebook-linked sales. Selecting a notebook narrows the Sales table to its entries; unassigned notebook sales have a separate option when present.
- Notebook QR system's View in Sales Ledger action now applies the notebook filter directly. Notebook sourced rows display as Notebook Archive in the channel column.
- Verification: not run.

## 2026-12-04 — Scope notebook sale voids to one notebook entry

- Renamed each notebook's Entries section to Sales and added a per-entry void action with a confirmation that names the notebook. Added a notebook-scoped API endpoint that validates the sale's notebook code and voids only that row.
- General sales voids now also keep NOTEBOOK_ARCHIVE rows single-entry, even if their metadata contains an order group ID. Ordinary multi-line sales retain grouped void behavior.
- Verification: not run.

## 2026-12-04 — Add an Inventory home for catalog and stock planning

- Added an Inventory landing view with choices for the product catalog and stock planning tools. Added back-to-home navigation from both destinations and updated inventory keyboard shortcuts to open the catalog before acting.
- Updated the Inventory guide to describe the two paths.
- Verification: not run.

## 2026-12-04 — Add a Sales home for register and notebook workflows

- Added a Sales landing view with separate choices for the existing sales register and the notebook sales workspace. The notebook path opens the existing notebook selector, which supports opening or creating notebooks; the register has a back-to-home control.
- Updated the Sales page guide to explain the two paths.
- Verification: not run.

## 2026-12-04 — Add batch archiving and restoring for sales

- Added an Archived Sales view and order-level batch archive/restore actions. Selecting any line selects every line in that order; archive state is stored in existing sale metadata and does not change stock or payment history. Archived records remain in workspace data for reports.
- Kept the existing void action as the separate correction flow that restores stock.
- Verification: `npm run lint` was run and remains blocked by the existing `src/pages/LandingPage.tsx` type error (`"changelog"` is not assignable to `LandingSection`). No manual UI or API flow was exercised.

## 2026-12-03 — Add the QR and name-based Quick Sale flow

- Added a Quick Sale counter with continuous camera QR scanning, USB QR reader input, name-only inventory search, basket quantity controls, cash and UTANG checkout, and atomic multi-item order submission. The detailed Record Sale flow remains available.
- New product QR labels encode the stable inventory item ID. Existing SKU-encoded QR labels remain readable during transition; cashier item search uses names only.
- Verification: `git diff --check` passed. `npm run lint` reports one existing type error in `src/pages/LandingPage.tsx` (`"changelog"` is not assignable to `LandingSection`); no Quick Sale errors were reported. No camera, USB reader, or live sale flow was exercised.

## 2026-12-03 — Add a persistent night mode toggle

- Added a sidebar toggle for night mode and saved the preference in browser storage. The app's shared surface, text, and border colors follow the dark palette used by the login page.
- Verification: not run.

## 2026-12-01 — Migrate isolated workspaces to schema version 4

- Fixed desktop login completing into a dashboard error when an existing local account workspace lacked the `notebook_archives` table. Workspace loading queries that table immediately after authentication.
- Added an additive version 3→4 migration that creates `notebook_archives` in existing isolated workspaces before the schema compatibility check. The base SQLite schema now advances to version 4 after initialization.
- Verification: `npm run lint` and `git diff --check` passed. Confirmed by read-only SQLite inspection that the existing local workspace was missing `notebook_archives` while the base database had it. A live API/Electron check could not run because Vite exited with `EPERM` while removing `node_modules/.vite/deps`.

## 2026-12-01 — Start manual Google Drive backup support

- Added a Google Drive backup/recovery plan and recorded the choice to keep desktop SQLite workspaces, visible Drive backup files, and the Supabase hosted workspace as distinct storage roles.
- Added Electron main-process support for Google OAuth authorization code with PKCE, encrypted per-workspace refresh credentials, a visible `Inventory Backups` folder, dated SQLite upload, backup listing, and download. Settings now offers explicit connect, manual backup review/confirm, and restore selection with schema validation and a safety-copy path.
- Added a confirmed cross-device restore mapping that keeps the signed-in local login and maps the backup's single workspace user into it; the source account password is not transferred. Google Drive authorization is not live until a Google OAuth desktop client ID and consent-screen configuration are provided. Shared-folder discovery and web Drive import are deferred. No automatic sync was added.
- Verification: pending.

## 2026-12-01 — Implement the local account isolation foundation

- Added a separate local login registry and per-account SQLite workspace files for the Electron desktop runtime. Authenticated requests resolve the account's database through async-local request context; desktop local-account mode rejects non-local sessions and uses a per-install JWT secret.
- Added first-run local administrator setup with a verified legacy snapshot and assign-existing/start-fresh choice, password recovery keys, admin account creation/reset, legacy identity reset-required import, and verified non-destructive account archival.
- Added login/recovery and Settings UI for local account setup and management. Local SQLite exports include a manifest; restore validates account ownership/schema and creates a safety copy. Added SQLite file patterns to `.gitignore`.
- Fixed desktop preview server reuse so it checks the local account API instead of trusting only a successful homepage response; this prevents an old running server from silently serving the new setup UI without its routes.
- Verification: `npm run lint`, `npm run build`, `node --check electron/dev.cjs`, and `git diff --check` passed. The generated server bundle now contains `/api/auth/local/status` and `/api/auth/local/setup`. No live Electron/database migration check was run. Restart-time schema upgrades for existing account workspaces remain unfinished; the feature is still in progress.

## 2026-11-29 — Improve the Add Sale form layout

- The Add/Edit Sale dialog now stays within the viewport and scrolls its form internally. The wider layout groups order details and items, shows added lines with their amounts, keeps inventory deduction visible for linked cart items, and previews the total across all order lines.
- Verification: not run.

## 2026-11-29 — Support QR camera scanning across browser engines

- The shared QR scanner now falls back to the bundled `jsqr` decoder when the browser does not provide a working `BarcodeDetector`. Automatic camera scanning and frame capture use the same fallback, so Sales, Inventory, and POS can scan QR codes in browser engines that lack native decoding.
- Verification: not run.

## 2026-11-29 — Add multi-item sales and supplier restocking

- Sales can now be recorded as one order with multiple item lines. The API validates stock for the whole order and commits line records, stock deductions, and any credit balance update together. Voiding a grouped order restores its linked inventory lines.
- Inventory now offers a low-stock restock list. Receiving a supplier restock records a shared receipt number and supplier across its products while updating quantities and unit costs.
- Hosted workspace persistence carries stock movement and purchase receipt rows alongside the existing workspace snapshot.
- Verification: `npm run lint` passed. No live hosted workflow or visual check was run.

## 2026-11-28 — Add a localhost hosted-workspace test server

- Added `npm run dev:web-test` to serve the browser UI and the same hosted-mode Express API on `http://localhost:8082` by default. It uses a per-test-workspace SQLite projection in the OS temp folder and requires the workspace ID to start with `local-test-`.
- Added `.env.hosted-test.example` and `npm run db:migrate:web-test`. Copy the example to the ignored `.env.hosted-test`, fill it only with a dedicated Supabase test project URL and fresh test secrets, then apply migrations to that configured test project before starting the server.
- The migration and server commands now reject leftover example placeholders and malformed/non-PostgreSQL database URLs before connecting.
- The desktop preview can use `http://localhost:8082` plus the test `CLOUD_BACKUP_TOKEN` to exercise cloud backup and both reviewed import directions. The usual `npm run dev` remains the desktop/local API flow. No test database credentials were present, so no migration or live transfer was run.
- Verification: `npm run lint`, Vercel API bundle, desktop server bundle to a temporary output, `git diff --check`, and script syntax/type checks passed.

## 2026-11-28 — Detect desktop and browser platforms at runtime

- Electron now exposes a single `desktop` platform marker through a context-isolated preload bridge. The frontend treats Electron as desktop and every normal browser as web, without relying on the Vite build mode to decide which login options to show.
- Desktop keeps the Offline/Online selector. Browser builds force Online mode and hide the selector, demo login, and desktop-only cloud import tools. This also applies when a browser opens the local preview server. A successful hosted-to-desktop import refreshes the desktop app so merged records appear.
- Verification: `npm run lint`, Vercel and desktop Vite builds to temporary output directories, and Node syntax checks for the Electron main/preload scripts passed. No packaged installer or browser visual check was run.

## 2026-11-28 — Add reviewed desktop and hosted workspace imports

- Added additive merge previews and explicit confirmation flows in desktop Settings for importing the local SQLite workspace into the hosted Vercel workspace or importing hosted workspace records onto the current desktop. No continuous/background sync is enabled.
- Merge preserves all destination records, skips matching records, reports duplicate user identities and changed same-ID rows as conflicts, and aborts the entire import if any conflict or invalid row is found. Destination workspace settings remain authoritative. Hosted merges take the workspace advisory lock and save a pre-merge append-only snapshot before updating active hosted state.
- Hosted login now checks the normalized cloud account first and brings that account into the active web workspace without running the older full relational restore, which could replace the workspace projection. Desktop APIs provide a matching safe merge endpoint for hosted-to-desktop imports.
- Verification: `npm run lint`, `npm run build:vercel-api`, and `git diff --check` passed. No live Vercel or desktop transfer was run. These changes are local and need a Preview deployment before the new merge controls are available online.

## 2026-11-28 — Serve the hosted workspace API from Vercel

- The Vercel API service now mounts the app's auth, users, workspace, utang, and backup routes. The hosted frontend build forces Online mode and removes local demo credentials so browser requests use the hosted API.
- Vercel's per-instance SQLite file is only a request projection. Successful hosted mutations are serialized with a PostgreSQL advisory lock and saved to the Supabase `web_workspace_state` row. A new workspace can initialize from the latest manual cloud snapshot; desktop SQLite and append-only manual backup behavior remain in place.
- Added migration `0009_web_workspace_state`; applied it to Supabase and verified the table exists with RLS enabled and direct `anon`/`authenticated` access revoked. Vercel must have `SUPABASE_DATABASE_URL`, `CLOUD_BACKUP_WORKSPACE_ID`, a random `JWT_SECRET` of at least 32 characters, and the owner's `INITIAL_ADMIN_EMAIL`. Keep `CLOUD_BACKUP_TOKEN` configured for desktop manual backups.
- First signup receives Admin only when no Admin is present and the submitted email matches `INITIAL_ADMIN_EMAIL`; other hosted signups receive Staff. The hosted workspace currently uses one configured workspace ID and is not multi-tenant.
- Verification: `npm run lint`, `npm run build:vercel-api`, and `vite build --mode vercel` to a temporary output directory passed. The Supabase migration and RLS/privilege check passed. No Vercel deployment or browser login check was run; deployment environment configuration and redeployment remain pending. Vite reported its existing config-loader and large-chunk warnings.

## 2026-11-27 — Build the manual desktop-to-cloud snapshot path

- The desktop can package local SQLite tables into a preview, compare local counts with the hosted workspace's latest snapshot, and upload after a second confirmation. Uploads create append-only snapshots; earlier cloud copies are retained. The Vercel API uses a backup-only Express app, requires a server token of at least 32 characters, selects the workspace from server configuration, validates snapshot shape and size, and stores data in a Supabase table with RLS enabled and public roles revoked.
- The desktop Settings page accepts a hosted API URL and backup token for the current in-memory session; only the non-secret URL is remembered. Snapshots include local user records and password hashes. This is a one-client prototype credential model, not multi-user identity or continuous synchronization.
- The Vercel config now routes `/api/*` to the backup-only service and all other paths to the static Vite app; the new frontend route will take effect after redeployment. Its workspace/auth API still uses the local SQLite backend and is not part of this Vercel deployment; only the token-protected `/api/backup/cloud` endpoints are hosted. No service binding is required. Do not enable a Vercel authentication gate on the API deployment because the desktop client authenticates with the backup token rather than a Vercel browser session.
- The Vercel API service uses `build:vercel-api` to bundle its configured `server/index.ts` entrypoint, avoiding a second Vite build and avoiding the unrelated desktop server bundle during deployment.
- Local verification: `npm run build:vercel-api` and the existing desktop `server.ts` bundle command passed. The deployment config parses; Vercel redeployment and runtime checks remain pending.
- Applied pending migrations `0005`–`0008` to Supabase after confirming the affected workspace tables were empty and migration `0005` would backfill zero rows. Verified `workspace_backup_snapshots` exists, RLS is enabled, `anon`/`authenticated` cannot select it, and it contains zero snapshots. Use `npm run db:migrate:supabase` for future Supabase migrations; plain `db:migrate` reads `DATABASE_URL`.
- Configure `SUPABASE_DATABASE_URL`, `CLOUD_BACKUP_TOKEN`, and `CLOUD_BACKUP_WORKSPACE_ID` on the Vercel API service. The supplied Vercel log shows both service builds and deployment completed; no runtime request check, remote backup write, installer build, or device UI check was run.
- Verification: `npm run build`, `npm run lint`, and `git diff --check` passed. Vite emitted its existing config-loader and large-chunk warnings.

## 2026-11-27 — Run the offline API inside the desktop app

- Packaged/local Electron builds now start the Express API in the Electron runtime, serve the built UI over a loopback-only ephemeral port, and close the server on app exit. The desktop package now includes the bundled `server.js` entry point.
- The desktop SQLite database is stored in Electron's per-user app data folder so installations do not write into the install directory. Cloud backup remains a later follow-up.
- Verification: `npm run build`, `npm run lint`, and `git diff --check` passed. The Windows installer/package build and installed-device signup flow were not run.

## 2026-11-27 — Separate retail preferences and dashboard views

- Moved Sales and Inventory display and shortcut preferences out of General into their own Settings sidebar sections. Updated table visibility controls to use stable draft updates and immediate local feedback in each page’s View menu.
- Dashboard Overview now contains the sales and inventory cards; Budget contains Net Worth, Cash Flow, Left to Spend, and Debt Payoff.
- Verification: `npm run lint` and `git diff --check` passed. No application tests or visual checks were run.

## 2026-11-27 — Connect retail workflows and configurable tables

- Added a compact sale-status dropdown beside the channel filter, persisted sales and inventory field visibility, page-level display controls, and editable keyboard shortcuts. Inventory base and default selling units, aliases, and parent-product links are saved through the local SQLite workspace.
- Added row selection and multi-edit actions (sales channel and inventory category), with keyboard shortcuts to open records, focus search, and select rows. Dashboard and Reports now summarize and list sales alongside live inventory data from the shared app state.
- Extended the local SQLite schema to version 3 and cloud backup/restore mappings for selling units and user preferences. Existing workspaces are backed up before the additive schema upgrade. Generated Drizzle migration `0007_hard_wind_dancer.sql` for PostgreSQL; it has not been applied.
- Verification: `npm run lint` and `git diff --check` passed. No application tests or database migration apply were run.

## 2026-11-27 — Implement single-store retail ledger foundations

- Extended the local workspace inventory and sales model with retail selling prices, units, aliases, fractional quantities, cost snapshots, discounts, payment/source metadata, and transactional bulk-to-tingi conversion. Blank SKUs now receive deterministic generated identifiers. Existing SQLite files are snapshotted with `VACUUM INTO` before the additive retail startup migration.
- Added a local utang customer/transaction ledger, customer-backed credit sales, notebook CSV import that leaves live stock unchanged, and matching Supabase backup/restore fields.
- Added Drizzle migrations `0005_retail_ledger_extensions.sql` and `0006_fractional_product_stock.sql`. They were generated and reviewed but not applied to a database. The PostgreSQL `products`/batch subsystem remains separate pending explicit data mapping.
- Verification: `npm run lint` passed. No tests, migration apply, backup rehearsal, or restore drill were run.

## 2026-11-27 — Repair Electron prototype preview launch

- Made Electron resolve the project root relative to `electron/main.cjs`, so launching that entry file no longer points at an incorrect `electron/dist` folder.
- Updated the desktop preview launcher to reuse an active renderer server or start its own on port 8081 by default. Its Vite dependency cache and HMR port are isolated to avoid conflicts with another running preview.
- Verification: Electron script syntax checks passed. A local preview launch was attempted, but this environment could not open its localhost socket; startup also encountered a locked shared Vite cache, which motivated isolating the preview cache. Re-run `npm run desktop:preview` on the host to confirm the window opens.

## 2026-11-27 — Apply geometric warm-gold logo

- Replaced the prior temporary mark with the geometric symbol from the supplied inspiration image, excluding its sample text/tagline. Recolored it to muted warm gold (`#9E825E`) and used a dark olive app-icon background (`#262A21`).
- Configured electron-builder's Windows icon explicitly as `public/app-icon.ico` and set the Electron window/taskbar icon from the PNG packaged in `dist/`. Updated the browser favicon and shared `BrandLogo` asset.
- Verification: `npm run build` and `npx vite build --mode desktop` succeeded; confirmed the ICO contains sizes through 256×256 and the packaged desktop output includes `dist/app-icon.png`. `npm run desktop:build` reached electron-builder but could not finish because GitHub DNS was unavailable while fetching a Windows packaging dependency. Installer rebuild and Windows shell icon refresh are still required to see the new icon on the test PC.

## 2026-11-26 — Temporary app logo and icon

- Prepared the supplied logo as a clean transparent mark for the shared `BrandLogo` component and as a dark-backed PNG/ICO for the app and Windows installer. Added the site favicon link and wired the existing Electron Windows icon setting to the generated ICO.
- Verification: both `npm run build` and `npx vite build --mode desktop` succeeded. Both builds emitted the logo as a bundled asset. Installer generation and installed-app visual verification were not run.

## 2026-11-26 — Desktop release workflow

- Added a hot-reload Electron preview command that manages the development server lifecycle.
- Added a Windows NSIS build command with Electron-safe relative asset paths, deterministic installer naming, and interactive per-user install settings. Web build paths remain unchanged.
- Made automatic update check failures visible in stderr. A GitHub release feed, code signing, clean-machine install/upgrade verification, and end-to-end installer build remain release tasks.
- Verification: `npm run build` passed. `npm run desktop:build` reached electron-builder but could not download a packaging dependency because DNS/network access to GitHub is unavailable in this environment.

## 2026-11-26 — Fix Electron startup path error

- Removed the unsupported `gpuCache` app path override that caused the installed app to throw before creating its window. Kept Electron's writable cache override.
- Verification: `node --check electron/main.cjs` passed. Rebuilding the installer remains blocked because electron-builder cannot resolve GitHub to download its Windows packaging dependency, so the fix has not yet been verified in an installed build.

**Module**: Inventory  
**Role**: Main application  
**Focus Area**: Full-stack inventory management  
**Stack**: React, TypeScript, Vite, Express, Drizzle, PostgreSQL

---

## 1. Scope & Purpose

Inventory web application: React frontend (src/) and Express/Drizzle backend (server/).

---

## 2. Progress Log

### `2026-11-26` — Align Supabase schema with cloud backup

- **Action**: Investigated the backup failure shown in the app and prepared the missing Drizzle schema migration.
- **Finding**: Supabase `public.users` lacked `username`; the backup schema also expects a `sales` table that was absent. This explains the failed upsert after the database connectivity check passed.
- **Changes**: Generated `0004_add_backup_username_and_sales.sql`; added an explicit `db:migrate:supabase` command/config; changed server errors to avoid returning SQL parameters or password hashes to the UI.
- **Verification**: Read-only Supabase metadata confirmed the missing column/table before migration and their presence afterward. `npm run lint` passed; Drizzle migration `0004` applied successfully and the ledger advanced to five entries. No backup/restore write was performed; Supabase `public.users` remains empty until the next cloud backup.

### `2026-11-26` — Separate cloud backup connection from local PostgreSQL

- **Action**: Routed cloud backup, restore, and online-account cloud lookups through the dedicated `SUPABASE_DATABASE_URL` setting. The general `DATABASE_URL` remains available to existing backend routes.
- **Reason**: The local `.env` configured `DATABASE_URL` for `localhost:5432/tallyledger`, so the backup code could reach a local PostgreSQL database while the Supabase dashboard remained empty.
- **Changes**: Added a lazy Supabase Drizzle client, updated backup status to identify Supabase configuration/reachability accurately, and documented a safe pooler URL placeholder in `.env.example`.
- **Verification**: Read-only inspection found 2 local SQLite users and 6 rows in the reachable local PostgreSQL `public.users`; the local configuration has no `SUPABASE_DATABASE_URL`. `npm run lint` passed. No remote Supabase writes or app tests were run.

### `2026-11-26` — Document Supabase decisions, implementation, and operations

- **Action**: Added reusable Supabase decision, implementation, and operations notes under `Docs/`.
- **Files**: `Docs/supabase-decisions.md`, `Docs/supabase-database-implementation.md`, and `Docs/supabase-operations-plan.md`.
- **Verification**: Reviewed the notes against the current Drizzle migrations, workflow, CLI config, and recorded database migration state. No application tests were run.

### `2026-11-25` — Initialize local Supabase CLI project

- **Action**: Added the root `supabase/` CLI configuration for project linking and backup workflows.
- **Changes**:
  - Set the local project reference to the connected Supabase project.
  - Disabled Supabase CLI migrations and seeding so Drizzle remains the sole schema migration workflow.
- **Verification**: Initialized the folder with Supabase CLI and reviewed the config. No remote link or backup dump was run.
- **Notes**: Do not commit database dumps; they may contain sensitive application data.

### `2026-11-25` — Automate Supabase migrations on main

- **Action**: Added a GitHub Actions workflow to apply Drizzle migrations when relevant changes reach `main`.
- **Changes**:
  - Added `.github/workflows/deploy-db-migrations.yml` with least-privilege repository read access, serialized migration runs, and `npm ci --legacy-peer-deps` for the existing dependency tree.
  - The workflow reads `SUPABASE_DATABASE_URL` from GitHub repository secrets and invokes `npm run db:migrate`.
- **Verification**: Reviewed the workflow configuration. The repository secret was added, but no GitHub Actions run has been verified yet.
- **Notes**: Use the Session pooler URL for standard GitHub-hosted runners. The workflow only triggers on pushes to `main` that change migration/config/dependency files.

### `2026-11-25` — Apply Inventory schema to Supabase

- **Action**: Applied the checked-in Drizzle migrations to the configured Supabase PostgreSQL database.
- **Changes**:
  - Added `npm run db:migrate` for repeatable migration application.
  - Created the app's 13 schema tables and recorded all 4 migrations in Supabase.
- **Verification**: Confirmed all 13 tables and four migration records exist. Confirmed Row Level Security is enabled and the `anon` and `authenticated` roles lack direct `SELECT` permission on the tables.
- **Notes**: No seed data was inserted. The Express backend continues to access the database server-side via `DATABASE_URL`.

### `2026-11-25` — Add project direct database URL to environment example

- **Action**: Updated the example `DATABASE_URL` with the Supabase direct connection host and parameters provided by the user.
- **Verification**: Initially the local `.env` pointed to `localhost`; after the complete URL was supplied, it was moved to the ignored local `.env` and the direct connection was verified.
- **Notes**: `.env.example` retains a password placeholder. Production Cloud Run connectivity remains separate from the local direct-connection check.

### `2026-11-25` — Add Supabase server package configuration

- **Action**: Added `@supabase/server` and documented Supabase backend environment variables.
- **Changes**:
  - Added `@supabase/server` to runtime dependencies and updated the lockfile.
  - Added safe Supabase variable placeholders to `.env.example`; configured the provided project URL, publishable key, and JWKS URL in the ignored local `.env`.
- **Verification**: Confirmed the dependency and lockfile entry. Standard npm install hit an existing Vite/esbuild peer dependency conflict; installation completed with `--legacy-peer-deps`. No application build or tests were run.
- **Notes**: The provided secret key was masked, so `SUPABASE_SECRET_KEY` still needs its actual value in the local environment. The optional `supabase/server` coding skill was not installed.

### `2026-11-25` — Inventory Starter MVP scaffold across database, backend, and frontend

- **Action**: Created branch plans and implemented the Starter MVP database, backend APIs, and frontend Stocks view.
- **Changes**:
  - Added Supabase/PostgreSQL tables, migrations, and seed data for products, inventory batches, utang customers, and utang transactions.
  - Added Express/Drizzle routes for products, low-stock alerts, restock list, FIFO/expiry batches, and utang ledger/reminders.
  - Added an in-page Stocks view inside Inventory with low-stock quick deduct, restock list, expiry badges, and utang tracking.
  - Renamed Starter MVP entry to Stocks and moved its button beside the category filter.
- **Files**:
  - `server/db/schema.ts`
  - `server/db/seed.ts`
  - `server/db/migrations/0001_remarkable_starbolt.sql`
  - `server/db/migrations/0002_lucky_ma_gnuci.sql`
  - `server/routes/products.ts`
  - `server/routes/batches.ts`
  - `server/routes/utang.ts`
  - `server/app.ts`
  - `src/pages/InventoryPage.tsx`
  - `src/pages/StarterPage.tsx`
  - `Docs/backend-branch-plan.md`
  - `Docs/database-branch-plan.md`
  - `Docs/frontend-branch-plan.md`
- **Verification**: `npm run lint`, `npm run db:generate`, `npm run db:push`, `npm run db:seed`, backend API smoke tests, and `npm run build` passed.
- **Notes**: Branches created: `backup/pre-starter-20261125`, `feature/starter-database`, `feature/starter-backend`, and `feature/starter-frontend`.

---

## 3. Repository Structure

```text
Inventory/
{{STRUCTURE_TREE}}
```

## 4. Key Decisions

| Date | Decision | Rationale | Status |
|---|---|---|---|
| 2026-11-25 | {{DECISION}} | {{RATIONALE}} | Active |

## 5. Open Questions

- **{{QUESTION}}**
  - *Owner*: {{OWNER}}
  - *Next step*: {{NEXT_STEP}}

## 6. Verification

- [ ] {{CHECK_1}}
- [ ] {{CHECK_2}}

## 7. Commits

1. {{COMMIT_1}}
2. {{COMMIT_2}}

---

*Document progress at [Documentation-Main.md](../Documentation-Main.md) for workspace-level milestones.*
