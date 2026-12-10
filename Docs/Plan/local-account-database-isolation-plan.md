# Local Account Database Isolation Plan

**Date:** 2026-11-30  
**Status:** Implementation in progress; runtime not yet verified  
**Scope:** Offline/local accounts in the Electron desktop app  
**Decision source:** [Local Account Database Isolation Suggestion-Plan.md](Local%20Account%20Database%20Isolation%20Suggestion-Plan.md)

## Goal

Allow multiple owners or independent businesses to use one PC or laptop with separate local accounts and separate SQLite workspace databases. After signing in, each account can access only the records and settings in its mapped database. Staff working in the same store continue to share that store's workspace and use in-app roles/PIN controls.

## Current behavior and gap

- The packaged Electron app sets one `SQLITE_DB_PATH` at `app.getPath('userData')/tallyledger.db`.
- `server/db/sqlite.ts` opens one module-level SQLite connection at startup. The `users` table and workspace data share that file.
- Offline login verifies a user in that shared `users` table and issues a JWT containing the user ID. Protected routes continue to use the global SQLite connection, so login does not select an isolated database.
- The renderer may retain state in browser `localStorage`; implementation must audit and clear or scope account-specific cached state.

## Finalized decisions

1. **Account creation:** On a fresh installation, show first-run setup to create the primary `LOCAL_ADMIN`; no default password. After setup, only an authenticated `LOCAL_ADMIN` can create or disable local accounts. No login-screen self-service signup. Same-store staff share a workspace and use in-app role/PIN controls; separate local accounts represent distinct owners, businesses, or sandbox profiles.
2. **Mapping:** One local account maps to one workspace database for v1. Multiple workspaces per account are out of scope.
3. **Legacy data:** Before changing an existing `tallyledger.db`, create and verify a timestamped `VACUUM INTO` snapshot under `backups/`. First-run setup requires the new admin to choose either (a) assign the legacy workspace to that account or (b) start with a fresh workspace and retain the snapshot for manual export. Never duplicate shared legacy rows or infer row ownership. Retain the original DB until integrity and row-count checks pass.
4. **Sessions:** Resolve each protected request's authenticated account ID through the local registry and attach that account's workspace DB in `AsyncLocalStorage` request context. Existing SQLite calls resolve through a context-aware proxy; no mutable process-wide active-database pointer is used. The Electron UI allows one active signed-in account across app instances; logout/account switch clears account-scoped state.
5. **Recovery and removal:** Generate a one-time 24-character recovery key at account creation, display it once, and store only a password hash of it. A valid recovery key can reset that account's password offline. `LOCAL_ADMIN` can also initiate resets under authenticated admin control. Account removal first exports and verifies a workspace snapshot, then disables the registry account and moves its database and SQLite sidecars into `archived-workspaces/`; no automatic deletion.
6. **Backup/restore:** Local backup is per-account and uses `VACUUM INTO` to create a consistent standalone SQLite file, paired with a manifest containing schema version, opaque workspace ID, and export time. The manifest contains no password hashes or token secrets. Restore validates schema compatibility, makes a safety backup, and replaces only the authenticated account's workspace. Password-protected archive packaging may be considered after the basic local export flow; cloud/Supabase Storage backup changes are out of scope for this implementation and require a separate decision.

## Recommended architecture

Maintain a small local account registry and one workspace DB per local account:

```text
<Electron userData>/
  local-accounts.sqlite       # identity, password/recovery hashes, status, mapping
  workspaces/<opaque-id>.sqlite
  backups/                    # verified migration and pre-restore snapshots
  archived-workspaces/        # disabled accounts' retained workspace files
```

The registry stores normalized login identifiers, account ID, password hash, optional recovery-key hash, account status, opaque workspace ID, and timestamps. It stores no operational records. Derive the DB path only from a validated registry mapping and a generated opaque ID; never accept a path or workspace ID from the client as authority. Keep DB/WAL/SHM sidecars together. Apply restrictive filesystem permissions where supported, while recognizing that this does not protect data from someone with access to the same OS profile and files.

New workspace provisioning creates the account registry record and workspace schema/settings as one recoverable operation. If either step fails, roll back the registry entry or leave a clearly recoverable provisioning state; do not expose a partially initialized account.

Hosted Online mode retains its existing shared-workspace behavior. This plan does not add hosted multi-tenancy, cross-device sync, or cloud backup ownership changes.

## Legacy migration details

Before setup modifies any legacy data:

