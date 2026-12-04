import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Check,
  ChevronRight,
  Home,
  Landmark,
  Menu,
  Package,
  PieChart,
  Plus,
  QrCode,
  Receipt,
  Settings,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';

type MobilePreviewScreen = 'overview' | 'insights' | 'pos';

interface MobileShowcaseSectionProps {
  storeName: string;
  isAuthenticated: boolean;
  onPrimaryAction: () => void;
  onExploreDownload: () => void;
}

const PREVIEW_BARS = [
  { month: 'Jun', income: 14200, expenses: 6850, heightPct: 58 },
  { month: 'Jul', income: 15100, expenses: 7420, heightPct: 68 },
  { month: 'Aug', income: 14650, expenses: 6200, heightPct: 52 },
  { month: 'Sep', income: 16400, expenses: 8100, heightPct: 78 },
  { month: 'Oct', income: 15900, expenses: 7150, heightPct: 64 },
  { month: 'Nov', income: 17850, expenses: 8640, heightPct: 88 },
];

const PREVIEW_CATEGORIES = [
  { id: 'stock', name: 'Inventory Restock', amount: '$4,280', pct: 49, color: '#2C3327' },
  { id: 'ops', name: 'Store Utilities', amount: '$1,920', pct: 22, color: '#B89260' },
  { id: 'payroll', name: 'Shift Payroll', amount: '$1,560', pct: 18, color: '#5A7A5E' },
  { id: 'misc', name: 'Packaging & Supplies', amount: '$880', pct: 11, color: '#C6A97B' },
];

const PREVIEW_TRANSACTIONS = [
  { id: 't1', merchant: 'Pacific Beverage Co.', meta: 'Inventory · Today', amount: '-$640.00' },
  { id: 't2', merchant: 'City Power & Water', meta: 'Utilities · Nov 27', amount: '-$218.50' },
];

const PREVIEW_CART = [
  { id: 'p1', name: 'Cold Brew Bottle 330ml', qty: 2, price: '$9.00' },
  { id: 'p2', name: 'Sea Salt Crackers', qty: 3, price: '$10.50' },
  { id: 'p3', name: 'Oat Milk Carton 1L', qty: 1, price: '$4.80' },
];

