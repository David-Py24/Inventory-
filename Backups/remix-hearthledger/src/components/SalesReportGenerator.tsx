import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  FileDown,
  FileImage,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { InventoryItem, PosOrder, SalesChannel } from '../types';
import {
  REPORT_ACCENT_PRESETS,
  SalesReportConfig,
  SalesReportPeriodType,
  SalesReportStatusScope,
  buildSalesReportData,
  exportSalesReportAsJpg,
  exportSalesReportAsPdf,
  exportSalesReportAsPng,
  getDefaultSalesReportConfig,
  getLatestOrderIsoDate,
  parseIsoDate,
} from '../utils/salesReportBuilder';
import { formatCurrency } from '../utils/format';
import { SalesReportDocument } from './SalesReportDocument';

interface SalesReportGeneratorProps {
  orders: PosOrder[];
  inventory: InventoryItem[];
  storeName: string;
  onClose: () => void;
}

const PERIOD_OPTIONS: { id: SalesReportPeriodType; label: string; titlePrefix: string }[] = [
  { id: 'weekly', label: 'Weekly', titlePrefix: 'WEEKLY' },
  { id: 'monthly', label: 'Monthly', titlePrefix: 'MONTHLY' },
  { id: 'quarterly', label: 'Quarterly', titlePrefix: 'QUARTERLY' },
  { id: 'annual', label: 'Annual', titlePrefix: 'ANNUAL' },
  { id: 'custom', label: 'Custom Range', titlePrefix: 'CUSTOM' },
];

const CHANNELS: ('All' | SalesChannel)[] = [
  'All',
  'POS Register',
  'Notebook Archive',
  'Direct Sale',
  'Online Order',
];

