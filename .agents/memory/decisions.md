# Decision records

## 2026-12-05 — Separate permanent deletion from voiding sales

- **Decision:** Keep sale voiding as a reversible-history action and add separately confirmed permanent deletion in Sales and Reports. Permanent deletion removes linked sale movement rows, returns deducted stock, and refuses UTANG/PARTIAL sale rows. Inventory deletion removes the selected item and its inventory movement and purchase receipt rows while preserving sale snapshots.
- **Reason:** Users need to remove unwanted database rows directly without confusing that action with voiding or archiving, while protecting stock and credit-ledger consistency.
- **Consequences:** Sales and report totals recalculate after deletion. Historical sales remain after inventory item deletion with their snapshot fields and no active inventory link. Permanent deletes are not recoverable from the UI; users should use their existing database backup path for recovery.
- **Status:** Implemented locally; production build passes. Live delete workflows remain unverified.

## 2026-12-04 — Keep Sales Notebook data in SQLite and scope each sale by notebook ID

- **Decision:** Keep the existing SQLite `sales` table authoritative. Require a registered notebook ID for every newly recorded or imported sale; store both its stable ID and code in sale metadata. Each Sales Notebook gets a folder under Documents for QR and export files.
- **Reason:** Notebook-specific sales must remain isolated without creating separate databases or tables that complicate reports, restores, and backups.
- **Consequences:** Server write routes validate the notebook before inserting sale rows. Existing unassigned and legacy code-linked rows remain readable. Electron saves individual notebook QR artifacts under `Documents/Sales Notebooks/<code> - <title>`; browser exports use the normal download flow because browsers cannot silently write to Documents.
- **Status:** Implemented locally; production and desktop-device verification pending.

## 2026-12-04 — Regenerate the Express bundle for desktop packaging

- **Decision:** Desktop packaging must build the Electron renderer and regenerate the bundled Express server from `server.ts`. Keep the server bundle step shared by normal and desktop builds.
- **Reason:** The packaged desktop app runs `server.js`; packaging a fresh renderer with an older backend bundle can show current UI while returning 404 for newly added API routes.
- **Consequences:** `desktop:build` invokes `build:server` before packaging. Existing installed apps require a rebuild/reinstall to receive new routes.
- **Status:** Implemented locally; `npm run build:server` passed and the generated bundle contains the batch void route.

## 2026-12-04 — Batch sales delete uses the existing void behavior

- **Decision:** Delete selected processes whole orders and uses the existing void semantics: restore deducted stock, mark sales VOIDED, and retain their records. Notebook archive rows remain isolated to one entry. Skip unsettled UTANG/PARTIAL orders and report them.
- **Reason:** Support multi-select cleanup without bypassing inventory restoration, credit checks, or notebook isolation.
- **Consequences:** The batch endpoint deduplicates selected lines into orders, applies each eligible order atomically, and returns per-order credit blockers. The UI confirms the void effect before submitting.
- **Status:** Implemented locally; type check is blocked by an unrelated LandingPage error, and UI review is pending.

## 2026-12-04 — Filter the sales ledger by notebook

- **Decision:** Expose Notebook Archive as a virtual channel filter and provide a notebook selector in the Sales table toolbar. Selecting a registered or historically referenced notebook shows only its linked sales; expose unassigned notebook entries separately when present.
- **Reason:** Let users inspect sales from one physical notebook without mixing entries from other notebooks.
- **Consequences:** Derive notebook filters from both notebook records and sales metadata so historical entries remain filterable after a notebook record is removed. Notebook QR's View in Sales Ledger action should apply this filter.
- **Status:** Implemented locally; UI verification pending.

## 2026-12-04 — Void notebook sales one entry at a time within their notebook

- **Decision:** Every notebook's Sales section can void an individual entry through a notebook-code-validated endpoint. `NOTEBOOK_ARCHIVE` rows are never expanded to other sales by shared order group metadata, including when voided from the general Sales ledger.
- **Reason:** Voiding an entry in one notebook must not change records in another notebook.
- **Consequences:** Notebook entries retain their row and are marked VOIDED; ordinary multi-item orders continue to void as a group. Notebook entry stock is not deducted by default, and any recorded stock deduction is restored only for the targeted row.
- **Status:** Implemented locally; UI/API verification pending.

