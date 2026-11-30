# Decision records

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
