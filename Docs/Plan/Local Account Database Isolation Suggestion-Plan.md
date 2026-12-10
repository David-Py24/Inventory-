# Local Account Database Isolation — Finalized Decisions

**Date:** 2026-11-30  
**Status:** Decisions finalized; implementation design and work remain  
**Detailed plan:** [Local account database isolation plan](local-account-database-isolation-plan.md)

This note captures the product and architecture choices for the local-account isolation work. The linked plan is the implementation planning source of truth and contains the current-state findings, migration steps, phases, risks, and acceptance criteria.

## Decisions

1. **Account creation:** First-run setup creates the primary `LOCAL_ADMIN` with a user-chosen password and no default credentials. Afterward only an authenticated `LOCAL_ADMIN` creates or disables separate local accounts. Same-store staff share one workspace and use in-app role/PIN controls; local accounts are for separate owners/businesses or sandbox profiles.
2. **Account/workspace mapping:** One local account maps to one dedicated workspace SQLite database in v1.
3. **Existing data:** Before migration, snapshot the legacy `tallyledger.db` using `VACUUM INTO` and verify it. First-run setup offers an explicit choice to assign the shared legacy workspace to the primary admin or start fresh while retaining the snapshot. Never infer historical row ownership or duplicate the shared data. Keep the original until integrity and row-count checks pass.
4. **Sessions:** Resolve every protected request's account through the local registry and attach the mapped database in request context. Do not use a global operational SQLite singleton or mutable active-database pointer. The desktop UI permits one active local account across windows and clears account state on logout/switch.
5. **Recovery and removal:** Show a generated one-time 24-character recovery key at account creation and store only its hash. Permit offline password reset with that key or through authenticated `LOCAL_ADMIN` reset. Account removal requires a verified export, disables the registry account, and archives the database with its SQLite sidecars.
6. **Backup/restore:** Local export and restore operate on one account's DB, use a clean `VACUUM INTO` snapshot and a non-secret manifest, validate schema compatibility, and create a safety snapshot before restore. Password-protected packages are a later option. Supabase Storage/off-device backup changes are outside this implementation and need a separate design.

## Scope boundary

These choices apply to offline/local accounts in the Electron desktop app. Hosted Online mode remains a shared workspace. The plan does not include multi-device identity, background synchronization, or cloud multi-tenancy.

## Implementation status

No source implementation has started. The linked plan is ready to be translated into a reviewed implementation breakdown; it is not a claim that the feature is implemented or verified.
