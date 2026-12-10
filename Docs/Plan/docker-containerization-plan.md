---
Docs type: Architecture Plan
Date: 2026-12-04
Project: TallyLedger (Inventory)
Topic: Docker Containerization Assessment & Plan
Status: Proposed (Plan Only)
---

# Docker Containerization Plan for Desktop–Mobile Cross-Platform App

## 1. Decision Summary

**Docker is not required** for TallyLedger’s Desktop or Mobile client applications, and it is optional for the backend depending on the deployment and local-development model.

Based on `package.json` and `Planning review.md`, TallyLedger currently targets:
- **Desktop:** Electron (`electron`, `electron-builder` for Windows NSIS `.exe` and macOS `.dmg`) with React + Vite + local SQLite.
- **Backend / Cloud:** Express/Node (`server.ts`, `server/index.ts`), Drizzle ORM (`drizzle-orm`), Vercel API bundling (`build:vercel-api`), and Supabase/PostgreSQL (`@supabase/server`, `drizzle.supabase.config.ts`).

---

## 2. Where Docker Should NOT Be Used

| Target | Packaging / Runtime | Why Docker Does Not Fit |
| :--- | :--- | :--- |
| **Desktop App** | `electron-builder` (`desktop:build`) | End users expect native installers (`.exe`, `.dmg`), not a Docker runtime dependency on Windows/macOS. |
| **Mobile App (Future)** | `.apk` / `.aab` / `.ipa` or PWA | iOS and Android do not run Docker containers natively. Mobile apps use Capacitor, React Native/Expo, or PWA delivery. |
| **Managed Serverless Backend** | Vercel (`build:vercel-api`) + Supabase | Managed platforms already handle runtime packaging and scaling without custom containers. |

---

## 3. Where Docker IS Useful (Optional, Targeted)

1. **Local PostgreSQL Parity (Recommended if adding active sync):**
   - If TallyLedger evolves from local SQLite + backup/restore into an active counter-to-cloud sync API (see `Planning review.md`), a minimal `docker-compose.yml` for **local PostgreSQL** allows testing Drizzle migrations (`drizzle.supabase.config.ts`) and multi-device sync safely without touching cloud Supabase data.
2. **Self-Hosted Backend Deployment (Future option):**
   - If the Express API (`server.js`) is ever moved off Vercel onto a VPS, Cloud Run, AWS ECS, or an on-premise store server, add a single `Dockerfile` for the Node server at that time.
3. **CI/CD Reproducibility (Optional):**
   - Only needed if self-hosting CI runners for cross-compiling native modules or Android builds. Managed CI (GitHub Actions, Expo EAS) removes this need.

---

## 4. Phased Plan

1. **Phase 1 — Current MVP (No Docker):**
   - Continue building Desktop via `npm run desktop:build` / `npm run electron:dev`.
   - Use local SQLite and managed/dev Supabase for cloud backup/restore testing.
2. **Phase 2 — Sync Backend Development (Targeted Docker):**
   - Add a `docker-compose.yml` **only** for a local Postgres container if needed to test schema migrations and sync conflict handling offline.
3. **Phase 3 — Self-Hosting (Only if leaving serverless):**
   - Introduce a production `Dockerfile` for `server.js` only if deploying the API to container-based infrastructure.
