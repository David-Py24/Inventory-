# Browser Supabase Auth and Workspace Cutover Plan

**Date:** 2026-12-11  
**Status:** Proposed; implementation has not started  
**Scope:** Browser/web runtime only. Keep Electron desktop local accounts on their existing local API and SQLite path.

## Discussion and agreed direction

The browser login should use Supabase Auth with the project's publishable (anon) key, and row-level security should protect each user's cloud workspace. Desktop local-account login and its per-account SQLite isolation should continue unchanged.

The attached screenshot showed a browser login posting to `http://localhost:8081/api/auth/login` and receiving `403 Forbidden`, while the page identified the installation as using private local accounts. The user clarified that the displayed account and password were mockups, not real credentials.

The initial review found that browser and desktop paths are not fully separated at startup: the app probes `/api/auth/local/status`, and an enabled local-account registry can force the UI's auth mode to offline. Direct Supabase password sign-in and a `user_workspace_sync` table with an authenticated-user RLS policy already exist in the source. The sync table currently serves snapshot sync; most operational workspace reads and writes still use Express routes.

Therefore, changing only the browser login call is insufficient for the intended move away from a hosted API. Browser authentication and the full workspace data path must be aligned together, or users may authenticate successfully but fail when loading or editing workspace data.

## Current implementation facts

- `src/lib/supabase.ts` implements password sign-in/sign-up, token refresh/sign-out, and read/upsert operations against `user_workspace_sync` using the Supabase Auth access token and publishable key.
- `server/db/migrations/0011_supabase_user_account_sync.sql` enables RLS and permits authenticated users to manage only the row whose `user_id` matches `auth.uid()`.
- `src/App.tsx` currently calls the Express auth API for login/sign-up and workspace loading.
- `src/api/client.ts` routes ordinary workspace and operational mutations through `/api/...` Express endpoints.
- `src/pages/SettingsPage.tsx` already has Supabase-backed snapshot sync flows, but this does not make regular browser workspace operations independent of Express.
- Desktop local accounts are tied to the Electron runtime, local account registry, and isolated SQLite workspaces; those flows must remain intact.

## Planned work

1. **Separate runtime auth selection.** Ensure browser mode never switches to desktop local-account auth based on a local API status response. Keep the existing Electron detection and local-account setup/login behavior for desktop.
2. **Use Supabase Auth in browser.** Route browser login, sign-up, session restore/refresh, and sign-out through `src/lib/supabase.ts`. Handle email confirmation and missing/invalid Supabase configuration clearly. Do not send browser credentials to `/api/auth/login` or `/api/auth/signup`.
3. **Define the browser workspace contract.** Use the authenticated user's RLS-protected `user_workspace_sync` row as the browser workspace record, including a versioned and validated payload. Decide how a first login initializes an empty workspace and how legacy/local data is imported without silently overwriting cloud state.
4. **Move browser workspace reads and writes off Express.** Replace or adapt every operational browser API call so app features read and update the Supabase workspace record directly. Preserve existing transactional rules for inventory, sales, receipts, notebooks, UTANG, and settings. Use atomic updates/RPCs where concurrent changes or related records require them; the single-row JSON snapshot must not introduce lost updates or break invariants.
5. **Keep desktop behavior isolated.** Desktop local-account operations continue using their existing local API and SQLite workspace context. Supabase sync from desktop remains an explicit transfer/sync action unless a separate product decision changes that behavior.
6. **Review schema, migration, and setup docs.** Confirm the Supabase migration is applied in each target project, document required `VITE_SUPABASE_URL` and publishable/anon key configuration, and ensure no service-role secret is exposed to the browser.
7. **Verify both paths.** Check browser sign-in/sign-up/session restoration, RLS isolation between two Supabase users, workspace load/save, reload persistence, and the desktop local-account login and data isolation paths. Record which checks were actually run and any live-project setup still outstanding.

## Decisions and safeguards

- **Browser identity:** Supabase Auth user ID is the owner key for the browser workspace row.
- **Authorization:** Browser requests use the publishable/anon key plus that user's Supabase access token; RLS remains the enforcement boundary.
- **Desktop identity and storage:** Existing local-account IDs and SQLite workspace isolation remain authoritative for desktop local accounts.
- **No silent overwrite:** First-login initialization and any local-to-cloud migration need an explicit, reviewable policy for existing data and conflicting snapshots.
- **Concurrency:** A single JSON workspace row is simple but risks overwriting concurrent sessions. The implementation must use a version/updated-at compare-and-set or move critical entities/transactions to normalized tables/RPCs before claiming safe multi-session writes.
- **Secrets:** Never put Supabase service-role credentials in Vite/browser configuration.

## Open implementation questions

- Is the browser workspace intended to support multiple simultaneous users editing one shared workspace, or is each Supabase account's workspace private to that user?
- Should a first-time Supabase user start with an empty workspace, import an existing local snapshot, or choose between these paths?
- Should the workspace remain one JSON payload for the first release, or should operational data be normalized into RLS-protected tables to support transactions and concurrent edits?
- Which Supabase project(s) are the target for initial validation, and are their migrations and auth email-confirmation settings ready?

## Progress

- Reviewed the current browser/desktop auth selection, Supabase client, RLS migration, and Express API boundary.
- Decisions (2026-12-11): browser workspace is private per Supabase user, stored as a versioned JSON envelope in `user_workspace_sync` with compare-and-set writes; first login starts empty, and local-snapshot import must be an explicit opt-in.
- **Done (Phase A):** step 1 (browser skips the local-account probe); step 2 (browser login/sign-up/session restore/sign-out use Supabase in `src/App.tsx`); step 3 contract in `src/lib/browserWorkspace.ts` (envelope `schemaVersion: 1`, empty first-login init, legacy desktop snapshots are never overwritten); CAS helpers in `src/lib/supabase.ts`; migration `0012_browser_workspace_version.sql` (not yet applied to any Supabase project). Browser settings save goes through the cloud workspace.
- **Remaining:** step 4 for all other mutations (inventory, sales, receipts, notebooks, UTANG, bills/funds/goals, users) still call Express and will fail in the browser; opt-in local snapshot import; steps 6-7.
- Verification: TypeScript typecheck only. No live Supabase, browser, RLS two-user, or desktop checks have been run.
