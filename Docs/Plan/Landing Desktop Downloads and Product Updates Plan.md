---
Docs type: Implementation Plan
DocsID: PLAN-20261202-landing-downloads-product-updates
Project: Inventory
Status: Proposed
Last reviewed: 2026-12-02
---

# Landing page downloads and product updates

## Goal

Make the landing page's Desktop option download a real, current installer, and give visitors a dedicated place to review product specifications, release notes, and update availability. Keep web access and in-app desktop updating distinct and clear.

## Current state and gap

- `src/pages/LandingPage.tsx` includes Overview, Features, Download, and Guides sections. The desktop option currently creates a `.txt` file containing package details instead of downloading an installer. Its displayed version, filename, and size are hard-coded.
- `src/utils/landingWindow.ts` supports hash links such as `#/landing/download`; `LandingSection` is a closed union in `src/types.ts`.
- `package.json` configures electron-builder to publish GitHub releases and defines Windows NSIS, macOS DMG, and Linux AppImage targets. The product package version is currently `0.1.0`.
- `electron/main.cjs` already invokes `electron-updater` on packaged startup. The existing updater is therefore a foundation for in-app updates, but the landing-page installer destination and user-facing update history are not wired to release artifacts.
- The Guides section contains help articles. Specifications and release history should be product information pages, with separate navigation and direct links.

## Proposed visitor experience

### Download

1. The **Download Desktop App** action opens the latest stable GitHub Release page (or downloads a platform-specific asset if a reliable supported-platform selector is added). The release page is the canonical source for installer files and their checksums.
2. Show the current stable version, supported operating systems, installer formats, release date, and a short compatibility note. Provide a visible **View release notes** link to the matching update entry.
3. Keep **Open Web App** as a separate action. Keep Android marked unavailable until a real signed release artifact exists.
4. If release metadata cannot be loaded, retain a working link to the canonical releases page and show an honest fallback message. Never create a placeholder file or label a nonexistent installer as downloadable.

### Product information

Add three dedicated landing sections and stable deep links:

- **Specifications** (`#/landing/specifications`): supported platform/runtime requirements; storage and online/offline behavior; account and backup model; feature capabilities; known limitations. Mark items as current and date the page. Source claims from shipped behavior and maintained project facts.
- **Changelog** (`#/landing/changelog`): chronological, versioned release entries with release date, highlights, fixes, and migration or compatibility notes where relevant. Link each entry to its GitHub release.
- **Updates** (`#/landing/updates`): latest stable version, current release status, platform downloads, and a short explanation that packaged desktop clients check for updates on launch. Include a link to release history and a troubleshooting path when an update is unavailable.

These pages share the landing shell and visual system but use their own page layouts and content components. Keep Guides focused on operational help. Add the new links to desktop and mobile landing navigation and use descriptive page titles.

## Release metadata and routing

- Treat GitHub Releases as the release artifact source because the existing electron-builder configuration names GitHub as the publish provider. Confirm the repository owner/name and publish permissions before implementation; do not guess a public URL from local Git configuration without verification.
- Avoid maintaining independent hard-coded version strings in the cards, changelog, and updates page. Prefer one checked-in public release manifest (for example, `public/releases.json`) containing the stable version, release date, notes URL, and per-platform asset URLs, filenames, and sizes. Update it as part of the release checklist.
- Alternatively, read GitHub's public latest-release API at runtime if the deployment can make that request reliably and CORS/rate limits are acceptable. Keep a manifest or canonical release-page fallback so the download page remains usable during API failure. Select one approach during implementation; do not combine sources with unclear precedence.
- For v1, route the desktop CTA to the latest stable release page. This avoids silently selecting a wrong installer on an unsupported OS and lets users see checksums and release notes before downloading. A later OS-aware direct-download CTA can use the manifest's explicit asset map.
- Verify each advertised asset exists and is the artifact for that tag before publishing metadata. Do not publish a version or checksum inferred from package configuration alone.

## Desktop update behavior

- Keep `electron-updater` checks in the Electron main process. Do not expose release tokens or signing credentials to the renderer or web app.
- Confirm the packaged app can discover GitHub releases and publish metadata under the configured owner/repository. Confirm platform signing requirements and installer formats before promising unattended updates across platforms.
- Add a renderer-safe update status surface only if users need actionable feedback: checking, up to date, update available, downloading, ready to restart, and failed with retry/release-page link. Communicate through a narrow preload IPC API; never expose unrestricted IPC.
- Preserve user control over restart/install timing. Show release notes or a **What's new** link when an update is available. Define how update errors and offline startup behave; an update service outage must not block opening the local workspace.
- Desktop auto-update delivery and website installer downloads are related but separate paths: the website provides first-install artifacts; Electron's updater manages already-installed packaged clients.

## Implementation sequence

1. **Confirm release facts:** verify repository identity, current public releases, available artifacts per OS, version/tag convention, and publisher permissions. Reconcile `package.json`'s version with the actual release history before showing a version publicly.
2. **Define metadata contract:** choose the checked-in manifest or public release API, define required fields and fallback behavior, and make the Release page the authoritative installer destination.
3. **Fix Download:** remove the text-blob behavior, make the CTA resolve to the verified release destination, replace hard-coded claims with release metadata, and retain the web and unavailable Android actions.
4. **Add page routing and navigation:** extend `LandingSection`, hash parsing/building, desktop/mobile navigation, page-title handling, and landing content rendering for Specifications, Changelog, and Updates. Preserve existing deep links and landing-window behavior.
5. **Author maintainable content:** write specifications from current behavior; add a dated changelog structure and link releases. Add a release checklist step to update version metadata and notes with every published build.
6. **Review desktop updater delivery:** inspect electron-builder GitHub publishing configuration and `electron-updater` runtime events; add user-visible status only where needed. Confirm no updater failure can block app startup or offline work.
7. **Verify:** exercise all landing hashes and navigation at desktop/mobile widths; verify every platform link points to a real release asset/page; simulate missing metadata and network failure; verify packaged update-check states and that a release can be installed. Report checks not run, especially signed/package and live GitHub release checks.

## Acceptance criteria

- The Desktop CTA leads to a real latest stable release and never downloads generated package-description text.
- The version and assets displayed on the landing page match an actual published release; missing metadata has a useful fallback.
- Specifications, Changelog, and Updates are distinct, directly addressable pages in both desktop and mobile navigation. Existing Overview, Features, Download, Guides, and hash links continue to work.
- Changelog items are versioned, dated, and linked to their corresponding release; product specifications do not present planned or unsupported behavior as shipped.
- The website's first-install flow is distinct from Electron's in-app update flow. Update failures or offline status do not prevent desktop workspace use.
- Release publishing has a documented step to update public version metadata and release notes.

## Open decisions

- What is the verified public GitHub repository/release URL, and which operating systems have published, supported installer artifacts?
- Should v1 link to the GitHub release page, or is there an existing product download domain/CDN that should own the route?
- Should update status be surfaced in-app now, or is existing automatic checking with a release-page link sufficient for the first release-information milestone?
- What support/contact destination should be shown for installation or update failures?
