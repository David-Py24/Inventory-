import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  Download,
  Globe,
  HardDrive,
  Landmark,
  Layers,
  Menu,
  Monitor,
  Package,
  Search,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { LandingSection } from '../types';

interface LandingPageProps {
  storeName: string;
  workspaceSubtitle: string;
  isAuthenticated: boolean;
  initialSection?: LandingSection;
  onChangeSection?: (section: LandingSection) => void;
  onEnterWorkspace: () => void;
  onOpenLogin: () => void;
  onDownloadStarterBundle: () => void;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

interface DownloadOption {
  id: 'desktop' | 'web' | 'android';
  title: string;
  subtitle: string;
  badge?: string;
  detail: string;
  notes: string;
  comingSoon?: boolean;
}

const DESKTOP_RELEASES_URL = 'https://github.com/David-Py24/Inventory-/releases';
const DESKTOP_RELEASES_API_URL = 'https://api.github.com/repos/David-Py24/Inventory-/releases?per_page=20';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

interface ReleaseAsset {
  name: string;
  downloadUrl: string;
  size: number;
}

interface ProductRelease {
  name: string;
  version: string;
  publishedAt: string;
  notes: string;
  url: string;
  isPrerelease: boolean;
  assets: ReleaseAsset[];
}

const LANDING_NAV_ITEMS: { id: LandingSection; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'features', label: 'Features' },
  { id: 'download', label: 'Download' },
  { id: 'docs', label: 'Guides' },
];

type DesktopInstallerTab = 'download' | 'specifications' | 'changelog' | 'updates';

const DESKTOP_INSTALLER_TABS: { id: DesktopInstallerTab; label: string }[] = [
  { id: 'download', label: 'Download' },
  { id: 'specifications', label: 'Specifications' },
  { id: 'changelog', label: 'Changelog' },
  { id: 'updates', label: 'Updates' },
];

const DOWNLOAD_OPTIONS: DownloadOption[] = [
  {
    id: 'desktop',
    title: 'Desktop App',
    subtitle: 'Desktop releases',
    detail: 'Latest desktop release',
    notes:
      'Install on your store computer for offline access and local receipt printing. Optional backups are user initiated.',
  },
  {
    id: 'web',
    title: 'Web Account',
    subtitle: 'Sign in from any browser',
    detail: 'Account only',
    notes:
      'Sign in or create your account on the web. The workspace itself opens only in the installed desktop app (mobile app coming soon).',
  },
  {
    id: 'android',
    title: 'Mobile for Android',
    subtitle: 'Phones & Tablets',
    badge: 'Coming Soon',
    detail: 'In development',
    notes:
      'Ring up sales, check stock levels, and view daily cash flow on your Android phone or tablet.',
    comingSoon: true,
  },
];

interface FeatureModule {
  id: string;
  index: string;
  name: string;
  summary: string;
  highlights: string[];
}

const SYSTEM_MODULES: FeatureModule[] = [
  {
    id: 'dashboard',
    index: '01',
    name: 'Financial Dashboard',
    summary:
      'See your Net Cash, Safe-to-Spend balance after upcoming bills, monthly cash flow history, and savings goals in one view.',
    highlights: [
      'Safe-to-Spend guardrails with optional upcoming bill exclusion',
      'Interactive 6-month income vs. expense charts with timeframe switching',
      'Quick contributions toward emergency reserves and business goals',
    ],
  },
  {
    id: 'inventory',
    index: '02',
    name: 'Inventory & Stock Valuation',
    summary:
      'Keep track of every product—shelf location, supplier, unit cost, retail value, and automatic low-stock alerts.',
    highlights: [
      'One-click stock adjustments (+ / -) with automatic update timestamps',
      'Default low-stock reorder threshold synced from Store Settings',
      'Instant filtering across Equipment, Electronics, Packaging, and Raw Materials',
    ],
  },
  {
    id: 'pos',
    index: '03',
    name: 'Point of Sale Register',
    summary:
      'Split-screen desktop register with independent product catalog and order cart, plus a fast mobile checkout view.',
    highlights: [
      'Automatic stock deduction and sales recording on every checkout',
      'Quick discount presets (0%, 5%, 10%, 15%), tax calculation, and cash change calculator',
      'Printable transaction receipts with a searchable shift sales log',
    ],
  },
  {
    id: 'reports',
    index: '04',
    name: 'Reports & Exports',
    summary:
      'Clear financial ratios, inventory value breakdown, assets vs. liabilities, and easy exports for your records.',
    highlights: [
      'Built for Philippine Peso (₱) with clear totals and margins',
      'Category spending breakdown and operating margin summaries',
      'One-click summary export for your bookkeeper or accountant',
    ],
  },
  {
    id: 'accounts',
    index: '05',
    name: 'Team Accounts & Permissions',
    summary:
      'Manage Admin, Manager, and Staff accounts with personal profile editing and secure sign-in.',
    highlights: [
      'Dedicated Sign In / Sign Up screen when locked or signed out',
      'Team member status controls (Active / Suspended) and department labels',
      'Personal Profile Editor for updating name, job title, and contact details',
    ],
  },
];

interface DocArticle {
  id: string;
  number: string;
  title: string;
  category: string;
  readTime: string;
  summary: string;
  sections: {
    heading: string;
    body: string;
    steps?: string[];
  }[];
}

const DOC_ARTICLES: DocArticle[] = [
  {
    id: 'getting-started',
    number: '01',
    title: 'Getting Started & Store Setup',
    category: 'Basics',
    readTime: '3 min read',
    summary:
      'Set up your store name, confirm your Philippine Peso (₱) formatting, and learn how your store data stays saved.',
    sections: [
      {
        heading: 'First-Time Store Configuration',
        body: 'Everything works right away with no extra server setup. Your account balances, inventory items, sales receipts, and team records are saved together automatically.',
        steps: [
          'Open Settings from the left menu to set your Store Name and subtitle.',
          'All tables, charts, and receipts are formatted in Philippine Peso (₱) out of the box.',
          'Set your Budget Cycle Day and Default Reorder Point so low-stock alerts match your store schedule.',
        ],
      },
      {
        heading: 'Navigation Basics',
        body: 'Use the collapse button at the top of the left menu to switch between full labels and compact icons when you want extra room for inventory tables or the register.',
      },
    ],
  },
  {
    id: 'auth-rbac',
    number: '02',
    title: 'Team Sign-In & Permissions',
    category: 'Access',
    readTime: '3 min read',
    summary:
      'Manage Admin, Manager, and Staff accounts, edit personal profiles, and lock your session when stepping away.',
    sections: [
      {
        heading: 'Roles & Access Levels',
        body: 'Team accounts are organized into Admin, Manager, and Staff roles. Active accounts can sign in anytime, while Suspended accounts are blocked from signing in until reactivated by an administrator.',
        steps: [
          'Open Accounts to view all team members, departments, and account status.',
          'Click Edit Profile inside Accounts (or tap your avatar on mobile) to update your display name, job title, phone number, or password.',
          'Click Log Out to lock the workspace and return to the sign-in screen.',
        ],
      },
      {
        heading: 'First-Time Admin Account',
        body: 'When setting up a new desktop installation, you will create your primary administrator account during first-run setup. Your account and store records stay safely on your device.',
      },
    ],
  },
  {
    id: 'inventory-pos',
    number: '03',
    title: 'Inventory & Point of Sale Sync',
    category: 'Daily Sales',
    readTime: '4 min read',
    summary:
      'See how Point of Sale checkouts automatically update stock counts and record sales in your main ledger.',
    sections: [
      {
        heading: 'Connected Stock & Register',
        body: 'Every item added to your Inventory automatically appears in the Point of Sale catalog. Out-of-stock items are protected so you never accidentally oversell.',
        steps: [
          'Click items from the product list to add them to the customer order on the right.',
          'Apply optional discounts (5%, 10%, or 15%) and choose Card, Cash, or Transfer payment.',
          'For Cash payments, enter the amount received to see the exact change due before completing the sale.',
          'Completing a sale creates a numbered receipt (for example, POS-1001), deducts sold units from Inventory, and records the sale automatically.',
        ],
      },
      {
        heading: 'Compact Screen Layout',
        body: 'On smaller screens, the register opens directly to the order view so cashiers can ring up sales quickly, while Products, Sales Log, and Metrics remain one tap away.',
      },
    ],
  },
  {
    id: 'backups-recovery',
    number: '04',
    title: 'Backups, Restore & Reset',
    category: 'Data Safety',
    readTime: '3 min read',
    summary:
      'Save full store backups for safekeeping, restore previous records, or reset sample data cleanly.',
    sections: [
      {
        heading: 'Portable Backup Files',
        body: 'You can back up your entire store—including accounts, monthly cash flow, inventory items, sales orders, and team profiles—into a single backup file.',
        steps: [
          'Open Settings → Backups & reset and click Download portable backup to save a dated copy.',
          'Use Restore from file on any device or browser to restore your exact accounts, inventory, and settings.',
          'Click Reset ledger data whenever you want to start fresh.',
        ],
      },
    ],
  },
];