## 2026-12-04 — Start Inventory from a workspace chooser

- **Decision:** Inventory home offers two paths: the product catalog and the stock planning tools. Both destinations can return to Inventory home.
- **Reason:** Give users a clear starting point for catalog maintenance versus stock planning, following the Sales workspace chooser pattern.
- **Consequences:** Keep the catalog and existing stock planning tool as separate views inside Inventory; keyboard shortcuts that target catalog actions open the catalog first.
- **Status:** Implemented locally; UI review pending.

## 2026-12-04 — Start Sales from a workspace chooser

- **Decision:** The Sales home offers two paths: the existing order register and the notebook sales workspace. Notebook Sales opens the notebook selector, where users can open an existing notebook or create a new one.
- **Reason:** Separate everyday order management from entering and reconciling sales recorded in physical notebooks.
- **Consequences:** Keep the existing register and notebook tools as separate destinations within Sales; preserve notebook QR deep links so they can open the selected notebook directly.
- **Status:** Implemented locally; UI review pending.

## 2026-12-04 — Archive old sales without changing their ledger effects

- **Decision:** Sales archive is a reversible visibility state. Batch archive and restore operate on whole orders; archived sales remain in reports and retain stock, payment, and credit history. Keep void as the separate corrective action that reverses stock.
- **Reason:** The user wants old sales kept for history while removing them from the active Sales list.
- **Consequences:** Store archive metadata on every line in an order and keep it through workspace snapshots. Active Sales hides archived lines; the Archived Sales view can restore them.
- **Status:** Implemented locally; UI/API verification pending.

## 2026-12-03 — Use QR IDs and name search for Quick Sale

- **Decision:** Provide a quick counter sale flow with continuous camera scanning and dedicated QR reader input. New product QR labels encode the stable inventory item ID; the cashier can also search inventory by item name. Keep reading existing SKU-based QR labels during transition.
- **Reason:** The client uses QR labels and wants item lookup by product name instead of SKU or barcode search. Camera and dedicated reader support allow the same flow across mobile and counter hardware.
- **Consequences:** Quick Sale adds scanned or selected items directly to a basket and records its lines as one stock-checked order. Cash checkout is the default; UTANG requires a selected ledger customer. The detailed sale form remains available for less common entry needs.
- **Status:** Implemented locally; device and live checkout verification pending.

## 2026-12-03 — Use the login palette for app night mode

- **Decision:** Offer a persistent night mode toggle in the application sidebar and use the login page's olive-black, warm text, muted sage, and brass palette for the main workspace.
- **Reason:** Keep the authenticated interface visually consistent with the existing account access design while allowing users to choose a darker workspace.
- **Consequences:** Shared app surfaces, text, and borders use dark equivalents of the established light palette; the preference is stored locally per browser or desktop profile.
- **Status:** Implemented locally; visual review pending.

## 2026-12-01 — Version and migrate isolated SQLite workspaces

- **Decision:** Advance the shared SQLite `user_version` when schema changes ship, and apply additive migrations to an account's isolated workspace before using it. Version 4 creates `notebook_archives` for workspaces created before that table existed.
- **Reason:** The base schema and an isolated workspace can otherwise report the same version while containing different tables, causing dashboard requests to fail after login.
- **Consequences:** Future schema releases need an ordered per-workspace migration before a workspace is used; migration code must preserve existing rows and advance the workspace version only after success.
- **Status:** Version 3→4 implemented locally; broader migration coverage and older workspace verification remain open.

## 2026-12-01 — Use Google Drive for user-controlled desktop backups