export const SalesReportGenerator: React.FC<SalesReportGeneratorProps> = ({
  orders,
  inventory,
  storeName,
  onClose,
}) => {
  const [config, setConfig] = useState<SalesReportConfig>(() =>
    getDefaultSalesReportConfig(orders, storeName)
  );
  const [customInsights, setCustomInsights] = useState<string[] | null>(null);
  const [customChallenges, setCustomChallenges] = useState<string[] | null>(null);
  const [customNextSteps, setCustomNextSteps] = useState<string[] | null>(null);
  const [editingNotes, setEditingNotes] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'png' | 'jpg' | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const report = useMemo(
    () =>
      buildSalesReportData(orders, inventory, config, {
        insights: customInsights ?? undefined,
        challenges: customChallenges ?? undefined,
        nextSteps: customNextSteps ?? undefined,
      }),
    [orders, inventory, config, customInsights, customChallenges, customNextSteps]
  );

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>([new Date().getFullYear(), config.year]);
    orders.forEach((o) => {
      const iso = o.saleDate ?? '';
      if (/^\d{4}/.test(iso)) yearSet.add(Number(iso.slice(0, 4)));
    });
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [orders, config.year]);

  const handleSelectPeriodType = (nextType: SalesReportPeriodType) => {
    const preset = PERIOD_OPTIONS.find((p) => p.id === nextType);
    setConfig((prev) => ({
      ...prev,
      periodType: nextType,
      titlePrefix: preset?.titlePrefix ?? prev.titlePrefix,
    }));
  };

  const handleJumpToLatestSales = () => {
    const fresh = getDefaultSalesReportConfig(orders, storeName);
    setConfig((prev) => ({
      ...prev,
      periodType: 'monthly',
      monthValue: fresh.monthValue,
      weekStart: fresh.weekStart,
      quarter: fresh.quarter,
      year: fresh.year,
      customStart: fresh.customStart,
      customEnd: fresh.customEnd,
      channelFilter: 'All',
      statusScope: 'all',
      titlePrefix: 'MONTHLY',
    }));
  };

  const handleResetNotes = () => {
    setCustomInsights(null);
    setCustomChallenges(null);
    setCustomNextSteps(null);
  };

  const handleExport = async (format: 'pdf' | 'png' | 'jpg') => {
    setExportingFormat(format);
    setExportMessage(null);
    try {
      let filename = '';
      if (format === 'pdf') {
        filename = await exportSalesReportAsPdf(report);
      } else if (format === 'png') {
        filename = await exportSalesReportAsPng(report);
      } else {
        filename = await exportSalesReportAsJpg(report);
      }
      setExportMessage(`Saved ${filename}`);
    } catch {
      setExportMessage(`Could not export ${format.toUpperCase()} right now. Please try again.`);
    } finally {
      setExportingFormat(null);
    }
  };

  const latestSalesMonthLabel = useMemo(() => {
    if (orders.length === 0) return null;
    const d = parseIsoDate(getLatestOrderIsoDate(orders));
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [orders]);

  return (
    <div className="space-y-4 sm:space-y-5 animate-section-enter">
      {/* Studio Top Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Reports</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-serif text-[21px] sm:text-[24px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] truncate">
              Sales Report Builder
            </h1>
            <p className="text-[12px] text-[#6E7166] dark:text-[#9A9E92] truncate">
              {report.periodBadge} · {report.ordersCount}{' '}
              {report.ordersCount === 1 ? 'order' : 'orders'} ·{' '}
              {formatCurrency(report.grossRevenue)}
            </p>
          </div>
        </div>

        {/* Export Actions: PDF, PNG, JPG */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleExport('png')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] disabled:opacity-60 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileImage className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
            <span>{exportingFormat === 'png' ? 'Exporting…' : 'PNG'}</span>
          </button>

          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleExport('jpg')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] disabled:opacity-60 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileImage className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
            <span>{exportingFormat === 'jpg' ? 'Exporting…' : 'JPG'}</span>
          </button>

          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] disabled:opacity-60 dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>{exportingFormat === 'pdf' ? 'Generating PDF…' : 'Download PDF'}</span>
          </button>
        </div>
      </div>

      {exportMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-lg border border-[#D4CBB9] bg-[#FCFBF8] px-4 py-2.5 text-[12.5px] text-[#2C3327] dark:border-[#34392E] dark:bg-[#161813] dark:text-[#EAE7DE]"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <Check className="h-4 w-4 text-[#2E5A36] dark:text-[#7BC488] shrink-0" />
            {exportMessage}
          </span>
          <button
            type="button"
            onClick={() => setExportMessage(null)}
            className="text-[11.5px] font-medium text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Split Workspace: Controls (Left) + Live Sheet Preview (Right) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left Customization Sidebar */}
        <div className="lg:col-span-5 space-y-4">
          {/* Period & Date Range Section */}
          <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#9B7849] dark:text-[#D4AE78]" />
                <h2 className="text-[13.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Period &amp; Date Range
                </h2>
              </div>
              <span className="text-[11.5px] text-[#6E7166] dark:text-[#8E9285] tabular-nums">
                {report.rangeStartIso} → {report.rangeEndIso}
              </span>
            </div>

            {/* Period Mode Segmented Buttons */}
            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-3 gap-1.5 rounded-lg bg-[#EAE4D7] dark:bg-[#1D2019] p-1">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectPeriodType(opt.id)}
                  className={`rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    config.periodType === opt.id
                      ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#2B3025] dark:text-[#F5F2EB]'
                      : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Dynamic Period Pickers */}
            {config.periodType === 'monthly' && (
              <div>
                <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1.5">
                  Select Month
                </label>
                <input
                  type="month"
                  value={config.monthValue}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, monthValue: e.target.value || prev.monthValue }))
                  }
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                />
              </div>
            )}

            {config.periodType === 'weekly' && (
              <div>
                <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1.5">
                  Week Starting Date (7-Day Window)
                </label>
                <input
                  type="date"
                  value={config.weekStart}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, weekStart: e.target.value || prev.weekStart }))
                  }
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                />
              </div>
            )}

            {config.periodType === 'quarterly' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1.5">
                    Quarter
                  </label>
                  <select
                    value={config.quarter}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        quarter: Number(e.target.value) as 1 | 2 | 3 | 4,
                      }))
                    }
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  >
                    <option value={1}>Q1 (Jan – Mar)</option>
                    <option value={2}>Q2 (Apr – Jun)</option>
                    <option value={3}>Q3 (Jul – Sep)</option>
                    <option value={4}>Q4 (Oct – Dec)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1.5">
                    Year
                  </label>
                  <select
                    value={config.year}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, year: Number(e.target.value) }))
                    }
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  >
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {config.periodType === 'annual' && (
              <div>
                <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1.5">
                  Reporting Year
                </label>
                <select
                  value={config.year}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, year: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {config.periodType === 'custom' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1.5">
                    From Date
                  </label>
                  <input
                    type="date"
                    value={config.customStart}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        customStart: e.target.value || prev.customStart,
                      }))
                    }
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1.5">
                    To Date
                  </label>
                  <input
                    type="date"
                    value={config.customEnd}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        customEnd: e.target.value || prev.customEnd,
                      }))
                    }
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
              </div>
            )}

            {/* Channel & Status Scope */}
            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#EFEAE0] dark:border-[#272B22]">
              <div>
                <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1.5">
                  Sales Channel
                </label>
                <select
                  value={config.channelFilter}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      channelFilter: e.target.value as 'All' | SalesChannel,
                    }))
                  }
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12.5px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                >
                  {CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch === 'All' ? 'All Channels' : ch}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1.5">
                  Order Status
                </label>
                <select
                  value={config.statusScope}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      statusScope: e.target.value as SalesReportStatusScope,
                    }))
                  }
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12.5px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                >
                  <option value="all">All Recorded Sales</option>
                  <option value="completed">Completed Only</option>
                </select>
              </div>
            </div>

            {report.ordersCount === 0 && latestSalesMonthLabel && (
              <div className="rounded-lg border border-[#E6D9BE] bg-[#FAF6EC] dark:border-[#3A3525] dark:bg-[#1E1C14] px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-[12px] text-[#6B5A33] dark:text-[#D9C28D]">
                  No sales recorded in this range. Latest orders are in {latestSalesMonthLabel}.
                </span>
                <button
                  type="button"
                  onClick={handleJumpToLatestSales}
                  className="text-[11.5px] font-semibold text-[#2C3327] underline underline-offset-2 hover:text-[#9B7849] dark:text-[#F5F2EB] dark:hover:text-[#D4AE78] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Jump to {latestSalesMonthLabel}
                </button>
              </div>
            )}
          </section>

          {/* Header Branding & Theme Section */}
          <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#9B7849] dark:text-[#D4AE78]" />
              <h2 className="text-[13.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                Layout Header &amp; Accent
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1.5">
                  Website / Store Header
                </label>
                <input
                  type="text"
                  value={config.websiteLabel}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, websiteLabel: e.target.value }))
                  }
                  placeholder="www.hearthledger.app"
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12.5px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                />
              </div>

              <div>
                <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1.5">
                  Report Heading Prefix
                </label>
                <input
                  type="text"
                  value={config.titlePrefix}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, titlePrefix: e.target.value }))
                  }
                  placeholder="MONTHLY"
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12.5px] uppercase text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                />
              </div>
            </div>

            <div>
              <span className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1.5">
                Report Accent Color
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {REPORT_ACCENT_PRESETS.map((swatch) => {
                  const active =
                    config.accentColor.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({ ...prev, accentColor: swatch.hex }))
                      }
                      className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[#2C3327] bg-[#EFEAE0] text-[#23281E] dark:border-[#D4AE78] dark:bg-[#262B20] dark:text-[#F5F2EB]'
                          : 'border-[#DDD6C7] bg-white text-[#5C6055] hover:bg-[#F8F5EE] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#A4A89C]'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-[3px] shrink-0"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <span>{swatch.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Editable Narrative Notes */}
          <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                Insights, Challenges &amp; Next Steps
              </h2>
              <div className="flex items-center gap-2">
                {(customInsights || customChallenges || customNextSteps) && (
                  <button
                    type="button"
                    onClick={handleResetNotes}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Auto</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingNotes((v) => !v)}
                  className="text-[12px] font-semibold text-[#9B7849] hover:text-[#7A5D30] dark:text-[#D4AE78] dark:hover:text-[#E5C697] cursor-pointer"
                >
                  {editingNotes ? 'Done' : 'Customize Text'}
                </button>
              </div>
            </div>

            {!editingNotes ? (
              <p className="text-[12px] leading-relaxed text-[#6E7166] dark:text-[#9A9E92]">
                Narrative points are generated automatically from your selected sales period,
                channel mix, and stock levels. Click{' '}
                <span className="font-medium text-[#23281E] dark:text-[#F5F2EB]">
                  Customize Text
                </span>{' '}
                to tailor any bullet before exporting.
              </p>
            ) : (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1">
                    Insights (one bullet per line)
                  </label>
                  <textarea
                    rows={3}
                    value={(customInsights ?? report.insights).join('\n')}
                    onChange={(e) => setCustomInsights(e.target.value.split('\n'))}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12px] leading-relaxed text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1">
                    Challenges (one bullet per line)
                  </label>
                  <textarea
                    rows={2}
                    value={(customChallenges ?? report.challenges).join('\n')}
                    onChange={(e) => setCustomChallenges(e.target.value.split('\n'))}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12px] leading-relaxed text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1">
                    Next Steps (one bullet per line)
                  </label>
                  <textarea
                    rows={3}
                    value={(customNextSteps ?? report.nextSteps).join('\n')}
                    onChange={(e) => setCustomNextSteps(e.target.value.split('\n'))}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12px] leading-relaxed text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Live A4 Report Layout Preview */}
        <div className="lg:col-span-7">
          <div className="rounded-xl border border-[#E6E0D3] bg-[#EFEAE0]/70 dark:border-[#2D3227] dark:bg-[#141611] p-3 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#5C6055] dark:text-[#9A9E92]">
              <span className="font-medium text-[#23281E] dark:text-[#F5F2EB]">
                Live Print &amp; Export Preview
              </span>
              <span>A4 Portrait · Ready for PDF, PNG &amp; JPG</span>
            </div>

            <div className="mx-auto max-w-[680px]">
              <SalesReportDocument report={report} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
