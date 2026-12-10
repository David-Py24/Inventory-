import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, Download, FileText, Save, Trash2 } from 'lucide-react';
import {
  AccountRecord,
  InventoryItem,
  MonthlyCashFlow,
  ReportsSettings,
  ReportsStatusScope,
  ReportsTimelinePreset,
  SaleChannel,
  SaleRecord,
  WorkspaceSettings,
} from '../types';
import { TIMEFRAME_METRICS } from '../data/initialData';
import { downloadCsv, formatCurrency, formatNumber, getCurrencySymbol } from '../utils/format';
import {
  SalesReportConfig,
  getSaleIsoDate,
  resolveTimelineRange,
  toIsoDate,
} from '../utils/salesReportBuilder';
import { SalesReportGenerator } from '../components/SalesReportGenerator';
import { PageGuideButton } from '../components/PageGuideButton';
import { HeaderMoreMenu } from '../components/HeaderMoreMenu';
import { SortControl } from '../components/SortControl';

interface ReportsPageProps {
  accounts: AccountRecord[];
  inventory: InventoryItem[];
  monthlyCashFlow: MonthlyCashFlow[];
  sales: SaleRecord[];
  storeName?: string;
  settings?: WorkspaceSettings;
  onSaveSettings?: (next: WorkspaceSettings) => void;
  onPermanentlyDeleteSales?: (saleIds: string[]) => Promise<string[]>;
}

type ReportTab = 'financial' | 'expenses' | 'inventory' | 'sales';
type FinancialSortField = 'period' | 'income' | 'expenses' | 'net' | 'margin';
type ExpenseSortField = 'name' | 'percentage' | 'planned' | 'amount' | 'variance';
type InventoryReportSortField = 'category' | 'skus' | 'units' | 'value' | 'unitsSoldInRange' | 'cogsInRange' | 'lowOrOut';
type SalesReportSortField = 'date' | 'orderNumber' | 'customerName' | 'channel' | 'status' | 'total';
type SalesReportGroupBy = 'none' | 'channel' | 'status' | 'date';