- **Decision:** Keep desktop operational data in each local account's SQLite workspace and offer optional, manual, append-only backups in a visible `Inventory Backups` folder in the user's Google Drive. Use Google OAuth for Drive authorization only; it does not replace Inventory sign-in. Allow a reviewed restore on another desktop to map the backup into that device's signed-in local account. Keep the hosted web workspace persisted in Supabase, and treat importing a Drive backup into it as a separate reviewed operation.
- **Reason:** Users understand backing up to their own Drive, can access the file outside Inventory, and can move a backup between devices without making Supabase the desktop backup file store. Drive is file storage, not a live multi-user database.
- **Consequences:** Desktop backup and restore must verify source workspace metadata, map the local identity only after explicit transfer confirmation, enforce schema compatibility and SQLite integrity, preserve prior dated copies, make a safety copy before restore, and store OAuth refresh credentials securely on-device. Request the narrowest suitable Drive scope. Supabase RLS continues to protect Supabase data; Google Drive permissions govern Drive files. No background sync is enabled.
- **Status:** Desktop OAuth, upload, list, same-device restore, and reviewed cross-device account mapping are implemented locally. Live authorization still needs Google OAuth client configuration. Shared-folder discovery is deferred. Plan: `Docs/Plan/Google Drive Backup and Recovery Plan.md`.

## 2026-11-30 — Isolate offline local accounts with one SQLite workspace each

- **Decision:** For the Electron desktop app, maintain a local account registry separate from operational data and map each local account to one workspace SQLite database. First-run setup creates a `LOCAL_ADMIN`; that admin creates/disables separate local accounts. Same-store staff continue to share the store workspace. Resolve protected requests with `AsyncLocalStorage` request context and a context-aware SQLite compatibility proxy, never a mutable active-database pointer. Keep one active local UI account across app instances, and keep desktop local-account mode Offline so it cannot fall through to the shared legacy DB. Provide offline recovery keys, non-destructive account archival, and account-scoped local export/restore. Legacy shared data requires a verified pre-migration backup and an explicit assign-to-admin or start-fresh choice. Hosted Online stays unchanged; cloud/off-device backup changes are out of scope.
- **Reason:** Authentication in the current desktop architecture identifies a user but all users share one SQLite file and the same module-level connection. Separate local accounts need explicit data boundaries without silently splitting shared historical data.
- **Consequences:** The DB access layer, auth lifecycle, renderer state, migration, and backup/restore paths need a coordinated implementation plan. This is a finalized product direction, not an implemented feature. Password-protected packaging and cloud storage remain separate future decisions.
- **Status:** Active; implementation pending

## 2026-11-29 — Store multi-item orders as grouped sale lines and receive restocks by supplier

- **Decision:** Keep the existing `sales` rows as the sale-line record and associate lines created in one checkout with a stable order group ID. Deduct all linked inventory within the same SQLite transaction. Receive restock lines together under a supplier and receipt number; persist hosted movement and receipt rows in the workspace JSON state.
- **Reason:** This extends the active SQLite-first retail model without merging the separate PostgreSQL batch subsystem or requiring a sales schema cutover.
- **Consequences:** Analytics must sum line amounts while counting grouped lines as one order. Hosted request snapshots include movement and receipt sidecar arrays; external workspace import snapshots remain on the existing table contract.
- **Status:** Implemented locally; hosted runtime behavior needs deployment verification

## 2026-11-28 — Run hosted-workspace integration checks locally

- **Decision:** Provide a separate localhost server command for the hosted-mode UI and API. Load config only from ignored `.env.hosted-test`, require a `local-test-` workspace ID, bind to loopback, and use a per-workspace temp SQLite projection. Provide a migration command that reads that same test env file.
- **Reason:** Exercise the hosted auth, Supabase persistence, and desktop import flow without routing test requests through Vercel or the Production workspace.
- **Consequences:** Configure a dedicated Supabase test project and unique test credentials before running migrations or the server. The normal `npm run dev` remains unchanged for desktop/local behavior.
- **Status:** Implemented locally; test database setup and live flow verification pending

## 2026-11-28 — Detect desktop versus web at runtime

