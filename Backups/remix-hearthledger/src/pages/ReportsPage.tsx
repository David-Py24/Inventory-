import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileBarChart2, MoreHorizontal, QrCode } from 'lucide-react';
import { AccountRecord, InventoryItem, MonthlyCashFlow, PosOrder } from '../types';
import { TIMEFRAME_METRICS } from '../data/initialData';
import { downloadCsv, formatCurrency, formatNumber, getCurrencySymbol } from '../utils/format';
import { ScrollReveal } from '../components/ScrollReveal';
import { QrScannerModal } from '../components/QrScannerModal';
import { SalesReportGenerator } from '../components/SalesReportGenerator';
import { PageGuideButton } from '../components/PageGuideButton';

interface ReportsPageProps {
  accounts: AccountRecord[];
  inventory: InventoryItem[];
  monthlyCashFlow: MonthlyCashFlow[];
  orders?: PosOrder[];
  storeName?: string;
}

type ReportTab = 'financial' | 'sales' | 'expenses' | 'inventory';

export const ReportsPage: React.FC<ReportsPageProps> = ({
  accounts,
  inventory,
  monthlyCashFlow,
  orders = [],
  storeName = 'HearthLedger',
}) => {
  const [activeTab, setActiveTab] = useState<ReportTab>('financial');
  const [salesReportOpen, setSalesReportOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);
  const [salesFilter, setSalesFilter] = useState('');
  const [activePoint, setActivePoint] = useState<{
    index: number;
    series: 'income' | 'net';
  } | null>(null);

  useEffect(() => {
    if (!actionsMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
        setActionsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [actionsMenuOpen]);

  const financialStats = useMemo(() => {
    const totalIncome = monthlyCashFlow.reduce((sum, m) => sum + m.income, 0);
    const totalExpenses = monthlyCashFlow.reduce((sum, m) => sum + m.expenses, 0);
    const netSavings = totalIncome - totalExpenses;
    const savingsRate = totalIncome > 0 ? Math.round((netSavings / totalIncome) * 100) : 0;
    const totalAssets = accounts
      .filter((a) => !a.isLiability)
      .reduce((sum, a) => sum + a.balance, 0);
    const totalLiabilities = accounts
      .filter((a) => a.isLiability)
      .reduce((sum, a) => sum + a.balance, 0);

    return {
      totalIncome,
      totalExpenses,
      netSavings,
      savingsRate,
      netWorth: totalAssets - totalLiabilities,
    };
  }, [accounts, monthlyCashFlow]);

  const expenseCategories = useMemo(() => {
    const base = TIMEFRAME_METRICS.this_month.spendingBreakdown;
    const plannedMap: Record<string, number> = {
      housing: 2000,
      food: 800,
      transport: 550,
      utilities: 400,
      other: 500,
    };
    return base.map((cat) => {
      const planned = plannedMap[cat.id] ?? cat.amount;
      const variance = planned - cat.amount;
      return {
        ...cat,
        planned,
        variance,
        status: variance >= 0 ? 'Under Budget' : 'Over Budget',
      };
    });
  }, []);

  const inventoryByCategory = useMemo(() => {
    const groups = new Map<
      string,
      { category: string; skus: number; units: number; value: number; lowOrOut: number }
    >();
    inventory.forEach((item) => {
      const existing = groups.get(item.category) ?? {
        category: item.category,
        skus: 0,
        units: 0,
        value: 0,
        lowOrOut: 0,
      };
      existing.skus += 1;
      existing.units += item.quantity;
      existing.value += item.quantity * item.unitCost;
      if (item.quantity <= item.reorderPoint) existing.lowOrOut += 1;
      groups.set(item.category, existing);
    });
    return Array.from(groups.values()).sort((a, b) => b.value - a.value);
  }, [inventory]);

  const totalInventoryValue = useMemo(
    () => inventory.reduce((sum, i) => sum + i.quantity * i.unitCost, 0),
    [inventory]
  );

  const filteredOrders = useMemo(() => {
    const q = salesFilter.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.receiptNo.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.paymentMethod.toLowerCase().includes(q) ||
        (o.notebookId?.toLowerCase().includes(q) ?? false) ||
        o.items.some((line) => line.sku.toLowerCase().includes(q) || line.name.toLowerCase().includes(q))
    );
  }, [orders, salesFilter]);

  const handleExportReport = () => {
    if (activeTab === 'financial') {
      downloadCsv(
        'hearthledger-cashflow-report.csv',
        ['Month', 'Income', 'Expenses', 'Net Cash Flow', 'Savings Margin %'],
        monthlyCashFlow.map((m) => {
          const net = m.income - m.expenses;
          const rate = ((net / m.income) * 100).toFixed(1);
          return [m.month, m.income.toFixed(2), m.expenses.toFixed(2), net.toFixed(2), `${rate}%`];
        })
      );
    } else if (activeTab === 'sales') {
      downloadCsv(
        'hearthledger-sales-report.csv',
        ['Receipt', 'Customer', 'Cashier', 'Payment', 'Items', 'Total', 'Timestamp'],
        filteredOrders.map((o) => [
          o.receiptNo,
          o.customerName,
          o.cashierName,
          o.paymentMethod,
          o.items.reduce((s, i) => s + i.quantity, 0),
          o.total.toFixed(2),
          o.timestamp,
        ])
      );
    } else if (activeTab === 'expenses') {
      downloadCsv(
        'hearthledger-expense-variance.csv',
        ['Category', 'Planned', 'Actual', 'Variance', 'Share %', 'Status'],
        expenseCategories.map((c) => [
          c.name,
          c.planned.toFixed(2),
          c.amount.toFixed(2),
          c.variance.toFixed(2),
          `${c.percentage}%`,
          c.status,
        ])
      );
    } else {
      downloadCsv(
        'hearthledger-inventory-valuation.csv',
        ['Category', 'Items', 'Total Units', 'Asset Value', 'Reorder Alerts'],
        inventoryByCategory.map((g) => [
          g.category,
          g.skus,
          g.units,
          g.value.toFixed(2),
          g.lowOrOut,
        ])
      );
    }
  };

  const chartW = 720;
  const chartH = 200;
  const padL = 44;
  const padR = 26;
  const padT = 16;
  const padB = 26;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const maxVal = 6000;

  const pointsIncome = monthlyCashFlow
    .map((m, idx) => {
      const x = padL + (idx / Math.max(1, monthlyCashFlow.length - 1)) * plotW;
      const y = padT + plotH - (m.income / maxVal) * plotH;
      return `${x},${y}`;
    })
    .join(' ');

  const pointsNet = monthlyCashFlow
    .map((m, idx) => {
      const net = m.income - m.expenses;
      const x = padL + (idx / Math.max(1, monthlyCashFlow.length - 1)) * plotW;
      const y = padT + plotH - (net / maxVal) * plotH;
      return `${x},${y}`;
    })
    .join(' ');

  if (salesReportOpen) {
    return (
      <SalesReportGenerator
        orders={orders}
        inventory={inventory}
        storeName={storeName}
        onClose={() => setSalesReportOpen(false)}
      />
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2.5">
            <h1 className="font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
              Reports
            </h1>
            <PageGuideButton pageId="reports" />
          </div>

          <div
            role="tablist"
            aria-label="Report sections"
            className="inline-flex items-center gap-1 overflow-x-auto rounded-lg bg-[#EAE4D7] dark:bg-[#161813] dark:border dark:border-[#2D3227] p-1"
          >
            {(
              [
                { id: 'financial', label: 'Financial' },
                { id: 'sales', label: 'Sales' },
                { id: 'expenses', label: 'Expenses' },
                { id: 'inventory', label: 'Inventory' },
              ] as { id: ReportTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#FCFBF8] text-[#23281E] dark:bg-[#22261D] dark:text-[#F5F2EB] shadow-xs'
                    : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#8E9285] dark:hover:text-[#F5F2EB]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 self-start lg:self-auto">
          <div className="relative" ref={actionsMenuRef}>
            <button
              type="button"
              onClick={() => setActionsMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={actionsMenuOpen}
              aria-label="More report actions"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MoreHorizontal className="h-4 w-4 text-[#6E7166] dark:text-[#9A9E92]" />
              <span>More</span>
            </button>

            {actionsMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 z-30 mt-1.5 w-44 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-1.5 shadow-lg dark:border-[#2D3227] dark:bg-[#161813]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    handleExportReport();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12.5px] font-medium text-[#23281E] hover:bg-[#EFEAE0] dark:text-[#F5F2EB] dark:hover:bg-[#22261D] transition-colors"
                >
                  <Download className="h-3.5 w-3.5 text-[#6E7166] dark:text-[#9A9E92]" />
                  <span>Export Spreadsheet</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    setQrOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12.5px] font-medium text-[#23281E] hover:bg-[#EFEAE0] dark:text-[#F5F2EB] dark:hover:bg-[#22261D] transition-colors"
                >
                  <QrCode className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                  <span>Scan QR Code</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSalesReportOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileBarChart2 className="h-3.5 w-3.5" />
            <span>Sales reports</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
            6-Mo Income
          </div>
          <div className="mt-1.5 sm:mt-2 text-[19px] sm:text-[25px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
            {formatCurrency(financialStats.totalIncome)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">Jan – Jun</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
            6-Mo Expenses
          </div>
          <div className="mt-1.5 sm:mt-2 text-[19px] sm:text-[25px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
            {formatCurrency(financialStats.totalExpenses)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">total outflow</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
            Net Retained
          </div>
          <div className="mt-1.5 sm:mt-2 text-[19px] sm:text-[25px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
            {formatCurrency(financialStats.netSavings)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276] tabular-nums">
            {financialStats.savingsRate}% margin
          </div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
            Total Assets
          </div>
          <div className="mt-1.5 sm:mt-2 text-[19px] sm:text-[25px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
            {formatCurrency(financialStats.netWorth + totalInventoryValue)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
            net worth + stock
          </div>
        </div>
      </div>

      {activeTab === 'financial' && (
        <div key="tab-financial" className="space-y-4 animate-section-enter">
          <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                Income & Net Savings Trend
              </h2>
              <div className="flex items-center gap-4 text-[11.5px] shrink-0">
                <span className="flex items-center gap-1.5 text-[#2E3328] dark:text-[#D7D4CA]">
                  <span className="h-2.5 w-2.5 rounded-[2px] bg-[#2E3628] dark:bg-[#70946D]" />
                  Income
                </span>
                <span className="flex items-center gap-1.5 text-[#2E3328] dark:text-[#D7D4CA]">
                  <span className="h-2.5 w-2.5 rounded-[2px] bg-[#B5915F] dark:bg-[#D4AE78]" />
                  Net Cash
                </span>
              </div>
            </div>

            <div className="relative">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full h-auto overflow-visible touch-manipulation"
                role="img"
                aria-label="Income and net savings trend chart"
                onMouseLeave={() => setActivePoint(null)}
              >
                {[0, 2000, 4000, 6000].map((tick) => {
                  const y = padT + plotH - (tick / maxVal) * plotH;
                  return (
                    <g key={tick}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={chartW - padR}
                        y2={y}
                        className="stroke-[#EFEAE0] dark:stroke-[#272C22]"
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-[#6E7166] dark:fill-[#8E9285] text-[10.5px] tabular-nums"
                      >
                        {tick === 0
                          ? `${getCurrencySymbol()}0`
                          : `${getCurrencySymbol()}${tick / 1000}K`}
                      </text>
                    </g>
                  );
                })}

                {activePoint && (
                  <line
                    x1={
                      padL +
                      (activePoint.index / Math.max(1, monthlyCashFlow.length - 1)) * plotW
                    }
                    y1={padT}
                    x2={
                      padL +
                      (activePoint.index / Math.max(1, monthlyCashFlow.length - 1)) * plotW
                    }
                    y2={padT + plotH}
                    className="stroke-[#D6CEBE] dark:stroke-[#43493B]"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                )}

                <polyline
                  fill="none"
                  className="stroke-[#2E3628] dark:stroke-[#70946D]"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  points={pointsIncome}
                />
                <polyline
                  fill="none"
                  className="stroke-[#B5915F] dark:stroke-[#D4AE78]"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  points={pointsNet}
                />

                {monthlyCashFlow.map((m, idx) => {
                  const x = padL + (idx / Math.max(1, monthlyCashFlow.length - 1)) * plotW;
                  const yInc = padT + plotH - (m.income / maxVal) * plotH;
                  const yNet = padT + plotH - ((m.income - m.expenses) / maxVal) * plotH;
                  const isIncActive =
                    activePoint?.index === idx && activePoint.series === 'income';
                  const isNetActive =
                    activePoint?.index === idx && activePoint.series === 'net';

                  return (
                    <g key={m.month}>
                      <text
                        x={x}
                        y={chartH - 5}
                        textAnchor="middle"
                        className={`text-[10.5px] font-medium ${
                          activePoint?.index === idx
                            ? 'fill-[#23281E] dark:fill-[#F5F2EB]'
                            : 'fill-[#6E7166] dark:fill-[#8E9285]'
                        }`}
                      >
                        {m.month}
                      </text>

                      {isIncActive && (
                        <circle
                          cx={x}
                          cy={yInc}
                          r={8.5}
                          className="fill-[#2E3628] dark:fill-[#70946D] pointer-events-none"
                          fillOpacity={0.18}
                        />
                      )}
                      <circle
                        cx={x}
                        cy={yInc}
                        r={isIncActive ? 5.5 : 4}
                        className="fill-[#2E3628] dark:fill-[#70946D] pointer-events-none transition-all duration-150"
                      />
                      <circle
                        cx={x}
                        cy={yInc}
                        r={16}
                        fill="transparent"
                        className="cursor-pointer"
                        onMouseEnter={() => setActivePoint({ index: idx, series: 'income' })}
                        onClick={() =>
                          setActivePoint((prev) =>
                            prev?.index === idx && prev.series === 'income'
                              ? null
                              : { index: idx, series: 'income' }
                          )
                        }
                      />

                      {isNetActive && (
                        <circle
                          cx={x}
                          cy={yNet}
                          r={8.5}
                          className="fill-[#B5915F] dark:fill-[#D4AE78] pointer-events-none"
                          fillOpacity={0.22}
                        />
                      )}
                      <circle
                        cx={x}
                        cy={yNet}
                        r={isNetActive ? 5.5 : 4}
                        className="fill-[#B5915F] dark:fill-[#D4AE78] pointer-events-none transition-all duration-150"
                      />
                      <circle
                        cx={x}
                        cy={yNet}
                        r={16}
                        fill="transparent"
                        className="cursor-pointer"
                        onMouseEnter={() => setActivePoint({ index: idx, series: 'net' })}
                        onClick={() =>
                          setActivePoint((prev) =>
                            prev?.index === idx && prev.series === 'net'
                              ? null
                              : { index: idx, series: 'net' }
                          )
                        }
                      />
                    </g>
                  );
                })}
              </svg>

              {activePoint && (() => {
                const item = monthlyCashFlow[activePoint.index];
                const net = item.income - item.expenses;
                const margin = ((net / item.income) * 100).toFixed(1);
                const dotX =
                  padL +
                  (activePoint.index / Math.max(1, monthlyCashFlow.length - 1)) * plotW;
                const dotY =
                  activePoint.series === 'income'
                    ? padT + plotH - (item.income / maxVal) * plotH
                    : padT + plotH - (net / maxVal) * plotH;

                const leftPct = (dotX / chartW) * 100;
                const topPct = (dotY / chartH) * 100;
                const placeLeft = activePoint.index >= 4;

                return (
                  <div
                    role="status"
                    aria-live="polite"
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      transform: placeLeft
                        ? 'translate(calc(-100% - 14px), -50%)'
                        : 'translate(14px, -50%)',
                    }}
                    className="pointer-events-none absolute z-20 w-[184px] rounded-lg border border-[#DDD6C7] bg-[#FCFBF8]/95 dark:border-[#34392E] dark:bg-[#161813]/95 px-3 py-2.5 shadow-md backdrop-blur-[2px]"
                  >
                    <div className="flex items-baseline justify-between border-b border-[#EFEAE0] dark:border-[#272B22] pb-1.5 mb-1.5">
                      <span className="text-[11.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                        {item.month} 2026
                      </span>
                      <span className="text-[11px] font-medium text-[#6E7166] dark:text-[#8E9285] tabular-nums">
                        {margin}% margin
                      </span>
                    </div>

                    <div className="space-y-1 text-[11.5px] tabular-nums">
                      <div
                        className={`flex items-center justify-between ${
                          activePoint.series === 'income'
                            ? 'font-semibold text-[#23281E] dark:text-[#F5F2EB]'
                            : 'text-[#5C6055] dark:text-[#9A9E92]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-[2px] bg-[#2E3628] dark:bg-[#70946D]" />
                          Income
                        </span>
                        <span>{formatCurrency(item.income)}</span>
                      </div>

                      <div className="flex items-center justify-between text-[#6E7166] dark:text-[#8E9285]">
                        <span className="pl-3.5">Expenses</span>
                        <span>{formatCurrency(item.expenses)}</span>
                      </div>

                      <div
                        className={`flex items-center justify-between pt-0.5 border-t border-[#F4F0E6] dark:border-[#272B22] ${
                          activePoint.series === 'net'
                            ? 'font-semibold text-[#23281E] dark:text-[#F5F2EB]'
                            : 'text-[#5C6055] dark:text-[#9A9E92]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-[2px] bg-[#B5915F] dark:bg-[#D4AE78]" />
                          Net Cash
                        </span>
                        <span className="text-[#2E5A36] dark:text-[#7BC488] font-semibold">
                          {formatCurrency(net)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          <ScrollReveal delayMs={40}>
            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] overflow-hidden">
              <div className="border-b border-[#EFEAE0] dark:border-[#272B22] px-4 sm:px-5 py-3.5">
                <h2 className="text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Monthly Statement
                </h2>
              </div>

              <div className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] md:hidden">
                {monthlyCashFlow.map((m) => {
                  const net = m.income - m.expenses;
                  const margin = ((net / m.income) * 100).toFixed(1);
                  return (
                    <div key={m.month} className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-medium text-[14px] text-[#23281E] dark:text-[#F5F2EB]">
                          {m.month} 2026
                        </div>
                        <div className="text-[12px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums">
                          In {formatCurrency(m.income, { maximumFractionDigits: 0 })} · Out{' '}
                          {formatCurrency(m.expenses, { maximumFractionDigits: 0 })}
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-semibold text-[14px] text-[#2E5A36] dark:text-[#7BC488]">
                          {formatCurrency(net)}
                        </div>
                        <div className="text-[11.5px] text-[#7D8075] dark:text-[#8E9285]">
                          {margin}% margin
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#1D2019] text-[11.5px] font-semibold text-[#5C6055] dark:text-[#9A9E92]">
                      <th className="py-3 pl-5 pr-3">Month</th>
                      <th className="py-3 px-3 text-right">Income</th>
                      <th className="py-3 px-3 text-right">Expenses</th>
                      <th className="py-3 px-3 text-right">Net Cash Flow</th>
                      <th className="py-3 pl-3 pr-5 text-right">Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] text-[13px]">
                    {monthlyCashFlow.map((m) => {
                      const net = m.income - m.expenses;
                      const margin = ((net / m.income) * 100).toFixed(1);
                      return (
                        <tr key={m.month} className="hover:bg-[#F8F5EE]/70 dark:hover:bg-[#1D2019]/70">
                          <td className="py-3 pl-5 pr-3 font-medium text-[#23281E] dark:text-[#F5F2EB]">
                            {m.month} 2026
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-[#23281E] dark:text-[#D7D4CA]">
                            {formatCurrency(m.income)}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-[#6E7166] dark:text-[#9A9E92]">
                            {formatCurrency(m.expenses)}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold tabular-nums text-[#2E5A36] dark:text-[#7BC488]">
                            {formatCurrency(net)}
                          </td>
                          <td className="py-3 pl-3 pr-5 text-right tabular-nums text-[#23281E] dark:text-[#D7D4CA]">
                            {margin}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[#E6E0D3] bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#1D2019] text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                      <td className="py-3 pl-5 pr-3">Six-Month Total</td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(financialStats.totalIncome)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(financialStats.totalExpenses)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#2E5A36] dark:text-[#7BC488]">
                        {formatCurrency(financialStats.netSavings)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right tabular-nums">
                        {financialStats.savingsRate}%
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </ScrollReveal>
        </div>
      )}

      {activeTab === 'expenses' && (
        <div
          key="tab-expenses"
          className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] overflow-hidden animate-section-enter"
        >
          <div className="border-b border-[#EFEAE0] dark:border-[#272B22] px-4 sm:px-5 py-3.5">
            <h2 className="text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
              Budget vs. Actual Spend
            </h2>
          </div>

          <div className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] md:hidden">
            {expenseCategories.map((cat) => (
              <div key={cat.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-medium text-[14px] text-[#23281E] dark:text-[#F5F2EB]">
                    <span
                      className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span>{cat.name}</span>
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums">
                    Planned {formatCurrency(cat.planned, { maximumFractionDigits: 0 })} · {cat.percentage}%
                  </div>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <div className="font-semibold text-[14px] text-[#23281E] dark:text-[#F5F2EB]">
                    {formatCurrency(cat.amount)}
                  </div>
                  <div
                    className={`text-[11.5px] font-medium ${
                      cat.variance >= 0
                        ? 'text-[#2E5A36] dark:text-[#7BC488]'
                        : 'text-[#B91C1C] dark:text-[#F1B8B3]'
                    }`}
                  >
                    {cat.variance >= 0 ? '+' : ''}
                    {formatCurrency(cat.variance)}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#1D2019] text-[11.5px] font-semibold text-[#5C6055] dark:text-[#9A9E92]">
                  <th className="py-3 pl-5 pr-3">Category</th>
                  <th className="py-3 px-3 text-right">Share</th>
                  <th className="py-3 px-3 text-right">Planned</th>
                  <th className="py-3 px-3 text-right">Actual</th>
                  <th className="py-3 px-3 text-right">Variance</th>
                  <th className="py-3 pl-3 pr-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] text-[13px]">
                {expenseCategories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-[#F8F5EE]/70 dark:hover:bg-[#1D2019]/70">
                    <td className="py-3 pl-5 pr-3 font-medium text-[#23281E] dark:text-[#F5F2EB]">
                      <span className="inline-flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 rounded-[2px]"
                          style={{ backgroundColor: cat.color }}
                        />
                        {cat.name}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#6E7166] dark:text-[#9A9E92]">
                      {cat.percentage}%
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#23281E] dark:text-[#D7D4CA]">
                      {formatCurrency(cat.planned)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-medium text-[#23281E] dark:text-[#F5F2EB]">
                      {formatCurrency(cat.amount)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right tabular-nums font-medium ${
                        cat.variance >= 0
                          ? 'text-[#2E5A36] dark:text-[#7BC488]'
                          : 'text-[#B91C1C] dark:text-[#F1B8B3]'
                      }`}
                    >
                      {cat.variance >= 0 ? '+' : ''}
                      {formatCurrency(cat.variance)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right text-[12.5px] font-medium">
                      <span
                        className={
                          cat.variance >= 0
                            ? 'text-[#2E5A36] dark:text-[#7BC488]'
                            : 'text-[#B91C1C] dark:text-[#F1B8B3]'
                        }
                      >
                        {cat.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'inventory' && (
        <div
          key="tab-inventory"
          className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] overflow-hidden animate-section-enter"
        >
          <div className="border-b border-[#EFEAE0] dark:border-[#272B22] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
              Valuation by Category
            </h2>
            <span className="text-[12px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums">
              {formatCurrency(totalInventoryValue)}
            </span>
          </div>

          <div className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] md:hidden">
            {inventoryByCategory.map((group) => {
              const share =
                totalInventoryValue > 0
                  ? Math.round((group.value / totalInventoryValue) * 100)
                  : 0;
              return (
                <div key={group.category} className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[14px] text-[#23281E] dark:text-[#F5F2EB]">
                      {group.category}
                    </span>
                    <span className="font-semibold text-[14px] text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
                      {formatCurrency(group.value)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAE4D7] dark:bg-[#272C22]">
                    <div
                      className="h-full rounded-full bg-[#2E3628] dark:bg-[#70946D]"
                      style={{ width: `${share}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[12px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums">
                    <span>
                      {group.skus} items · {formatNumber(group.units)} units
                    </span>
                    <span
                      className={
                        group.lowOrOut > 0
                          ? 'text-[#A16207] dark:text-[#E0B75E]'
                          : 'text-[#2E5A36] dark:text-[#7BC488]'
                      }
                    >
                      {group.lowOrOut > 0 ? `${group.lowOrOut} flagged` : 'Healthy'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#1D2019] text-[11.5px] font-semibold text-[#5C6055] dark:text-[#9A9E92]">
                  <th className="py-3 pl-5 pr-3">Category</th>
                  <th className="py-3 px-3 text-right">Items</th>
                  <th className="py-3 px-3 text-right">Units</th>
                  <th className="py-3 px-3 text-right">Valuation</th>
                  <th className="py-3 px-3">Share</th>
                  <th className="py-3 pl-3 pr-5 text-right">Alerts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] text-[13px]">
                {inventoryByCategory.map((group) => {
                  const share =
                    totalInventoryValue > 0
                      ? Math.round((group.value / totalInventoryValue) * 100)
                      : 0;
                  return (
                    <tr key={group.category} className="hover:bg-[#F8F5EE]/70 dark:hover:bg-[#1D2019]/70">
                      <td className="py-3 pl-5 pr-3 font-medium text-[#23281E] dark:text-[#F5F2EB]">
                        {group.category}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#6E7166] dark:text-[#9A9E92]">
                        {group.skus}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#23281E] dark:text-[#D7D4CA]">
                        {formatNumber(group.units)}
                      </td>
                      <td className="py-3 px-3 text-right font-medium tabular-nums text-[#23281E] dark:text-[#F5F2EB]">
                        {formatCurrency(group.value)}
                      </td>
                      <td className="py-3 px-3 w-[180px]">
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EAE4D7] dark:bg-[#272C22]">
                            <div
                              className="h-full rounded-full bg-[#2E3628] dark:bg-[#70946D]"
                              style={{ width: `${share}%` }}
                            />
                          </div>
                          <span className="w-9 text-right text-[12px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums">
                            {share}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right tabular-nums">
                        <span
                          className={`font-medium ${
                            group.lowOrOut > 0
                              ? 'text-[#A16207] dark:text-[#E0B75E]'
                              : 'text-[#2E5A36] dark:text-[#7BC488]'
                          }`}
                        >
                          {group.lowOrOut > 0 ? `${group.lowOrOut} flagged` : 'Healthy'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {activeTab === 'sales' && (
        <div
          key="tab-sales"
          className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] overflow-hidden animate-section-enter"
        >
          <div className="border-b border-[#EFEAE0] dark:border-[#272B22] px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                Sales Receipts & POS Ledger
              </h2>
              <p className="text-[11.5px] text-[#7D8075] dark:text-[#8E9285]">
                {filteredOrders.length} matching receipts
              </p>
            </div>
            <div className="flex items-center gap-2">
              {salesFilter && (
                <button
                  type="button"
                  onClick={() => setSalesFilter('')}
                  className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-2.5 py-1.5 text-[12px] font-medium text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA]"
                >
                  Clear Filter ({salesFilter})
                </button>
              )}
              <button
                type="button"
                onClick={() => setSalesReportOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4B483] bg-[#FAF4E8] px-3 py-1.5 text-[12px] font-semibold text-[#2C3327] hover:bg-[#F3E7D0] dark:border-[#6A5635] dark:bg-[#272217] dark:text-[#F0D5A8] dark:hover:bg-[#332C1E] transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileBarChart2 className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                <span>Sales reports</span>
              </button>
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3 py-1.5 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                <span>Scan QR</span>
              </button>
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-1.5">
              <div className="text-[13.5px] font-medium text-[#23281E] dark:text-[#F5F2EB]">
                {orders.length === 0
                  ? 'No POS sales receipts recorded yet'
                  : `No sales match "${salesFilter}"`}
              </div>
              <p className="text-[12px] text-[#7D8075] dark:text-[#8E9285]">
                Complete orders in the POS terminal to track sales volume and scan receipt QR codes.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#1D2019] text-[11.5px] font-semibold text-[#5C6055] dark:text-[#9A9E92]">
                    <th className="py-3 pl-5 pr-3">Receipt</th>
                    <th className="py-3 px-3">Customer</th>
                    <th className="py-3 px-3">Payment</th>
                    <th className="py-3 px-3 text-right">Items</th>
                    <th className="py-3 px-3 text-right">Total</th>
                    <th className="py-3 pl-3 pr-5 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] text-[13px]">
                  {filteredOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-[#F8F5EE]/70 dark:hover:bg-[#1D2019]/70">
                      <td className="py-3 pl-5 pr-3 font-mono text-[12px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                        {order.receiptNo}
                      </td>
                      <td className="py-3 px-3 font-medium text-[#23281E] dark:text-[#F5F2EB]">
                        {order.customerName}
                      </td>
                      <td className="py-3 px-3 text-[#5C6055] dark:text-[#B5BAAC]">
                        {order.paymentMethod}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#6E7166] dark:text-[#9A9E92]">
                        {order.items.reduce((s, i) => s + i.quantity, 0)}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold tabular-nums text-[#23281E] dark:text-[#F5F2EB]">
                        {formatCurrency(order.total)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right text-[12px] text-[#7D8075] dark:text-[#8E9285]">
                        {order.timestamp}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <QrScannerModal
        open={qrOpen}
        contextTitle="Sales Receipt & Notebook QR Scanner"
        helperText="Scan a physical notebook QR (NB-01), receipt number, or item code to filter the Sales report."
        placeholder="e.g., NB-01 or POS-1001"
        suggestions={orders.slice(0, 4).map((o) => ({ code: o.notebookId ?? o.receiptNo, label: o.customerName }))}
        onClose={() => setQrOpen(false)}
        onScanCode={(code) => {
          let cleaned = code.trim();
          const nbMatch = cleaned.match(/[?&#]nb=([^&#\s]+)/i);
          if (nbMatch?.[1]) {
            cleaned = decodeURIComponent(nbMatch[1]).trim();
          } else if (/^hl-nb:/i.test(cleaned)) {
            cleaned = cleaned.replace(/^hl-nb:/i, '').trim();
          }
          const normalized = cleaned.toLowerCase();
          const hasMatch = orders.some(
            (o) =>
              o.receiptNo.toLowerCase() === normalized ||
              (o.notebookId?.toLowerCase() === normalized) ||
              o.customerName.toLowerCase().includes(normalized) ||
              o.items.some((line) => line.sku.toLowerCase() === normalized)
          );
          setActiveTab('sales');
          setSalesFilter(cleaned);
          if (!hasMatch) {
            return {
              ok: false,
              message:
                orders.length === 0
                  ? 'Switched to Sales tab — no orders recorded in this session yet.'
                  : `No sales orders match "${cleaned}".`,
            };
          }
          return {
            ok: true,
            message: `Filtered Sales report for "${cleaned}".`,
            autoClose: true,
          };
        }}
      />
    </div>
  );
};
