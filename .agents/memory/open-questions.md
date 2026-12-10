# Open questions

Keep only questions that affect future work. Add a next step; delete or resolve entries when answered.

## Google Drive backup setup and release

- **Question:** Which Google Cloud OAuth desktop client and consent-screen configuration will Inventory use, and what verification is required for the app's Drive scope and distribution?
- **Next step:** Create the Google Cloud project/client, enable the Drive API, confirm the current verification requirements, then implement and exercise the desktop authorization, upload, and restore flow against a test account.
- **Status:** Active; blocks live OAuth verification.

- **Question:** Should Drive backups be encrypted by Inventory before release, and how should users recover the encryption key on a new device?
- **Next step:** Decide passphrase/recovery-key handling before broad rollout; current SQLite files are readable by anyone with access to the Drive folder.
- **Status:** Active; user-facing disclosure is present.

- **Question:** How should a user discover and open another person's shared Drive backup safely?
- **Next step:** Design a Google Picker-based file selection flow using the narrow `drive.file` scope; do not treat a shared folder as available until the recipient explicitly grants the app access to the backup.
- **Status:** Active; deferred beyond the personal Drive backup flow.

## Per-account SQLite schema upgrades

- **Question:** How should existing local account workspace databases be migrated when an app release advances the workspace schema version?
- **Next step:** Extend the ordered additive migration path for future schema versions and exercise each migration with representative older workspace files before release.
- **Status:** Active; version 3→4 notebook archive migration is implemented, broader upgrade coverage remains pending.

## Cloud backup credential and retention lifecycle

- **Question:** How should backup tokens be provisioned and rotated, and how long should append-only snapshots be retained?
- **Next step:** Define revocation and retention rules before using the prototype flow for multiple clients or long-term records.
- **Status:** Active

## Retail database follow-up

- **Question:** How should repayments be allocated to individual credit sales, and how should voids/refunds reverse those allocations?
- **Next step:** Define allocation and reversal rules before enabling financial edits or refunds for `UTANG`/`PARTIAL` sales.
- **Status:** Active

- **Question:** When should the separate PostgreSQL `products`/`inventory_batches` subsystem be merged with the SQLite workspace inventory catalog?
- **Next step:** Map current product IDs, batches, API consumers, and restore behavior before planning a cutover.
- **Status:** Active

- **Question:** What backup cadence, retention, and recovery targets are required for the counter installation?
- **Next step:** Decide targets and rehearse restore on representative data before operating the retail ledger in production.
- **Status:** Active