- **Decision:** Electron identifies itself to the renderer through a minimal preload marker. Treat every normal browser as the web platform: force Online mode and hide desktop-only account and transfer controls. Keep Offline/Online selection inside Electron.
- **Reason:** Build-mode checks misclassify a browser opening the local preview server, while user agent parsing is less direct than an explicit marker supplied by the desktop shell.
- **Consequences:** Packaged and Electron-preview windows need the preload file included. Browser development previews behave like the hosted web app; the desktop app remains the only offline-capable platform.
- **Status:** Implemented locally; installer and live deployment verification pending

## 2026-11-28 — Use reviewed additive imports between desktop and hosted workspaces

- **Decision:** Transfer SQLite and hosted workspace snapshots through explicit preview and confirmation. Add new rows, skip identical rows, preserve destination records and settings, and reject the full merge if changed IDs or duplicate user identities are found. Save a pre-merge hosted snapshot. Do not enable background sync.
- **Reason:** Desktop and web began as independent workspaces. A blind restore or last-write-wins sync could erase records or overwrite financial history.
- **Consequences:** Use the Data & recovery controls to review each transfer. Conflicts require manual resolution before retrying. Hosted imports require the configured backup token; local imports require a signed-in desktop session. Automatic bidirectional synchronization remains future work.
- **Status:** Implemented locally; Vercel deployment and real transfer verification pending

## 2026-11-28 — Persist the hosted Vercel workspace in Supabase

- **Decision:** Route the hosted Vercel app's auth and workspace APIs through the full Express app, using a request-local SQLite projection backed by one Supabase `web_workspace_state` JSONB row per configured workspace. Serialize hosted requests with a PostgreSQL advisory lock. Keep desktop operational storage SQLite-first and manual cloud snapshots append-only.
- **Reason:** Vercel function files are temporary and instance-local, while the app's existing operational routes are SQLite-based. Supabase provides persistence without requiring Firebase billing or rewriting the desktop data model.
- **Consequences:** Apply migration `0009_web_workspace_state`. Configure `SUPABASE_DATABASE_URL`, `CLOUD_BACKUP_WORKSPACE_ID`, `JWT_SECRET`, and `INITIAL_ADMIN_EMAIL` in Vercel; preserve `CLOUD_BACKUP_TOKEN` for manual desktop backups. The hosted deployment is one shared workspace, not multi-tenant. The first Admin must sign up with the configured owner email when no Admin exists.
- **Status:** Deployed; user verified hosted signup/login and database requests

## 2026-11-27 — Expose the Vite app and backup API on Vercel

- **Decision:** Route `/api/*` to the backup API service and all remaining public paths to the static Vite app in the Vercel Services deployment.
- **Reason:** Services are private unless exposed by top-level rewrites; the supplied successful build had no route for the app service.
- **Consequences:** The root page and token-protected backup API are exposed by rewrites. The 2026-11-28 hosted workspace API decision extends this service to mount auth/workspace routes with Supabase persistence.
- **Status:** Active; extended by the 2026-11-28 hosted workspace decision

## 2026-11-27 — Keep desktop cloud backup manual and append-only

- **Decision:** Upload a reviewed local SQLite snapshot to the configured cloud workspace only after explicit confirmation. Keep snapshots append-only and do not enable background synchronization. The hosted backup API uses a manually provisioned long token; Supabase credentials remain server-side.
- **Reason:** Desktop accounts are local and are not cloud identities yet. A reviewed, append-only snapshot avoids merging with unrelated rows or losing prior cloud copies.
- **Consequences:** Configure the hosted API URL in the desktop and provision its token/workspace ID on Vercel. Replace this one-client credential model with per-user/workspace authorization before broader use.
- **Status:** Active for the prototype

## 2026-11-27 — Use the Supabase-specific Drizzle config for cloud migrations

- **Decision:** Apply Supabase migrations with `npm run db:migrate:supabase`, which explicitly loads `drizzle.supabase.config.ts`; keep `db:migrate` for the `DATABASE_URL` target.
- **Reason:** The workspace has separate general and Supabase database URLs, and the default Drizzle command does not infer the cloud target.
- **Consequences:** Check the selected database target before applying migrations; use the explicit Supabase script for cloud schema changes.
- **Status:** Active

