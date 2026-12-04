import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  Home,
  Moon,
  Package,
  Receipt,
  Sun,
} from 'lucide-react';
import {
  CurrencyCode,
  PageRoute,
  ThemeMode,
  TimeframeKey,
  UserAccount,
  WorkspaceSettings,
} from '../types';
import { CURRENCY_OPTIONS, formatCurrency, getCurrencySymbol } from '../utils/format';
import { BrandLogo } from './BrandLogo';

interface OnboardingWizardProps {
  currentUser: UserAccount;
  settings: WorkspaceSettings;
  theme: ThemeMode;
  primaryAccountBalance: number;
  onChangeTheme: (next: ThemeMode) => void;
  onComplete: (payload: {
    settings: WorkspaceSettings;
    openingBalance?: number;
    startRoute: PageRoute;
  }) => void;
  onSkip: () => void;
}

type OnboardingStep = 1 | 2 | 3;

const STEP_META: { step: OnboardingStep; title: string }[] = [
  { step: 1, title: 'Store & Currency' },
  { step: 2, title: 'Ledger Defaults' },
  { step: 3, title: 'Launch View' },
];

const START_DESTINATIONS: {
  route: PageRoute;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    route: 'dashboard',
    label: 'Financial Dashboard',
    description: 'Cash flow overview, upcoming bills, and savings goals.',
    icon: Home,
  },
  {
    route: 'sales',
    label: 'Sales & POS Register',
    description: 'View completed receipts and open the point-of-sale counter.',
    icon: Receipt,
  },
  {
    route: 'inventory',
    label: 'Inventory Ledger',
    description: 'Organize products, low-stock alerts, and stock counts.',
    icon: Package,
  },
  {
    route: 'reports',
    label: 'Reports & Statements',
    description: 'Inspect profit margins, cash flow tables, and spreadsheet exports.',
    icon: BarChart3,
  },
];

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  currentUser,
  settings,
  theme,
  primaryAccountBalance,
  onChangeTheme,
  onComplete,
  onSkip,
}) => {
  const [step, setStep] = useState<OnboardingStep>(1);
  const [draft, setDraft] = useState<WorkspaceSettings>(settings);
  const [openingBalanceInput, setOpeningBalanceInput] = useState<string>(
    primaryAccountBalance.toFixed(2)
  );
  const [startRoute, setStartRoute] = useState<PageRoute>(
    currentUser.role === 'Staff' ? 'sales' : 'dashboard'
  );

  const parsedBalance = parseFloat(openingBalanceInput);
  const validOpeningBalance = Number.isNaN(parsedBalance)
    ? primaryAccountBalance
    : Math.max(0, parsedBalance);

  const handleFinish = () => {
    onComplete({
      settings: {
        ...draft,
        storeName: draft.storeName.trim() || 'HearthLedger',
        workspaceSubtitle: draft.workspaceSubtitle.trim() || 'Financial Command Center',
        ownerEmail: currentUser.email,
        defaultReorderPoint: Math.max(0, Number(draft.defaultReorderPoint) || 0),
      },
      openingBalance: validOpeningBalance,
      startRoute,
    });
  };

  const currencySymbol = getCurrencySymbol(draft.currency);

  return (
    <div className="min-h-screen bg-[#1F221B] text-[#F5F2EB] flex flex-col justify-between selection:bg-[#B89260]/30 selection:text-[#F5F2EB]">
      {/* Top Minimal Header */}
      <header className="flex items-center justify-between px-6 py-5 sm:px-10 sm:py-6">
        <div className="flex items-center gap-2.5 text-[#A5A89C]">
          <BrandLogo size="sm" surface="dark" />
          <span className="font-serif text-[16px] font-medium tracking-tight text-[#D7D4CA]">
            {draft.storeName.trim() || 'HearthLedger'}
          </span>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="text-[11.5px] font-medium text-[#9A9E92] hover:text-[#F5F2EB] transition-colors whitespace-nowrap shrink-0"
        >
          Skip Setup →
        </button>
      </header>

      {/* Main Centered Setup Card */}
      <main className="flex flex-1 items-center justify-center px-4 py-6 sm:px-8">
        <div className="w-full max-w-[780px] border border-[#2D3227] bg-[#161813] px-6 py-8 sm:px-12 sm:py-11 shadow-[0_28px_72px_rgba(0,0,0,0.45)] animate-page-enter">
          {/* Header & Stepper */}
          <div className="border-b border-[#272B22] pb-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11.5px] text-[#9A9E92]">
                  Workspace Onboarding · {currentUser.name} ({currentUser.role})
                </div>
                <h1 className="mt-1 font-serif text-[26px] sm:text-[30px] font-semibold tracking-tight text-[#F5F2EB] leading-tight">
                  Configure your workspace
                </h1>
              </div>

              <span className="font-mono text-[12px] text-[#B89260] tabular-nums">
                Step 0{step} / 03
              </span>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-2">
              {STEP_META.map((item) => {
                const isActive = step === item.step;
                const isDone = step > item.step;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setStep(item.step)}
                    className={`group text-left border-t-2 pt-2.5 transition-colors ${
                      isActive
                        ? 'border-[#B89260] text-[#F5F2EB]'
                        : isDone
                          ? 'border-[#7BC488]/65 text-[#D7D4CA]'
                          : 'border-[#2D3227] text-[#7E8276] hover:text-[#B5BAAC]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-medium tabular-nums">
                      <span>0{item.step}</span>
                      {isDone && <Check className="h-3 w-3 text-[#7BC488]" />}
                    </div>
                    <div className="mt-0.5 text-[12.5px] font-medium truncate">
                      {item.title}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 1: Store Identity, Currency & Appearance */}
          {step === 1 && (
            <div className="mt-7 space-y-6 animate-section-enter">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="onboard-store-name"
                    className="mb-1.5 block text-[12px] font-medium text-[#B5BAAC]"
                  >
                    Store or Business Name
                  </label>
                  <input
                    id="onboard-store-name"
                    type="text"
                    value={draft.storeName}
                    onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
                    placeholder="HearthLedger"
                    className="w-full rounded-lg border border-[#34392E] bg-[#1D2019] px-3.5 py-2.5 text-[13.5px] text-[#F5F2EB] placeholder-[#6B7064] focus:border-[#B89260] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="onboard-subtitle"
                    className="mb-1.5 block text-[12px] font-medium text-[#B5BAAC]"
                  >
                    Workspace Subtitle
                  </label>
                  <input
                    id="onboard-subtitle"
                    type="text"
                    value={draft.workspaceSubtitle}
                    onChange={(e) =>
                      setDraft({ ...draft, workspaceSubtitle: e.target.value })
                    }
                    placeholder="Financial Command Center"
                    className="w-full rounded-lg border border-[#34392E] bg-[#1D2019] px-3.5 py-2.5 text-[13.5px] text-[#F5F2EB] placeholder-[#6B7064] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="onboard-currency"
                  className="mb-1.5 block text-[12px] font-medium text-[#B5BAAC]"
                >
                  Display Currency
                </label>
                <select
                  id="onboard-currency"
                  value={draft.currency}
                  onChange={(e) =>
                    setDraft({ ...draft, currency: e.target.value as CurrencyCode })
                  }
                  className="w-full rounded-lg border border-[#34392E] bg-[#1D2019] px-3.5 py-2.5 text-[13.5px] text-[#F5F2EB] focus:border-[#B89260] focus:outline-none"
                >
                  {CURRENCY_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.code} — {opt.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11.5px] text-[#7E8276]">
                  All dashboard totals, inventory costs, and POS receipts will format using{' '}
                  <span className="text-[#D7D4CA] font-medium">
                    {formatCurrency(1250, { currency: draft.currency })}
                  </span>
                  .
                </p>
              </div>

              <div>
                <div className="mb-2 block text-[12px] font-medium text-[#B5BAAC]">
                  Preferred Workspace Theme
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => onChangeTheme('light')}
                    className={`flex items-center justify-between gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                      theme === 'light'
                        ? 'border-[#B89260] bg-[#B89260]/12'
                        : 'border-[#2D3227] bg-[#1D2019] hover:border-[#495040]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#E6E0D3] bg-[#F5F1E8] text-[#2C3327]">
                        <Sun className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#F5F2EB]">
                          Parchment Light
                        </div>
                        <div className="text-[11.5px] text-[#8E9285]">
                          Warm paper surfaces & olive ink
                        </div>
                      </div>
                    </div>
                    {theme === 'light' && (
                      <Check className="h-4 w-4 shrink-0 text-[#B89260]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onChangeTheme('dark')}
                    className={`flex items-center justify-between gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                      theme === 'dark'
                        ? 'border-[#B89260] bg-[#B89260]/12'
                        : 'border-[#2D3227] bg-[#1D2019] hover:border-[#495040]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#34392E] bg-[#1F221B] text-[#D4AE78]">
                        <Moon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#F5F2EB]">
                          Olive Charcoal Dark
                        </div>
                        <div className="text-[11.5px] text-[#8E9285]">
                          Deep espresso surfaces & brass
                        </div>
                      </div>
                    </div>
                    {theme === 'dark' && (
                      <Check className="h-4 w-4 shrink-0 text-[#B89260]" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Ledger, Inventory & Opening Balance Defaults */}
          {step === 2 && (
            <div className="mt-7 space-y-5 animate-section-enter">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="onboard-timeframe"
                    className="mb-1.5 block text-[12px] font-medium text-[#B5BAAC]"
                  >
                    Default Reporting Window
                  </label>
                  <select
                    id="onboard-timeframe"
                    value={draft.defaultTimeframe}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        defaultTimeframe: e.target.value as TimeframeKey,
                      })
                    }
                    className="w-full rounded-lg border border-[#34392E] bg-[#1D2019] px-3.5 py-2.5 text-[13.5px] text-[#F5F2EB] focus:border-[#B89260] focus:outline-none"
                  >
                    <option value="this_month">This Month</option>
                    <option value="last_month">Last Month</option>
                    <option value="quarter">This Quarter</option>
                    <option value="ytd">Year to Date</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="onboard-cycle"
                    className="mb-1.5 block text-[12px] font-medium text-[#B5BAAC]"
                  >
                    Budget Cycle Start
                  </label>
                  <select
                    id="onboard-cycle"
                    value={draft.budgetCycleDay}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        budgetCycleDay: e.target.value as WorkspaceSettings['budgetCycleDay'],
                      })
                    }
                    className="w-full rounded-lg border border-[#34392E] bg-[#1D2019] px-3.5 py-2.5 text-[13.5px] text-[#F5F2EB] focus:border-[#B89260] focus:outline-none"
                  >
                    <option value="1">1st of Month</option>
                    <option value="15">15th of Month</option>
                    <option value="last">Last Day of Month</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="onboard-reorder"
                    className="mb-1.5 block text-[12px] font-medium text-[#B5BAAC]"
                  >
                    Default Low-Stock Threshold (Units)
                  </label>
                  <input
                    id="onboard-reorder"
                    type="number"
                    min="0"
                    value={draft.defaultReorderPoint}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        defaultReorderPoint: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-lg border border-[#34392E] bg-[#1D2019] px-3.5 py-2.5 text-[13.5px] text-[#F5F2EB] tabular-nums focus:border-[#B89260] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="onboard-opening-balance"
                    className="mb-1.5 block text-[12px] font-medium text-[#B5BAAC]"
                  >
                    Primary Checking Balance ({currencySymbol})
                  </label>
                  <input
                    id="onboard-opening-balance"
                    type="number"
                    min="0"
                    step="0.01"
                    value={openingBalanceInput}
                    onChange={(e) => setOpeningBalanceInput(e.target.value)}
                    className="w-full rounded-lg border border-[#34392E] bg-[#1D2019] px-3.5 py-2.5 text-[13.5px] text-[#F5F2EB] tabular-nums focus:border-[#B89260] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-3 border-t border-[#272B22] pt-4">
                <label className="flex items-start justify-between gap-4 rounded-lg border border-[#2D3227] bg-[#1D2019] p-3.5 cursor-pointer">
                  <div>
                    <div className="text-[13px] font-medium text-[#F5F2EB]">
                      Low-stock inventory alerts
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-[#8E9285]">
                      Highlight items on Inventory and POS when quantities drop to threshold.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.lowStockAlerts}
                    onChange={(e) =>
                      setDraft({ ...draft, lowStockAlerts: e.target.checked })
                    }
                    className="mt-1 h-4 w-4 accent-[#B89260] cursor-pointer shrink-0"
                  />
                </label>

                <label className="flex items-start justify-between gap-4 rounded-lg border border-[#2D3227] bg-[#1D2019] p-3.5 cursor-pointer">
                  <div>
                    <div className="text-[13px] font-medium text-[#F5F2EB]">
                      Reserve upcoming bills in Safe-to-Spend
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-[#8E9285]">
                      Automatically subtract unpaid scheduled bills from available cash flow.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.includeBillsInSafeToSpend}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        includeBillsInSafeToSpend: e.target.checked,
                      })
                    }
                    className="mt-1 h-4 w-4 accent-[#B89260] cursor-pointer shrink-0"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Step 3: Summary & Starting Destination */}
          {step === 3 && (
            <div className="mt-7 space-y-6 animate-section-enter">
              <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-b border-[#272B22] pb-5 text-[12.5px] sm:grid-cols-3">
                <div>
                  <div className="text-[#7E8276]">Account Owner</div>
                  <div className="mt-0.5 font-medium text-[#F5F2EB] truncate">
                    {currentUser.name}
                  </div>
                </div>
                <div>
                  <div className="text-[#7E8276]">Access Role</div>
                  <div className="mt-0.5 font-medium text-[#D4AE78]">
                    {currentUser.role} · {currentUser.department}
                  </div>
                </div>
                <div>
                  <div className="text-[#7E8276]">Store & Currency</div>
                  <div className="mt-0.5 font-medium text-[#F5F2EB] truncate">
                    {draft.storeName || 'HearthLedger'} ({draft.currency})
                  </div>
                </div>
                <div>
                  <div className="text-[#7E8276]">Interface Theme</div>
                  <div className="mt-0.5 font-medium text-[#F5F2EB]">
                    {theme === 'dark' ? 'Olive Charcoal Dark' : 'Parchment Light'}
                  </div>
                </div>
                <div>
                  <div className="text-[#7E8276]">Reorder Threshold</div>
                  <div className="mt-0.5 font-medium text-[#F5F2EB] tabular-nums">
                    {draft.defaultReorderPoint} units
                  </div>
                </div>
                <div>
                  <div className="text-[#7E8276]">Opening Checking</div>
                  <div className="mt-0.5 font-medium text-[#F5F2EB] tabular-nums">
                    {formatCurrency(validOpeningBalance, { currency: draft.currency })}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-2.5 text-[12.5px] font-medium text-[#B5BAAC]">
                  Where would you like to start?
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {START_DESTINATIONS.map((dest) => {
                    const Icon = dest.icon;
                    const selected = startRoute === dest.route;
                    return (
                      <button
                        key={dest.route}
                        type="button"
                        onClick={() => setStartRoute(dest.route)}
                        className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                          selected
                            ? 'border-[#B89260] bg-[#B89260]/12'
                            : 'border-[#2D3227] bg-[#1D2019] hover:border-[#495040]'
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
                            selected
                              ? 'border-[#B89260]/50 bg-[#B89260] text-[#161813]'
                              : 'border-[#34392E] bg-[#161813] text-[#9A9E92]'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[#F5F2EB]">
                            {dest.label}
                          </div>
                          <div className="mt-0.5 text-[11.5px] leading-snug text-[#8E9285]">
                            {dest.description}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Footer Navigation Controls */}
          <div className="mt-8 flex items-center justify-between gap-3 border-t border-[#272B22] pt-5">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((prev) => (prev - 1) as OnboardingStep)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#34392E] bg-[#1D2019] px-4 py-2 text-[12.5px] font-medium text-[#D7D4CA] hover:bg-[#262B20] transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
            ) : (
              <span className="text-[11.5px] text-[#7E8276]">
                You can update any of these later in Settings.
              </span>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((prev) => (prev + 1) as OnboardingStep)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#B89260] px-5 py-2.5 text-[12.5px] font-semibold text-[#161813] hover:bg-[#D4AE78] transition-colors whitespace-nowrap"
              >
                <span>Continue</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="inline-flex items-center gap-2 rounded-lg bg-[#B89260] px-5 py-2.5 text-[12.5px] font-semibold text-[#161813] hover:bg-[#D4AE78] transition-colors whitespace-nowrap"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Launch Workspace</span>
              </button>
            )}
          </div>
        </div>
      </main>

      {/* Bottom Footer */}
      <footer className="flex items-center justify-between px-6 py-5 sm:px-10 sm:py-6 text-[11.5px] text-[#6D7265]">
        <span>Account & workspace setup</span>
        <span className="font-serif text-[13px] text-[#7E8276]">
          {draft.storeName.trim() || 'HearthLedger'}.
        </span>
      </footer>
    </div>
  );
};