1. Create a timestamped snapshot with SQLite `VACUUM INTO` and run `PRAGMA integrity_check` on it.
2. Show the admin both migration choices, describing that the old workspace was shared and cannot be split by historical user.
3. If assigning the legacy workspace, copy it into the new admin's workspace. Import eligible legacy identities into the registry with `PASSWORD_RESET_REQUIRED`; exclude known demo/default credentials. Require each imported account to complete password reset using an admin-issued reset or a recovery path before login.
4. Remove legacy password hashes from the operational workspace copy once authentication has moved to the registry. Preserve non-secret user/profile records only if the workspace's team/role UI still needs them, and ensure they cannot authenticate.
5. Verify integrity and table row counts against the source snapshot. Retain the original file and verified snapshot until verification succeeds.
6. If starting fresh, provision a new empty workspace and leave the legacy DB and snapshot available for manual export; do not import old identities as active local accounts.

The exact presentation and failure-recovery UI for this one-time migration belongs in the implementation design, but the two choices and their data effects are fixed here.

## Implementation phases

### 1. Registry and first-run account lifecycle

- Define and migrate the registry schema independently of workspace schema migrations.
- Implement first-run `LOCAL_ADMIN` setup, admin-managed account creation/disable, password reset, and one-time recovery-key display.
- Keep account status transitions auditable and reject disabled or reset-required accounts at login.

### 2. Per-account workspace provisioning and request context

- Refactor DB initialization so workspace connections are opened from trusted registry mappings.
- Bind the resolved database to request-scoped `AsyncLocalStorage` context; ensure all operational and backup/restore SQLite calls resolve through that context-aware layer.
- Ensure login uses the registry while workspace user/profile routes cannot create an alternate path into another account's DB.
- Keep hosted request-local projection behavior and its existing shared-workspace semantics working separately.

### 3. Renderer/session isolation

- Audit localStorage, sessionStorage, in-memory caches, and Electron windows for account-specific state.
- Clear caches and invalidate/redirect all open windows on logout or account switch. Enforce one active local account for the desktop UI.
- Ensure credentials/tokens are not exposed in logs or the registry beyond required salted hashes.

### 4. Legacy migration

- Implement snapshot, first-run choice, migration, integrity checks, rollback/recovery behavior, and original-file retention as defined above.
- Ensure migration is idempotent and can resume or safely retry after interruption.

### 5. Account-scoped backup, restore, and archival

- Implement verified per-account export and pre-restore snapshots with a manifest.
- Require export verification before disabling/removing an account; move its DB and sidecars into the archive location.
- Validate schema compatibility and target mapping before restore; make the restore atomic or recoverable.
- Treat password-protected packaging and cloud/off-device storage as later scope.

## Acceptance criteria

- First-run setup creates a `LOCAL_ADMIN` without any known default credential; later local accounts require admin authorization.
- Two local accounts map to distinct DB files and can each create/read/update their own workspace data without seeing the other's data.
- A token cannot select another account's database by changing request parameters, headers, or token claims.
- Concurrent API requests do not cross database boundaries; desktop windows enforce one active local account and clear state on switch/logout.
- Each newly provisioned workspace has the current schema/settings and can be independently backed up and restored.
- Forgotten passwords can be reset through the specified local recovery/admin path; disabled/reset-required accounts cannot log in.
- Existing installations are snapshotted before migration; the admin chooses assign-legacy or start-fresh; shared data is never silently duplicated or assigned to inferred owners.
- Account archival retains a verified export and database sidecars; restore affects only the signed-in account's mapped DB.
- Hosted Online continues to use its existing shared workspace behavior.

## Risks and implementation cautions

- Many routes import the SQLite compatibility proxy; every operational caller, including backup/restore and future routes, must be audited to ensure it runs inside the authenticated request context.
- Registry and workspace files can become inconsistent after process or device failure; provisioning, restore, migration, and archival need explicit recoverable states.
- SQLite WAL mode requires consistent snapshots and correct handling of `-wal`/`-shm` sidecars during moves.
- Admin password resets and recovery keys are account takeover mechanisms; require authenticated admin actions, one-time display, rate limits, and non-logged handling.
- Local DB separation is application-level isolation, not encryption from another person using the same OS profile or filesystem access.
- Supabase Storage and password-protected export are not part of v1; do not imply those are available until designed and implemented.

## Implementation progress

- Added a separate local account registry, per-account workspace provisioning, request-scoped database resolution, first-run admin setup, account creation, password reset/recovery, and non-destructive archive endpoints with a verified SQLite export and manifest.
- Added desktop UI for first-run setup, recovery-key handling, local account creation/reset/archive, and account-scoped SQLite export/restore. Export pairs the database with a manifest; restore checks integrity, schema version, and workspace identity and creates a safety export. Desktop local-account mode is offline-only so an Online-mode token cannot fall through to the shared legacy database.
- Remaining before release: exercise a representative legacy database, implement restart-time schema upgrades for existing per-account workspace files, inspect the final UI, and run build/runtime checks. TypeScript lint passed; no database migration or Electron runtime check has been run.