## 2026-11-27 — Bundle the local API runtime with desktop builds

- **Decision:** Electron builds without an external renderer URL start the Express API in-process and serve the built UI from a loopback-only ephemeral port. Keep operational data in SQLite under Electron's per-user app data directory.
- **Reason:** Offline signup and workspace requests use the local API; a file-loaded renderer has no API server to receive them.
- **Consequences:** Include the generated `server.js` bundle in the desktop package. Hosted backup/sync is a separate later milestone.
- **Status:** Active for offline desktop prototyping

Add newest decisions at the top using the template. Mark a decision superseded when it changes; preserve the earlier rationale for traceability.

## 2026-11-27 — Keep retail workspace operations SQLite-first

- **Decision:** The main retail workspace continues to read and write its operational inventory, sales, and utang ledger in local SQLite. Drizzle PostgreSQL mirrors those records through the existing backup/restore path. Extend the active `inventory_items` model rather than silently merging it with PostgreSQL `products`.
- **Reason:** The main Inventory and Sales pages use SQLite workspace routes. PostgreSQL `products` and `inventory_batches` are a separate existing subsystem with different consumers and data; merging them without an explicit mapping could overwrite or orphan records.
- **Consequences:** The app gains retail price/unit/SKU fields, fractional quantities, sale snapshots, archive imports, and local credit-ledger support. Existing SQLite files are snapshotted before the additive startup migration. PostgreSQL `products` remains separate until its consumers and data are mapped. Multi-store RLS and continuous outbox sync remain deferred. Apply Drizzle migrations `0005` and `0006` before using extended cloud backup/restore fields.
- **Status:** Active for the single-store retail milestone

## 2026-11-26 — Use a dedicated Supabase connection for cloud backups

- **Decision:** Cloud backup, restore, reachability checks, and cloud-account lookups use `SUPABASE_DATABASE_URL`; `DATABASE_URL` remains the app's general PostgreSQL connection.
- **Reason:** Local development may point `DATABASE_URL` at a local PostgreSQL service. Treating any reachable PostgreSQL server as Supabase can make backup status appear healthy while writing to the wrong database.
- **Consequences:** Configure the Supabase Session Pooler URL as `SUPABASE_DATABASE_URL` in each runtime that offers cloud backup. Keep its value out of source control. Apply the Drizzle migrations to Supabase before backup/restore; existing installs without this value report Supabase as unconfigured and cannot use cloud backup until configured.
- **Status:** Active

## 2026-11-25 — Apply Supabase schema through Drizzle migrations

- **Decision:** Manage the app's Supabase PostgreSQL schema through versioned Drizzle migrations, applying them with `npm run db:migrate` locally and from GitHub Actions on `main`.
- **Reason:** This keeps the deployed schema traceable to the repository and repeatable across environments.
- **Consequences:** Generate and review migrations before applying them; add the Session pooler connection as the `SUPABASE_DATABASE_URL` GitHub repository secret because standard GitHub-hosted runners use IPv4. Use `db:push` only for deliberate schema push workflows, not routine deployment.
- **Status:** Active

## 2026-11-25 — Use Supabase/PostgreSQL with branch-per-feature workflow

- **Decision:** Use Supabase/PostgreSQL (not local SQLite) for Inventory Starter MVP and pair DB/backend/frontend branches.
- **Reason:** Team chose Supabase for managed Postgres and easier shared environments; branch isolation reduces migration risk.
- **Consequences:** Guardrails shift from zero-cloud to managed-cloud; migrations must be applied per branch and reviewed before merge.
- **Status:** Superseded for daily retail workspace operations by the 2026-11-27 SQLite-first decision; PostgreSQL remains the cloud mirror and separate batch subsystem.

## 2026-11-25 — {{DECISION_TITLE}}

- **Decision:** {{DECISION_STATEMENT}}
- **Reason:** {{REASON}}
- **Consequences:** {{CONSEQUENCES}}
- **Status:** Active
