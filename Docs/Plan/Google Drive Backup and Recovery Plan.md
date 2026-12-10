---
Docs type: Implementation Plan
DocsID: PLAN-20261201-google-drive-backup
Project: Inventory
Status: Phase 1 implementation started; Google OAuth configuration pending
Last reviewed: 2026-12-01
---

# Google Drive backup and recovery

## Goal

Give desktop users a plain-language, user-controlled way to keep dated workspace backups in their own Google Drive and restore them on another device. Drive is a file destination, not a live database or synchronization service.

## Product flow

1. In desktop Settings, the user chooses **Connect Google Drive** and completes Google authorization in the system browser.
2. The app creates or reuses a visible `Inventory Backups` folder in that Drive account. The app requests access only to files it creates or the user opens with Inventory.
3. **Back up to Google Drive** creates a verified SQLite export and manifest for the currently signed-in local account, previews the account/workspace and export time, then uploads a new dated copy after confirmation.
4. **Restore from Google Drive** lists the Inventory backup files in the connected Drive folder, lets the user choose one, checks its manifest and SQLite integrity/schema, makes a local safety copy, then requires confirmation before restoring. On another device, the backup's old local account ID is mapped to the currently signed-in local account; its Inventory password is not transferred.
5. Disconnecting Drive removes the app's saved authorization on this device. The user can also remove the app's access in their Google Account settings.

## Data ownership and service boundaries

- Desktop operational data stays in that local account's SQLite workspace. Google Drive stores optional, append-only backup files.
- A Drive backup is not automatically shared with other Inventory accounts. Phase 1 lists backups created by this Inventory installation for the signed-in local workspace. Shared-folder discovery and Google Picker authorization are deferred until that sharing flow is designed.
- Drive does not provide safe concurrent multi-user editing or live sync. Importing or restoring into the hosted web workspace is a separate, reviewed action.
- SQLite backup files are not encrypted by Inventory. Anyone with access to the Drive folder can download and inspect the backup; keep the folder private until a passphrase/encryption design is adopted.
- The current hosted web workspace remains persisted in Supabase. Drive backups do not replace that store; a future web Drive flow may let a user explicitly import a backup into the hosted workspace.
- Supabase RLS protects Supabase tables and account/workspace metadata. Google Drive permissions protect Drive files. Drive access does not bypass Supabase authorization.

## Implementation sequence

### Phase 1 — Desktop Drive backup

- Register a Google OAuth desktop client and enable the Google Drive API.
- Use authorization code with PKCE through the system browser and a loopback redirect. Do not embed a client secret.
- Request Drive's non-sensitive `drive.file` scope plus `openid email` to label the connected account; save refresh credentials through Electron's OS-backed secure storage.
- Store versioned SQLite exports and their manifest in a visible Drive folder, preserving prior copies.
- Add Settings controls for connection status, manual backup, backup listing, restore review, and disconnect.
- Verify restore ownership, schema compatibility, SQLite integrity, and a pre-restore safety export.
- Current development configuration uses `TALLYLEDGER_GOOGLE_DRIVE_CLIENT_ID` and `TALLYLEDGER_GOOGLE_DRIVE_CLIENT_SECRET` in ignored `.env`. Google documents a Desktop client secret as optional, but the current token exchange returned `client_secret is missing`; provide the generated value in the Electron main process and continue using PKCE. Never commit it. Desktop clients cannot keep an embedded secret confidential, so the secret is not a strong security boundary.

### Phase 2 — Hosted workspace import

- Add a separately labeled **Import into web workspace** flow after the web app can connect a Google account.
- Preview the selected file and destination, create a pre-import Supabase snapshot, and use the existing conflict-aware additive merge.
- Keep Supabase's hosted workspace storage and RLS rules in place. Do not add background sync.

## Acceptance criteria

- A user can make a dated backup to their own visible Drive folder without entering a Supabase URL or token.
- A backup remains downloadable from Drive outside Inventory.
- Restore is explicit, maps the backup to the currently signed-in local account, checks schema/integrity, and creates a safety copy first.
- Existing manual Supabase backup and reviewed web-workspace import remain clearly distinct until separately retired.
- No automatic synchronization or silent overwrite is introduced.

## Dependencies and open work

- Google Cloud OAuth client ID and consent-screen configuration are required before live authorization can be exercised.
- Phase 1 uses the connected user's Drive and the app-created `Inventory Backups` folder. Backups created by the app in that Drive are listable; discovering files shared by a different Google account needs a Picker-based access flow and is deferred.
- Confirm Google verification requirements for the selected scope and intended distribution before release.
- Decide retention controls and whether shared-store backups need an in-app ownership label.
- Decide whether to encrypt SQLite backups before broad release; current files contain workspace data and are protected by Drive permissions only.
- The web-to-Drive and Drive-to-web flows belong to Phase 2; Phase 1 is desktop-only.