export const ReportsPage: React.FC<ReportsPageProps> = ({
  accounts,
  inventory,
  monthlyCashFlow,
  sales,
  storeName = 'TallyLedger',
  settings,
  onSaveSettings,
  onPermanentlyDeleteSales,
}) => {
  const [activeTab, setActiveTab] = useState<ReportTab>('financial');
  const [showReportGenerator, setShowReportGenerator] = useState(false);
  const [activePoint, setActivePoint] = useState<{
    index: number;
    series: 'income' | 'net';
  } | null>(null);
  const [financialSort, setFinancialSort] = useState<{ field: FinancialSortField; dir: 'asc' | 'desc' }>({
    field: 'period',
    dir: 'asc',
  });
  const [expenseSort, setExpenseSort] = useState<{ field: ExpenseSortField; dir: 'asc' | 'desc' }>({
    field: 'amount',
    dir: 'desc',
  });
  const [inventorySort, setInventorySort] = useState<{ field: InventoryReportSortField; dir: 'asc' | 'desc' }>({
    field: 'value',
    dir: 'desc',
  });
  const [salesSort, setSalesSort] = useState<{ field: SalesReportSortField; dir: 'asc' | 'desc' }>({
    field: 'date',
    dir: 'desc',
  });
  const [salesGroupBy, setSalesGroupBy] = useState<SalesReportGroupBy>('none');

  const savedReports: ReportsSettings = useMemo(
    () => ({
      defaultTimeline: 'this_month',
      statusScope: 'all',
      channelFilter: 'All',
      includeInventoryMovement: true,
      ...settings?.reportsSettings,
    }),
    [settings?.reportsSettings]
  );

  const [timelinePreset, setTimelinePreset] = useState<ReportsTimelinePreset>(
    savedReports.defaultTimeline
  );
  const [customStart, setCustomStart] = useState<string>(
    savedReports.customStart ?? toIsoDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  );
  const [customEnd, setCustomEnd] = useState<string>(
    savedReports.customEnd ?? toIsoDate(new Date())
  );
  const [statusScope, setStatusScope] = useState<ReportsStatusScope>(savedReports.statusScope);
  const [channelFilter, setChannelFilter] = useState<'All' | SaleChannel>(
    savedReports.channelFilter
  );
  const [savedDefaultNotice, setSavedDefaultNotice] = useState(false);
  const [selectedSalesIds, setSelectedSalesIds] = useState<string[]>([]);
  const [confirmDeleteSales, setConfirmDeleteSales] = useState(false);
  const [deletingSales, setDeletingSales] = useState(false);
  const [deleteSalesError, setDeleteSalesError] = useState('');

  const permanentlyDeleteReportSales = async () => {
    if (!onPermanentlyDeleteSales || !selectedSalesIds.length) return;
    setDeletingSales(true);
    setDeleteSalesError('');
    try {
      await onPermanentlyDeleteSales(selectedSalesIds);
      setSelectedSalesIds([]);
      setConfirmDeleteSales(false);
    } catch (error) {
      setDeleteSalesError(error instanceof Error ? error.message : 'Could not permanently delete selected sales.');
    } finally { setDeletingSales(false); }
  };

  useEffect(() => {
    setTimelinePreset(savedReports.defaultTimeline);
    if (savedReports.customStart) setCustomStart(savedReports.customStart);
    if (savedReports.customEnd) setCustomEnd(savedReports.customEnd);
    setStatusScope(savedReports.statusScope);
    setChannelFilter(savedReports.channelFilter);
  }, [savedReports]);

  const resolvedRange = useMemo(
    () => resolveTimelineRange(timelinePreset, customStart, customEnd),
    [timelinePreset, customStart, customEnd]
  );

  const inventoryCostLookup = useMemo(() => {
    const byId = new Map<string, InventoryItem>();
    const bySku = new Map<string, InventoryItem>();
    inventory.forEach((item) => {
      byId.set(item.id, item);
      if (item.sku) bySku.set(item.sku.toLowerCase(), item);
    });
    return { byId, bySku };
  }, [inventory]);

  const filteredSales = useMemo(() => {
    return sales.filter((sale) => {
      if (sale.status === 'VOIDED' || sale.status === 'REFUNDED' || sale.status === 'Refunded') {
        return false;
      }
      if (statusScope === 'completed' && sale.status !== 'COMPLETED' && sale.status !== 'Completed') {
        return false;
      }
      if (channelFilter !== 'All' && sale.channel !== channelFilter) {
        return false;
      }
      const iso = getSaleIsoDate(sale);
      if (resolvedRange.startIso && iso < resolvedRange.startIso) return false;
      if (resolvedRange.endIso && iso > resolvedRange.endIso) return false;
      return true;
    });
  }, [sales, statusScope, channelFilter, resolvedRange]);

  const salesSummary = useMemo(() => {
    let completedTotal = 0;
    let openBalance = 0;
    let totalRevenue = 0;
    let totalCogs = 0;

    filteredSales.forEach((sale) => {
      const lineTotal = Math.max(0, sale.quantity * sale.unitPrice - (sale.discountAmount ?? 0));
      totalRevenue += lineTotal;
      if (sale.status === 'COMPLETED' || sale.status === 'Completed') {
        completedTotal += lineTotal;
      } else {
        openBalance += Math.max(0, lineTotal - (sale.amountPaid ?? 0));
      }
      const matchedItem =
        (sale.inventoryItemId && inventoryCostLookup.byId.get(sale.inventoryItemId)) ||
        (sale.sku && inventoryCostLookup.bySku.get(sale.sku.toLowerCase())) ||
        undefined;
      const unitCost =
        typeof sale.unitCostSnapshot === 'number' && sale.unitCostSnapshot > 0
          ? sale.unitCostSnapshot
          : matchedItem?.unitCost ?? 0;
      totalCogs += sale.quantity * unitCost;
    });

    return {
      completedTotal,
      openBalance,
      totalRevenue,
      totalCogs,
      grossProfit: totalRevenue - totalCogs,
      ordersCount: filteredSales.length,
    };
  }, [filteredSales, inventoryCostLookup]);

  const isTimelineDirty =
    timelinePreset !== savedReports.defaultTimeline ||
    statusScope !== savedReports.statusScope ||
    channelFilter !== savedReports.channelFilter ||
    (timelinePreset === 'custom' &&
      (customStart !== (savedReports.customStart ?? '') ||
        customEnd !== (savedReports.customEnd ?? '')));

  const handleSaveAsDefault = () => {
    if (!settings || !onSaveSettings) return;
    onSaveSettings({
      ...settings,
      reportsSettings: {
        ...savedReports,
        defaultTimeline: timelinePreset,
        ...(timelinePreset === 'custom' ? { customStart, customEnd } : {}),
        statusScope,
        channelFilter,
      },
    });
    setSavedDefaultNotice(true);
    window.setTimeout(() => setSavedDefaultNotice(false), 2000);
  };

  const financialSeries = useMemo<MonthlyCashFlow[]>(() => {
    if (filteredSales.length === 0 && monthlyCashFlow.length > 0) {
      return monthlyCashFlow;
    }

    const useDaily =
      timelinePreset === 'weekly' ||
      timelinePreset === 'this_month' ||
      timelinePreset === 'last_month' ||
      (timelinePreset === 'custom' &&
        resolvedRange.startIso &&
        resolvedRange.endIso &&
        (new Date(resolvedRange.endIso).getTime() - new Date(resolvedRange.startIso).getTime()) /
          86400000 <=
          45);

    const buckets = new Map<string, { label: string; income: number; expenses: number }>();
    const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    filteredSales.forEach((sale) => {
      const iso = getSaleIsoDate(sale);
      const key = useDaily ? iso : iso.slice(0, 7);
      const label = useDaily
        ? `${iso.slice(5, 7)}/${iso.slice(8, 10)}`
        : `${shortMonths[Math.max(0, Number(iso.slice(5, 7)) - 1)] ?? iso.slice(5, 7)} ${iso.slice(2, 4)}`;

      const lineTotal = Math.max(0, sale.quantity * sale.unitPrice - (sale.discountAmount ?? 0));
      const matchedItem =
        (sale.inventoryItemId && inventoryCostLookup.byId.get(sale.inventoryItemId)) ||
        (sale.sku && inventoryCostLookup.bySku.get(sale.sku.toLowerCase())) ||
        undefined;
      const unitCost =
        typeof sale.unitCostSnapshot === 'number' && sale.unitCostSnapshot > 0
          ? sale.unitCostSnapshot
          : matchedItem?.unitCost ?? 0;
      const cogs = sale.quantity * unitCost;

      const existing = buckets.get(key) ?? { label, income: 0, expenses: 0 };
      existing.income += lineTotal;
      existing.expenses += cogs;
      buckets.set(key, existing);
    });

    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => ({ month: v.label, income: v.income, expenses: v.expenses }));
  }, [filteredSales, monthlyCashFlow, timelinePreset, resolvedRange, inventoryCostLookup]);

  const financialStats = useMemo(() => {
    const totalIncome = financialSeries.reduce((sum, m) => sum + m.income, 0);
    const totalExpenses = financialSeries.reduce((sum, m) => sum + m.expenses, 0);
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
  }, [accounts, financialSeries]);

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
      {
        category: string;
        skus: number;
        units: number;
        value: number;
        lowOrOut: number;
        unitsSoldInRange: number;
        cogsInRange: number;
      }
    >();
    inventory.forEach((item) => {
      const existing = groups.get(item.category) ?? {
        category: item.category,
        skus: 0,
        units: 0,
        value: 0,
        lowOrOut: 0,
        unitsSoldInRange: 0,
        cogsInRange: 0,
      };
      existing.skus += 1;
      existing.units += item.quantity;
      existing.value += item.quantity * item.unitCost;
      if (item.quantity <= item.reorderPoint) existing.lowOrOut += 1;
      groups.set(item.category, existing);
    });

    filteredSales.forEach((sale) => {
      const matched =
        (sale.inventoryItemId && inventoryCostLookup.byId.get(sale.inventoryItemId)) ||
        (sale.sku && inventoryCostLookup.bySku.get(sale.sku.toLowerCase())) ||
        undefined;
      if (!matched) return;
      const group = groups.get(matched.category);
      if (!group) return;
      const unitCost =
        typeof sale.unitCostSnapshot === 'number' && sale.unitCostSnapshot > 0
          ? sale.unitCostSnapshot
          : matched.unitCost ?? 0;
      group.unitsSoldInRange += sale.quantity;
      group.cogsInRange += sale.quantity * unitCost;
    });

    return Array.from(groups.values()).sort((a, b) => b.value - a.value);
  }, [inventory, filteredSales, inventoryCostLookup]);

  const sortedFinancialSeries = useMemo(() => {
    if (financialSort.field === 'period') {
      return financialSort.dir === 'asc' ? financialSeries : [...financialSeries].reverse();
    }
    return [...financialSeries].sort((a, b) => {
      const netA = a.income - a.expenses;
      const netB = b.income - b.expenses;
      const marginA = a.income > 0 ? netA / a.income : 0;
      const marginB = b.income > 0 ? netB / b.income : 0;
      let cmp = 0;
      if (financialSort.field === 'income') cmp = a.income - b.income;
      else if (financialSort.field === 'expenses') cmp = a.expenses - b.expenses;
      else if (financialSort.field === 'net') cmp = netA - netB;
      else if (financialSort.field === 'margin') cmp = marginA - marginB;
      return financialSort.dir === 'asc' ? cmp : -cmp;
    });
  }, [financialSeries, financialSort]);

  const sortedExpenseCategories = useMemo(() => {
    return [...expenseCategories].sort((a, b) => {
      let cmp = 0;
      if (expenseSort.field === 'name') cmp = a.name.localeCompare(b.name);
      else if (expenseSort.field === 'percentage') cmp = a.percentage - b.percentage;
      else if (expenseSort.field === 'planned') cmp = a.planned - b.planned;
      else if (expenseSort.field === 'amount') cmp = a.amount - b.amount;
      else if (expenseSort.field === 'variance') cmp = a.variance - b.variance;
      return expenseSort.dir === 'asc' ? cmp : -cmp;
    });
  }, [expenseCategories, expenseSort]);

  const sortedInventoryByCategory = useMemo(() => {
    return [...inventoryByCategory].sort((a, b) => {
      let cmp = 0;
      if (inventorySort.field === 'category') cmp = a.category.localeCompare(b.category);
      else if (inventorySort.field === 'skus') cmp = a.skus - b.skus;
      else if (inventorySort.field === 'units') cmp = a.units - b.units;
      else if (inventorySort.field === 'value') cmp = a.value - b.value;
      else if (inventorySort.field === 'unitsSoldInRange') cmp = a.unitsSoldInRange - b.unitsSoldInRange;
      else if (inventorySort.field === 'cogsInRange') cmp = a.cogsInRange - b.cogsInRange;
      else if (inventorySort.field === 'lowOrOut') cmp = a.lowOrOut - b.lowOrOut;
      return inventorySort.dir === 'asc' ? cmp : -cmp;
    });
  }, [inventoryByCategory, inventorySort]);

  const sortedFilteredSales = useMemo(() => {
    const getGroupValue = (sale: SaleRecord) => {
      if (salesGroupBy === 'channel') return sale.channel;
      if (salesGroupBy === 'status') return sale.status;
      if (salesGroupBy === 'date') return getSaleIsoDate(sale);
      return '';
    };

    return [...filteredSales].sort((a, b) => {
      if (salesGroupBy !== 'none') {
        const groupCmp =
          salesGroupBy === 'date'
            ? getGroupValue(b).localeCompare(getGroupValue(a))
            : getGroupValue(a).localeCompare(getGroupValue(b));
        if (groupCmp !== 0) return groupCmp;
      }
      let cmp = 0;
      if (salesSort.field === 'date') cmp = getSaleIsoDate(a).localeCompare(getSaleIsoDate(b));
      else if (salesSort.field === 'orderNumber') cmp = a.orderNumber.localeCompare(b.orderNumber);
      else if (salesSort.field === 'customerName') cmp = a.customerName.localeCompare(b.customerName);
      else if (salesSort.field === 'channel') cmp = a.channel.localeCompare(b.channel);
      else if (salesSort.field === 'status') cmp = a.status.localeCompare(b.status);
      else if (salesSort.field === 'total') {
        const totalA = Math.max(0, a.quantity * a.unitPrice - (a.discountAmount ?? 0));
        const totalB = Math.max(0, b.quantity * b.unitPrice - (b.discountAmount ?? 0));
        cmp = totalA - totalB;
      }
      return salesSort.dir === 'asc' ? cmp : -cmp;
    });
  }, [filteredSales, salesSort, salesGroupBy]);

  const totalInventoryValue = useMemo(
    () => inventory.reduce((sum, i) => sum + i.quantity * i.unitCost, 0),
    [inventory]
  );

  const handleExportReport = () => {
    if (activeTab === 'financial') {
      downloadCsv(
        'tallyledger-cashflow-report.csv',
        ['Period', 'Income', 'COGS / Outflow', 'Net Cash Flow', 'Margin %'],
        sortedFinancialSeries.map((m) => {
          const net = m.income - m.expenses;
          const rate = m.income > 0 ? ((net / m.income) * 100).toFixed(1) : '0.0';
          return [m.month, m.income.toFixed(2), m.expenses.toFixed(2), net.toFixed(2), `${rate}%`];
        })
      );
    } else if (activeTab === 'expenses') {
      downloadCsv(
        'tallyledger-expense-variance.csv',
        ['Category', 'Planned', 'Actual', 'Variance', 'Share %', 'Status'],
        sortedExpenseCategories.map((c) => [
          c.name,
          c.planned.toFixed(2),
          c.amount.toFixed(2),
          c.variance.toFixed(2),
          `${c.percentage}%`,
          c.status,
        ])
      );
    } else if (activeTab === 'sales') {
      downloadCsv(
        'tallyledger-sales-report.csv',
        ['Order', 'Date', 'Channel', 'Customer', 'Item', 'Qty', 'Unit Price', 'Status', 'Total'],
        sortedFilteredSales.map((s) => [
          s.orderNumber,
          getSaleIsoDate(s),
          s.channel,
          s.customerName,
          s.itemName,
          s.quantity,
          s.unitPrice.toFixed(2),
          s.status,
          Math.max(0, s.quantity * s.unitPrice - (s.discountAmount ?? 0)).toFixed(2),
        ])
      );
    } else {
      downloadCsv(
        'tallyledger-inventory-valuation.csv',
        savedReports.includeInventoryMovement
          ? ['Category', 'SKUs', 'Total Units', 'Asset Value', 'Units Sold (Range)', 'COGS (Range)', 'Reorder Alerts']
          : ['Category', 'SKUs', 'Total Units', 'Asset Value', 'Reorder Alerts'],
        sortedInventoryByCategory.map((g) =>
          savedReports.includeInventoryMovement
            ? [
                g.category,
                g.skus,
                g.units,
                g.value.toFixed(2),
                g.unitsSoldInRange,
                g.cogsInRange.toFixed(2),
                g.lowOrOut,
              ]
            : [g.category, g.skus, g.units, g.value.toFixed(2), g.lowOrOut]
        )
      );
    }
  };

  const chartW = 720;
  const chartH = 200;
  const padL = 48;
  const padR = 26;
  const padT = 16;
  const padB = 26;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const rawMax = Math.max(
    100,
    ...financialSeries.map((m) => Math.max(m.income, m.income - m.expenses))
  );
  const tickStep = Math.max(100, Math.ceil(rawMax / 3 / 100) * 100);
  const maxVal = tickStep * 3;
  const yTicks = [0, tickStep, tickStep * 2, maxVal];

  const pointsIncome = financialSeries
    .map((m, idx) => {
      const x =
        financialSeries.length === 1
          ? padL + plotW / 2
          : padL + (idx / Math.max(1, financialSeries.length - 1)) * plotW;
      const y = padT + plotH - (m.income / maxVal) * plotH;
      return `${x},${y}`;
    })
    .join(' ');

  const pointsNet = financialSeries
    .map((m, idx) => {
      const net = Math.max(0, m.income - m.expenses);
      const x =
        financialSeries.length === 1
          ? padL + plotW / 2
          : padL + (idx / Math.max(1, financialSeries.length - 1)) * plotW;
      const y = padT + plotH - (net / maxVal) * plotH;
      return `${x},${y}`;
    })
    .join(' ');

  const reportGeneratorInitialConfig = useMemo<Partial<SalesReportConfig>>(() => {
    const base: Partial<SalesReportConfig> = {
      channelFilter,
      statusScope,
      ...(savedReports.accentColor ? { accentColor: savedReports.accentColor } : {}),
      ...(savedReports.titlePrefix ? { titlePrefix: savedReports.titlePrefix } : {}),
      ...(savedReports.websiteLabel ? { websiteLabel: savedReports.websiteLabel } : {}),
    };
    if (timelinePreset === 'weekly' && resolvedRange.startIso) {
      base.periodType = 'weekly';
      base.weekStart = resolvedRange.startIso;
      if (!savedReports.titlePrefix) base.titlePrefix = 'WEEKLY';
    } else if ((timelinePreset === 'this_month' || timelinePreset === 'last_month') && resolvedRange.startIso) {
      base.periodType = 'monthly';
      base.monthValue = resolvedRange.startIso.slice(0, 7);
      if (!savedReports.titlePrefix) base.titlePrefix = 'MONTHLY';
    } else if (timelinePreset === 'quarter' && resolvedRange.startIso) {
      const m = Number(resolvedRange.startIso.slice(5, 7)) - 1;
      base.periodType = 'quarterly';
      base.quarter = (Math.floor(m / 3) + 1) as 1 | 2 | 3 | 4;
      base.year = Number(resolvedRange.startIso.slice(0, 4));
      if (!savedReports.titlePrefix) base.titlePrefix = 'QUARTERLY';
    } else if (timelinePreset === 'ytd') {
      base.periodType = 'annual';
      base.year = new Date().getFullYear();
      if (!savedReports.titlePrefix) base.titlePrefix = 'ANNUAL';
    } else if (resolvedRange.startIso && resolvedRange.endIso) {
      base.periodType = 'custom';
      base.customStart = resolvedRange.startIso;
      base.customEnd = resolvedRange.endIso;
      if (!savedReports.titlePrefix) base.titlePrefix = 'CUSTOM';
    }
    return base;
  }, [timelinePreset, resolvedRange, channelFilter, statusScope, savedReports]);

  if (showReportGenerator) {
    return (
      <SalesReportGenerator
        sales={sales}
        inventory={inventory}
        storeName={storeName}
        initialConfig={reportGeneratorInitialConfig}
        onClose={() => setShowReportGenerator(false)}
      />
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <h1 className="font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E]">
            Reports
          </h1>
          <PageGuideButton pageId="reports" />
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
          <div
            role="tablist"
            aria-label="Report sections"
            className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#EAE4D7] p-1"
          >
            {(
              [
                { id: 'financial', label: 'Financial' },
                { id: 'expenses', label: 'Expenses' },
                { id: 'inventory', label: 'Inventory' },
                { id: 'sales', label: 'Sales' },
              ] as { id: ReportTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs'
                    : 'text-[#6E7166] hover:text-[#23281E]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <HeaderMoreMenu
            ariaLabel="More report actions"
            items={[
              {
                id: 'sales-report-pdf',
                label: 'Sales Report PDF',
                icon: <FileText className="h-3.5 w-3.5 text-[#9B7849]" />,
                onClick: () => setShowReportGenerator(true),
              },
              {
                id: 'export-csv',
                label: 'Download spreadsheet (CSV)',
                icon: <Download className="h-3.5 w-3.5 text-[#6E7166]" />,
                onClick: handleExportReport,
                dividerBefore: true,
              },
            ]}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#5C6055]">
            <Calendar className="h-3.5 w-3.5 text-[#9B7849]" />
            Timeline
          </span>
          <select
            aria-label="Report timeline range"
            value={timelinePreset}
            onChange={(e) => setTimelinePreset(e.target.value as ReportsTimelinePreset)}
            className="rounded-lg border border-[#DDD6C7] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#23281E] focus:border-[#B89260] focus:outline-none"
          >
            <option value="weekly">This Week</option>
            <option value="this_month">This Month</option>
            <option value="last_month">Last Month</option>
            <option value="quarter">This Quarter</option>
            <option value="ytd">Year to Date</option>
            <option value="all_time">All Time</option>
            <option value="custom">Custom Range</option>
          </select>

          {timelinePreset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                aria-label="Custom start date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-[#DDD6C7] bg-white px-2 py-1 text-[12px] text-[#23281E]"
              />
              <span className="text-[11.5px] text-[#7D8075]">to</span>
              <input
                type="date"
                aria-label="Custom end date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-[#DDD6C7] bg-white px-2 py-1 text-[12px] text-[#23281E]"
              />
            </div>
          )}

          <select
            aria-label="Filter by sales channel"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'All' | SaleChannel)}
            className="rounded-lg border border-[#DDD6C7] bg-white px-2.5 py-1.5 text-[12px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
          >
            <option value="All">All Channels</option>
            <option value="In-Store">In-Store</option>
            <option value="POS">POS</option>
            <option value="Online">Online</option>
            <option value="Wholesale">Wholesale</option>
          </select>

          <select
            aria-label="Filter by order status scope"
            value={statusScope}
            onChange={(e) => setStatusScope(e.target.value as ReportsStatusScope)}
            className="rounded-lg border border-[#DDD6C7] bg-white px-2.5 py-1.5 text-[12px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
          >
            <option value="all">All Active Orders</option>
            <option value="completed">Completed Only</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'financial' && (
            <SortControl
              ariaLabel="Sort financial statement"
              sortField={financialSort.field}
              sortDir={financialSort.dir}
              onChangeField={(field) => setFinancialSort({ field, dir: field === 'period' ? 'asc' : 'desc' })}
              onToggleDir={() => setFinancialSort((prev) => ({ ...prev, dir: prev.dir === 'asc' ? 'desc' : 'asc' }))}
              options={[
                { value: 'period', label: 'Period' },
                { value: 'income', label: 'Income' },
                { value: 'expenses', label: 'COGS / Outflow' },
                { value: 'net', label: 'Net Cash' },
                { value: 'margin', label: 'Margin %' },
              ]}
            />
          )}
          {activeTab === 'expenses' && (
            <SortControl
              ariaLabel="Sort expenses"
              sortField={expenseSort.field}
              sortDir={expenseSort.dir}
              onChangeField={(field) => setExpenseSort({ field, dir: field === 'name' ? 'asc' : 'desc' })}
              onToggleDir={() => setExpenseSort((prev) => ({ ...prev, dir: prev.dir === 'asc' ? 'desc' : 'asc' }))}
              options={[
                { value: 'name', label: 'Category' },
                { value: 'amount', label: 'Actual' },
                { value: 'planned', label: 'Planned' },
                { value: 'variance', label: 'Variance' },
                { value: 'percentage', label: 'Share %' },
              ]}
            />
          )}
          {activeTab === 'inventory' && (
            <SortControl
              ariaLabel="Sort inventory report"
              sortField={inventorySort.field}
              sortDir={inventorySort.dir}
              onChangeField={(field) => setInventorySort({ field, dir: field === 'category' ? 'asc' : 'desc' })}
              onToggleDir={() => setInventorySort((prev) => ({ ...prev, dir: prev.dir === 'asc' ? 'desc' : 'asc' }))}
              options={[
                { value: 'category', label: 'Category' },
                { value: 'value', label: 'Valuation' },
                { value: 'units', label: 'Units' },
                { value: 'skus', label: 'SKUs' },
                ...(savedReports.includeInventoryMovement
                  ? [
                      { value: 'unitsSoldInRange' as const, label: 'Sold (Range)' },
                      { value: 'cogsInRange' as const, label: 'COGS (Range)' },
                    ]
                  : []),
                { value: 'lowOrOut', label: 'Alerts' },
              ]}
            />
          )}
          {activeTab === 'sales' && (
            <SortControl
              ariaLabel="Sort sales report"
              sortField={salesSort.field}
              sortDir={salesSort.dir}
              onChangeField={(field) =>
                setSalesSort({
                  field,
                  dir: field === 'date' || field === 'total' || field === 'orderNumber' ? 'desc' : 'asc',
                })
              }
              onChangeDir={(dir) => setSalesSort((prev) => ({ ...prev, dir }))}
              onToggleDir={() => setSalesSort((prev) => ({ ...prev, dir: prev.dir === 'asc' ? 'desc' : 'asc' }))}
              groupBy={salesGroupBy}
              onChangeGroupBy={(next) => setSalesGroupBy(next)}
              groupOptions={[
                { value: 'none', label: 'None' },
                { value: 'channel', label: 'Channel' },
                { value: 'status', label: 'Status' },
                { value: 'date', label: 'Date' },
              ]}
              options={[
                { value: 'date', label: 'Date' },
                { value: 'orderNumber', label: 'Order #' },
                { value: 'customerName', label: 'Customer' },
                { value: 'channel', label: 'Channel' },
                { value: 'status', label: 'Status' },
                { value: 'total', label: 'Total' },
              ]}
            />
          )}
          <span className="rounded-md bg-[#EFEAE0] px-2 py-1 text-[11px] font-medium text-[#5C6055] tabular-nums">
            {resolvedRange.label}
          </span>
          {onSaveSettings && settings && (isTimelineDirty || savedDefaultNotice) && (
            <button
              type="button"
              onClick={handleSaveAsDefault}
              aria-label={savedDefaultNotice ? 'Saved as default' : 'Save as default'}
              title={savedDefaultNotice ? 'Saved as default' : 'Save as default'}
              className="inline-flex items-center justify-center rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] p-2 text-[#2C3327] hover:bg-[#EFE9DC] transition-colors"
            >
              {savedDefaultNotice ? (
                <Check className="h-3.5 w-3.5 text-[#2E5A36]" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Period Income
          </div>
          <div className="mt-1.5 sm:mt-2 text-[19px] sm:text-[25px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {formatCurrency(financialStats.totalIncome)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">{resolvedRange.label}</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Period COGS / Outflow
          </div>
          <div className="mt-1.5 sm:mt-2 text-[19px] sm:text-[25px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {formatCurrency(financialStats.totalExpenses)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">cost &amp; outflow</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Net Retained
          </div>
          <div className="mt-1.5 sm:mt-2 text-[19px] sm:text-[25px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {formatCurrency(financialStats.netSavings)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075] tabular-nums">
            {financialStats.savingsRate}% margin
          </div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Total Assets
          </div>
          <div className="mt-1.5 sm:mt-2 text-[19px] sm:text-[25px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {formatCurrency(financialStats.netWorth + totalInventoryValue)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">net worth + stock</div>
        </div>
      </div>

      {activeTab === 'financial' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="text-[13px] font-semibold text-[#23281E]">
                Income & Net Savings Trend
              </h2>
              <div className="flex items-center gap-4 text-[11.5px] shrink-0">
                <span className="flex items-center gap-1.5 text-[#2E3328]">
                  <span className="h-2.5 w-2.5 rounded-[2px] bg-[#2E3628]" />
                  Income
                </span>
                <span className="flex items-center gap-1.5 text-[#2E3328]">
                  <span className="h-2.5 w-2.5 rounded-[2px] bg-[#B5915F]" />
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
                {yTicks.map((tick) => {
                  const y = padT + plotH - (tick / maxVal) * plotH;
                  return (
                    <g key={tick}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={chartW - padR}
                        y2={y}
                        stroke="#EFEAE0"
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-[#6E7166] text-[10.5px] tabular-nums"
                      >
                        {tick === 0
                          ? `${getCurrencySymbol()}0`
                          : tick >= 1000
                            ? `${getCurrencySymbol()}${(tick / 1000).toFixed(tick % 1000 === 0 ? 0 : 1)}K`
                            : `${getCurrencySymbol()}${tick}`}
                      </text>
                    </g>
                  );
                })}

                {activePoint && financialSeries[activePoint.index] && (
                  <line
                    x1={
                      financialSeries.length === 1
                        ? padL + plotW / 2
                        : padL +
                          (activePoint.index / Math.max(1, financialSeries.length - 1)) * plotW
                    }
                    y1={padT}
                    x2={
                      financialSeries.length === 1
                        ? padL + plotW / 2
                        : padL +
                          (activePoint.index / Math.max(1, financialSeries.length - 1)) * plotW
                    }
                    y2={padT + plotH}
                    stroke="#D6CEBE"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                )}

                {financialSeries.length > 1 && (
                  <>
                    <polyline
                      fill="none"
                      stroke="#2E3628"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      points={pointsIncome}
                    />
                    <polyline
                      fill="none"
                      stroke="#B5915F"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      points={pointsNet}
                    />
                  </>
                )}

                {financialSeries.map((m, idx) => {
                  const x =
                    financialSeries.length === 1
                      ? padL + plotW / 2
                      : padL + (idx / Math.max(1, financialSeries.length - 1)) * plotW;
                  const yInc = padT + plotH - (m.income / maxVal) * plotH;
                  const yNet = padT + plotH - (Math.max(0, m.income - m.expenses) / maxVal) * plotH;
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
                          activePoint?.index === idx ? 'fill-[#23281E]' : 'fill-[#6E7166]'
                        }`}
                      >
                        {m.month}
                      </text>

                      {isIncActive && (
                        <circle
                          cx={x}
                          cy={yInc}
                          r={8.5}
                          fill="#2E3628"
                          fillOpacity={0.14}
                          className="pointer-events-none"
                        />
                      )}
                      <circle
                        cx={x}
                        cy={yInc}
                        r={isIncActive ? 5.5 : 4}
                        fill="#2E3628"
                        className="pointer-events-none transition-all duration-150"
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
                          fill="#B5915F"
                          fillOpacity={0.2}
                          className="pointer-events-none"
                        />
                      )}
                      <circle
                        cx={x}
                        cy={yNet}
                        r={isNetActive ? 5.5 : 4}
                        fill="#B5915F"
                        className="pointer-events-none transition-all duration-150"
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

              {activePoint && financialSeries[activePoint.index] && (() => {
                const item = financialSeries[activePoint.index];
                const net = item.income - item.expenses;
                const margin = item.income > 0 ? ((net / item.income) * 100).toFixed(1) : '0.0';
                const dotX =
                  financialSeries.length === 1
                    ? padL + plotW / 2
                    : padL +
                      (activePoint.index / Math.max(1, financialSeries.length - 1)) * plotW;
                const dotY =
                  activePoint.series === 'income'
                    ? padT + plotH - (item.income / maxVal) * plotH
                    : padT + plotH - (Math.max(0, net) / maxVal) * plotH;

                const leftPct = (dotX / chartW) * 100;
                const topPct = (dotY / chartH) * 100;
                const placeLeft = activePoint.index >= Math.max(2, Math.floor(financialSeries.length / 2));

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
                    className="pointer-events-none absolute z-20 w-[184px] rounded-lg border border-[#DDD6C7] bg-[#FCFBF8]/95 px-3 py-2.5 shadow-md backdrop-blur-[2px]"
                  >
                    <div className="flex items-baseline justify-between border-b border-[#EFEAE0] pb-1.5 mb-1.5">
                      <span className="text-[11.5px] font-semibold text-[#23281E]">
                        {item.month}
                      </span>
                      <span className="text-[11px] font-medium text-[#6E7166] tabular-nums">
                        {margin}% margin
                      </span>
                    </div>

                    <div className="space-y-1 text-[11.5px] tabular-nums">
                      <div
                        className={`flex items-center justify-between ${
                          activePoint.series === 'income'
                            ? 'font-semibold text-[#23281E]'
                            : 'text-[#5C6055]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-[2px] bg-[#2E3628]" />
                          Income
                        </span>
                        <span>{formatCurrency(item.income)}</span>
                      </div>

                      <div className="flex items-center justify-between text-[#6E7166]">
                        <span className="pl-3.5">Expenses</span>
                        <span>{formatCurrency(item.expenses)}</span>
                      </div>

                      <div
                        className={`flex items-center justify-between pt-0.5 border-t border-[#F4F0E6] ${
                          activePoint.series === 'net'
                            ? 'font-semibold text-[#23281E]'
                            : 'text-[#5C6055]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-[2px] bg-[#B5915F]" />
                          Net Cash
                        </span>
                        <span className="text-[#2E5A36] font-semibold">
                          {formatCurrency(net)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] overflow-hidden">
            <div className="border-b border-[#EFEAE0] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-[#23281E]">
                Period Statement
              </h2>
              <span className="text-[11.5px] text-[#7D8075]">{resolvedRange.label}</span>
            </div>

            <div className="divide-y divide-[#EFEAE0] md:hidden">
              {sortedFinancialSeries.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#7D8075]">
                  No cash-flow or sales activity in this timeline range.
                </div>
              ) : (
                sortedFinancialSeries.map((m) => {
                  const net = m.income - m.expenses;
                  const margin = m.income > 0 ? ((net / m.income) * 100).toFixed(1) : '0.0';
                  return (
                    <div key={m.month} className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-medium text-[14px] text-[#23281E]">{m.month}</div>
                        <div className="text-[12px] text-[#6E7166] tabular-nums">
                          In {formatCurrency(m.income, { maximumFractionDigits: 0 })} · Out{' '}
                          {formatCurrency(m.expenses, { maximumFractionDigits: 0 })}
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-semibold text-[14px] text-[#2E5A36]">
                          {formatCurrency(net)}
                        </div>
                        <div className="text-[11.5px] text-[#7D8075]">{margin}% margin</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] text-[11.5px] font-semibold text-[#5C6055]">
                    <th className="py-3 pl-5 pr-3">Period</th>
                    <th className="py-3 px-3 text-right">Income</th>
                    <th className="py-3 px-3 text-right">COGS / Outflow</th>
                    <th className="py-3 px-3 text-right">Net Cash Flow</th>
                    <th className="py-3 pl-3 pr-5 text-right">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0] text-[13px]">
                  {sortedFinancialSeries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-[#7D8075]">
                        No cash-flow or sales activity in this timeline range.
                      </td>
                    </tr>
                  ) : (
                    sortedFinancialSeries.map((m) => {
                      const net = m.income - m.expenses;
                      const margin = m.income > 0 ? ((net / m.income) * 100).toFixed(1) : '0.0';
                      return (
                        <tr key={m.month} className="hover:bg-[#F8F5EE]/70">
                          <td className="py-3 pl-5 pr-3 font-medium text-[#23281E]">{m.month}</td>
                          <td className="py-3 px-3 text-right tabular-nums text-[#23281E]">
                            {formatCurrency(m.income)}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-[#6E7166]">
                            {formatCurrency(m.expenses)}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold tabular-nums text-[#2E5A36]">
                            {formatCurrency(net)}
                          </td>
                          <td className="py-3 pl-3 pr-5 text-right tabular-nums text-[#23281E]">
                            {margin}%
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[#E6E0D3] bg-[#F8F5EE] text-[13px] font-semibold text-[#23281E]">
                    <td className="py-3 pl-5 pr-3">Period Total</td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatCurrency(financialStats.totalIncome)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatCurrency(financialStats.totalExpenses)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#2E5A36]">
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
        </div>
      )}

      {activeTab === 'expenses' && (
        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] overflow-hidden">
          <div className="border-b border-[#EFEAE0] px-4 sm:px-5 py-3.5">
            <h2 className="text-[13px] font-semibold text-[#23281E]">
              Budget vs. Actual Spend
            </h2>
          </div>

          <div className="divide-y divide-[#EFEAE0] md:hidden">
            {sortedExpenseCategories.map((cat) => (
              <div key={cat.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-medium text-[14px] text-[#23281E]">
                    <span
                      className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span>{cat.name}</span>
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#6E7166] tabular-nums">
                    Planned {formatCurrency(cat.planned, { maximumFractionDigits: 0 })} · {cat.percentage}%
                  </div>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <div className="font-semibold text-[14px] text-[#23281E]">
                    {formatCurrency(cat.amount)}
                  </div>
                  <div
                    className={`text-[11.5px] font-medium ${
                      cat.variance >= 0 ? 'text-[#2E5A36]' : 'text-[#B91C1C]'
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
                <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] text-[11.5px] font-semibold text-[#5C6055]">
                  <th className="py-3 pl-5 pr-3">Category</th>
                  <th className="py-3 px-3 text-right">Share</th>
                  <th className="py-3 px-3 text-right">Planned</th>
                  <th className="py-3 px-3 text-right">Actual</th>
                  <th className="py-3 px-3 text-right">Variance</th>
                  <th className="py-3 pl-3 pr-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0] text-[13px]">
                {sortedExpenseCategories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-[#F8F5EE]/70">
                    <td className="py-3 pl-5 pr-3 font-medium text-[#23281E]">
                      <span className="inline-flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 rounded-[2px]"
                          style={{ backgroundColor: cat.color }}
                        />
                        {cat.name}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#6E7166]">
                      {cat.percentage}%
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#23281E]">
                      {formatCurrency(cat.planned)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-medium text-[#23281E]">
                      {formatCurrency(cat.amount)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right tabular-nums font-medium ${
                        cat.variance >= 0 ? 'text-[#2E5A36]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {cat.variance >= 0 ? '+' : ''}
                      {formatCurrency(cat.variance)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right text-[12.5px] font-medium">
                      <span className={cat.variance >= 0 ? 'text-[#2E5A36]' : 'text-[#B91C1C]'}>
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
        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] overflow-hidden">
          <div className="border-b border-[#EFEAE0] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-[#23281E]">
              Valuation by Category
            </h2>
            <span className="text-[12px] text-[#6E7166] tabular-nums">
              {formatCurrency(totalInventoryValue)}
            </span>
          </div>

          <div className="divide-y divide-[#EFEAE0] md:hidden">
            {sortedInventoryByCategory.map((group) => {
              const share =
                totalInventoryValue > 0
                  ? Math.round((group.value / totalInventoryValue) * 100)
                  : 0;
              return (
                <div key={group.category} className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[14px] text-[#23281E]">{group.category}</span>
                    <span className="font-semibold text-[14px] text-[#23281E] tabular-nums">
                      {formatCurrency(group.value)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAE4D7]">
                    <div
                      className="h-full rounded-full bg-[#2E3628]"
                      style={{ width: `${share}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[12px] text-[#6E7166] tabular-nums">
                    <span>
                      {group.skus} SKUs · {formatNumber(group.units)} units
                      {savedReports.includeInventoryMovement
                        ? ` · ${formatNumber(group.unitsSoldInRange)} sold`
                        : ''}
                    </span>
                    <span className={group.lowOrOut > 0 ? 'text-[#A16207]' : 'text-[#2E5A36]'}>
                      {group.lowOrOut > 0 ? `${group.lowOrOut} flagged` : 'Nominal'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] text-[11.5px] font-semibold text-[#5C6055]">
                  <th className="py-3 pl-5 pr-3">
                    {settings?.inventoryColumnLabels?.category?.trim() || 'Category'}
                  </th>
                  <th className="py-3 px-3 text-right">SKUs</th>
                  <th className="py-3 px-3 text-right">
                    {settings?.inventoryColumnLabels?.quantity?.trim() || 'Units'}
                  </th>
                  <th className="py-3 px-3 text-right">
                    {settings?.inventoryColumnLabels?.totalValue?.trim() || 'Valuation'}
                  </th>
                  {savedReports.includeInventoryMovement && (
                    <>
                      <th className="py-3 px-3 text-right">Sold (Range)</th>
                      <th className="py-3 px-3 text-right">COGS (Range)</th>
                    </>
                  )}
                  <th className="py-3 px-3">Share</th>
                  <th className="py-3 pl-3 pr-5 text-right">Alerts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0] text-[13px]">
                {sortedInventoryByCategory.map((group) => {
                  const share =
                    totalInventoryValue > 0
                      ? Math.round((group.value / totalInventoryValue) * 100)
                      : 0;
                  return (
                    <tr key={group.category} className="hover:bg-[#F8F5EE]/70">
                      <td className="py-3 pl-5 pr-3 font-medium text-[#23281E]">
                        {group.category}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#6E7166]">
                        {group.skus}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#23281E]">
                        {formatNumber(group.units)}
                      </td>
                      <td className="py-3 px-3 text-right font-medium tabular-nums text-[#23281E]">
                        {formatCurrency(group.value)}
                      </td>
                      {savedReports.includeInventoryMovement && (
                        <>
                          <td className="py-3 px-3 text-right tabular-nums text-[#23281E]">
                            {formatNumber(group.unitsSoldInRange)}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-[#6E7166]">
                            {formatCurrency(group.cogsInRange)}
                          </td>
                        </>
                      )}
                      <td className="py-3 px-3 w-[180px]">
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EAE4D7]">
                            <div
                              className="h-full rounded-full bg-[#2E3628]"
                              style={{ width: `${share}%` }}
                            />
                          </div>
                          <span className="w-9 text-right text-[12px] text-[#6E7166] tabular-nums">
                            {share}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right tabular-nums">
                        <span
                          className={`font-medium ${
                            group.lowOrOut > 0 ? 'text-[#A16207]' : 'text-[#2E5A36]'
                          }`}
                        >
                          {group.lowOrOut > 0 ? `${group.lowOrOut} flagged` : 'Nominal'}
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
        <div className="space-y-4">
          {onPermanentlyDeleteSales && selectedSalesIds.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E8C9C3] bg-[#F9ECE9] px-3.5 py-2.5 text-xs"><span>{selectedSalesIds.length} report rows selected</span><div className="flex gap-2"><button type="button" onClick={() => { setDeleteSalesError(''); setConfirmDeleteSales(true); }} className="inline-flex items-center gap-1.5 rounded border border-[#E8C9C3] bg-white px-3 py-1.5 font-semibold text-[#8C3A2B]"><Trash2 className="h-3.5 w-3.5" />Delete permanently</button><button type="button" onClick={() => setSelectedSalesIds([])} className="px-2 py-1.5 text-[#6E7166]">Clear</button></div></div>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4">
              <div className="text-xs font-semibold text-[#6E7166]">Completed sales</div>
              <div className="mt-2 text-xl font-semibold text-[#23281E] tabular-nums">
                {formatCurrency(salesSummary.completedTotal)}
              </div>
            </div>
            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4">
              <div className="text-xs font-semibold text-[#6E7166]">Open balance</div>
              <div className="mt-2 text-xl font-semibold text-[#23281E] tabular-nums">
                {formatCurrency(salesSummary.openBalance)}
              </div>
            </div>
            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4">
              <div className="text-xs font-semibold text-[#6E7166]">Gross profit (est.)</div>
              <div className="mt-2 text-xl font-semibold text-[#2E5A36] tabular-nums">
                {formatCurrency(salesSummary.grossProfit)}
              </div>
              <div className="mt-1 text-[11px] text-[#7D8075] tabular-nums">
                COGS {formatCurrency(salesSummary.totalCogs)}
              </div>
            </div>
            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4">
              <div className="text-xs font-semibold text-[#6E7166]">Recorded orders</div>
              <div className="mt-2 text-xl font-semibold text-[#23281E] tabular-nums">
                {formatNumber(salesSummary.ordersCount)}
              </div>
              <div className="mt-1 text-[11px] text-[#7D8075]">{resolvedRange.label}</div>
            </div>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[#E6E0D3] bg-[#FCFBF8]">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8F5EE] text-xs text-[#6E7166]">
                <tr>
                  {onPermanentlyDeleteSales && <th className="px-3 py-3"><input aria-label="Select all visible report sales" type="checkbox" checked={filteredSales.length > 0 && filteredSales.every((sale) => selectedSalesIds.includes(sale.id))} onChange={(event) => setSelectedSalesIds(event.target.checked ? filteredSales.map((sale) => sale.id) : [])} /></th>}
                  <th className="px-4 py-3">Order</th>
                  {settings?.salesFieldVisibility?.date !== false && <th className="px-4 py-3">Date</th>}
                  {settings?.salesFieldVisibility?.customerName !== false && <th className="px-4 py-3">Customer</th>}
                  {settings?.salesFieldVisibility?.channel !== false && <th className="px-4 py-3">Channel</th>}
                  {settings?.salesFieldVisibility?.inventoryItem !== false && <th className="px-4 py-3">Item</th>}
                  {settings?.salesFieldVisibility?.status !== false && <th className="px-4 py-3">Status</th>}
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {sortedFilteredSales.length === 0 ? (
                  <tr>
                    <td colSpan={onPermanentlyDeleteSales ? 8 : 7} className="px-4 py-8 text-center text-xs text-[#7D8075]">
                      No sales match the selected timeline and filters.
                    </td>
                  </tr>
                ) : (
                  sortedFilteredSales.map((sale, idx) => {
                    const getLabel = (entry: SaleRecord) =>
                      salesGroupBy === 'channel'
                        ? entry.channel
                        : salesGroupBy === 'status'
                          ? entry.status
                          : salesGroupBy === 'date'
                            ? getSaleIsoDate(entry)
                            : '';
                    const groupLabel = getLabel(sale);
                    const prevGroupLabel = idx > 0 ? getLabel(sortedFilteredSales[idx - 1]) : '';
                    const showGroupHeader =
                      salesGroupBy !== 'none' && (idx === 0 || groupLabel !== prevGroupLabel);
                    return (
                      <React.Fragment key={sale.id}>
                        {showGroupHeader && (
                          <tr className="bg-[#F8F5EE]">
                            <td
                              colSpan={onPermanentlyDeleteSales ? 8 : 7}
                              className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#5C6055]"
                            >
                              {groupLabel}
                            </td>
                          </tr>
                        )}
                        <tr className="hover:bg-[#F8F5EE]/70">
                          {onPermanentlyDeleteSales && <td className="px-3 py-3"><input aria-label={`Select report sale ${sale.orderNumber}`} type="checkbox" checked={selectedSalesIds.includes(sale.id)} onChange={(event) => setSelectedSalesIds((current) => event.target.checked ? [...new Set([...current, sale.id])] : current.filter((id) => id !== sale.id))} /></td>}
                          <td className="px-4 py-3 font-medium text-[#23281E]">{sale.orderNumber}</td>
                          {settings?.salesFieldVisibility?.date !== false && (
                            <td className="px-4 py-3 text-[#6E7166] tabular-nums">{getSaleIsoDate(sale)}</td>
                          )}
                          {settings?.salesFieldVisibility?.customerName !== false && (
                            <td className="px-4 py-3">{sale.customerName}</td>
                          )}
                          {settings?.salesFieldVisibility?.channel !== false && (
                            <td className="px-4 py-3 text-[#6E7166]">{sale.channel}</td>
                          )}
                          {settings?.salesFieldVisibility?.inventoryItem !== false && (
                            <td className="px-4 py-3">{sale.itemName}</td>
                          )}
                          {settings?.salesFieldVisibility?.status !== false && (
                            <td className="px-4 py-3">{sale.status}</td>
                          )}
                          <td className="px-4 py-3 text-right font-medium tabular-nums">
                            {formatCurrency(Math.max(0, sale.quantity * sale.unitPrice - (sale.discountAmount ?? 0)))}
                          </td>
                        </tr>
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {confirmDeleteSales && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4"><section role="dialog" aria-modal="true" aria-labelledby="report-delete-sales-title" className="w-full max-w-md rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 shadow-xl"><h3 id="report-delete-sales-title" className="font-serif text-[18px] font-semibold text-[#23281E]">Permanently delete report sales?</h3><p className="mt-2 text-[13px] leading-5 text-[#6E7166]">This removes the selected sale rows from the database and changes report totals. Grouped order lines are deleted together, deducted stock is returned, and UTANG/PARTIAL orders are blocked. This cannot be undone.</p>{deleteSalesError && <p role="alert" className="mt-3 rounded-lg border border-[#E8C9C3] bg-[#F9ECE9] px-3 py-2 text-xs text-[#8C3A2B]">{deleteSalesError}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" disabled={deletingSales} onClick={() => setConfirmDeleteSales(false)} className="rounded-lg border border-[#DDD6C7] bg-white px-4 py-2 text-xs disabled:opacity-50">Cancel</button><button type="button" disabled={deletingSales} onClick={() => void permanentlyDeleteReportSales()} className="rounded-lg bg-[#8C3A2B] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{deletingSales ? 'Deleting…' : 'Permanently delete'}</button></div></section></div>}
        </div>
      )}
    </div>
  );
};
