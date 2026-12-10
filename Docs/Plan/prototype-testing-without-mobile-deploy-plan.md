---
Docs type: Testing Plan
Date: 2026-12-04
Project: TallyLedger (Inventory)
Topic: End-to-End Prototype Testing Without Mobile Deployment
Status: Proposed (Plan Only)
---

# Prototype Testing Plan (Frontend to Data Storage Without Android/iOS Deployment)

## 1. Goal

Validate **UI workflows → business logic → database persistence** end-to-end before investing time in Android (`.apk`/`.aab`) or iOS (`.ipa`) builds and store deployments.

---

## 2. Testing Tiers (Zero Mobile Deployment Required)

### Tier 1: Local Full-Stack Browser & Desktop Testing
Using existing scripts in `package.json`:
- **Web Dev Server (`npm run dev` / `npm run dev:web-test`):** Run the React/Vite frontend and Express server (`server.ts`) locally to test forms, state, API endpoints, and database writes.
- **Desktop Shell (`npm run electron:dev` / `npm run desktop:preview`):** Verify the exact Electron wrapper and local SQLite persistence.
- **Database Verification (`npm run db:seed`, `npm run db:studio`):** Seed test data and inspect SQLite/PostgreSQL rows immediately after UI actions (sales, voids, stock updates, *utang* payments).
- **Mobile Viewport Simulation:** Use Chrome/Edge DevTools Device Mode (e.g., `390×844`) to validate responsive layouts and touch target sizing while hitting real storage.

### Tier 2: Real Phone Browser over Local Wi-Fi (LAN Testing)
- Run the dev server bound to LAN (`0.0.0.0`) and open `http://<PC-LAN-IP>:<port>` on a physical phone browser.
- **What this validates:** Real touch ergonomics, mobile keyboard behavior, network latency, and live reads/writes against your local/staging database with zero native build.
- **QR / Camera note:** TallyLedger includes `jsqr` in `package.json`. Mobile browsers require `HTTPS` (or `localhost`) for camera access; use a local HTTPS proxy/tunnel when testing camera QR scanning on a phone browser.

### Tier 3: Hosted Web / PWA Preview (Staging Cloud Verification)
- Deploy a preview web build (e.g., using `build:vercel-api` + Vite build) connected to a **dedicated dev/staging Supabase project** (never production).
- Install via browser **"Add to Home Screen"** on Android/iOS to test mobile-like full-screen UX, auth, and cloud Postgres persistence.

### Tier 4: React Native / Expo Go (If Mobile uses React Native later)
- Use **Expo Go** via QR code on a physical phone to test native-feeling mobile screens against your local or staging API/Supabase backend without compiling `.apk`/`.ipa` binaries.

---

## 3. What to Defer Until Native Mobile Builds

Save native Android/iOS builds (or emulators) for hardware/OS-specific features that browsers cannot replicate:
- On-device mobile SQLite offline storage
- Native Bluetooth/USB thermal receipt printing
- Background sync and push notifications

---

## 4. Recommended Verification Workflow

1. **Build & test feature logic locally** (`npm run dev` + `npm run db:studio`) against dev SQLite or staging Supabase.
2. **Test mobile layout & touch flow** via DevTools Device Mode and LAN phone browser.
3. **Run `npm run lint`** (`tsc --noEmit`) to catch TypeScript contract mismatches early.
4. **Only package native Android/iOS builds** once the Frontend → Storage behavior is stable and verified.