type PreviewTab = 'dashboard' | 'inventory' | 'pos';
type PreviewShell = 'desktop' | 'web';

export const LandingPage: React.FC<LandingPageProps> = ({
  storeName,
  workspaceSubtitle,
  isAuthenticated,
  initialSection = 'overview',
  onChangeSection,
  onEnterWorkspace,
  onOpenLogin,
}) => {
  const [section, setSection] = useState<LandingSection>(initialSection);
  const [desktopInstallerOpen, setDesktopInstallerOpen] = useState(false);
  const [desktopInstallerTab, setDesktopInstallerTab] = useState<DesktopInstallerTab>('download');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Sync external initialSection prop when hash changes
  React.useEffect(() => {
    setSection(initialSection);
    if (initialSection === 'download') {
      setDesktopInstallerOpen(false);
      setDesktopInstallerTab('download');
    }
  }, [initialSection]);

  const navigateSection = (next: LandingSection) => {
    setSection(next);
    if (next === 'download') {
      setDesktopInstallerOpen(false);
      setDesktopInstallerTab('download');
    }
    onChangeSection?.(next);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Features page interactive state
  const [activeModuleId, setActiveModuleId] = useState<string>(SYSTEM_MODULES[0].id);
  const [previewShell, setPreviewShell] = useState<PreviewShell>('desktop');
  const [previewTab, setPreviewTab] = useState<PreviewTab>('dashboard');
  const [releases, setReleases] = useState<ProductRelease[]>([]);
  const [releaseLoadFailed, setReleaseLoadFailed] = useState(false);
  const [releaseFeedLoading, setReleaseFeedLoading] = useState(true);

  React.useEffect(() => {
    const controller = new AbortController();
    fetch(DESKTOP_RELEASES_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Release feed is unavailable.');
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error('Release feed has an unexpected format.');
        const parsed: ProductRelease[] = data
          .filter((value: unknown): value is Record<string, unknown> =>
            isRecord(value) && typeof value.tag_name === 'string'
          )
          .map((release) => {
            const assets = Array.isArray(release.assets)
              ? release.assets
                .filter((value: unknown): value is Record<string, unknown> =>
                  isRecord(value) && typeof value.name === 'string' && typeof value.browser_download_url === 'string'
                )
                .map((asset) => ({
                  name: asset.name as string,
                  downloadUrl: asset.browser_download_url as string,
                  size: typeof asset.size === 'number' ? asset.size : 0,
                }))
              : [];
            return {
              name: typeof release.name === 'string' && release.name ? release.name : release.tag_name as string,
              version: release.tag_name as string,
              publishedAt: typeof release.published_at === 'string' ? release.published_at : '',
              notes: typeof release.body === 'string' ? release.body : '',
              url: typeof release.html_url === 'string' ? release.html_url : DESKTOP_RELEASES_URL,
              isPrerelease: Boolean(release.prerelease),
              assets,
            };
          });
        setReleases(parsed);
        setReleaseFeedLoading(false);
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        setReleaseLoadFailed(true);
        setReleaseFeedLoading(false);
      });
    return () => controller.abort();
  }, []);

  const latestStableRelease = releases.find((release) => !release.isPrerelease);

  const activeModule = useMemo(
    () => SYSTEM_MODULES.find((m) => m.id === activeModuleId) ?? SYSTEM_MODULES[0],
    [activeModuleId]
  );

  const handleDownloadOption = (opt: DownloadOption) => {
    if (opt.comingSoon) return;
    if (opt.id === 'web') {
      if (isAuthenticated) {
        onEnterWorkspace();
      } else {
        onOpenLogin();
      }
      return;
    }
    setDesktopInstallerTab('download');
    setDesktopInstallerOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Guides page interactive state
  const [docSearch, setDocSearch] = useState('');
  const [activeDocId, setActiveDocId] = useState<string>(DOC_ARTICLES[0].id);

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    if (!q) return DOC_ARTICLES;
    return DOC_ARTICLES.filter(
      (doc) =>
        doc.title.toLowerCase().includes(q) ||
        doc.summary.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q) ||
        doc.sections.some(
          (s) =>
            s.heading.toLowerCase().includes(q) || s.body.toLowerCase().includes(q)
        )
    );
  }, [docSearch]);

  const activeDoc = useMemo(() => {
    const matched = filteredDocs.find((d) => d.id === activeDocId);
    return matched ?? filteredDocs[0] ?? DOC_ARTICLES[0];
  }, [filteredDocs, activeDocId]);

  const activeDocIndex = DOC_ARTICLES.findIndex((d) => d.id === activeDoc.id);
  const prevDoc = activeDocIndex > 0 ? DOC_ARTICLES[activeDocIndex - 1] : null;
  const nextDoc =
    activeDocIndex >= 0 && activeDocIndex < DOC_ARTICLES.length - 1
      ? DOC_ARTICLES[activeDocIndex + 1]
      : null;

  const primaryCtaLabel = isAuthenticated ? 'My Account' : 'Log In';
  const handlePrimaryCta = isAuthenticated ? onEnterWorkspace : onOpenLogin;
  const renderDesktopInstallerTabs = () => (
    <nav aria-label="Desktop app installer sections" className="-mx-1 flex gap-2 overflow-x-auto border-b border-[#E6E0D3] px-1 pb-2">
      {DESKTOP_INSTALLER_TABS.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-current={desktopInstallerTab === item.id ? 'page' : undefined}
          onClick={() => {
            setDesktopInstallerTab(item.id);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`shrink-0 rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors ${desktopInstallerTab === item.id
              ? 'bg-[#2C3327] text-[#FCFBF8]'
              : 'text-[#5C6055] hover:bg-[#EFEAE0] hover:text-[#23281E]'
            }`}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F5F1E8] text-[#23281E] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E6E0D3] bg-[#F5F1E8]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-5 py-4 sm:px-8">
          <motion.button
            type="button"
            whileHover={{ opacity: 0.85 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => navigateSection('overview')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89260] rounded-lg"
          >
            <BrandLogo size="sm" surface="sidebar" />
            <span className="font-serif text-[19px] font-semibold tracking-tight text-[#23281E]">
              {storeName}
            </span>
          </motion.button>

          <nav aria-label="Landing Navigation" className="hidden xl:flex items-center gap-4">
            {LANDING_NAV_ITEMS.map((item) => {
              const isCurrent = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateSection(item.id)}
                  className={`relative text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors pb-1 ${isCurrent ? 'text-[#23281E]' : 'text-[#6E7166] hover:text-[#23281E]'
                    }`}
                >
                  {item.label}
                  {isCurrent && (
                    <motion.span
                      layoutId="landing-nav-underline"
                      transition={{ duration: 0.24, ease: EASE_OUT }}
                      className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#B89260]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              onClick={handlePrimaryCta}
              className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-4 py-2 text-[13px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] transition-colors whitespace-nowrap shrink-0"
            >
              <span>{primaryCtaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </motion.button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'}
              className="md:hidden flex h-10 w-10 items-center justify-center rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] text-[#2C3327]"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation */}
        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto', transition: { duration: 0.22, ease: EASE_OUT } }}
              exit={{ opacity: 0, height: 0, transition: { duration: 0.16, ease: EASE_OUT } }}
              className="md:hidden overflow-hidden border-t border-[#E6E0D3] bg-[#FCFBF8]"
            >
              <div className="px-5 py-4 space-y-2">
                {LANDING_NAV_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateSection(item.id)}
                    className={`block w-full text-left rounded-lg px-3 py-2.5 text-[14px] font-medium ${section === item.id
                        ? 'bg-[#EFEAE0] text-[#23281E]'
                        : 'text-[#5C6055] hover:bg-[#F5F1E8]'
                      }`}
                  >
                    {item.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handlePrimaryCta}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#2C3327] px-4 py-2.5 text-[13.5px] font-semibold text-[#FCFBF8]"
                >
                  <span>{primaryCtaLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content Switching Across Landing Sub-Pages */}
      <main className="flex-1">
        <AnimatePresence mode="wait">
          {/* ================= 1. LANDING OVERVIEW PAGE ================= */}
          {section === 'overview' && (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: EASE_OUT } }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.16, ease: EASE_OUT } }}
              className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 sm:py-16 space-y-16 sm:space-y-20"
            >
              {/* Hero Split */}
              <section className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12 items-stretch">
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.34, delay: 0.04, ease: EASE_OUT } }}
                  className="lg:col-span-6 flex flex-col justify-between py-2"
                >
                  <div>
                    <div className="text-[12px] font-medium text-[#7D8075]">
                      {workspaceSubtitle}
                    </div>
                    <h1
                      className="mt-3 font-serif font-semibold tracking-tight text-[#23281E] leading-[1.08]"
                      style={{
                        fontSize: 'clamp(2.25rem, 4vw, 3.5rem)',
                        textWrap: 'balance',
                      }}
                    >
                      Financial ledger, live inventory, and point of sale in one place.
                    </h1>
                    <p className="mt-5 max-w-[540px] text-[15.5px] leading-[1.65] text-[#5C6055]">
                      {storeName} brings together your cash flow, inventory tracking, point-of-sale
                      register, and team access in one simple workspace—no messy spreadsheets
                      required.
                    </p>

                    <div className="mt-8 flex flex-wrap items-center gap-4">
                      <motion.button
                        type="button"
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => navigateSection('download')}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-5 py-3 text-[13.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] transition-colors whitespace-nowrap shrink-0"
                      >
                        <Download className="h-4 w-4" />
                        <span>Download App</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileHover={{ x: 2 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => navigateSection('features')}
                        className="inline-flex items-center gap-1.5 px-2 py-2 text-[13.5px] font-medium text-[#2C3327] hover:text-[#B89260] transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Explore Features</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </motion.button>
                    </div>
                  </div>

                  <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-[#E6E0D3] pt-5 text-[12.5px] text-[#6E7166]">
                    <span>Works Offline</span>
                    <span aria-hidden="true">·</span>
                    <span>Philippine Peso (₱)</span>
                    <span aria-hidden="true">·</span>
                    <span>Desktop & Web</span>
                  </div>
                </motion.div>

                {/* Product Showcase Panel */}
                <motion.div
                  initial={{ opacity: 0, y: 16, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.38, delay: 0.1, ease: EASE_OUT } }}
                  className="lg:col-span-6 rounded-xl border border-[#2D3227] bg-[#1F221B] p-6 sm:p-8 text-[#F5F2EB] flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-4">
                    <div className="flex items-center gap-3">
                      <BrandLogo size="md" surface="dark" />
                      <div>
                        <div className="font-serif text-[17px] font-semibold text-[#F6F3EC]">
                          {storeName}
                        </div>
                        <div className="text-[11.5px] text-[#9A9E92]">
                          Store & Cash Flow Workspace
                        </div>
                      </div>
                    </div>
                    <span className="text-[11.5px] font-medium text-[#D4AE78]">
                      {isAuthenticated ? 'Signed In' : 'All-in-One'}
                    </span>
                  </div>

                  <div className="my-7 grid grid-cols-2 gap-4">
                    {[
                      {
                        label: 'Accounts & Cash Flow',
                        title: 'Safe-to-Spend',
                        desc: 'Clear balance after bills & reserves',
                        accent: false,
                      },
                      {
                        label: 'Stock Control',
                        title: 'Live Stock Sync',
                        desc: 'Automatic low-stock alerts',
                        accent: false,
                      },
                      {
                        label: 'Point of Sale',
                        title: 'Fast Checkout',
                        desc: 'Instant receipts & automatic totals',
                        accent: true,
                      },
                      {
                        label: 'Portability',
                        title: 'Easy Backups',
                        desc: 'Save & restore your store anytime',
                        accent: false,
                      },
                    ].map((card) => (
                      <motion.div
                        key={card.title}
                        whileHover={{ y: -2, borderColor: 'rgba(212, 174, 120, 0.35)' }}
                        transition={{ duration: 0.18, ease: EASE_OUT }}
                        className="border border-white/10 bg-[#262A21] p-4 rounded-lg"
                      >
                        <div className="text-[11px] font-medium text-[#9A9E92]">{card.label}</div>
                        <div
                          className={`mt-1.5 font-serif text-[22px] font-semibold tabular-nums ${card.accent ? 'text-[#D4AE78]' : 'text-[#F6F3EC]'
                            }`}
                        >
                          {card.title}
                        </div>
                        <div className="mt-1 text-[11.5px] text-[#A8AA9D]">{card.desc}</div>
                      </motion.div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-[12px] text-[#A8AA9D]">
                    <span>Ready on Desktop (Mobile soon)</span>
                    <button
                      type="button"
                      onClick={() => navigateSection('docs')}
                      className="font-medium text-[#D4AE78] hover:underline underline-offset-4"
                    >
                      Read Setup Guide →
                    </button>
                  </div>
                </motion.div>
              </section>

              {/* Capabilities Bento Grid */}
              <section className="space-y-6">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-[#E6E0D3] pb-4">
                  <div>
                    <h2 className="font-serif text-[26px] font-semibold tracking-tight text-[#23281E]">
                      Everything You Need to Run Your Store
                    </h2>
                    <p className="mt-1 text-[14px] text-[#6E7166]">
                      Four connected tools that keep your numbers, stock, and sales in sync.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateSection('features')}
                    className="text-[13px] font-medium text-[#2C3327] hover:text-[#B89260] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                  >
                    See All Features →
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.3, ease: EASE_OUT }}
                    whileHover={{ y: -3 }}
                    className="lg:col-span-2 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 sm:p-7 flex flex-col justify-between transition-shadow hover:shadow-sm"
                  >
                    <div>
                      <div className="text-[12px] font-mono text-[#9B7849]">01</div>
                      <h3 className="mt-2 font-serif text-[22px] font-semibold text-[#23281E]">
                        Cash Flow & Safe-to-Spend
                      </h3>
                      <p className="mt-2.5 max-w-[600px] text-[14px] leading-relaxed text-[#5C6055]">
                        Track checking, savings, investment, credit, and loan balances side by side.
                        See what is truly safe to spend after setting aside upcoming bills and
                        savings goals.
                      </p>
                    </div>
                    <div className="mt-6 flex flex-wrap items-center gap-6 border-t border-[#EFEAE0] pt-4 text-[12.5px] text-[#6E7166] tabular-nums">
                      <span>6-Month Cash Flow Charts</span>
                      <span>·</span>
                      <span>Upcoming Bill Tracking</span>
                      <span>·</span>
                      <span>Savings Goals</span>
                    </div>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.3, delay: 0.06, ease: EASE_OUT }}
                    whileHover={{ y: -3 }}
                    className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 sm:p-7 flex flex-col justify-between transition-shadow hover:shadow-sm"
                  >
                    <div>
                      <div className="text-[12px] font-mono text-[#9B7849]">02</div>
                      <h3 className="mt-2 font-serif text-[20px] font-semibold text-[#23281E]">
                        Live Inventory Tracking
                      </h3>
                      <p className="mt-2.5 text-[14px] leading-relaxed text-[#5C6055]">
                        Track item costs, shelf locations, and low-stock alerts with quick one-click
                        quantity updates.
                      </p>
                    </div>
                    <div className="mt-6 border-t border-[#EFEAE0] pt-4 text-[12.5px] text-[#6E7166]">
                      Synced directly to your register
                    </div>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.3, delay: 0.1, ease: EASE_OUT }}
                    whileHover={{ y: -3 }}
                    className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 sm:p-7 flex flex-col justify-between transition-shadow hover:shadow-sm"
                  >
                    <div>
                      <div className="text-[12px] font-mono text-[#9B7849]">03</div>
                      <h3 className="mt-2 font-serif text-[20px] font-semibold text-[#23281E]">
                        Team Access & Roles
                      </h3>
                      <p className="mt-2.5 text-[14px] leading-relaxed text-[#5C6055]">
                        Manage Admin, Manager, and Staff accounts with personal profile editing and
                        a dedicated sign-in screen when locked.
                      </p>
                    </div>
                    <div className="mt-6 border-t border-[#EFEAE0] pt-4 text-[12.5px] text-[#6E7166]">
                      Active & Suspended account controls
                    </div>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.3, delay: 0.14, ease: EASE_OUT }}
                    whileHover={{ y: -3 }}
                    className="lg:col-span-2 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 sm:p-7 flex flex-col justify-between transition-shadow hover:shadow-sm"
                  >
                    <div>
                      <div className="text-[12px] font-mono text-[#9B7849]">04</div>
                      <h3 className="mt-2 font-serif text-[22px] font-semibold text-[#23281E]">
                        Point of Sale Register
                      </h3>
                      <p className="mt-2.5 max-w-[600px] text-[14px] leading-relaxed text-[#5C6055]">
                        Ring up walk-in orders on a clean desktop register or web checkout view.
                        Every completed sale updates stock levels and records the revenue
                        automatically.
                      </p>
                    </div>
                    <div className="mt-6 flex flex-wrap items-center gap-6 border-t border-[#EFEAE0] pt-4 text-[12.5px] text-[#6E7166] tabular-nums">
                      <span>Card, Cash & Transfer</span>
                      <span>·</span>
                      <span>Preset Discounts</span>
                      <span>·</span>
                      <span>Instant Receipts</span>
                    </div>
                  </motion.div>
                </div>
              </section>

              {/* Bottom Call to Action Strip */}
              <motion.section
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.32, ease: EASE_OUT }}
                className="rounded-xl border border-[#2D3227] bg-[#2C3327] p-7 sm:p-10 text-[#F5F2EB] flex flex-col gap-6 md:flex-row md:items-center md:justify-between"
              >
                <div className="max-w-[620px]">
                  <h2 className="font-serif text-[24px] sm:text-[28px] font-semibold text-[#F6F3EC]">
                    Use it on your desktop. Mobile is coming soon.
                  </h2>
                  <p className="mt-2 text-[14px] text-[#C8C7BD]">
                    Download the Windows desktop app, manage your account, or read the setup guide
                    to get started.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <motion.button
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => navigateSection('download')}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#B89260] px-5 py-2.5 text-[13.5px] font-semibold text-[#FCFBF8] hover:bg-[#A37E4F] transition-colors whitespace-nowrap"
                  >
                    <Download className="h-4 w-4" />
                    <span>Get {storeName}</span>
                  </motion.button>
                  <motion.button
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => navigateSection('docs')}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-5 py-2.5 text-[13.5px] font-medium text-[#F5F2EB] hover:bg-white/10 transition-colors whitespace-nowrap"
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>Guides</span>
                  </motion.button>
                </div>
              </motion.section>
            </motion.div>
          )}

          {/* ================= 2. FEATURES PAGE ================= */}
          {section === 'features' && (
            <motion.div
              key="features"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: EASE_OUT } }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.16, ease: EASE_OUT } }}
              className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 sm:py-14 space-y-12"
            >
              <div className="max-w-[740px]">
                <div className="text-[12px] font-medium text-[#7D8075]">Features</div>
                <h1
                  className="mt-2 font-serif font-semibold tracking-tight text-[#23281E] leading-[1.12]"
                  style={{ fontSize: 'clamp(2rem, 3.5vw, 2.75rem)', textWrap: 'balance' }}
                >
                  One connected workspace for your finances, stock, and checkout.
                </h1>
                <p className="mt-3 text-[15px] leading-relaxed text-[#5C6055]">
                  Every part of {storeName} works from the same up-to-date store records so your
                  stock counts, sales totals, and cash flow always match.
                </p>
              </div>

              {/* Desktop & Web Interface Showcase */}
              <motion.section
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.34, delay: 0.06, ease: EASE_OUT } }}
                className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-8 space-y-6"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[#EFEAE0] pb-4">
                  <div>
                    <h2 className="font-serif text-[20px] font-semibold text-[#23281E]">
                      Desktop & Web Interface
                    </h2>
                    <p className="mt-0.5 text-[13px] text-[#6E7166]">
                      The exact same clean workspace whether you run it as a desktop app or in your
                      browser.
                    </p>
                  </div>

                  {/* Desktop vs Web Frame Switcher */}
                  <div className="inline-flex items-center rounded-lg bg-[#EFEAE0] p-1 self-start sm:self-auto">
                    {(
                      [
                        { id: 'desktop', label: 'Desktop App', icon: Monitor },
                        { id: 'web', label: 'Web Browser', icon: Globe },
                      ] as const
                    ).map((mode) => {
                      const active = previewShell === mode.id;
                      const ModeIcon = mode.icon;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setPreviewShell(mode.id)}
                          className={`relative inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors ${active ? 'text-[#23281E]' : 'text-[#6E7166] hover:text-[#23281E]'
                            }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="preview-shell-pill"
                              transition={{ duration: 0.2, ease: EASE_OUT }}
                              className="absolute inset-0 rounded-md bg-[#FCFBF8] shadow-xs"
                            />
                          )}
                          <ModeIcon className="relative z-10 h-3.5 w-3.5" />
                          <span className="relative z-10">{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Window Frame Mockup */}
                <div className="overflow-hidden rounded-xl border border-[#2D3227] bg-[#F5F1E8] shadow-sm">
                  {/* Window / Browser Top Chrome */}
                  <div className="flex items-center justify-between gap-4 border-b border-[#2D3227]/15 bg-[#1F221B] px-4 py-2.5 text-[#F5F2EB]">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#D96B52]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#D4AE78]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#689E6B]" />
                    </div>

                    {previewShell === 'web' ? (
                      <div className="flex-1 max-w-[340px] rounded-md bg-[#2A2F24] px-3 py-1 text-center text-[11.5px] text-[#C8C7BD] truncate">
                        app.tallyledger.local
                      </div>
                    ) : (
                      <div className="text-[11.5px] font-medium text-[#C8C7BD]">
                        {storeName} — Desktop Workspace
                      </div>
                    )}

                    <span className="text-[11px] font-medium text-[#D4AE78]">PHP (₱)</span>
                  </div>

                  {/* App Body: Sidebar + Main Canvas */}
                  <div className="grid grid-cols-1 md:grid-cols-12 min-h-[320px]">
                    {/* Left App Sidebar */}
                    <div className="md:col-span-3 bg-[#1F221B] text-[#F5F2EB] p-4 flex flex-col justify-between border-b md:border-b-0 md:border-r border-white/10">
                      <div className="space-y-4">
                        <div className="flex items-center gap-2 px-1">
                          <BrandLogo size="sm" surface="dark" />
                          <span className="font-serif text-[14px] font-semibold truncate">
                            {storeName}
                          </span>
                        </div>

                        <div className="space-y-1">
                          {(
                            [
                              { id: 'dashboard', label: 'Dashboard' },
                              { id: 'inventory', label: 'Inventory' },
                              { id: 'pos', label: 'Point of Sale' },
                            ] as const
                          ).map((tab) => {
                            const active = previewTab === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setPreviewTab(tab.id)}
                                className={`w-full text-left rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors ${active
                                    ? 'bg-[#B89260] text-[#FCFBF8]'
                                    : 'text-[#C8C7BD] hover:bg-white/10 hover:text-white'
                                  }`}
                              >
                                {tab.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="hidden md:block pt-4 border-t border-white/10 text-[11px] text-[#9A9E92]">
                        {previewShell === 'desktop' ? 'Offline Ready' : 'Synced Session'}
                      </div>
                    </div>

                    {/* Right Main App View */}
                    <div className="md:col-span-9 p-5 sm:p-6 bg-[#F5F1E8]">
                      <AnimatePresence mode="wait">
                        {previewTab === 'dashboard' && (
                          <motion.div
                            key="preview-dashboard"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0, transition: { duration: 0.2, ease: EASE_OUT } }}
                            exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
                            className="space-y-4"
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="font-serif text-[18px] font-semibold text-[#23281E]">
                                  Store Dashboard
                                </div>
                                <div className="text-[12px] text-[#6E7166]">
                                  Cash flow and safe-to-spend overview
                                </div>
                              </div>
                              <span className="rounded-md bg-[#EFEAE0] px-2.5 py-1 text-[11.5px] font-medium text-[#2C3327]">
                                This Month
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div className="rounded-lg border border-[#E6E0D3] bg-[#FCFBF8] p-3.5">
                                <div className="text-[11px] text-[#7D8075]">Net Cash</div>
                                <div className="mt-1 font-serif text-[20px] font-semibold text-[#23281E] tabular-nums">
                                  ₱148,500.00
                                </div>
                              </div>
                              <div className="rounded-lg border border-[#E6E0D3] bg-[#FCFBF8] p-3.5">
                                <div className="text-[11px] text-[#7D8075]">Safe-to-Spend</div>
                                <div className="mt-1 font-serif text-[20px] font-semibold text-[#2E5A36] tabular-nums">
                                  ₱94,200.00
                                </div>
                              </div>
                              <div className="rounded-lg border border-[#E6E0D3] bg-[#FCFBF8] p-3.5">
                                <div className="text-[11px] text-[#7D8075]">Today&apos;s Sales</div>
                                <div className="mt-1 font-serif text-[20px] font-semibold text-[#9B7849] tabular-nums">
                                  ₱12,840.00
                                </div>
                              </div>
                            </div>

                            <div className="rounded-lg border border-[#E6E0D3] bg-[#FCFBF8] p-4">
                              <div className="text-[12px] font-medium text-[#5C6055] mb-3">
                                Recent Activity
                              </div>
                              <div className="space-y-2 text-[12.5px]">
                                <div className="flex items-center justify-between border-b border-[#EFEAE0] pb-1.5">
                                  <span className="text-[#23281E]">POS Sale #1042</span>
                                  <span className="font-medium text-[#2E5A36] tabular-nums">
                                    +₱1,450.00
                                  </span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-[#23281E]">Supplier Restock</span>
                                  <span className="font-medium text-[#7D8075] tabular-nums">
                                    -₱6,200.00
                                  </span>
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        )}

                        {previewTab === 'inventory' && (
                          <motion.div
                            key="preview-inventory"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0, transition: { duration: 0.2, ease: EASE_OUT } }}
                            exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
                            className="space-y-4"
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="font-serif text-[18px] font-semibold text-[#23281E]">
                                  Inventory List
                                </div>
                                <div className="text-[12px] text-[#6E7166]">
                                  Live stock counts and unit pricing
                                </div>
                              </div>
                              <span className="rounded-md bg-[#2C3327] px-2.5 py-1 text-[11.5px] font-medium text-[#FCFBF8]">
                                + Add Item
                              </span>
                            </div>

                            <div className="rounded-lg border border-[#E6E0D3] bg-[#FCFBF8] divide-y divide-[#EFEAE0] text-[12.5px]">
                              <div className="flex items-center justify-between px-4 py-2.5 font-medium text-[#6E7166] bg-[#F8F5EE]">
                                <span>Product</span>
                                <div className="flex items-center gap-6">
                                  <span>Stock</span>
                                  <span>Price</span>
                                </div>
                              </div>
                              <div className="flex items-center justify-between px-4 py-2.5">
                                <span className="font-medium text-[#23281E]">
                                  Thermal Receipt Paper (Pack)
                                </span>
                                <div className="flex items-center gap-6 tabular-nums">
                                  <span className="text-[#2E5A36] font-medium">42</span>
                                  <span className="text-[#23281E]">₱180.00</span>
                                </div>
                              </div>
                              <div className="flex items-center justify-between px-4 py-2.5">
                                <span className="font-medium text-[#23281E]">
                                  Kraft Packaging Bags (50s)
                                </span>
                                <div className="flex items-center gap-6 tabular-nums">
                                  <span className="text-[#B85C38] font-medium">6 (Low)</span>
                                  <span className="text-[#23281E]">₱350.00</span>
                                </div>
                              </div>
                              <div className="flex items-center justify-between px-4 py-2.5">
                                <span className="font-medium text-[#23281E]">
                                  Barcode Scanner Stand
                                </span>
                                <div className="flex items-center gap-6 tabular-nums">
                                  <span className="text-[#2E5A36] font-medium">15</span>
                                  <span className="text-[#23281E]">₱1,250.00</span>
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        )}

                        {previewTab === 'pos' && (
                          <motion.div
                            key="preview-pos"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0, transition: { duration: 0.2, ease: EASE_OUT } }}
                            exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-4"
                          >
                            <div className="sm:col-span-7 space-y-2.5">
                              <div className="font-serif text-[16px] font-semibold text-[#23281E]">
                                Product Catalog
                              </div>
                              <div className="grid grid-cols-2 gap-2.5">
                                {[
                                  { name: 'Kraft Bags (50s)', price: '₱350.00' },
                                  { name: 'Receipt Paper', price: '₱180.00' },
                                  { name: 'Label Roll', price: '₱220.00' },
                                  { name: 'Scanner Stand', price: '₱1,250.00' },
                                ].map((item) => (
                                  <div
                                    key={item.name}
                                    className="rounded-lg border border-[#E6E0D3] bg-[#FCFBF8] p-3"
                                  >
                                    <div className="text-[12px] font-medium text-[#23281E]">
                                      {item.name}
                                    </div>
                                    <div className="mt-1 text-[12px] font-semibold text-[#9B7849] tabular-nums">
                                      {item.price}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="sm:col-span-5 rounded-lg border border-[#E6E0D3] bg-[#FCFBF8] p-3.5 flex flex-col justify-between space-y-3">
                              <div>
                                <div className="text-[13px] font-semibold text-[#23281E] border-b border-[#EFEAE0] pb-2">
                                  Current Order
                                </div>
                                <div className="mt-2.5 space-y-1.5 text-[12px]">
                                  <div className="flex justify-between">
                                    <span>2× Kraft Bags (50s)</span>
                                    <span className="tabular-nums">₱700.00</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span>1× Receipt Paper</span>
                                    <span className="tabular-nums">₱180.00</span>
                                  </div>
                                </div>
                              </div>

                              <div className="border-t border-[#EFEAE0] pt-2.5 space-y-2">
                                <div className="flex justify-between text-[13px] font-semibold text-[#23281E]">
                                  <span>Total</span>
                                  <span className="tabular-nums">₱880.00</span>
                                </div>
                                <div className="rounded-md bg-[#2C3327] py-1.5 text-center text-[12px] font-semibold text-[#FCFBF8]">
                                  Complete Sale
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
              </motion.section>

              {/* Interactive Feature Explorer */}
              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 sm:p-8">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#EFEAE0] pb-4">
                  <h2 className="font-serif text-[20px] font-semibold text-[#23281E]">
                    Explore Each Tool
                  </h2>
                  <span className="text-[12.5px] text-[#6E7166]">
                    Select a section to see how it works
                  </span>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Left Selector List */}
                  <div className="lg:col-span-5 space-y-2">
                    {SYSTEM_MODULES.map((mod) => {
                      const selected = mod.id === activeModule.id;
                      return (
                        <motion.button
                          key={mod.id}
                          type="button"
                          whileHover={{ x: selected ? 0 : 3 }}
                          whileTap={{ scale: 0.99 }}
                          onClick={() => setActiveModuleId(mod.id)}
                          className={`w-full flex items-center justify-between gap-3 rounded-lg border px-4 py-3.5 text-left transition-colors ${selected
                              ? 'border-[#2C3327] bg-[#2C3327] text-[#FCFBF8]'
                              : 'border-[#E6E0D3] bg-[#F8F5EE] text-[#23281E] hover:bg-[#EFEAE0]'
                            }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`font-mono text-[12px] shrink-0 ${selected ? 'text-[#D4AE78]' : 'text-[#9B7849]'
                                }`}
                            >
                              {mod.index}
                            </span>
                            <span className="text-[14px] font-semibold truncate">{mod.name}</span>
                          </div>
                          <ChevronRight
                            className={`h-4 w-4 shrink-0 ${selected ? 'text-[#D4AE78]' : 'text-[#8E9086]'
                              }`}
                          />
                        </motion.button>
                      );
                    })}
                  </div>

                  {/* Right Detail Surface */}
                  <div className="lg:col-span-7 rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] p-6 flex flex-col justify-between">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeModule.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0, transition: { duration: 0.2, ease: EASE_OUT } }}
                        exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
                      >
                        <div className="border-b border-[#E6E0D3] pb-4">
                          <span className="font-mono text-[12px] text-[#9B7849]">
                            {activeModule.index}
                          </span>
                          <h3 className="mt-1 font-serif text-[22px] font-semibold text-[#23281E]">
                            {activeModule.name}
                          </h3>
                        </div>

                        <p className="mt-4 text-[14.5px] leading-relaxed text-[#43473E]">
                          {activeModule.summary}
                        </p>

                        <div className="mt-6 space-y-3">
                          <div className="text-[12px] font-semibold tracking-wide text-[#6E7166]">
                            Key Features
                          </div>
                          <ul className="space-y-2.5">
                            {activeModule.highlights.map((item) => (
                              <li
                                key={item}
                                className="flex items-start gap-2.5 text-[13.5px] text-[#23281E]"
                              >
                                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2E5A36]" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </motion.div>
                    </AnimatePresence>

                    <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E0D3] pt-4">
                      <button
                        type="button"
                        onClick={() => navigateSection('docs')}
                        className="text-[13px] font-medium text-[#2C3327] hover:text-[#B89260] transition-colors"
                      >
                        Read the setup guide →
                      </button>
                      <motion.button
                        type="button"
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={handlePrimaryCta}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] transition-colors"
                      >
                        <span>{primaryCtaLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </motion.button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Highlights Grid */}
              <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {[
                  {
                    icon: Layers,
                    title: 'Made for Desktop & Web',
                    body: 'Use the full sidebar and split-screen views on your desktop app and mobile soon.',
                  },
                  {
                    icon: Landmark,
                    title: 'Philippine Peso (₱) Ready',
                    body: 'Formatted in Philippine Peso (₱) across every dashboard card, inventory table, report, and customer receipt.',
                  },
                  {
                    icon: ShieldCheck,
                    title: 'Your Data, Portable Anytime',
                    body: 'Back up your entire store—accounts, inventory, sales history, and team list—into a single file you can restore on any device.',
                  },
                ].map((card, idx) => {
                  const CardIcon = card.icon;
                  return (
                    <motion.div
                      key={card.title}
                      initial={{ opacity: 0, y: 14 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{ duration: 0.28, delay: idx * 0.06, ease: EASE_OUT }}
                      whileHover={{ y: -3 }}
                      className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 transition-shadow hover:shadow-sm"
                    >
                      <CardIcon className="h-5 w-5 text-[#9B7849]" />
                      <h3 className="mt-3 font-serif text-[18px] font-semibold text-[#23281E]">
                        {card.title}
                      </h3>
                      <p className="mt-2 text-[13.5px] leading-relaxed text-[#5C6055]">
                        {card.body}
                      </p>
                    </motion.div>
                  );
                })}
              </section>
            </motion.div>
          )}

          {/* ================= 3. DOWNLOAD PAGE ================= */}
          {section === 'download' && !desktopInstallerOpen && (
            <motion.div
              key="download-downloads"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: EASE_OUT } }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.16, ease: EASE_OUT } }}
              className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 sm:py-14 space-y-10"
            >
              <div className="border-b border-[#E6E0D3] pb-6 max-w-[660px]">
                <div className="text-[12px] font-medium text-[#7D8075]">
                  Downloads · Desktop releases
                </div>
                <h1
                  className="mt-2 font-serif font-semibold tracking-tight text-[#23281E] leading-[1.12]"
                  style={{ fontSize: 'clamp(2rem, 3.5vw, 2.75rem)', textWrap: 'balance' }}
                >
                  Use {storeName} on desktop (mobile soon).
                </h1>
                <p className="mt-3 text-[15px] text-[#5C6055]">
                  Get the desktop installer from the project release page or manage your account on the web.
                  Android mobile support is in development.
                </p>
                <a
                  href={latestStableRelease?.url ?? DESKTOP_RELEASES_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex text-[13px] font-semibold text-[#2C3327] underline underline-offset-2 hover:text-[#9B7849]"
                >
                  View release notes{latestStableRelease ? ` for ${latestStableRelease.version}` : ''}
                </a>
                {releaseLoadFailed && (
                  <p role="status" className="mt-2 text-[12.5px] text-[#7D8075]">
                    Current release details are unavailable; the Releases page remains the fallback.
                  </p>
                )}
              </div>

              {/* Download Option Cards */}
              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {DOWNLOAD_OPTIONS.map((opt, idx) => {
                  const optionDetail =
                    opt.id === 'desktop' ? latestStableRelease?.version ?? 'See releases' : opt.detail;
                  const Icon =
                    opt.id === 'desktop'
                      ? Monitor
                      : opt.id === 'web'
                        ? Globe
                        : Smartphone;

                  return (
                    <motion.div
                      key={opt.id}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        transition: { duration: 0.3, delay: idx * 0.06, ease: EASE_OUT },
                      }}
                      whileHover={opt.comingSoon ? undefined : { y: -3 }}
                      className={`rounded-xl border p-6 flex flex-col justify-between transition-shadow ${opt.comingSoon
                          ? 'border-[#E6E0D3] bg-[#F8F5EE] opacity-90'
                          : 'border-[#E6E0D3] bg-[#FCFBF8] hover:shadow-sm'
                        }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E6E0D3] bg-[#F5F1E8] text-[#2C3327]">
                              <Icon className="h-5 w-5" />
                            </div>
                            <div>
                              <div className="text-[12px] font-medium text-[#7D8075]">
                                {opt.subtitle}
                              </div>
                              <h2 className="font-serif text-[20px] font-semibold text-[#23281E]">
                                {opt.title}
                              </h2>
                            </div>
                          </div>

                          {opt.badge ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#D4AE78]/50 bg-[#EFEAE0] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A6638] shrink-0">
                              <Clock className="h-3 w-3" />
                              {opt.badge}
                            </span>
                          ) : (
                            <span className="text-[12px] text-[#6E7166] tabular-nums shrink-0">
                              {optionDetail}
                            </span>
                          )}
                        </div>

                        <p className="mt-4 text-[13.5px] leading-relaxed text-[#5C6055]">
                          {opt.notes}
                        </p>
                      </div>

                      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFEAE0] pt-4">
                        {opt.comingSoon ? (
                          <button
                            type="button"
                            disabled
                            className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#EFEAE0] px-4 py-2 text-[13px] font-semibold text-[#7D8075] cursor-not-allowed whitespace-nowrap shrink-0"
                          >
                            <Clock className="h-4 w-4" />
                            <span>Coming Soon</span>
                          </button>
                        ) : (
                          <motion.button
                            type="button"
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => handleDownloadOption(opt)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-4 py-2 text-[13px] font-semibold text-[#FCFBF8] transition-colors hover:bg-[#3A4333] whitespace-nowrap shrink-0"
                          >
                            {opt.id === 'web' ? (
                              <>
                                <span>{isAuthenticated ? 'My Account' : 'Sign In'}</span>
                                <ArrowRight className="h-4 w-4" />
                              </>
                            ) : (
                              <>
                                <Download className="h-4 w-4" />
                                <span>View desktop releases</span>
                              </>
                            )}
                          </motion.button>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Device Requirements */}
              <motion.section
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.3, ease: EASE_OUT }}
                className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 sm:p-7"
              >
                <h2 className="font-serif text-[20px] font-semibold text-[#23281E]">
                  Device Requirements
                </h2>
                <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#2C3327]">
                      <Monitor className="h-4 w-4 text-[#9B7849]" />
                      <span>Desktop App</span>
                    </div>
                    <p className="text-[13px] text-[#5C6055]">
                      Check GitHub Releases for available installers and supported versions.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#2C3327]">
                      <HardDrive className="h-4 w-4 text-[#9B7849]" />
                      <span>Memory & Storage</span>
                    </div>
                    <p className="text-[13px] text-[#5C6055]">
                      Requirements vary by release; review the installer details before setup.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#2C3327]">
                      <Globe className="h-4 w-4 text-[#9B7849]" />
                      <span>Web Account</span>
                    </div>
                    <p className="text-[13px] text-[#5C6055]">
                      Sign in or sign out from any browser. The workspace opens in the desktop app only.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#2C3327]">
                      <Package className="h-4 w-4 text-[#9B7849]" />
                      <span>Android Mobile</span>
                    </div>
                    <p className="text-[13px] text-[#5C6055]">
                      Coming soon for Android phones and tablets.
                    </p>
                  </div>
                </div>
              </motion.section>
            </motion.div>
          )}

          {section === 'download' && desktopInstallerOpen && (
            <motion.div
              key={`desktop-installer-${desktopInstallerTab}`}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: EASE_OUT } }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.16, ease: EASE_OUT } }}
              className="mx-auto max-w-[1120px] px-5 py-10 sm:px-8 sm:py-14 space-y-8"
            >
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setDesktopInstallerOpen(false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-2 text-[13px] font-medium text-[#5C6055] hover:text-[#23281E] transition-colors"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back to Downloads</span>
                </button>
              </div>
              {renderDesktopInstallerTabs()}
              <div className="max-w-[760px] border-b border-[#E6E0D3] pb-6">
                <div className="text-[12px] font-medium text-[#7D8075]">
                  Download · Desktop app
                </div>
                <h1 className="mt-2 font-serif text-[clamp(2rem,3.5vw,2.75rem)] font-semibold leading-tight tracking-tight text-[#23281E]">
                  {desktopInstallerTab === 'download'
                    ? 'Desktop App Installer'
                    : desktopInstallerTab === 'specifications'
                      ? 'Specifications'
                      : desktopInstallerTab === 'changelog'
                        ? 'Changelog'
                        : 'Updates'}
                </h1>
                <p className="mt-3 text-[15px] leading-relaxed text-[#5C6055]">
                  {desktopInstallerTab === 'download'
                    ? `Download the ${storeName} desktop installer for offline access, local SQLite storage, and receipt printing.`
                    : desktopInstallerTab === 'specifications'
                      ? `How ${storeName} runs across desktop and web, and where workspace data is stored.`
                      : desktopInstallerTab === 'changelog'
                        ? 'Browse published desktop releases, installer files, and their release notes.'
                        : 'See the latest stable desktop release and how updates reach installed apps.'}
                </p>
              </div>

              {desktopInstallerTab === 'download' && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
                  <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 sm:p-8 lg:col-span-3 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFEAE0] pb-4">
                      <div>
                        <div className="text-[12px] font-semibold uppercase tracking-wide text-[#7D8075]">
                          Latest stable release
                        </div>
                        <h2 className="mt-1 font-serif text-[26px] font-semibold text-[#23281E]">
                          {releaseFeedLoading
                            ? 'Checking releases…'
                            : latestStableRelease?.name ?? latestStableRelease?.version ?? 'Desktop App'}
                        </h2>
                        {latestStableRelease?.publishedAt && (
                          <p className="mt-1 text-[13px] text-[#7D8075]">
                            {latestStableRelease.version} · Published{' '}
                            {new Date(latestStableRelease.publishedAt).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                      {latestStableRelease?.version && (
                        <span className="rounded-full border border-[#E6E0D3] bg-[#F5F1E8] px-3 py-1 text-[12px] font-semibold text-[#2C3327] tabular-nums">
                          {latestStableRelease.version}
                        </span>
                      )}
                    </div>

                    {latestStableRelease && latestStableRelease.assets.length > 0 ? (
                      <div className="space-y-3">
                        <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#7D8075]">
                          Installer files
                        </h3>
                        <ul className="space-y-2.5">
                          {latestStableRelease.assets.map((asset) => (
                            <li
                              key={asset.downloadUrl}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E6E0D3] bg-[#F8F5EE] px-4 py-3"
                            >
                              <div className="min-w-0">
                                <div className="truncate text-[13.5px] font-semibold text-[#23281E]">
                                  {asset.name}
                                </div>
                                {asset.size > 0 && (
                                  <div className="text-[12px] text-[#7D8075] tabular-nums">
                                    {(asset.size / (1024 * 1024)).toFixed(1)} MB
                                  </div>
                                )}
                              </div>
                              <a
                                href={asset.downloadUrl}
                                className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] transition-colors shrink-0"
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span>Download</span>
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="text-[14px] leading-relaxed text-[#5C6055]">
                        Install on your store computer for offline access and local receipt printing.
                        Optional backups are user initiated. Review available installers on the
                        GitHub Releases page.
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-4 pt-2">
                      <a
                        href={latestStableRelease?.url ?? DESKTOP_RELEASES_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-4 py-2.5 text-[13px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] transition-colors"
                      >
                        <Download className="h-4 w-4" />
                        <span>{latestStableRelease ? 'View release on GitHub' : 'View desktop releases'}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setDesktopInstallerTab('changelog');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="text-[13px] font-semibold text-[#2C3327] hover:text-[#9B7849]"
                      >
                        View all releases →
                      </button>
                    </div>

                    {releaseLoadFailed && (
                      <p role="status" className="text-[12.5px] text-[#7D8075]">
                        Current release details are unavailable; the GitHub Releases page remains the fallback.
                      </p>
                    )}
                  </section>

                  <aside className="rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] p-6 lg:col-span-2 space-y-4">
                    <h2 className="font-serif text-[20px] font-semibold text-[#23281E]">
                      Before you install
                    </h2>
                    <p className="text-[14px] leading-relaxed text-[#5C6055]">
                      Desktop operational records are stored locally in SQLite so your register and
                      stock tools keep working offline.
                    </p>
                    <div className="space-y-2 border-t border-[#E6E0D3] pt-4 text-[13px]">
                      <button
                        type="button"
                        onClick={() => {
                          setDesktopInstallerTab('specifications');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="block font-semibold text-[#2C3327] hover:text-[#9B7849]"
                      >
                        Read specifications →
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDesktopInstallerTab('updates');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="block font-semibold text-[#2C3327] hover:text-[#9B7849]"
                      >
                        How app updates work →
                      </button>
                    </div>
                  </aside>
                </div>
              )}

              {desktopInstallerTab === 'specifications' && (
                <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
                  {[
                    {
                      title: 'Desktop app',
                      body: 'Windows, macOS, and Linux desktop package targets are configured. Check the project Releases page to see which installers have been published.',
                    },
                    {
                      title: 'Web account',
                      body: 'The website is for the landing pages and account sign-in/sign-out only. The workspace opens in the installed desktop app; a mobile app is coming soon.',
                    },
                    {
                      title: 'Desktop workspace data',
                      body: 'Desktop operational records are stored locally in SQLite. Google Drive backups are optional and user initiated; they do not turn the desktop workspace into live sync.',
                    },
                    {
                      title: 'Availability',
                      body: 'Android support is in development. The Releases page lists available desktop installers and their platform details.',
                    },
                  ].map((item) => (
                    <section key={item.title} className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6">
                      <h2 className="font-serif text-[20px] font-semibold text-[#23281E]">{item.title}</h2>
                      <p className="mt-3 text-[14px] leading-relaxed text-[#5C6055]">{item.body}</p>
                    </section>
                  ))}
                  <div className="md:col-span-2 rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] p-5 text-[13px] leading-relaxed text-[#5C6055]">
                    Installer availability and requirements can vary by release. Check the release page before installing.
                    {' '}
                    <a href={DESKTOP_RELEASES_URL} target="_blank" rel="noreferrer" className="font-semibold text-[#2C3327] underline underline-offset-2">
                      View desktop releases
                    </a>
                  </div>
                </div>
              )}

              {desktopInstallerTab === 'updates' && (
                <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-5">
                  <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 lg:col-span-3">
                    <div className="text-[12px] font-semibold uppercase tracking-wide text-[#7D8075]">Latest stable release</div>
                    <h2 className="mt-2 font-serif text-[26px] font-semibold text-[#23281E]">
                      {releaseFeedLoading ? 'Checking releases…' : latestStableRelease?.version ?? 'Release details'}
                    </h2>
                    {latestStableRelease?.publishedAt && (
                      <p className="mt-1 text-[13px] text-[#7D8075]">
                        Published {new Date(latestStableRelease.publishedAt).toLocaleDateString()}
                      </p>
                    )}
                    <p className="mt-4 text-[14px] leading-relaxed text-[#5C6055]">
                      Packaged desktop apps check for updates when they start. Update availability depends on a published release for your platform. You can always review the release page and download an installer manually.
                    </p>
                    <a href={latestStableRelease?.url ?? DESKTOP_RELEASES_URL} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-4 py-2.5 text-[13px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333]">
                      <Download className="h-4 w-4" />
                      <span>{latestStableRelease ? 'View latest release' : 'View desktop releases'}</span>
                    </a>
                    {releaseLoadFailed && (
                      <p role="status" className="mt-4 text-[13px] text-[#7D8075]">
                        Live release details could not be loaded. The Releases page remains available.
                      </p>
                    )}
                  </section>
                  <aside className="rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] p-6 lg:col-span-2">
                    <h2 className="font-serif text-[20px] font-semibold text-[#23281E]">Update help</h2>
                    <p className="mt-3 text-[14px] leading-relaxed text-[#5C6055]">
                      If an update is not offered in the app, open the release page to check whether a newer installer is available for your operating system.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopInstallerTab('changelog');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="mt-5 text-[13px] font-semibold text-[#2C3327] hover:text-[#9B7849]"
                    >
                      Browse the changelog →
                    </button>
                  </aside>
                </div>
              )}

              {desktopInstallerTab === 'changelog' && (
                <div className="mt-8 space-y-5">
                  {releaseFeedLoading ? (
                    <div role="status" className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 text-[14px] text-[#5C6055]">Loading published releases…</div>
                  ) : releases.length > 0 ? (
                    releases.map((release) => (
                      <article key={release.version} className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 sm:p-8">
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFEAE0] pb-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="font-serif text-[23px] font-semibold text-[#23281E]">{release.name}</h2>
                              {release.isPrerelease && <span className="rounded-full bg-[#EFEAE0] px-2.5 py-1 text-[11px] font-semibold text-[#6E7166]">Pre-release</span>}
                            </div>
                            <p className="mt-1 text-[12px] text-[#7D8075]">
                              {release.version}{release.publishedAt ? ` · ${new Date(release.publishedAt).toLocaleDateString()}` : ''}
                            </p>
                          </div>
                          <a href={release.url} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-[#2C3327] underline underline-offset-2">Release page</a>
                        </div>
                        <p className="mt-5 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-[#43473E]">
                          {release.notes || 'No release notes were included with this release.'}
                        </p>
                        {release.assets.length > 0 && (
                          <div className="mt-6 border-t border-[#EFEAE0] pt-4">
                            <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#7D8075]">Download files</h3>
                            <ul className="mt-2 space-y-2">
                              {release.assets.map((asset) => (
                                <li key={asset.downloadUrl} className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
                                  <a href={asset.downloadUrl} className="font-medium text-[#2C3327] underline underline-offset-2">{asset.name}</a>
                                  {asset.size > 0 && <span className="text-[#7D8075]">{(asset.size / (1024 * 1024)).toFixed(1)} MB</span>}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </article>
                    ))
                  ) : (
                    <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 sm:p-8">
                      <h2 className="font-serif text-[21px] font-semibold text-[#23281E]">
                        {releaseLoadFailed ? 'Release notes are unavailable right now' : 'No published releases yet'}
                      </h2>
                      <p className="mt-2 text-[14px] leading-relaxed text-[#5C6055]">
                        {releaseLoadFailed
                          ? 'The public release feed could not be reached. Try the GitHub Releases page for current installer files and notes.'
                          : 'Published versions and their changelogs will appear here. Visit GitHub Releases for the latest installer availability.'}
                      </p>
                      <a href={DESKTOP_RELEASES_URL} target="_blank" rel="noreferrer" className="mt-4 inline-flex text-[13px] font-semibold text-[#2C3327] underline underline-offset-2">Open GitHub Releases</a>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}

          {/* ================= 4. GUIDES PAGE ================= */}
          {section === 'docs' && (
            <motion.div
              key="docs"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: EASE_OUT } }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.16, ease: EASE_OUT } }}
              className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 sm:py-14"
            >
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
                {/* Left Sidebar TOC & Search */}
                <aside className="lg:col-span-4 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 space-y-4 lg:sticky lg:top-24">
                  <div>
                    <div className="text-[12px] font-medium text-[#7D8075]">User Guide</div>
                    <h1 className="mt-1 font-serif text-[22px] font-semibold text-[#23281E]">
                      Guides
                    </h1>
                  </div>

                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8E9086]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={docSearch}
                      onChange={(e) => setDocSearch(e.target.value)}
                      placeholder="Search guides and topics..."
                      aria-label="Search guides"
                      className="w-full rounded-lg border border-[#DDD6C7] bg-white pl-9 pr-3 py-2 text-[13px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none"
                    />
                  </div>

                  <nav aria-label="Guide Sections" className="space-y-1">
                    {filteredDocs.length === 0 ? (
                      <div className="py-4 text-[13px] text-[#7D8075]">
                        No matching guides found.
                      </div>
                    ) : (
                      filteredDocs.map((doc) => {
                        const isCurrent = doc.id === activeDoc.id;
                        return (
                          <motion.button
                            key={doc.id}
                            type="button"
                            whileHover={{ x: isCurrent ? 0 : 2 }}
                            whileTap={{ scale: 0.99 }}
                            onClick={() => setActiveDocId(doc.id)}
                            className={`w-full flex items-start gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors ${isCurrent
                                ? 'bg-[#2C3327] text-[#FCFBF8]'
                                : 'text-[#43473E] hover:bg-[#F5F1E8]'
                              }`}
                          >
                            <span
                              className={`font-mono text-[11.5px] mt-0.5 shrink-0 ${isCurrent ? 'text-[#D4AE78]' : 'text-[#9B7849]'
                                }`}
                            >
                              {doc.number}
                            </span>
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold leading-snug">
                                {doc.title}
                              </div>
                              <div
                                className={`mt-0.5 text-[11px] ${isCurrent ? 'text-[#C8C7BD]' : 'text-[#7D8075]'
                                  }`}
                              >
                                {doc.category} · {doc.readTime}
                              </div>
                            </div>
                          </motion.button>
                        );
                      })
                    )}
                  </nav>
                </aside>

                {/* Right Article Content */}
                <article className="lg:col-span-8 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 sm:p-10">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeDoc.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT } }}
                      exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
                    >
                      <div className="border-b border-[#EFEAE0] pb-6">
                        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#7D8075]">
                          <span>Chapter {activeDoc.number}</span>
                          <span aria-hidden="true">·</span>
                          <span>{activeDoc.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{activeDoc.readTime}</span>
                        </div>

                        <h2 className="mt-2 font-serif text-[28px] sm:text-[32px] font-semibold tracking-tight text-[#23281E] leading-tight">
                          {activeDoc.title}
                        </h2>
                        <p className="mt-3 text-[15px] leading-relaxed text-[#5C6055]">
                          {activeDoc.summary}
                        </p>
                      </div>

                      <div className="py-8 space-y-8">
                        {activeDoc.sections.map((sec) => (
                          <section key={sec.heading} className="space-y-3">
                            <h3 className="font-serif text-[20px] font-semibold text-[#23281E]">
                              {sec.heading}
                            </h3>
                            <p className="text-[14.5px] leading-[1.7] text-[#43473E]">{sec.body}</p>

                            {sec.steps && (
                              <ol className="mt-3 space-y-2.5 rounded-lg border border-[#EFEAE0] bg-[#F8F5EE] p-4 sm:p-5">
                                {sec.steps.map((step, idx) => (
                                  <li
                                    key={step}
                                    className="flex items-start gap-3 text-[13.5px] leading-relaxed text-[#23281E]"
                                  >
                                    <span className="font-mono text-[12px] font-semibold text-[#9B7849] mt-0.5 shrink-0">
                                      {String(idx + 1).padStart(2, '0')}.
                                    </span>
                                    <span>{step}</span>
                                  </li>
                                ))}
                              </ol>
                            )}
                          </section>
                        ))}
                      </div>
                    </motion.div>
                  </AnimatePresence>

                  {/* Prev / Next Chapter Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#EFEAE0] pt-6">
                    {prevDoc ? (
                      <motion.button
                        type="button"
                        whileHover={{ x: -2 }}
                        onClick={() => setActiveDocId(prevDoc.id)}
                        className="inline-flex items-center gap-2 text-[13px] font-medium text-[#2C3327] hover:text-[#B89260] transition-colors"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>
                          {prevDoc.number}. {prevDoc.title}
                        </span>
                      </motion.button>
                    ) : (
                      <span />
                    )}

                    {nextDoc && (
                      <motion.button
                        type="button"
                        whileHover={{ x: 2 }}
                        onClick={() => setActiveDocId(nextDoc.id)}
                        className="inline-flex items-center gap-2 text-[13px] font-medium text-[#2C3327] hover:text-[#B89260] transition-colors ml-auto"
                      >
                        <span>
                          {nextDoc.number}. {nextDoc.title}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </motion.button>
                    )}
                  </div>
                </article>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#E6E0D3] bg-[#FCFBF8]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-5 py-7 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-2.5 text-[13px] text-[#5C6055]">
            <BrandLogo size="sm" surface="sidebar" />
            <span className="font-serif font-semibold text-[#23281E]">{storeName}</span>
            <span aria-hidden="true">·</span>
            <span>{workspaceSubtitle}</span>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-[12.5px] text-[#6E7166]">
            {LANDING_NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateSection(item.id)}
                className="hover:text-[#23281E] transition-colors"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="font-semibold text-[#2C3327] hover:text-[#B89260] transition-colors"
            >
              {primaryCtaLabel}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
