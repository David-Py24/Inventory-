import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  Download,
  FileJson,
  HardDrive,
  Landmark,
  Layers,
  Menu,
  Monitor,
  Package,
  Search,
  ShieldCheck,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { ScrollReveal } from '../components/ScrollReveal';
import { ThemeToggle } from '../components/ThemeToggle';
import { PlatformDownloadDetail } from '../components/PlatformDownloadDetail';
import { MobileShowcaseSection } from '../components/MobileShowcaseSection';
import {
  PLATFORM_PACKAGES,
  PlatformDownloadPackage,
  getPlatformPackageById,
} from '../data/downloadPlatforms';
import { DownloadPlatformId, LandingSection, ThemeMode } from '../types';

interface LandingPageProps {
  storeName: string;
  workspaceSubtitle: string;
  isAuthenticated: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  initialSection?: LandingSection;
  initialDownloadPlatform?: DownloadPlatformId | null;
  onChangeSection?: (section: LandingSection) => void;
  onChangeDownloadPlatform?: (platformId: DownloadPlatformId | null) => void;
  onEnterWorkspace: () => void;
  onOpenLogin: () => void;
  onDownloadStarterBundle: () => void;
}

interface FeatureModule {
  id: string;
  index: string;
  name: string;
  summary: string;
  highlights: string[];
  routeLabel: string;
}

const SYSTEM_MODULES: FeatureModule[] = [
  {
    id: 'dashboard',
    index: '01',
    name: 'Financial Command Center',
    summary:
      'Real-time calculation of Net Cash, Safe-to-Spend after upcoming obligations, monthly cash flow history, and earmarked sinking funds.',
    highlights: [
      'Configurable Safe-to-Spend guardrails with optional upcoming bill exclusion',
      'Interactive 6-month income vs. expense bar charts with timeframe switching',
      'Direct contribution workflows for emergency reserves and capital goals',
    ],
    routeLabel: 'Dashboard',
  },
  {
    id: 'inventory',
    index: '02',
    name: 'Inventory & Valuation Ledger',
    summary:
      'Organized product tracking covering storage location, supplier, unit cost, retail value, and automatic low-stock alerts.',
    highlights: [
      'Inline stock adjustments (+ / -) with automatic timestamp updates',
      'Customizable default reorder threshold synced from Workspace Settings',
      'Instant filtering across Beverages, Snacks & Confectionery, Canned & Pantry, Dairy & Chilled, Personal Care, and Household Essentials',
    ],
    routeLabel: 'Inventory',
  },
  {
    id: 'pos',
    index: '03',
    name: 'Point of Sale Register & Kiosk',
    summary:
      'Side-by-side desktop register with an independent product catalog and order screen, paired with a customer-first mobile layout.',
    highlights: [
      'Live stock deduction and automatic ledger sales logging on every checkout',
      'Preset discount options (0%, 5%, 10%, 15%), automatic tax calculation, and cash change calculator',
      'Printable transaction receipts with a searchable shift sales log',
    ],
    routeLabel: 'Point of Sale',
  },
  {
    id: 'reports',
    index: '04',
    name: 'Executive Reports & Exports',
    summary:
      'Consolidated financial ratios, inventory turnover summaries, asset-vs-liability breakdown, and ready-to-share spreadsheet and backup exports.',
    highlights: [
      'Multi-currency formatting across USD, EUR, GBP, PHP, CAD, AUD, and JPY',
      'Category spend distribution and net operating margin readouts',
      'One-click report export for bookkeeping and accounting reviews',
    ],
    routeLabel: 'Reports',
  },
  {
    id: 'accounts',
    index: '05',
    name: 'Team Accounts & Access Control',
    summary:
      'Role-based directory for Admin, Manager, and Staff team members with personal profile editing and sign-in protection.',
    highlights: [
      'Dedicated Sign In / Sign Up screen when an account signs out',
      'Team member status management (Active / Suspended) and department assignments',
      'Personal Profile Editor for updating sign-in details, job title, and contact info',
    ],
    routeLabel: 'Accounts',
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
    snippet?: string;
  }[];
}

