---
Docs type: Architecture Plan
Date: 2026-12-12
Project: TallyLedger Mobile
Topic: Offline-First Mobile Frontend
Status: Proposed; structure and implementation not started
---

# Offline-First Mobile Frontend Architecture Plan

## Goal and boundary

Build a separate mobile client that remains usable during temporary internet outages. This repository owns the mobile UI, on-device data access, and mobile-to-server synchronization client. The existing Inventory repository remains the owner of backend services, business rules, and server data. Do not copy the Express server or Electron shell into this repository.

## Recommended starting direction

Use Expo + React Native + TypeScript for a native mobile app, with `expo-sqlite` for durable on-device workspace data. Expo documents SQLite persistence across app restarts and describes local-first apps as reading and writing directly to a device database while offline. Treat this as the recommended direction for review, not an irreversible framework decision.

References:
- [Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/)
- [Expo local-first architecture](https://docs.expo.dev/guides/local-first/)
- [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/)

## Offline behavior

- After a successful online sign-in and initial workspace download, the app should reopen that workspace and support approved core workflows without a network connection.
- Reads come from the local database. A successful local write updates the UI immediately and commits both the domain change and a sync-outbox record in one local transaction.
- Network-dependent work is queued with a stable operation ID and visible state such as queued, syncing, accepted, or needs attention. Retry must not duplicate a sale or payment.
- First-time account setup, account recovery, and initial workspace download require connectivity unless a separate product decision adds another supported path.
- The app must identify stale local data and pending changes. Reconnection does not imply that the server has accepted every queued operation.

## Data and synchronization boundary

The mobile client must sync versioned domain operations through an authenticated backend contract. Do not treat the current whole-workspace JSON snapshot or compare-and-set save as a complete multi-device transaction protocol. Each server-accepted operation needs idempotency, validation, authorization, and a durable acknowledgement. The mobile database needs schema migrations and must retain unacknowledged outbox entries across app restarts and upgrades.

Before implementation, define:

1. Canonical API DTOs and schema versions shared by desktop, web, and mobile.
2. Supported mobile operations and their server-side transaction rules, especially sales, stock deductions, voids, and UTANG payments.
3. Operation IDs, ordering, acknowledgement, retry, and permanent-failure behavior.
4. Entity revision/conflict detection and the user-visible resolution path.
5. Authentication/session behavior for a previously registered device when offline.

## Multi-device inventory constraint

A disconnected device cannot know about stock changes made by another disconnected device. If multiple devices may sell the same stock offline, the system cannot guarantee a global no-oversell rule without a policy such as preallocated per-device stock, restricting offline sales to one device, or permitting later reconciliation. Last-write-wins is not suitable for sales, payments, or stock movements. This policy must be decided before promising simultaneous offline operation across devices.

## Backend readiness

The main repository's 2026-12-11 browser cutover plan says browser operational mutations still depend on Express and the Supabase workspace snapshot alone is not a complete operational path. Desktop operational data is SQLite-first. Therefore, first review the existing API and define a mobile-capable authenticated sync contract; do not assume the current browser snapshot path can safely serve mobile offline sync unchanged.

Related project references:
- `Inventory/Docs/Plan/desktop-mobile-repo-separation-plan.md`
- `Inventory/Docs/Plan/browser-supabase-auth-and-workspace-cutover-plan.md`
- `Inventory/Planning review.md`

## Proposed delivery phases

1. **Contract and policy:** confirm mobile platform targets, offline workflows, identity, shared-device model, multi-device stock policy, and canonical API contract.
2. **Repository shell:** add the selected app framework, navigation shell, environment handling, and local SQLite migrations without connecting production data.
3. **Local workflows:** implement one vertical slice end to end against local data, including app restart and pending-operation visibility.
4. **Sync contract:** implement authenticated, idempotent operation upload and server acknowledgements against a development environment.
5. **Recovery and conflict handling:** exercise airplane-mode use, reconnect retries, duplicate delivery, account switching, app upgrade, and conflicting stock/sale changes.

## Decisions still open

- Android only initially, or Android and iOS together?
- Which workflows must work offline in the first release (catalog, receiving, sales, UTANG, reports, user administration)?
- Is there one active mobile device at a time, or can multiple phones and the desktop transact against one store while offline?
- Can an already authenticated user unlock offline, and what device credential or session lifetime is acceptable?
- Should synchronization start automatically when connectivity returns, and how should rejected/conflicting records be corrected?
- What local-data backup, encryption, retention, and lost-device recovery behavior is required?

## Status

Planning only. No app framework, dependencies, application folders, sync protocol, or production data integration have been added.
