import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  History,
  Layers,
  Monitor,
  Search,
  Sparkles,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { CHANGELOG_ENTRIES } from '../utils/documentationParser';
import { PAGE_GUIDES, PAGE_GUIDE_ORDER, type PageGuideId } from '../data/pageGuides';

export type WelcomeTab = 'changelogs' | 'versions' | 'guides';

interface DesktopWelcomeScreenProps {
  storeName: string;
  workspaceSubtitle: string;
  appVersion?: string;
  isAuthenticated: boolean;
  currentUserName?: string | null;
  onOpenApp: () => void;
}

interface ReleaseSummary {
  version: string;
  name: string;
  publishedAt: string;
  notes: string;
  url: string;
  isPrerelease: boolean;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const DESKTOP_RELEASES_URL = 'https://github.com/David-Py24/Inventory-/releases';
const DESKTOP_RELEASES_API_URL = 'https://api.github.com/repos/David-Py24/Inventory-/releases?per_page=10';

const WELCOME_TABS: { id: WelcomeTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'changelogs', label: 'Changelogs', icon: History },
  { id: 'versions', label: 'Versions', icon: Layers },
  { id: 'guides', label: 'Guides', icon: BookOpen },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function openExternalLink(url: string) {
  if (window.tallyLedger?.openExternal) {
    void window.tallyLedger.openExternal(url).catch(() => {
      window.open(url, '_blank', 'noopener,noreferrer');
    });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export const DesktopWelcomeScreen: React.FC<DesktopWelcomeScreenProps> = ({
  storeName,
  workspaceSubtitle,
  appVersion = 'v0.2.0',
  isAuthenticated,
  currentUserName,
  onOpenApp,
}) => {
  const [activeTab, setActiveTab] = useState<WelcomeTab>('changelogs');
  const [guideSearch, setGuideSearch] = useState('');
  const [activeGuideId, setActiveGuideId] = useState<PageGuideId>(PAGE_GUIDE_ORDER[0]);
  const [installedVersion, setInstalledVersion] = useState(appVersion);

  const [releases, setReleases] = useState<ReleaseSummary[]>([]);
  const [releasesLoading, setReleasesLoading] = useState(true);
  const [releasesError, setReleasesError] = useState(false);

  useEffect(() => {
    const api = window.tallyLedger;
    if (!api?.getAppVersion) return;
    let cancelled = false;
    api
      .getAppVersion()
      .then((version) => {
        const trimmed = typeof version === 'string' ? version.trim() : '';
        if (cancelled || !trimmed) return;
        setInstalledVersion(trimmed.startsWith('v') ? trimmed : `v${trimmed}`);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(DESKTOP_RELEASES_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Release feed unavailable');
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error('Invalid release feed');
        const parsed: ReleaseSummary[] = data
          .filter(
            (item: unknown): item is Record<string, unknown> =>
              isRecord(item) && typeof item.tag_name === 'string'
          )
          .map((item) => ({
            version: item.tag_name as string,
            name: typeof item.name === 'string' && item.name ? item.name : (item.tag_name as string),
            publishedAt: typeof item.published_at === 'string' ? item.published_at : '',
            notes: typeof item.body === 'string' ? item.body : '',
            url: typeof item.html_url === 'string' ? item.html_url : DESKTOP_RELEASES_URL,
            isPrerelease: Boolean(item.prerelease),
          }));
        setReleases(parsed);
        setReleasesLoading(false);
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        setReleasesError(true);
        setReleasesLoading(false);
      });
    return () => controller.abort();
  }, []);

  const filteredGuides = useMemo(() => {
    const q = guideSearch.trim().toLowerCase();
    const all = PAGE_GUIDE_ORDER.map((id) => PAGE_GUIDES[id]);
    if (!q) return all;
    return all.filter(
      (guide) =>
        guide.shortLabel.toLowerCase().includes(q) ||
        guide.title.toLowerCase().includes(q) ||
        guide.summary.toLowerCase().includes(q) ||
        guide.actions.some(
          (a) => a.title.toLowerCase().includes(q) || a.description.toLowerCase().includes(q)
        )
    );
  }, [guideSearch]);

  const activeGuide = useMemo(() => {
    return filteredGuides.find((g) => g.id === activeGuideId) ?? filteredGuides[0] ?? PAGE_GUIDES[PAGE_GUIDE_ORDER[0]];
  }, [filteredGuides, activeGuideId]);

  return (
    <div className="min-h-screen bg-[#F5F1E8] text-[#23281E] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E6E0D3] bg-[#F5F1E8]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" surface="sidebar" />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-serif text-[19px] font-semibold tracking-tight text-[#23281E]">
                  {storeName}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#DDD6C7] bg-[#FCFBF8] px-2.5 py-0.5 text-[11px] font-semibold text-[#5C6055]">
                  <Monitor className="h-3 w-3 text-[#9B7849]" />
                  Desktop
                </span>
                <span className="rounded-full bg-[#EFEAE0] px-2 py-0.5 text-[11px] font-medium text-[#6E7166] tabular-nums">
                  {installedVersion}
                </span>
              </div>
              <p className="text-[12px] text-[#7D8075]">{workspaceSubtitle}</p>
            </div>
          </div>

          <nav aria-label="Welcome menu" className="flex items-center gap-1.5 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-1">
            {WELCOME_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'bg-[#2C3327] text-[#FCFBF8]'
                      : 'text-[#5C6055] hover:bg-[#EFEAE0] hover:text-[#23281E]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-[1120px] px-5 py-8 sm:px-8 sm:py-10">
        <AnimatePresence mode="wait">
          {activeTab === 'changelogs' && (
            <motion.div
              key="welcome-changelogs"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT } }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.14, ease: EASE_OUT } }}
              className="space-y-6"
            >
              <div className="border-b border-[#E6E0D3] pb-5">
                <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#9B7849]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Welcome to {storeName}</span>
                </div>
                <h1 className="mt-1.5 font-serif text-[28px] sm:text-[32px] font-semibold tracking-tight text-[#23281E]">
                  Recent Changelogs &amp; Improvements
                </h1>
                <p className="mt-1.5 text-[14px] text-[#5C6055]">
                  Review the latest updates included in your desktop workspace before opening the app.
                </p>
              </div>

              {CHANGELOG_ENTRIES.length > 0 ? (
                <div className="space-y-4">
                  {CHANGELOG_ENTRIES.slice(0, 8).map((entry, idx) => (
                    <article
                      key={entry.id}
                      className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] pb-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h2 className="font-serif text-[19px] font-semibold text-[#23281E]">
                            {entry.title}
                          </h2>
                          {idx === 0 && (
                            <span className="rounded-full bg-[#2C3327] px-2.5 py-0.5 text-[11px] font-semibold text-[#FCFBF8]">
                              Latest
                            </span>
                          )}
                        </div>
                        <span className="text-[12px] font-medium text-[#7D8075] tabular-nums">
                          {entry.date}
                        </span>
                      </div>
                      {entry.bullets.length > 0 && (
                        <ul className="mt-3.5 space-y-2 text-[13.5px] leading-relaxed text-[#43473E]">
                          {entry.bullets.map((bullet, bIdx) => (
                            <li key={bIdx} className="flex items-start gap-2.5">
                              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B89260]" />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 text-[14px] text-[#5C6055]">
                  No local changelog entries found. Check the Versions tab for published GitHub releases.
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'versions' && (
            <motion.div
              key="welcome-versions"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT } }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.14, ease: EASE_OUT } }}
              className="space-y-6"
            >
              <div className="border-b border-[#E6E0D3] pb-5">
                <div className="text-[12px] font-medium text-[#7D8075]">Desktop Releases</div>
                <h1 className="mt-1.5 font-serif text-[28px] sm:text-[32px] font-semibold tracking-tight text-[#23281E]">
                  Versions
                </h1>
                <p className="mt-1.5 text-[14px] text-[#5C6055]">
                  Installed desktop version and published release history.
                </p>
              </div>

              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-[12px] font-semibold uppercase tracking-wide text-[#7D8075]">
                    Installed on this device
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-serif text-[22px] font-semibold text-[#23281E]">
                      {storeName} Desktop {installedVersion}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFEAE0] px-2.5 py-0.5 text-[11px] font-semibold text-[#2C3327]">
                      <CheckCircle2 className="h-3 w-3 text-[#2C3327]" />
                      Active
                    </span>
                  </div>
                  <p className="text-[13px] text-[#5C6055]">
                    Local SQLite storage with offline-first POS, inventory, and accounting.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openExternalLink(DESKTOP_RELEASES_URL)}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#F5F1E8] px-4 py-2 text-[13px] font-semibold text-[#2C3327] hover:bg-[#EFEAE0] transition-colors"
                >
                  <span>GitHub Releases</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </section>

              <div className="space-y-4">
                {releasesLoading ? (
                  <div role="status" className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 text-[14px] text-[#5C6055]">
                    Checking published versions…
                  </div>
                ) : releases.length > 0 ? (
                  releases.map((release) => (
                    <article
                      key={release.version}
                      className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFEAE0] pb-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-serif text-[20px] font-semibold text-[#23281E]">
                              {release.name}
                            </h2>
                            {release.isPrerelease && (
                              <span className="rounded-full bg-[#EFEAE0] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E7166]">
                                Pre-release
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[12px] text-[#7D8075] tabular-nums">
                            {release.version}
                            {release.publishedAt
                              ? ` · ${new Date(release.publishedAt).toLocaleDateString()}`
                              : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openExternalLink(release.url)}
                          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2C3327] underline underline-offset-2 hover:text-[#9B7849]"
                        >
                          <span>Release page</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-3.5 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-[#43473E]">
                        {release.notes || 'No release notes were included with this release.'}
                      </p>
                    </article>
                  ))
                ) : (
                  <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6">
                    <h2 className="font-serif text-[18px] font-semibold text-[#23281E]">
                      {releasesError ? 'Offline or release feed unavailable' : 'No published releases found'}
                    </h2>
                    <p className="mt-1.5 text-[13.5px] text-[#5C6055]">
                      {releasesError
                        ? 'Connect to the internet to fetch published GitHub releases, or check your local Changelogs tab.'
                        : 'Published desktop releases will appear here when available.'}
                    </p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'guides' && (
            <motion.div
              key="welcome-guides"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT } }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.14, ease: EASE_OUT } }}
              className="space-y-6"
            >
              <div className="border-b border-[#E6E0D3] pb-5">
                <div className="text-[12px] font-medium text-[#7D8075]">Workspace Help</div>
                <h1 className="mt-1.5 font-serif text-[28px] sm:text-[32px] font-semibold tracking-tight text-[#23281E]">
                  Guides
                </h1>
                <p className="mt-1.5 text-[14px] text-[#5C6055]">
                  Quick-start walkthroughs for every section of {storeName}.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
                <aside className="lg:col-span-4 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 space-y-3">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8E9086]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={guideSearch}
                      onChange={(e) => setGuideSearch(e.target.value)}
                      placeholder="Search guides…"
                      className="w-full rounded-lg border border-[#DDD6C7] bg-[#F5F1E8] py-2 pl-9 pr-3 text-[13px] text-[#23281E] placeholder:text-[#8E9086] focus:border-[#B89260] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    {filteredGuides.map((guide) => {
                      const selected = activeGuide.id === guide.id;
                      return (
                        <button
                          key={guide.id}
                          type="button"
                          onClick={() => setActiveGuideId(guide.id)}
                          className={`w-full text-left rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors ${
                            selected
                              ? 'bg-[#2C3327] text-[#FCFBF8]'
                              : 'text-[#5C6055] hover:bg-[#EFEAE0] hover:text-[#23281E]'
                          }`}
                        >
                          {guide.shortLabel}
                        </button>
                      );
                    })}
                    {filteredGuides.length === 0 && (
                      <p className="px-2 py-3 text-[13px] text-[#7D8075]">
                        No guides match "{guideSearch}".
                      </p>
                    )}
                  </div>
                </aside>

                <section className="lg:col-span-8 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 sm:p-7 space-y-6">
                  <div className="border-b border-[#EFEAE0] pb-4">
                    <h2 className="font-serif text-[24px] font-semibold text-[#23281E]">
                      {activeGuide.title}
                    </h2>
                    <p className="mt-2 text-[14px] leading-relaxed text-[#5C6055]">
                      {activeGuide.summary}
                    </p>
                  </div>

                  {activeGuide.steps.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#7D8075]">
                        Quick steps
                      </h3>
                      <ol className="space-y-2 text-[13.5px] text-[#43473E]">
                        {activeGuide.steps.map((step, idx) => (
                          <li key={idx} className="flex items-start gap-2.5">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EFEAE0] text-[11px] font-semibold text-[#2C3327] tabular-nums">
                              {idx + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {activeGuide.actions.length > 0 && (
                    <div className="space-y-2.5 border-t border-[#EFEAE0] pt-4">
                      <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#7D8075]">
                        Key actions
                      </h3>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {activeGuide.actions.map((action) => (
                          <div
                            key={action.title}
                            className="rounded-lg border border-[#E6E0D3] bg-[#F8F5EE] p-3.5"
                          >
                            <div className="text-[13.5px] font-semibold text-[#23281E]">
                              {action.title}
                            </div>
                            <p className="mt-1 text-[12.5px] leading-relaxed text-[#5C6055]">
                              {action.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeGuide.tips.length > 0 && (
                    <div className="space-y-2 border-t border-[#EFEAE0] pt-4">
                      <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#7D8075]">
                        Tips
                      </h3>
                      <ul className="space-y-1.5 text-[13px] text-[#5C6055]">
                        {activeGuide.tips.map((tip, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B89260]" />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom Action Bar */}
      <footer className="sticky bottom-0 z-30 border-t border-[#E6E0D3] bg-[#FCFBF8]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="text-[13px] text-[#5C6055]">
            {isAuthenticated && currentUserName ? (
              <span>
                Signed in as <strong className="font-semibold text-[#23281E]">{currentUserName}</strong> · Local SQLite workspace
              </span>
            ) : (
              <span>Offline-ready · Local SQLite workspace</span>
            )}
          </div>

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
            onClick={onOpenApp}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-5 py-2.5 text-[13.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] transition-colors"
          >
            <span>Open App</span>
            <ArrowRight className="h-4 w-4" />
          </motion.button>
        </div>
      </footer>
    </div>
  );
};