const DOC_ARTICLES: DocArticle[] = [
  {
    id: 'getting-started',
    number: '01',
    title: 'Getting Started & Workspace Setup',
    category: 'Fundamentals',
    readTime: '3 min read',
    summary:
      'Set up your store details, pick your reporting currency, and learn how HearthLedger keeps your records saved right on your device.',
    sections: [
      {
        heading: 'First-Time Workspace Setup',
        body: 'HearthLedger works reliably even without an internet connection. Every account balance, inventory product, register receipt, and team member record is saved directly on your device in one unified ledger.',
        steps: [
          'Open Settings from the left menu to enter your Store Name and Workspace Subtitle.',
          'Choose your primary Currency (USD, EUR, GBP, PHP, CAD, AUD, or JPY) to update every table and summary across the app.',
          'Set your Budget Cycle Day and Default Reorder Point so low-stock warnings match your store schedule.',
        ],
      },
      {
        heading: 'Navigation Basics',
        body: 'Use the collapse button at the top of the left sidebar to switch between full menu labels and a compact icon bar whenever you want more room for wide inventory tables or the sales register.',
      },
    ],
  },
  {
    id: 'auth-rbac',
    number: '02',
    title: 'Sign-In & Team Permissions',
    category: 'Security',
    readTime: '4 min read',
    summary:
      'Manage Admin, Manager, and Staff accounts, update personal profiles, and lock your workspace when signing out.',
    sections: [
      {
        heading: 'Team Roles & Access Levels',
        body: 'Team accounts are organized into Admin, Manager, and Staff roles. Active accounts can sign in right away, while Suspended accounts are blocked from signing in until an administrator restores access.',
        steps: [
          'Open Accounts to view all registered team members, departments, and account status.',
          'Click Edit Profile inside Accounts (or tap your initials in the mobile header) to update your display name, job title, phone number, or password.',
          'Click Log Out to lock the workspace and return to the Sign In / Sign Up screen.',
        ],
      },
      {
        heading: 'Default Admin Reference',
        body: 'For a quick walkthrough on a new workspace, the Sign In screen includes a Fill Admin Demo shortcut linked to the primary store administrator account.',
        snippet: 'Email: arb32433@imcc.edu.ph  |  Role: Admin  |  Section: Accounts',
      },
    ],
  },
  {
    id: 'inventory-pos',
    number: '03',
    title: 'Inventory & Register Checkout Sync',
    category: 'Operations',
    readTime: '5 min read',
    summary:
      'See how Point of Sale checkouts automatically deduct stock counts and record sales revenue in your main ledger.',
    sections: [
      {
        heading: 'Automatic Stock-to-Register Updates',
        body: 'Every product added to your Inventory list automatically appears in the Point of Sale catalog. Retail pricing applies a consistent markup over unit cost, and out-of-stock items are protected from overselling.',
        steps: [
          'Select products from the register catalog to add them to the Customer Order screen on the right.',
          'Apply optional order discounts (5%, 10%, or 15%) and choose Card, Cash, or Transfer payment.',
          'For Cash payments, enter the amount received to see exact change due before completing the sale.',
          'Completing a sale creates a numbered receipt (for example, POS-1001), subtracts sold items from Inventory, and records the revenue in Recent Transactions.',
        ],
      },
      {
        heading: 'Mobile Register Layout',
        body: 'On phones and smaller screens, the register opens straight to the Customer Order screen so cashiers can ring up sales quickly, while Products, Sales Log, and Metrics stay one tap away in the bottom navigation bar.',
      },
    ],
  },
  {
    id: 'backups-recovery',
    number: '04',
    title: 'Backups, Restore & Ledger Reset',
    category: 'Data Management',
    readTime: '3 min read',
    summary:
      'Save full workspace backup copies for safekeeping, restore previous records, or cleanly reset your ledger data.',
    sections: [
      {
        heading: 'Portable Workspace Backups',
        body: 'You can save your entire workspace—including accounts, monthly cash flow, inventory items, register orders, and team profiles—into a single backup file.',
        steps: [
          'Open Settings → System & Recovery and click Export Backup File to download a dated copy of your records.',
          'Use Restore from File on any device to bring back your exact accounts, inventory, and store settings.',
          'Use Reset Ledger Data in System & Recovery whenever you need to clear local records or start fresh.',
        ],
      },
    ],
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  storeName,
  workspaceSubtitle,
  isAuthenticated,
  theme,
  onToggleTheme,
  initialSection = 'overview',
  initialDownloadPlatform = null,
  onChangeSection,
  onChangeDownloadPlatform,
  onEnterWorkspace,
  onOpenLogin,
  onDownloadStarterBundle,
}) => {
  const [section, setSection] = useState<LandingSection>(initialSection);
  const [activeDownloadPlatform, setActiveDownloadPlatform] = useState<DownloadPlatformId | null>(
    initialDownloadPlatform
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Sync external initialSection & initialDownloadPlatform props when hash changes
  React.useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  React.useEffect(() => {
    setActiveDownloadPlatform(initialDownloadPlatform);
  }, [initialDownloadPlatform]);

  const navigateSection = (next: LandingSection) => {
    setSection(next);
    if (next !== 'download') {
      setActiveDownloadPlatform(null);
    }
    onChangeSection?.(next);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateDownloadPlatform = (platformId: DownloadPlatformId | null) => {
    setSection('download');
    setActiveDownloadPlatform(platformId);
    onChangeDownloadPlatform?.(platformId);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Features page interactive state
  const [activeModuleId, setActiveModuleId] = useState<string>(SYSTEM_MODULES[0].id);
  const activeModule = useMemo(
    () => SYSTEM_MODULES.find((m) => m.id === activeModuleId) ?? SYSTEM_MODULES[0],
    [activeModuleId]
  );

  // Download page interactive state
  const [downloadedId, setDownloadedId] = useState<string | null>(null);
  const [copiedShaId, setCopiedShaId] = useState<string | null>(null);

  const selectedPlatformPackage = useMemo(
    () => getPlatformPackageById(activeDownloadPlatform),
    [activeDownloadPlatform]
  );

  const handleDownloadPackage = (pkg: PlatformDownloadPackage) => {
    setDownloadedId(pkg.id);
    if (pkg.id === 'web-bundle') {
      onDownloadStarterBundle();
    } else {
      const manifest = [
        `${storeName} Download Summary`,
        `File: ${pkg.filename}`,
        `Platform: ${pkg.platform} (${pkg.arch})`,
        `Version: ${pkg.version}`,
        `Download Size: ${pkg.size} (Space Needed: ${pkg.installedSize})`,
        `Verification Code: ${pkg.sha256}`,
        `Notes: ${pkg.notes}`,
        ``,
        `Open the web workspace anytime to get started right away.`,
      ].join('\n');
      const blob = new Blob([manifest], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${pkg.filename}.info.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
    window.setTimeout(() => {
      setDownloadedId((curr) => (curr === pkg.id ? null : curr));
    }, 3200);
  };

  const handleCopySha = (pkg: PlatformDownloadPackage) => {
    navigator.clipboard?.writeText(pkg.sha256).catch(() => undefined);
    setCopiedShaId(pkg.id);
    window.setTimeout(() => {
      setCopiedShaId((curr) => (curr === pkg.id ? null : curr));
    }, 2000);
  };

  // Documentation page interactive state
  const [docSearch, setDocSearch] = useState('');
  const [activeDocId, setActiveDocId] = useState<string>(DOC_ARTICLES[0].id);

  // Subscription page interactive state (Free & Paid Pro ₱300)
  const [activePlan, setActivePlan] = useState<'free' | 'pro'>('free');
  const [planNotice, setPlanNotice] = useState<string | null>(null);

  const handleSelectPlan = (plan: 'free' | 'pro') => {
    setActivePlan(plan);
    setPlanNotice(
      plan === 'pro'
        ? 'Paid Pro (₱300/mo) selected — ready to continue to your workspace.'
        : 'Free plan selected — ready to launch your workspace.'
    );
  };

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

  const primaryCtaLabel = isAuthenticated ? 'Open Workspace' : 'Log In';
  const handlePrimaryCta = isAuthenticated ? onEnterWorkspace : onOpenLogin;

  return (
    <div className="min-h-screen bg-[#F5F1E8] text-[#23281E] dark:bg-[#1F221B] dark:text-[#F5F2EB] flex flex-col transition-colors duration-200">
      {/* Clean 3-Zone Top Bar: Brand — Nav Links — Primary Action */}
      <header className="sticky top-0 z-40 border-b border-[#E6E0D3]/80 bg-[#F5F1E8]/95 dark:border-[#2D3227]/80 dark:bg-[#1F221B]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-5 py-3.5 sm:px-8">
          <button
            type="button"
            onClick={() => navigateSection('overview')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89260] rounded-lg"
          >
            <BrandLogo size="sm" surface="sidebar" />
            <span className="font-serif text-[18.5px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
              {storeName}
            </span>
          </button>

          <nav aria-label="Landing Navigation" className="hidden md:flex items-center gap-7">
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'features', label: 'Features' },
                { id: 'subscription', label: 'Pricing' },
                { id: 'download', label: 'Download' },
                { id: 'docs', label: 'Guides' },
              ] as const
            ).map((item) => {
              const isCurrent = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateSection(item.id)}
                  className={`text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b ${
                    isCurrent
                      ? 'border-[#B89260] text-[#23281E] dark:text-[#F5F2EB]'
                      : 'border-transparent text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="compact" />

            <button
              type="button"
              onClick={handlePrimaryCta}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] px-4 py-2 text-[13px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0"
            >
              <span>{primaryCtaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'}
              className="md:hidden flex h-10 w-10 items-center justify-center rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] text-[#2C3327] dark:border-[#2D3227] dark:bg-[#161813] dark:text-[#F5F2EB]"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileNavOpen && (
          <div className="md:hidden border-t border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] px-5 py-4 space-y-1.5">
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'features', label: 'Features' },
                { id: 'subscription', label: 'Pricing' },
                { id: 'download', label: 'Download' },
                { id: 'docs', label: 'Guides' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateSection(item.id)}
                className={`block w-full text-left rounded-lg px-3 py-2.5 text-[14px] font-medium ${
                  section === item.id
                    ? 'bg-[#EFEAE0] text-[#23281E] dark:bg-[#22261D] dark:text-[#F5F2EB]'
                    : 'text-[#5C6055] hover:bg-[#F5F1E8] dark:text-[#9A9E92] dark:hover:bg-[#1D2019]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#2C3327] dark:bg-[#B89260] dark:text-[#161813] px-4 py-2.5 text-[13.5px] font-semibold text-[#FCFBF8]"
            >
              <span>{primaryCtaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </header>

      {/* Main Content Switching Across Landing Sub-Pages */}
      <main
        key={
          section === 'download' && activeDownloadPlatform
            ? `download-${activeDownloadPlatform}`
            : section
        }
        className="flex-1 animate-page-enter"
      >
        {/* ================= 1. LANDING OVERVIEW PAGE ================= */}
        {section === 'overview' && (
          <div className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 sm:py-14 space-y-14 sm:space-y-16">
            {/* Decluttered Editorial Hero */}
            <section className="mx-auto max-w-[760px] text-center pt-4 sm:pt-8">
              <h1
                className="font-serif font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] leading-[1.08]"
                style={{
                  fontSize: 'clamp(2.25rem, 4.4vw, 3.6rem)',
                  textWrap: 'balance',
                }}
              >
                Store finances, inventory, and register in one calm ledger.
              </h1>

              <p className="mx-auto mt-5 max-w-[540px] text-[15.5px] leading-[1.65] text-[#5C6055] dark:text-[#B5BAAC]">
                Track cash flow, manage stock levels, and ring up sales across desktop and
                mobile—online or offline.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => navigateSection('download')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-5 py-3 text-[13.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4" />
                  <span>Download App</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateSection('features')}
                  className="inline-flex items-center gap-1.5 px-2 py-2 text-[13.5px] font-medium text-[#2C3327] hover:text-[#B89260] dark:text-[#D7D4CA] dark:hover:text-[#D4AE78] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Explore Features</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[12.5px] text-[#7D8075] dark:text-[#8E9285]">
                <span>Works offline &amp; online</span>
                <span aria-hidden="true">·</span>
                <span>7 currencies</span>
                <span aria-hidden="true">·</span>
                <span>Desktop &amp; mobile</span>
              </div>
            </section>

            {/* Polished Mobile Layout Showcase */}
            <ScrollReveal>
              <MobileShowcaseSection
                storeName={storeName}
                isAuthenticated={isAuthenticated}
                onPrimaryAction={handlePrimaryCta}
                onExploreDownload={() => navigateSection('download')}
              />
            </ScrollReveal>

            {/* Asymmetric Capabilities Bento Grid */}
            <ScrollReveal>
            <section className="space-y-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-[#E6E0D3] dark:border-[#2D3227] pb-4">
                <div>
                  <h2 className="font-serif text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
                    Core Store Capabilities
                  </h2>
                  <p className="mt-1 text-[14px] text-[#6E7166] dark:text-[#9A9E92]">
                    Four connected tools working together from one shared business ledger.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateSection('features')}
                  className="text-[13px] font-medium text-[#2C3327] hover:text-[#B89260] dark:text-[#D4AE78] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  View All Features →
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="lg:col-span-2 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6 sm:p-7 flex flex-col justify-between">
                  <div>
                    <div className="text-[12px] font-mono text-[#9B7849] dark:text-[#D4AE78]">01</div>
                    <h3 className="mt-2 font-serif text-[22px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                      01. Unified Cash Flow &amp; Safe-to-Spend Accounting
                    </h3>
                    <p className="mt-2.5 max-w-[600px] text-[14px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                      Monitor checking, savings, investment, credit, and loan balances side by side.
                      HearthLedger calculates real Safe-to-Spend cash after setting aside upcoming
                      bills and savings fund targets.
                    </p>
                  </div>
                  <div className="mt-6 flex flex-wrap items-center gap-6 border-t border-[#EFEAE0] dark:border-[#272B22] pt-4 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums">
                    <span>6-Month Cash Flow Charts</span>
                    <span>·</span>
                    <span>Upcoming Bill Tracking</span>
                    <span>·</span>
                    <span>Sinking Fund Milestones</span>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6 sm:p-7 flex flex-col justify-between">
                  <div>
                    <div className="text-[12px] font-mono text-[#9B7849] dark:text-[#D4AE78]">02</div>
                    <h3 className="mt-2 font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                      02. Live Inventory Control
                    </h3>
                    <p className="mt-2.5 text-[14px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                      Track product costs, storage shelves, and automatic low-stock alerts with
                      one-click quantity adjustments.
                    </p>
                  </div>
                  <div className="mt-6 border-t border-[#EFEAE0] dark:border-[#272B22] pt-4 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
                    Synced directly with your register
                  </div>
                </div>

                <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6 sm:p-7 flex flex-col justify-between">
                  <div>
                    <div className="text-[12px] font-mono text-[#9B7849] dark:text-[#D4AE78]">03</div>
                    <h3 className="mt-2 font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                      03. Role-Based Team Access
                    </h3>
                    <p className="mt-2.5 text-[14px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                      Manage Admin, Manager, and Staff accounts with personal profile editing and a
                      dedicated sign-in screen when logging out.
                    </p>
                  </div>
                  <div className="mt-6 border-t border-[#EFEAE0] dark:border-[#272B22] pt-4 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
                    Active &amp; Suspended status controls
                  </div>
                </div>

                <div className="lg:col-span-2 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6 sm:p-7 flex flex-col justify-between">
                  <div>
                    <div className="text-[12px] font-mono text-[#9B7849] dark:text-[#D4AE78]">04</div>
                    <h3 className="mt-2 font-serif text-[22px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                      04. Point of Sale Register with Live Ledger Posting
                    </h3>
                    <p className="mt-2.5 max-w-[600px] text-[14px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                      Ring up walk-in orders on a spacious desktop register or a focused mobile
                      Customer Order screen. Every completed sale deducts stock and records a
                      verified ledger entry automatically.
                    </p>
                  </div>
                  <div className="mt-6 flex flex-wrap items-center gap-6 border-t border-[#EFEAE0] dark:border-[#272B22] pt-4 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums">
                    <span>Card, Cash &amp; Transfer</span>
                    <span>·</span>
                    <span>Preset Discounts</span>
                    <span>·</span>
                    <span>Instant Receipt Log</span>
                  </div>
                </div>
              </div>
            </section>
            </ScrollReveal>

            {/* Bottom Call to Action Strip */}
            <ScrollReveal delayMs={60}>
            <section className="rounded-xl border border-[#2D3227] bg-[#2C3327] dark:bg-[#161813] p-7 sm:p-10 text-[#F5F2EB] flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="max-w-[620px]">
                <h2 className="font-serif text-[24px] sm:text-[28px] font-semibold text-[#F6F3EC]">
                  Install on your computer or start right in your browser.
                </h2>
                <p className="mt-2 text-[14px] text-[#C8C7BD] dark:text-[#9A9E92]">
                  Download the desktop app for Windows, Mac, or Linux, or browse the complete
                  step-by-step store guide.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => navigateSection('download')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#B89260] px-5 py-2.5 text-[13.5px] font-semibold text-[#FCFBF8] dark:text-[#161813] hover:bg-[#A37E4F] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  <span>Get {storeName}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateSection('docs')}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/20 dark:border-[#34392E] px-5 py-2.5 text-[13.5px] font-medium text-[#F5F2EB] hover:bg-white/10 dark:hover:bg-[#1D2019] transition-colors whitespace-nowrap"
                >
                  <BookOpen className="h-4 w-4" />
                  <span>Guide</span>
                </button>
              </div>
            </section>
            </ScrollReveal>
          </div>
        )}

        {/* ================= 2. FEATURES PAGE ================= */}
        {section === 'features' && (
          <div className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 sm:py-14 space-y-12">
            <div className="max-w-[740px]">
              <div className="text-[12px] font-medium text-[#7D8075] dark:text-[#9A9E92]">Features &amp; Capabilities</div>
              <h1
                className="mt-2 font-serif font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] leading-[1.12]"
                style={{ fontSize: 'clamp(2rem, 3.5vw, 2.75rem)', textWrap: 'balance' }}
              >
                One connected ledger powering your finances, stock, and sales.
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                Every area inside {storeName} shares the same live store records so stock counts,
                sales revenue, and cash-flow summaries always stay in step.
              </p>
            </div>

            {/* Interactive Module Explorer */}
            <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6 sm:p-8">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#EFEAE0] dark:border-[#272B22] pb-4">
                <h2 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Explore Each Workspace Area
                </h2>
                <span className="text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
                  Choose a section to see how it helps your daily operations
                </span>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Left Selector List */}
                <div className="lg:col-span-5 space-y-2">
                  {SYSTEM_MODULES.map((mod) => {
                    const selected = mod.id === activeModule.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => setActiveModuleId(mod.id)}
                        className={`w-full flex items-center justify-between gap-3 rounded-lg border px-4 py-3.5 text-left transition-colors ${
                          selected
                            ? 'border-[#2C3327] bg-[#2C3327] text-[#FCFBF8] dark:border-[#B89260] dark:bg-[#22261D] dark:text-[#F5F2EB]'
                            : 'border-[#E6E0D3] bg-[#F8F5EE] text-[#23281E] hover:bg-[#EFEAE0] dark:border-[#2D3227] dark:bg-[#1D2019] dark:text-[#D7D4CA] dark:hover:bg-[#262B20]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`font-mono text-[12px] shrink-0 ${
                              selected ? 'text-[#D4AE78]' : 'text-[#9B7849] dark:text-[#B89260]'
                            }`}
                          >
                            {mod.index}
                          </span>
                          <span className="text-[14px] font-semibold truncate">{mod.name}</span>
                        </div>
                        <ChevronRight
                          className={`h-4 w-4 shrink-0 ${
                            selected ? 'text-[#D4AE78]' : 'text-[#8E9086] dark:text-[#7E8276]'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Right Detail Surface */}
                <div className="lg:col-span-7 rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#1D2019] p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-4 border-b border-[#E6E0D3] dark:border-[#2D3227] pb-4">
                      <div>
                        <span className="font-mono text-[12px] text-[#9B7849] dark:text-[#D4AE78]">
                          Module {activeModule.index}
                        </span>
                        <h3 className="mt-1 font-serif text-[22px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                          {activeModule.name}
                        </h3>
                      </div>
                      <span className="font-mono text-[12px] text-[#6E7166] dark:text-[#9A9E92]">
                        {activeModule.routeLabel}
                      </span>
                    </div>

                    <p className="mt-4 text-[14.5px] leading-relaxed text-[#43473E] dark:text-[#D7D4CA]">
                      {activeModule.summary}
                    </p>

                    <div className="mt-6 space-y-3">
                      <div className="text-[12px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
                        Included Capabilities
                      </div>
                      <ul className="space-y-2.5">
                        {activeModule.highlights.map((item) => (
                          <li
                            key={item}
                            className="flex items-start gap-2.5 text-[13.5px] text-[#23281E] dark:text-[#F5F2EB]"
                          >
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2E5A36] dark:text-[#7BC488]" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E0D3] dark:border-[#2D3227] pt-4">
                    <button
                      type="button"
                      onClick={() => navigateSection('docs')}
                      className="text-[13px] font-medium text-[#2C3327] hover:text-[#B89260] dark:text-[#D4AE78] transition-colors"
                    >
                      Read Documentation for this workflow →
                    </button>
                    <button
                      type="button"
                      onClick={handlePrimaryCta}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors"
                    >
                      <span>{primaryCtaLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Operational Highlights Grid */}
            <ScrollReveal>
            <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6">
                <Layers className="h-5 w-5 text-[#9B7849] dark:text-[#D4AE78]" />
                <h3 className="mt-3 font-serif text-[18px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Desktop &amp; Mobile Ready
                </h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                  Desktop screens feature a collapsible sidebar and side-by-side register view,
                  while phones switch smoothly to a thumb-friendly bottom bar and focused order
                  screen.
                </p>
              </div>

              <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6">
                <Landmark className="h-5 w-5 text-[#9B7849] dark:text-[#D4AE78]" />
                <h3 className="mt-3 font-serif text-[18px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Multi-Currency Accounting
                </h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                  Switch display currency across USD, EUR, GBP, PHP, CAD, AUD, and JPY with clean,
                  aligned figures across every summary, chart, and receipt.
                </p>
              </div>

              <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6">
                <ShieldCheck className="h-5 w-5 text-[#9B7849] dark:text-[#D4AE78]" />
                <h3 className="mt-3 font-serif text-[18px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Full Ownership of Your Data
                </h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                  Download a complete backup of your ledger, product catalog, sales history, and
                  team list anytime and restore it on another device whenever you need.
                </p>
              </div>
            </section>
            </ScrollReveal>

            {/* Quick Workspace Overview Table */}
            <ScrollReveal delayMs={60}>
            <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] overflow-hidden">
              <div className="border-b border-[#EFEAE0] dark:border-[#272B22] px-6 py-4">
                <h2 className="font-serif text-[19px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Workspace Overview
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13.5px]">
                  <thead className="border-b border-[#EFEAE0] bg-[#F8F5EE] text-[12px] font-semibold text-[#5C6055] dark:border-[#272B22] dark:bg-[#1D2019] dark:text-[#9A9E92]">
                    <tr>
                      <th className="px-6 py-3">Section</th>
                      <th className="px-6 py-3">What It Manages</th>
                      <th className="px-6 py-3">How It Stays Updated</th>
                      <th className="px-6 py-3 text-right">Access</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22]">
                    <tr>
                      <td className="px-6 py-3.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">Dashboard</td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#B5BAAC]">
                        Cash Flow, Bills, Savings Funds, Goals
                      </td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#B5BAAC]">Saves immediately on your device</td>
                      <td className="px-6 py-3.5 text-right text-[12.5px] text-[#7D8075] dark:text-[#9A9E92]">
                        Main Menu
                      </td>
                    </tr>
                    <tr>
                      <td className="px-6 py-3.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">Inventory</td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#B5BAAC]">
                        Products, Stock Counts, Unit Costs, Reorder Alerts
                      </td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#B5BAAC]">Updates live with Point of Sale</td>
                      <td className="px-6 py-3.5 text-right text-[12.5px] text-[#7D8075] dark:text-[#9A9E92]">
                        Main Menu
                      </td>
                    </tr>
                    <tr>
                      <td className="px-6 py-3.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">Point of Sale</td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#B5BAAC]">
                        Orders, Discounts, Taxes, Receipts
                      </td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#B5BAAC]">
                        Deducts stock &amp; records every sale
                      </td>
                      <td className="px-6 py-3.5 text-right text-[12.5px] text-[#7D8075] dark:text-[#9A9E92]">
                        Sales &amp; Register
                      </td>
                    </tr>
                    <tr>
                      <td className="px-6 py-3.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">Reports</td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#B5BAAC]">
                        Cash Health, Stock Value, Category Breakdowns
                      </td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#B5BAAC]">Calculated live from your ledger</td>
                      <td className="px-6 py-3.5 text-right text-[12.5px] text-[#7D8075] dark:text-[#9A9E92]">
                        Main Menu
                      </td>
                    </tr>
                    <tr>
                      <td className="px-6 py-3.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">Accounts &amp; Profile</td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#B5BAAC]">
                        Team Members, Roles, Sign-In Protection
                      </td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#B5BAAC]">Protected by role permissions</td>
                      <td className="px-6 py-3.5 text-right text-[12.5px] text-[#7D8075] dark:text-[#9A9E92]">
                        Main Menu
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
            </ScrollReveal>
          </div>
        )}

        {/* ================= 2B. SUBSCRIPTION PAGE (FREE & PAID PRO ₱300) ================= */}
        {section === 'subscription' && (
          <div className="mx-auto max-w-[1040px] px-5 py-10 sm:px-8 sm:py-14 space-y-12">
            <div className="max-w-[660px]">
              <div className="text-[12px] font-medium text-[#7D8075] dark:text-[#9A9E92]">
                Subscription · Plans & Licensing
              </div>
              <h1
                className="mt-2 font-serif font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] leading-[1.12]"
                style={{ fontSize: 'clamp(2rem, 3.5vw, 2.75rem)', textWrap: 'balance' }}
              >
                Two straightforward plans for every stage of operation.
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                Start free for single-register stores or upgrade to Paid Pro for ₱300 per month to
                unlock unlimited products, multi-staff roles, and full executive reports.
              </p>
            </div>

            {planNotice && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#B89260]/50 bg-[#FCFBF8] dark:bg-[#161813] px-5 py-4"
              >
                <div className="flex items-center gap-2.5 text-[13.5px] font-medium text-[#23281E] dark:text-[#F5F2EB]">
                  <Check className="h-4 w-4 shrink-0 text-[#2E5A36] dark:text-[#7BC488]" />
                  <span>{planNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={handlePrimaryCta}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap"
                >
                  <span>{primaryCtaLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Two Plans Only: Free & Paid Pro (₱300) */}
            <section className="grid grid-cols-1 gap-6 md:grid-cols-2 items-stretch">
              {/* Plan 1: Free */}
              <div
                className={`rounded-xl border bg-[#FCFBF8] dark:bg-[#161813] p-7 sm:p-8 flex flex-col justify-between transition-colors ${
                  activePlan === 'free'
                    ? 'border-[#2C3327] dark:border-[#B89260]'
                    : 'border-[#E6E0D3] dark:border-[#2D3227]'
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-4 border-b border-[#EFEAE0] dark:border-[#272B22] pb-5">
                    <div>
                      <h2 className="font-serif text-[24px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">Free</h2>
                      <p className="mt-1 text-[13px] text-[#6E7166] dark:text-[#9A9E92]">
                        For solo store owners &amp; starter ledgers
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-serif text-[32px] font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
                        ₱0
                      </div>
                      <div className="mt-1 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">forever free</div>
                    </div>
                  </div>

                  <ul className="mt-6 space-y-3 text-[13.5px] text-[#43473E] dark:text-[#D7D4CA]">
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2E5A36] dark:text-[#7BC488]" />
                      <span>1 store workspace and 1 active team member</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2E5A36] dark:text-[#7BC488]" />
                      <span>Up to 50 inventory products with low-stock alerts</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2E5A36] dark:text-[#7BC488]" />
                      <span>Core Dashboard cash flow, bills, and savings funds</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2E5A36] dark:text-[#7BC488]" />
                      <span>Standard POS register with Card, Cash, and Transfer receipts</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2E5A36] dark:text-[#7BC488]" />
                      <span>Manual backup export and device restore</span>
                    </li>
                  </ul>
                </div>

                <div className="mt-8 border-t border-[#EFEAE0] dark:border-[#272B22] pt-5">
                  <button
                    type="button"
                    onClick={() => handleSelectPlan('free')}
                    className={`flex w-full items-center justify-center gap-2 rounded-lg border px-5 py-3 text-[13.5px] font-semibold transition-colors ${
                      activePlan === 'free'
                        ? 'border-[#2C3327] bg-[#EFEAE0] text-[#23281E] dark:border-[#B89260] dark:bg-[#22261D] dark:text-[#F5F2EB]'
                        : 'border-[#DDD6C7] bg-[#F8F5EE] text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA] dark:hover:bg-[#262B20]'
                    }`}
                  >
                    <span>{activePlan === 'free' ? 'Free Plan Selected' : 'Choose Free Plan'}</span>
                  </button>
                </div>
              </div>

              {/* Plan 2: Paid Pro (₱300) */}
              <div
                className={`rounded-xl border bg-[#1F221B] dark:bg-[#161813] p-7 sm:p-8 text-[#F5F2EB] flex flex-col justify-between transition-colors ${
                  activePlan === 'pro' ? 'border-[#B89260]' : 'border-[#2D3227]'
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-4 border-b border-white/10 pb-5">
                    <div>
                      <h2 className="font-serif text-[24px] font-semibold text-[#F6F3EC]">
                        Paid Pro
                      </h2>
                      <p className="mt-1 text-[13px] text-[#A8AA9D]">
                        For growing stores &amp; multi-staff teams
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-serif text-[32px] font-semibold text-[#D4AE78] tabular-nums leading-none">
                        ₱300
                      </div>
                      <div className="mt-1 text-[11.5px] text-[#A8AA9D]">per month</div>
                    </div>
                  </div>

                  <ul className="mt-6 space-y-3 text-[13.5px] text-[#D7D4CA]">
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AE78]" />
                      <span>Unlimited inventory products, suppliers, and storage locations</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AE78]" />
                      <span>Unlimited team seats across Admin, Manager, and Staff roles</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AE78]" />
                      <span>Full Executive Reports, valuation summaries, and cash flow analytics</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AE78]" />
                      <span>Multi-currency switching across PHP, USD, EUR, GBP, CAD, AUD, JPY</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AE78]" />
                      <span>Desktop apps (Windows, macOS, Linux) and priority updates</span>
                    </li>
                  </ul>
                </div>

                <div className="mt-8 border-t border-white/10 pt-5">
                  <button
                    type="button"
                    onClick={() => handleSelectPlan('pro')}
                    className={`flex w-full items-center justify-center gap-2 rounded-lg px-5 py-3 text-[13.5px] font-semibold transition-colors ${
                      activePlan === 'pro'
                        ? 'bg-[#D4AE78] text-[#161813]'
                        : 'bg-[#B89260] text-[#FCFBF8] dark:text-[#161813] hover:bg-[#A37E4F] dark:hover:bg-[#D4AE78]'
                    }`}
                  >
                    <span>
                      {activePlan === 'pro'
                        ? 'Paid Pro Selected · ₱300/mo'
                        : 'Select Paid Pro · ₱300/mo'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </section>

            {/* Plan Comparison Table */}
            <ScrollReveal>
            <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] overflow-hidden">
              <div className="border-b border-[#EFEAE0] dark:border-[#272B22] px-6 py-4">
                <h2 className="font-serif text-[19px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Plan Comparison
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13.5px]">
                  <thead className="border-b border-[#EFEAE0] bg-[#F8F5EE] text-[12px] font-semibold text-[#5C6055] dark:border-[#272B22] dark:bg-[#1D2019] dark:text-[#9A9E92]">
                    <tr>
                      <th className="px-6 py-3">Feature</th>
                      <th className="px-6 py-3">Free (₱0)</th>
                      <th className="px-6 py-3">Paid Pro (₱300 / mo)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] tabular-nums">
                    <tr>
                      <td className="px-6 py-3.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">Monthly Price</td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#9A9E92]">₱0</td>
                      <td className="px-6 py-3.5 font-semibold text-[#23281E] dark:text-[#D4AE78]">₱300 / month</td>
                    </tr>
                    <tr>
                      <td className="px-6 py-3.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">Team Accounts</td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#9A9E92]">1 team member</td>
                      <td className="px-6 py-3.5 text-[#23281E] dark:text-[#F5F2EB]">Unlimited Admin, Manager &amp; Staff</td>
                    </tr>
                    <tr>
                      <td className="px-6 py-3.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">Inventory Catalog</td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#9A9E92]">Up to 50 products</td>
                      <td className="px-6 py-3.5 text-[#23281E] dark:text-[#F5F2EB]">Unlimited products &amp; stock alerts</td>
                    </tr>
                    <tr>
                      <td className="px-6 py-3.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">POS Register &amp; Receipts</td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#9A9E92]">100 receipts / month</td>
                      <td className="px-6 py-3.5 text-[#23281E] dark:text-[#F5F2EB]">Unlimited sales &amp; shift logs</td>
                    </tr>
                    <tr>
                      <td className="px-6 py-3.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">Currencies &amp; Reports</td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#9A9E92]">Single currency summary</td>
                      <td className="px-6 py-3.5 text-[#23281E] dark:text-[#F5F2EB]">7 currencies + executive reports</td>
                    </tr>
                    <tr>
                      <td className="px-6 py-3.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">Desktop App &amp; Backups</td>
                      <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#9A9E92]">Web workspace + backup export</td>
                      <td className="px-6 py-3.5 text-[#23281E] dark:text-[#F5F2EB]">Windows, macOS &amp; Linux apps</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
            </ScrollReveal>
          </div>
        )}

        {/* ================= 3. DOWNLOAD DIRECTORY & DESIGNATED PLATFORM PAGES ================= */}
        {section === 'download' &&
          (selectedPlatformPackage ? (
            <PlatformDownloadDetail
              pkg={selectedPlatformPackage}
              storeName={storeName}
              isDownloaded={downloadedId === selectedPlatformPackage.id}
              isCopiedSha={copiedShaId === selectedPlatformPackage.id}
              onDownload={handleDownloadPackage}
              onCopySha={handleCopySha}
              onBackToDirectory={() => navigateDownloadPlatform(null)}
              onSelectPlatformPage={(platId) => navigateDownloadPlatform(platId)}
              onPrimaryAction={handlePrimaryCta}
              primaryActionLabel={primaryCtaLabel}
            />
          ) : (
            <div className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 sm:py-14 space-y-10">
              <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between border-b border-[#E6E0D3] dark:border-[#2D3227] pb-6">
                <div className="max-w-[680px]">
                  <div className="text-[12px] font-medium text-[#7D8075] dark:text-[#9A9E92]">
                    Downloads &amp; Devices · Version 2.4
                  </div>
                  <h1
                    className="mt-2 font-serif font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] leading-[1.12]"
                    style={{ fontSize: 'clamp(2rem, 3.5vw, 2.75rem)', textWrap: 'balance' }}
                  >
                    Choose your device for setup details, space needed, and updates.
                  </h1>
                  <p className="mt-3 text-[15px] text-[#5C6055] dark:text-[#B5BAAC]">
                    Open any platform below to review what your computer needs, how much storage it
                    uses, and what is new—or download the app right away.
                  </p>
                </div>

                {/* Designated Platform Page Switcher */}
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EFEAE0] dark:bg-[#161813] dark:border dark:border-[#2D3227] p-1 self-start md:self-auto">
                  <button
                    type="button"
                    onClick={() => navigateDownloadPlatform(null)}
                    className="rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#282D22] dark:text-[#F5F2EB]"
                  >
                    All Platforms
                  </button>
                  {PLATFORM_PACKAGES.map((plat) => (
                    <button
                      key={plat.platformId}
                      type="button"
                      onClick={() => navigateDownloadPlatform(plat.platformId)}
                      className="rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]"
                    >
                      {plat.platform}
                    </button>
                  ))}
                </div>
              </div>

              {/* Platform Directory Cards */}
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {PLATFORM_PACKAGES.map((pkg) => {
                  const isDone = downloadedId === pkg.id;
                  const isCopied = copiedShaId === pkg.id;
                  const latestRelease = pkg.changelog[0];
                  const Icon =
                    pkg.platform === 'Windows' || pkg.platform === 'macOS'
                      ? Monitor
                      : pkg.platform === 'Linux'
                        ? Terminal
                        : FileJson;

                  return (
                    <div
                      key={pkg.id}
                      className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E6E0D3] bg-[#F8F5EE] text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D4AE78]">
                              <Icon className="h-5 w-5" />
                            </div>
                            <div>
                              <div className="text-[12px] font-medium text-[#7D8075] dark:text-[#9A9E92]">
                                {pkg.platform} · {pkg.arch}
                              </div>
                              <h2 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                                <button
                                  type="button"
                                  onClick={() => navigateDownloadPlatform(pkg.platformId)}
                                  className="text-left hover:text-[#B89260] dark:hover:text-[#D4AE78] transition-colors"
                                >
                                  {pkg.title}
                                </button>
                              </h2>
                            </div>
                          </div>

                          <span className="font-mono text-[12px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums shrink-0">
                            {pkg.size}
                          </span>
                        </div>

                        <p className="mt-3.5 text-[13.5px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                          {pkg.notes}
                        </p>

                        {/* Compact Specs, Storage & Latest Update Preview */}
                        <div className="mt-4 grid grid-cols-3 gap-3 rounded-lg border border-[#EFEAE0] bg-[#F8F5EE] dark:border-[#272B22] dark:bg-[#1D2019] p-3.5 text-[12px]">
                          <div>
                            <div className="text-[10.5px] font-medium text-[#7D8075] dark:text-[#7E8276]">
                              File Size
                            </div>
                            <div className="mt-0.5 font-mono font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
                              {pkg.size}
                            </div>
                            <div className="text-[11px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums">
                              {pkg.installedSize} space
                            </div>
                          </div>
                          <div>
                            <div className="text-[10.5px] font-medium text-[#7D8075] dark:text-[#7E8276]">
                              Requirements
                            </div>
                            <div className="mt-0.5 font-medium text-[#23281E] dark:text-[#F5F2EB] truncate">
                              {pkg.requiredSpecs[2]?.minimum.split('(')[0].trim()}
                            </div>
                            <div className="text-[11px] text-[#6E7166] dark:text-[#9A9E92] truncate">
                              {pkg.requiredSpecs[0]?.minimum.split('(')[0].trim()}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10.5px] font-medium text-[#7D8075] dark:text-[#7E8276]">
                              Latest Version
                            </div>
                            <div className="mt-0.5 font-mono font-semibold text-[#9B7849] dark:text-[#D4AE78] tabular-nums">
                              v{pkg.version}
                            </div>
                            <div className="text-[11px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums">
                              {latestRelease?.changes.length ?? 0} updates
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 rounded-lg border border-[#EFEAE0] bg-[#F8F5EE] dark:border-[#272B22] dark:bg-[#1D2019] px-3.5 py-2 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[10.5px] font-medium text-[#7D8075] dark:text-[#7E8276]">
                              File Verification Code
                            </div>
                            <div className="truncate font-mono text-[11.5px] text-[#23281E] dark:text-[#D7D4CA]">
                              {pkg.sha256}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopySha(pkg)}
                            className="shrink-0 inline-flex items-center gap-1 rounded-md border border-[#DDD6C7] bg-[#FCFBF8] px-2.5 py-1 text-[11.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#161813] dark:text-[#D7D4CA] dark:hover:bg-[#22261D] transition-colors"
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3 w-3 text-[#2E5A36] dark:text-[#7BC488]" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFEAE0] dark:border-[#272B22] pt-4">
                        <button
                          type="button"
                          onClick={() => navigateDownloadPlatform(pkg.platformId)}
                          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2C3327] hover:text-[#B89260] dark:text-[#D4AE78] dark:hover:text-[#F5F2EB] transition-colors whitespace-nowrap"
                        >
                          <span>Details &amp; What&apos;s New</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownloadPackage(pkg)}
                          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            isDone
                              ? 'bg-[#2E5A36] text-[#FCFBF8] dark:bg-[#7BC488] dark:text-[#161813]'
                              : 'bg-[#2C3327] text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78]'
                          }`}
                        >
                          {isDone ? (
                            <>
                              <Check className="h-4 w-4" />
                              <span>Downloaded</span>
                            </>
                          ) : (
                            <>
                              <Download className="h-4 w-4" />
                              <span>
                                {pkg.id === 'web-bundle' ? 'Download Starter Backup' : 'Download App'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Cross-Platform Comparison Table */}
              <ScrollReveal>
                <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] overflow-hidden">
                  <div className="border-b border-[#EFEAE0] dark:border-[#272B22] px-6 py-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                        Device Size &amp; Requirements Summary
                      </h2>
                      <p className="mt-0.5 text-[13px] text-[#6E7166] dark:text-[#9A9E92]">
                        Select any device row to view its full setup guide and requirements.
                      </p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[13.5px]">
                      <thead className="border-b border-[#EFEAE0] bg-[#F8F5EE] text-[12px] font-semibold text-[#5C6055] dark:border-[#272B22] dark:bg-[#1D2019] dark:text-[#9A9E92]">
                        <tr>
                          <th className="px-6 py-3">Platform</th>
                          <th className="px-6 py-3">Download Size</th>
                          <th className="px-6 py-3">Space Needed</th>
                          <th className="px-6 py-3">Supported System</th>
                          <th className="px-6 py-3 text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] tabular-nums">
                        {PLATFORM_PACKAGES.map((pkg) => (
                          <tr
                            key={pkg.id}
                            className="hover:bg-[#F8F5EE] dark:hover:bg-[#1D2019] transition-colors"
                          >
                            <td className="px-6 py-3.5 font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                              {pkg.platform}
                            </td>
                            <td className="px-6 py-3.5 font-mono text-[12.5px] text-[#5C6055] dark:text-[#B5BAAC]">
                              {pkg.size}
                            </td>
                            <td className="px-6 py-3.5 font-mono text-[12.5px] text-[#5C6055] dark:text-[#B5BAAC]">
                              {pkg.installedSize}
                            </td>
                            <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#B5BAAC]">
                              {pkg.requiredSpecs[0]?.minimum}
                            </td>
                            <td className="px-6 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => navigateDownloadPlatform(pkg.platformId)}
                                className="inline-flex items-center gap-1 font-medium text-[#2C3327] hover:text-[#B89260] dark:text-[#D4AE78] transition-colors whitespace-nowrap"
                              >
                                <span>Open {pkg.platform}</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </ScrollReveal>

              {/* General Device Requirements */}
              <ScrollReveal delayMs={60}>
                <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6 sm:p-7">
                  <h2 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                    General Device Requirements
                  </h2>
                  <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#2C3327] dark:text-[#F5F2EB]">
                        <Monitor className="h-4 w-4 text-[#9B7849] dark:text-[#D4AE78]" />
                        <span>Computer System</span>
                      </div>
                      <p className="text-[13px] text-[#5C6055] dark:text-[#B5BAAC]">
                        Windows 10 or newer, macOS 13 or newer, or a modern Linux desktop.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#2C3327] dark:text-[#F5F2EB]">
                        <HardDrive className="h-4 w-4 text-[#9B7849] dark:text-[#D4AE78]" />
                        <span>Memory &amp; Storage</span>
                      </div>
                      <p className="text-[13px] text-[#5C6055] dark:text-[#B5BAAC]">
                        Works comfortably on standard office laptops with 200 MB of free storage.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#2C3327] dark:text-[#F5F2EB]">
                        <Smartphone className="h-4 w-4 text-[#9B7849] dark:text-[#D4AE78]" />
                        <span>Phone &amp; Tablet</span>
                      </div>
                      <p className="text-[13px] text-[#5C6055] dark:text-[#B5BAAC]">
                        Recent iPhone, iPad, or Android browser for mobile register and dashboard access.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#2C3327] dark:text-[#F5F2EB]">
                        <Package className="h-4 w-4 text-[#9B7849] dark:text-[#D4AE78]" />
                        <span>Backup Portability</span>
                      </div>
                      <p className="text-[13px] text-[#5C6055] dark:text-[#B5BAAC]">
                        Every version uses the same backup format so moving to a new computer is effortless.
                      </p>
                    </div>
                  </div>
                </section>
              </ScrollReveal>
            </div>
          ))}

        {/* ================= 4. DOCUMENTATION PAGE ================= */}
        {section === 'docs' && (
          <div className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 sm:py-14">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
              {/* Left Sidebar TOC & Search */}
              <aside className="lg:col-span-4 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 space-y-4 lg:sticky lg:top-24">
                <div>
                  <div className="text-[12px] font-medium text-[#7D8075] dark:text-[#9A9E92]">Store Guide</div>
                  <h1 className="mt-1 font-serif text-[22px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                    Documentation
                  </h1>
                </div>

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8E9086] dark:text-[#7E8276]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    placeholder="Search guides and topics..."
                    aria-label="Search documentation"
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white pl-9 pr-3 py-2 text-[13px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
                  />
                </div>

                <nav aria-label="Documentation Sections" className="space-y-1">
                  {filteredDocs.length === 0 ? (
                    <div className="py-4 text-[13px] text-[#7D8075] dark:text-[#9A9E92]">
                      No matching guides found.
                    </div>
                  ) : (
                    filteredDocs.map((doc) => {
                      const isCurrent = doc.id === activeDoc.id;
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => setActiveDocId(doc.id)}
                          className={`w-full flex items-start gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors ${
                            isCurrent
                              ? 'bg-[#2C3327] text-[#FCFBF8] dark:bg-[#22261D] dark:text-[#F5F2EB] dark:border dark:border-[#B89260]/50'
                              : 'text-[#43473E] hover:bg-[#F5F1E8] dark:text-[#B5BAAC] dark:hover:bg-[#1D2019]'
                          }`}
                        >
                          <span
                            className={`font-mono text-[11.5px] mt-0.5 shrink-0 ${
                              isCurrent ? 'text-[#D4AE78]' : 'text-[#9B7849] dark:text-[#B89260]'
                            }`}
                          >
                            {doc.number}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[13px] font-semibold leading-snug">
                              {doc.title}
                            </div>
                            <div
                              className={`mt-0.5 text-[11px] ${
                                isCurrent ? 'text-[#C8C7BD]' : 'text-[#7D8075] dark:text-[#7E8276]'
                              }`}
                            >
                              {doc.category} · {doc.readTime}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </nav>
              </aside>

              {/* Right Article Content */}
              <article className="lg:col-span-8 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6 sm:p-10">
                <div className="border-b border-[#EFEAE0] dark:border-[#272B22] pb-6">
                  <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#7D8075] dark:text-[#9A9E92]">
                    <span>Chapter {activeDoc.number}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeDoc.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeDoc.readTime}</span>
                  </div>

                  <h2 className="mt-2 font-serif text-[28px] sm:text-[32px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] leading-tight">
                    {activeDoc.title}
                  </h2>
                  <p className="mt-3 text-[15px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                    {activeDoc.summary}
                  </p>
                </div>

                <div className="py-8 space-y-8">
                  {activeDoc.sections.map((sec) => (
                    <section key={sec.heading} className="space-y-3">
                      <h3 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                        {sec.heading}
                      </h3>
                      <p className="text-[14.5px] leading-[1.7] text-[#43473E] dark:text-[#D7D4CA]">{sec.body}</p>

                      {sec.steps && (
                        <ol className="mt-3 space-y-2.5 rounded-lg border border-[#EFEAE0] bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#1D2019] p-4 sm:p-5">
                          {sec.steps.map((step, idx) => (
                            <li
                              key={step}
                              className="flex items-start gap-3 text-[13.5px] leading-relaxed text-[#23281E] dark:text-[#F5F2EB]"
                            >
                              <span className="font-mono text-[12px] font-semibold text-[#9B7849] dark:text-[#D4AE78] mt-0.5 shrink-0">
                                {String(idx + 1).padStart(2, '0')}.
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      )}

                      {sec.snippet && (
                        <div className="mt-3 rounded-lg border border-[#2D3227] bg-[#1F221B] dark:border-[#34392E] dark:bg-[#1D2019] px-4 py-3 font-mono text-[12.5px] text-[#E6E2D8] overflow-x-auto">
                          {sec.snippet}
                        </div>
                      )}
                    </section>
                  ))}
                </div>

                {/* Prev / Next Chapter Controls */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#EFEAE0] dark:border-[#272B22] pt-6">
                  {prevDoc ? (
                    <button
                      type="button"
                      onClick={() => setActiveDocId(prevDoc.id)}
                      className="inline-flex items-center gap-2 text-[13px] font-medium text-[#2C3327] hover:text-[#B89260] dark:text-[#D4AE78] transition-colors"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>
                        {prevDoc.number}. {prevDoc.title}
                      </span>
                    </button>
                  ) : (
                    <span />
                  )}

                  {nextDoc && (
                    <button
                      type="button"
                      onClick={() => setActiveDocId(nextDoc.id)}
                      className="inline-flex items-center gap-2 text-[13px] font-medium text-[#2C3327] hover:text-[#B89260] dark:text-[#D4AE78] transition-colors ml-auto"
                    >
                      <span>
                        {nextDoc.number}. {nextDoc.title}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </article>
            </div>
          </div>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-5 py-7 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-2.5 text-[13px] text-[#5C6055] dark:text-[#9A9E92]">
            <BrandLogo size="sm" surface="sidebar" />
            <span className="font-serif font-semibold text-[#23281E] dark:text-[#F5F2EB]">{storeName}</span>
            <span aria-hidden="true">·</span>
            <span>{workspaceSubtitle}</span>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
            <button
              type="button"
              onClick={() => navigateSection('overview')}
              className="hover:text-[#23281E] dark:hover:text-[#F5F2EB] transition-colors"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => navigateSection('features')}
              className="hover:text-[#23281E] dark:hover:text-[#F5F2EB] transition-colors"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => navigateSection('subscription')}
              className="hover:text-[#23281E] dark:hover:text-[#F5F2EB] transition-colors"
            >
              Subscription
            </button>
            <button
              type="button"
              onClick={() => navigateSection('download')}
              className="hover:text-[#23281E] dark:hover:text-[#F5F2EB] transition-colors"
            >
              Download
            </button>
            <button
              type="button"
              onClick={() => navigateSection('docs')}
              className="hover:text-[#23281E] dark:hover:text-[#F5F2EB] transition-colors"
            >
              Documentation
            </button>
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="font-semibold text-[#2C3327] hover:text-[#B89260] dark:text-[#D4AE78] transition-colors"
            >
              {primaryCtaLabel}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