export const MobileShowcaseSection: React.FC<MobileShowcaseSectionProps> = ({
  storeName,
  isAuthenticated,
  onPrimaryAction,
  onExploreDownload,
}) => {
  const [activeScreen, setActiveScreen] = useState<MobilePreviewScreen>('overview');
  const [selectedBarIdx, setSelectedBarIdx] = useState<number>(5);
  const [billPaid, setBillPaid] = useState<boolean>(false);
  const [posCheckedOut, setPosCheckedOut] = useState<boolean>(false);

  const activeBar = PREVIEW_BARS[selectedBarIdx] ?? PREVIEW_BARS[5];

  const handleCheckoutPreview = () => {
    setPosCheckedOut(true);
    window.setTimeout(() => setPosCheckedOut(false), 2200);
  };

  return (
    <section
      aria-label="Mobile workspace showcase"
      className="relative overflow-hidden rounded-2xl border border-[#2D3227] bg-[#181C15] dark:bg-[#131610] text-[#F5F2EB] px-6 py-8 sm:px-10 sm:py-12 lg:px-12 lg:py-14"
    >
      {/* Subtle architectural background tone shifts (restrained, zero neon glare) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -bottom-28 h-80 w-80 rounded-full bg-[#2C3626]/55 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#B89260]/12 blur-3xl"
      />

      {/* Inner Top Bar: Brand mark left, interactive screen tabs right */}
      <div className="relative flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div className="flex items-center gap-2.5">
          <BrandLogo size="sm" surface="dark" />
          <span className="font-serif text-[18px] font-semibold tracking-tight text-[#F6F3EC]">
            {storeName}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Mobile screen preview"
          className="inline-flex items-center rounded-xl border border-white/10 bg-white/[0.04] p-1"
        >
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'insights', label: 'Insights' },
              { id: 'pos', label: 'POS Kiosk' },
            ] as const
          ).map((tab) => {
            const isActive = activeScreen === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveScreen(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#E0B75E] text-[#161813] font-semibold'
                    : 'text-[#B5BAAC] hover:text-[#F5F2EB]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Split: Left Editorial Copy & 3 Highlights — Right Interactive Phone Bezel */}
      <div className="relative mt-8 lg:mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12 items-center">
        {/* Left Column */}
        <div className="lg:col-span-6 space-y-7">
          <div>
            <div className="text-[12px] font-semibold tracking-wide text-[#E0B75E]">
              Polished Mobile Workspace · Built for the Floor
            </div>

            <h2
              className="mt-3 font-serif font-semibold tracking-tight text-[#F6F3EC] leading-[1.08]"
              style={{
                fontSize: 'clamp(2rem, 3.6vw, 3.15rem)',
                textWrap: 'balance',
              }}
            >
              Run Your Store From{' '}
              <span className="text-[#E0B75E]">Our Mobile Workspace</span>
            </h2>

            <p className="mt-4 max-w-[520px] text-[15px] leading-[1.65] text-[#B8BDB0]">
              Every balance card, cash-flow bar chart, spending breakdown, and walk-in register
              adapts into a thumb-friendly mobile layout. Tap the phone preview to explore live
              screens as your team uses them on the floor.
            </p>
          </div>

          {/* 3 Vertical Highlight Rows (matching the clean editorial rhythm of the reference) */}
          <div className="space-y-5 pt-1">
            <button
              type="button"
              onClick={() => setActiveScreen('overview')}
              className={`group flex w-full items-start gap-4 rounded-xl p-3 -mx-3 text-left transition-colors ${
                activeScreen === 'overview' ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
              }`}
            >
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  activeScreen === 'overview'
                    ? 'border-[#E0B75E]/40 bg-[#E0B75E]/15 text-[#E0B75E]'
                    : 'border-white/10 bg-white/[0.04] text-[#C8C7BD] group-hover:text-[#E0B75E]'
                }`}
              >
                <Wallet className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-semibold text-[#F6F3EC]">
                  Safe-to-Spend at a glance
                </div>
                <p className="mt-0.5 text-[13.5px] leading-relaxed text-[#A4A99C]">
                  Inspect total liquidity, interactive 6-month spending bars, and toggle upcoming
                  bills right from the home balance card.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveScreen('insights')}
              className={`group flex w-full items-start gap-4 rounded-xl p-3 -mx-3 text-left transition-colors ${
                activeScreen === 'insights' ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
              }`}
            >
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  activeScreen === 'insights'
                    ? 'border-[#E0B75E]/40 bg-[#E0B75E]/15 text-[#E0B75E]'
                    : 'border-white/10 bg-white/[0.04] text-[#C8C7BD] group-hover:text-[#E0B75E]'
                }`}
              >
                <PieChart className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-semibold text-[#F6F3EC]">
                  Instant category insights
                </div>
                <p className="mt-0.5 text-[13.5px] leading-relaxed text-[#A4A99C]">
                  Switch between Overview and Insights to review budget allocation rings, smart
                  summaries, and category percentages.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveScreen('pos')}
              className={`group flex w-full items-start gap-4 rounded-xl p-3 -mx-3 text-left transition-colors ${
                activeScreen === 'pos' ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
              }`}
            >
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  activeScreen === 'pos'
                    ? 'border-[#E0B75E]/40 bg-[#E0B75E]/15 text-[#E0B75E]'
                    : 'border-white/10 bg-white/[0.04] text-[#C8C7BD] group-hover:text-[#E0B75E]'
                }`}
              >
                <QrCode className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-semibold text-[#F6F3EC]">
                  Thumb-first POS &amp; QR sync
                </div>
                <p className="mt-0.5 text-[13.5px] leading-relaxed text-[#A4A99C]">
                  Ring up walk-in orders in the dedicated mobile kiosk or scan notebook archive QR
                  labels without touching a desktop.
                </p>
              </div>
            </button>
          </div>

          {/* Primary Action & Secondary Link */}
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={onPrimaryAction}
              className="inline-flex items-center gap-2 rounded-lg bg-[#E0B75E] px-5 py-2.5 text-[13.5px] font-semibold text-[#161813] hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0"
            >
              <span>{isAuthenticated ? 'Open Live Workspace' : 'Try Mobile Workspace'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onExploreDownload}
              className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#D7D4CA] hover:text-[#E0B75E] transition-colors whitespace-nowrap shrink-0"
            >
              <Smartphone className="h-4 w-4" />
              <span>Install Mobile &amp; Desktop App</span>
            </button>
          </div>
        </div>

        {/* Right Column: High-Fidelity Interactive Smartphone Mockup */}
        <div className="lg:col-span-6 flex justify-center lg:justify-end">
          <div className="relative w-full max-w-[344px]">
            {/* Phone Hardware Chassis */}
            <div className="rounded-[44px] border-[3px] border-[#383F33] bg-[#0F120D] p-[10px] shadow-[0_28px_64px_rgba(0,0,0,0.55)]">
              {/* Inner Screen Viewport */}
              <div className="relative flex flex-col overflow-hidden rounded-[34px] bg-[#F5F1E8] text-[#23281E]">
                {/* iOS Status Bar + Dynamic Island */}
                <div className="flex items-center justify-between bg-[#F5F1E8] px-6 pt-3 pb-2 text-[11px] font-semibold text-[#23281E]">
                  <span className="tabular-nums">9:41</span>
                  <div
                    aria-hidden="true"
                    className="h-[20px] w-[76px] rounded-full bg-[#121510]"
                  />
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <div className="flex items-end gap-[1.5px] h-2.5">
                      <span className="w-[2px] h-1 rounded-xs bg-[#23281E]" />
                      <span className="w-[2px] h-1.5 rounded-xs bg-[#23281E]" />
                      <span className="w-[2px] h-2 rounded-xs bg-[#23281E]" />
                      <span className="w-[2px] h-2.5 rounded-xs bg-[#23281E]" />
                    </div>
                    <div className="flex items-center">
                      <div className="h-[9px] w-[16px] rounded-[2.5px] border border-[#23281E] p-[1px]">
                        <div className="h-full w-[78%] rounded-[1px] bg-[#23281E]" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Authentic MobileHeader */}
                <div className="flex items-center justify-between border-b border-[#E6E0D3]/80 bg-[#F5F1E8] px-4 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2C3327] font-serif text-[11px] font-semibold text-[#F5F2EB] ring-2 ring-[#E6E0D3]">
                      AB
                    </div>
                    <div className="min-w-0">
                      <div className="text-[8.5px] font-semibold tracking-[0.12em] uppercase text-[#7D8075]">
                        Welcome back
                      </div>
                      <div className="truncate text-[12.5px] font-semibold text-[#23281E] leading-tight">
                        Alex Bariua
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveScreen((prev) =>
                        prev === 'overview' ? 'insights' : prev === 'insights' ? 'pos' : 'overview'
                      )
                    }
                    aria-label="Cycle mobile preview screen"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E6E0D3] bg-[#FCFBF8] text-[#2C3327] hover:bg-[#EFE9DC] transition-colors"
                  >
                    <Menu className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Phone Screen Body (fixed comfortable height so switching views never jumps layout) */}
                <div className="h-[468px] overflow-y-auto px-3.5 py-3 space-y-3">
                  {/* Hero Forest Balance Card (shown on Overview & Insights just like MobileDashboardView) */}
                  {activeScreen !== 'pos' && (
                    <>
                      <div className="rounded-[18px] bg-gradient-to-br from-[#2C3327] via-[#212A1E] to-[#172116] p-3.5 text-[#F5F2EB] shadow-[0_10px_22px_rgba(27,34,23,0.18)]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[9px] font-semibold tracking-[0.12em] uppercase text-[#B5BAAC]">
                            Total Balance
                          </span>
                          <span className="text-[10px] font-semibold text-[#E0B75E]">
                            This Month
                          </span>
                        </div>

                        <div className="mt-1 text-[24px] font-semibold tracking-tight text-white tabular-nums leading-tight">
                          $48,920.00
                        </div>

                        <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#C2C7B9] tabular-nums">
                          <span>•••• 4821 · Safe $12,450</span>
                          <span className="font-mono text-[9.5px] text-[#E6E2D8]">USD</span>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setBillPaid((p) => !p)}
                            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#E0B75E] py-1.5 px-2 text-[10.5px] font-semibold text-[#1F221B] hover:bg-[#D5AA4E] transition-colors"
                          >
                            <Plus className="h-3 w-3" />
                            <span>Add Bill</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveScreen('insights')}
                            className="inline-flex items-center justify-center gap-1 rounded-lg bg-white/12 py-1.5 px-2 text-[10.5px] font-medium text-[#F5F2EB] hover:bg-white/18 transition-colors"
                          >
                            <ArrowUpRight className="h-3 w-3" />
                            <span>Sinking Funds</span>
                          </button>
                        </div>
                      </div>

                      {/* 4-Column Quick Actions (matching MobileDashboardView.tsx) */}
                      <div className="grid grid-cols-4 gap-2 text-center">
                        <button
                          type="button"
                          onClick={() => setActiveScreen('overview')}
                          className="flex flex-col items-center gap-1"
                        >
                          <div
                            className={`flex h-10 w-full items-center justify-center rounded-xl border transition-colors ${
                              activeScreen === 'overview'
                                ? 'border-[#2C3327] bg-[#2C3327] text-[#F5F2EB]'
                                : 'border-[#E6E0D3] bg-[#FCFBF8] text-[#2C3327]'
                            }`}
                          >
                            <Wallet className="h-4 w-4" />
                          </div>
                          <span className="text-[9.5px] font-medium text-[#4B4E44]">Overview</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveScreen('insights')}
                          className="flex flex-col items-center gap-1"
                        >
                          <div
                            className={`flex h-10 w-full items-center justify-center rounded-xl border transition-colors ${
                              activeScreen === 'insights'
                                ? 'border-[#2C3327] bg-[#2C3327] text-[#F5F2EB]'
                                : 'border-[#E6E0D3] bg-[#FCFBF8] text-[#2C3327]'
                            }`}
                          >
                            <PieChart className="h-4 w-4" />
                          </div>
                          <span className="text-[9.5px] font-medium text-[#4B4E44]">Insights</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveScreen('insights')}
                          className="flex flex-col items-center gap-1"
                        >
                          <div className="flex h-10 w-full items-center justify-center rounded-xl bg-[#E0B75E] text-[#1F221B]">
                            <Target className="h-4 w-4" />
                          </div>
                          <span className="text-[9.5px] font-medium text-[#4B4E44]">Goals</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveScreen('pos')}
                          className="flex flex-col items-center gap-1"
                        >
                          <div className="flex h-10 w-full items-center justify-center rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] text-[#2C3327]">
                            <ShoppingBag className="h-4 w-4" />
                          </div>
                          <span className="text-[9.5px] font-medium text-[#4B4E44]">POS</span>
                        </button>
                      </div>
                    </>
                  )}

                  {/* SCREEN 1: MOBILE OVERVIEW */}
                  {activeScreen === 'overview' && (
                    <>
                      {/* Monthly Spending & Interactive Rounded Bar Card */}
                      <div className="rounded-[16px] border border-[#E6E0D3] bg-[#FCFBF8] p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[9px] font-semibold tracking-[0.1em] uppercase text-[#7D8075]">
                              Nov 2026 · Spending
                            </div>
                            <div className="mt-0.5 text-[18px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
                              $8,640.00
                            </div>
                          </div>
                          <span className="text-[9.5px] font-semibold text-[#2E5A36] tabular-nums">
                            $415/day safe
                          </span>
                        </div>

                        <div className="mt-3.5 grid grid-cols-6 items-end gap-2 h-[74px]">
                          {PREVIEW_BARS.map((entry, idx) => {
                            const isSelected = idx === selectedBarIdx;
                            return (
                              <button
                                key={entry.month}
                                type="button"
                                onClick={() => setSelectedBarIdx(idx)}
                                className="flex h-full flex-col items-center justify-end gap-1 focus:outline-none"
                              >
                                <div className="flex w-full flex-1 items-end justify-center">
                                  <div
                                    className={`w-full max-w-[20px] rounded-t-md rounded-b-xs transition-all duration-200 ${
                                      isSelected ? 'bg-[#D8A84E]' : 'bg-[#BDD0BD]'
                                    }`}
                                    style={{ height: `${entry.heightPct}%` }}
                                  />
                                </div>
                                <span
                                  className={`text-[8.5px] font-semibold ${
                                    isSelected ? 'text-[#23281E]' : 'text-[#8E9086]'
                                  }`}
                                >
                                  {entry.month}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="mt-2.5 flex items-center gap-1.5 border-t border-[#EFEAE0] pt-2 text-[10px] text-[#6E7166] tabular-nums">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-xs bg-[#D8A84E]" />
                          <span>
                            {activeBar.month}:{' '}
                            <strong className="font-semibold text-[#23281E]">
                              ${activeBar.income.toLocaleString()}
                            </strong>{' '}
                            in ·{' '}
                            <strong className="font-semibold text-[#23281E]">
                              ${activeBar.expenses.toLocaleString()}
                            </strong>{' '}
                            out
                          </span>
                        </div>
                      </div>

                      {/* Recent Activity & Toggleable Bill */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between px-0.5">
                          <span className="font-serif text-[13.5px] font-semibold text-[#23281E]">
                            Recent activity
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#2E5A36]">
                            See all
                            <ChevronRight className="h-3 w-3" />
                          </span>
                        </div>

                        {PREVIEW_TRANSACTIONS.map((tx) => (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] px-2.5 py-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFEAE0] text-[#2C3327]">
                                <Receipt className="h-3.5 w-3.5" />
                              </div>
                              <div className="min-w-0">
                                <div className="truncate text-[11px] font-semibold text-[#23281E]">
                                  {tx.merchant}
                                </div>
                                <div className="truncate text-[9.5px] text-[#7D8075]">
                                  {tx.meta}
                                </div>
                              </div>
                            </div>
                            <span className="shrink-0 text-[11px] font-semibold text-[#23281E] tabular-nums">
                              {tx.amount}
                            </span>
                          </div>
                        ))}

                        <button
                          type="button"
                          onClick={() => setBillPaid((prev) => !prev)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] px-2.5 py-2 text-left transition-colors hover:bg-[#F7F3EA]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                                billPaid
                                  ? 'bg-[#E8F0E7] text-[#2E5A36]'
                                  : 'bg-[#F5EBD6] text-[#8C6D43]'
                              }`}
                            >
                              <Calendar className="h-3.5 w-3.5" />
                            </div>
                            <div className="min-w-0">
                              <div
                                className={`truncate text-[11px] font-semibold ${
                                  billPaid ? 'line-through text-[#8E9086]' : 'text-[#23281E]'
                                }`}
                              >
                                Storefront Lease
                              </div>
                              <div className="truncate text-[9.5px] text-[#7D8075]">
                                {billPaid ? 'Paid' : 'Due Dec 1'} · Tap to toggle
                              </div>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 text-[11px] font-semibold tabular-nums ${
                              billPaid ? 'text-[#8E9086]' : 'text-[#23281E]'
                            }`}
                          >
                            $1,450.00
                          </span>
                        </button>
                      </div>
                    </>
                  )}

                  {/* SCREEN 2: MOBILE INSIGHTS & BUDGET */}
                  {activeScreen === 'insights' && (
                    <>
                      <div className="rounded-[16px] border border-[#E6E0D3] bg-[#FCFBF8] p-3">
                        <div className="flex items-center gap-3">
                          <div className="relative h-[78px] w-[78px] shrink-0">
                            <svg viewBox="0 0 108 108" className="h-full w-full -rotate-90">
                              <circle
                                cx="54"
                                cy="54"
                                r="40"
                                fill="none"
                                stroke="#EFEAE0"
                                strokeWidth="16"
                              />
                              {(() => {
                                const c = 2 * Math.PI * 40;
                                let offsetPct = 0;
                                return PREVIEW_CATEGORIES.map((cat) => {
                                  const dashLen = (cat.pct / 100) * c;
                                  const dashOffset = -((offsetPct / 100) * c);
                                  offsetPct += cat.pct;
                                  return (
                                    <circle
                                      key={cat.id}
                                      cx="54"
                                      cy="54"
                                      r="40"
                                      fill="none"
                                      stroke={cat.color}
                                      strokeWidth="16"
                                      strokeDasharray={`${dashLen} ${c}`}
                                      strokeDashoffset={dashOffset}
                                    />
                                  );
                                });
                              })()}
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                              <span className="text-[11px] font-semibold text-[#23281E] tabular-nums">
                                $8,640
                              </span>
                              <span className="text-[8px] text-[#7D8075]">spent</span>
                            </div>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="text-[8.5px] font-semibold tracking-[0.1em] uppercase text-[#7D8075]">
                              Total Spent · Nov
                            </div>
                            <div className="mt-0.5 text-[18px] font-semibold tracking-tight text-[#23281E] tabular-nums">
                              $8,640.00
                            </div>
                            <div className="mt-0.5 text-[10px] font-semibold text-[#2E5A36] tabular-nums">
                              $12,450 safe to spend
                            </div>
                            <div className="mt-0.5 text-[9.5px] text-[#7D8075] tabular-nums">
                              78% assigned · $2,360 left
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-[16px] bg-gradient-to-br from-[#2C3327] to-[#1D2419] p-3 text-[#F5F2EB]">
                        <div className="inline-flex items-center gap-1 text-[8.5px] font-semibold tracking-[0.12em] uppercase text-[#E0B75E]">
                          <Sparkles className="h-2.5 w-2.5" />
                          <span>Smart Summary</span>
                        </div>
                        <p className="mt-1.5 font-serif text-[12px] italic leading-relaxed text-[#F5F2EB]">
                          You have $12,450 available ($415/day) with $2,360 remaining across your
                          planned monthly budget.
                        </p>
                      </div>

                      <div className="rounded-[16px] border border-[#E6E0D3] bg-[#FCFBF8] p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11.5px] font-semibold text-[#23281E]">
                            By category
                          </span>
                          <span className="text-[9.5px] text-[#7D8075]">4 categories</span>
                        </div>
                        <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#EFEAE0] gap-0.5">
                          {PREVIEW_CATEGORIES.map((cat) => (
                            <div
                              key={cat.id}
                              style={{ width: `${cat.pct}%`, backgroundColor: cat.color }}
                              className="h-full first:rounded-l-full last:rounded-r-full"
                            />
                          ))}
                        </div>
                        <div className="divide-y divide-[#EFEAE0]">
                          {PREVIEW_CATEGORIES.slice(0, 3).map((cat) => (
                            <div
                              key={cat.id}
                              className="flex items-center justify-between py-1.5 text-[10.5px]"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="h-2 w-2 rounded-full shrink-0"
                                  style={{ backgroundColor: cat.color }}
                                />
                                <span className="truncate font-medium text-[#23281E]">
                                  {cat.name}
                                </span>
                              </div>
                              <div className="shrink-0 tabular-nums">
                                <span className="font-semibold text-[#23281E]">{cat.amount}</span>
                                <span className="ml-1.5 text-[9.5px] text-[#7D8075]">
                                  {cat.pct}%
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {/* SCREEN 3: MOBILE POS KIOSK */}
                  {activeScreen === 'pos' && (
                    <>
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[9px] font-semibold tracking-[0.12em] uppercase text-[#7D8075]">
                            Walk-In Register
                          </div>
                          <div className="font-serif text-[16px] font-semibold text-[#23281E]">
                            Customer Order Kiosk
                          </div>
                        </div>
                        <span className="font-mono text-[10px] font-semibold text-[#9B7849] tabular-nums">
                          #POS-1042
                        </span>
                      </div>

                      <div className="rounded-[16px] border border-[#E6E0D3] bg-[#FCFBF8] p-3 space-y-2.5">
                        <div className="flex items-center justify-between text-[10px] text-[#7D8075]">
                          <span>Active Cart · 6 units</span>
                          <span className="font-medium text-[#2E5A36]">Live Stock Sync</span>
                        </div>
                        <div className="divide-y divide-[#EFEAE0]">
                          {PREVIEW_CART.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between py-2 text-[11px]"
                            >
                              <div className="min-w-0 pr-2">
                                <div className="truncate font-semibold text-[#23281E]">
                                  {item.name}
                                </div>
                                <div className="text-[9.5px] text-[#7D8075] tabular-nums">
                                  Qty {item.qty}
                                </div>
                              </div>
                              <span className="shrink-0 font-semibold text-[#23281E] tabular-nums">
                                {item.price}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-[16px] border border-[#E6E0D3] bg-[#FCFBF8] p-3 space-y-1.5 text-[11px] tabular-nums">
                        <div className="flex justify-between text-[#6E7166]">
                          <span>Subtotal</span>
                          <span>$24.30</span>
                        </div>
                        <div className="flex justify-between text-[#6E7166]">
                          <span>Tax (8%)</span>
                          <span>$1.94</span>
                        </div>
                        <div className="flex justify-between border-t border-[#EFEAE0] pt-2 text-[13.5px] font-semibold text-[#23281E]">
                          <span>Total Due</span>
                          <span>$26.24</span>
                        </div>
                      </div>

                      <div className="rounded-[16px] bg-[#2C3327] p-3 text-[#F5F2EB] space-y-2.5">
                        <div className="flex items-center justify-between text-[10px] text-[#C2C7B9]">
                          <span>Payment Method</span>
                          <span className="font-semibold text-[#E0B75E]">Cash · Exact</span>
                        </div>
                        <button
                          type="button"
                          onClick={handleCheckoutPreview}
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#E0B75E] py-2.5 text-[11.5px] font-semibold text-[#161813] hover:bg-[#D5AA4E] transition-colors"
                        >
                          {posCheckedOut ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>Receipt #POS-1042 Posted</span>
                            </>
                          ) : (
                            <span>Complete Sale · $26.24</span>
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveScreen('overview')}
                        className="w-full text-center text-[10.5px] font-medium text-[#6E7166] hover:text-[#23281E] py-1"
                      >
                        ← Back to Mobile Dashboard
                      </button>
                    </>
                  )}
                </div>

                {/* Authentic MobileBottomNav inside the Phone Bezel */}
                <div className="border-t border-[#E6E0D3] bg-[#FCFBF8] px-2 pt-1.5 pb-2">
                  <div className="grid grid-cols-5 items-end text-center">
                    <button
                      type="button"
                      onClick={() => setActiveScreen('overview')}
                      className={`flex flex-col items-center gap-0.5 py-0.5 text-[9px] font-medium ${
                        activeScreen === 'overview' ? 'text-[#23281E]' : 'text-[#85877C]'
                      }`}
                    >
                      <Home
                        className={`h-4 w-4 ${
                          activeScreen === 'overview' ? 'text-[#2C3327]' : 'text-[#85877C]'
                        }`}
                      />
                      <span>Home</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveScreen('pos')}
                      className={`flex flex-col items-center gap-0.5 py-0.5 text-[9px] font-medium ${
                        activeScreen === 'pos' ? 'text-[#23281E]' : 'text-[#85877C]'
                      }`}
                    >
                      <Package
                        className={`h-4 w-4 ${
                          activeScreen === 'pos' ? 'text-[#2C3327]' : 'text-[#85877C]'
                        }`}
                      />
                      <span>POS</span>
                    </button>

                    <div className="flex flex-col items-center">
                      <button
                        type="button"
                        onClick={() => setActiveScreen('insights')}
                        aria-label="Mobile insights preview"
                        className={`flex h-9 w-9 -mt-3 items-center justify-center rounded-xl shadow-[0_5px_12px_rgba(184,146,96,0.35)] transition-colors ${
                          activeScreen === 'insights'
                            ? 'bg-[#2C3327] text-[#E0B75E] ring-2 ring-[#E0B75E]'
                            : 'bg-[#E0B75E] text-[#1F221B]'
                        }`}
                      >
                        <BarChart3 className="h-4 w-4" />
                      </button>
                      <span
                        className={`mt-0.5 text-[9px] font-medium ${
                          activeScreen === 'insights' ? 'text-[#23281E]' : 'text-[#85877C]'
                        }`}
                      >
                        Insights
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveScreen('overview')}
                      className="flex flex-col items-center gap-0.5 py-0.5 text-[9px] font-medium text-[#85877C]"
                    >
                      <Landmark className="h-4 w-4 text-[#85877C]" />
                      <span>Accounts</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveScreen('overview')}
                      className="flex flex-col items-center gap-0.5 py-0.5 text-[9px] font-medium text-[#85877C]"
                    >
                      <Settings className="h-4 w-4 text-[#85877C]" />
                      <span>Settings</span>
                    </button>
                  </div>

                  {/* iOS Home Indicator */}
                  <div className="mt-2 flex justify-center" aria-hidden="true">
                    <div className="h-[4px] w-[104px] rounded-full bg-[#23281E]/20" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
