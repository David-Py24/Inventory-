---
Docs type: Architecture Plan
Date: 2026-12-04
Project: TallyLedger (Inventory)
Topic: Desktop-Only Repo & Mobile Separation Strategy
Status: Proposed (Plan Only)
---

# Desktop-First Repository & Mobile Separation Plan

## 1. Decision Summary

Keeping this repository (`Inventory` / TallyLedger) focused on **Desktop** is the right strategy right now—**provided Mobile is separated into its own repository (or dedicated workspace folder) rather than a long-lived Git branch**.

---

## 2. Why a Long-Lived `mobile` Git Branch Should Be Avoided

- **Dependency & tooling conflicts:** Desktop relies on `electron`, `electron-builder`, and local SQLite, while Mobile relies on Capacitor or React Native/Expo toolchains. Maintaining both on diverging Git branches creates frequent conflicts in `package.json`, build scripts, and shared files.
- **Business-logic drift:** Fixes to inventory deductions, sales, or *utang* balance rules on `main` would have to be manually cherry-picked into the `mobile` branch.

---

## 3. Recommended Separation Options

### Option A: Separate Mobile Repository (Recommended for React Native / Expo or distinct Mobile UI)
- **This repo (`Inventory`):** Remains Desktop-first (`Electron + Vite/React + local SQLite + Supabase backup/sync`).
- **New repo (e.g., `TallyLedger-Mobile`):** Holds the mobile app, mobile dependencies, and Android/iOS build configs independently.
- **Shared boundary:** Both repositories integrate against the **same canonical backend/Supabase contract** (tables, enums, unit conversion rules, sales/*utang* calculations, and auth/RLS).

### Option B: Single Repo with a `mobile/` Package (Alternative for Capacitor / shared TS code)
- Keeps `server/db/schema.ts`, validation schemas, and TypeScript types in one place on `main` without Git branch divergence.
- Still allows `desktop:build` to remain independent.

---

## 4. Prerequisites Before Starting the Mobile Repo

Per `Planning review.md`, resolve these items in the Desktop/Backend layer first so Mobile is not built against a moving target:

1. **Canonical Data Contract:** Unify naming, enums, and nullability across SQLite, PostgreSQL (`server/db/schema.ts`), and TypeScript interfaces.
2. **Sales & *Utang* Model:** Finalize whether sales use a header + line-items structure, how payments allocate to sales, and how balances are derived.
3. **Unit Conversion Rules:** Define explicit stock deduction and break-pack validation rules.
4. **Multi-Store Auth & RLS:** Establish authenticated Supabase user context and `store_id` isolation end-to-end before a mobile client connects directly.
5. **Sync vs. Backup/Restore Boundary:** Clarify whether Mobile reads/writes live to Supabase/API or maintains its own offline outbox.

---

## 5. Rollout Sequence

1. **Stabilize Desktop on `main`** and finalize the canonical schema + Supabase migrations (`drizzle.supabase.config.ts`).
2. **Document the API / Supabase contract** as the integration boundary for all clients.
3. **Create the separate Mobile repository** (or `mobile/` workspace) targeting that versioned contract, rather than branching off the Desktop Git history.
