import { jsPDF } from 'jspdf';
import { InventoryItem, ReportsTimelinePreset, SaleChannel, SaleRecord } from '../types';
import { formatCurrency, formatNumber, getCurrencySymbol } from './format';

export type SalesReportPeriodType = 'weekly' | 'monthly' | 'quarterly' | 'annual' | 'custom';
export type SalesReportStatusScope = 'all' | 'completed';

export interface SalesReportConfig {
  periodType: SalesReportPeriodType;
  /** YYYY-MM for monthly */
  monthValue: string;
  /** YYYY-MM-DD start of 7-day window for weekly */
  weekStart: string;
  /** 1..4 for quarterly */
  quarter: 1 | 2 | 3 | 4;
  /** YYYY for quarterly and annual */
  year: number;
  /** YYYY-MM-DD for custom range */
  customStart: string;
  customEnd: string;
  channelFilter: 'All' | SaleChannel;
  statusScope: SalesReportStatusScope;
  websiteLabel: string;
  titlePrefix: string;
  accentColor: string;
}

export interface SalesReportBucket {
  id: string;
  label: string;
  shortLabel: string;
  sales: number;
  clients: number;
  ordersCount: number;
  topProduct: string;
}

export interface SalesReportData {
  websiteLabel: string;
  yearLabel: string;
  titleLine1: string;
  titleLine2: string;
  periodBadge: string;
  bucketColumnHeader: string;
  currencySymbol: string;
  accentColor: string;
  accentTextColor: string;
  totalSales: number;
  newClients: number;
  ordersCount: number;
  topSellingProduct: string;
  buckets: SalesReportBucket[];
  grossRevenue: number;
  cogs: number;
  netProfit: number;
  profitMargin: number;
  insights: string[];
  challenges: string[];
  nextSteps: string[];
  matchedSales: SaleRecord[];
  rangeStartIso: string;
  rangeEndIso: string;
  fileSlug: string;
}

export const REPORT_ACCENT_PRESETS = [
  { id: 'amber', name: 'Classic Amber', hex: '#F1AE30', text: '#232323' },
  { id: 'hearth', name: 'Hearth Gold', hex: '#B89260', text: '#1C1E19' },
  { id: 'terracotta', name: 'Warm Ochre', hex: '#E08A3C', text: '#1F1F1F' },
  { id: 'olive', name: 'Deep Olive', hex: '#2E3628', text: '#FFFFFF' },
] as const;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso: string): Date {
  const parts = iso.split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  return new Date();
}

export function getSaleIsoDate(sale: SaleRecord): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(sale.date)) {
    return sale.date.slice(0, 10);
  }
  const parsed = new Date(sale.date);
  if (!Number.isNaN(parsed.getTime())) {
    return toIsoDate(parsed);
  }
  return toIsoDate(new Date());
}

function isSaleVoided(sale: SaleRecord): boolean {
  return sale.status === 'VOIDED' || sale.status === 'REFUNDED' || sale.status === 'Refunded';
}

function isSaleCompleted(sale: SaleRecord): boolean {
  return sale.status === 'COMPLETED' || sale.status === 'Completed';
}

function getSaleLineTotal(sale: SaleRecord): number {
  return Math.max(0, sale.quantity * sale.unitPrice - (sale.discountAmount ?? 0));
}

function getSalePendingAmount(sale: SaleRecord): number {
  if (isSaleCompleted(sale) || isSaleVoided(sale)) return 0;
  return Math.max(0, getSaleLineTotal(sale) - (sale.amountPaid ?? 0));
}

export function getLatestSaleIsoDate(sales: SaleRecord[]): string {
  const active = sales.filter((s) => !isSaleVoided(s));
  const pool = active.length > 0 ? active : sales;
  if (pool.length === 0) return toIsoDate(new Date());
  let latest = getSaleIsoDate(pool[0]);
  for (let i = 1; i < pool.length; i += 1) {
    const d = getSaleIsoDate(pool[i]);
    if (d > latest) latest = d;
  }
  return latest;
}

export function getDefaultWeekStart(anchorIso: string): string {
  const d = parseIsoDate(anchorIso);
  const day = d.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return toIsoDate(d);
}

export interface ResolvedTimelineRange {
  preset: ReportsTimelinePreset;
  startIso: string | null;
  endIso: string | null;
  label: string;
}

export function resolveTimelineRange(
  preset: ReportsTimelinePreset,
  customStart?: string,
  customEnd?: string,
  anchorDate: Date = new Date()
): ResolvedTimelineRange {
  const y = anchorDate.getFullYear();
  const m = anchorDate.getMonth();

  if (preset === 'all_time') {
    return { preset, startIso: null, endIso: null, label: 'All Time' };
  }

  if (preset === 'weekly') {
    const startIso = getDefaultWeekStart(toIsoDate(anchorDate));
    const end = parseIsoDate(startIso);
    end.setDate(end.getDate() + 6);
    const endIso = toIsoDate(end);
    return { preset, startIso, endIso, label: `${startIso} – ${endIso}` };
  }

  if (preset === 'this_month') {
    const startIso = toIsoDate(new Date(y, m, 1));
    const endIso = toIsoDate(new Date(y, m + 1, 0));
    return { preset, startIso, endIso, label: `${MONTH_NAMES[m]} ${y}` };
  }

  if (preset === 'last_month') {
    const prev = new Date(y, m - 1, 1);
    const startIso = toIsoDate(prev);
    const endIso = toIsoDate(new Date(prev.getFullYear(), prev.getMonth() + 1, 0));
    return {
      preset,
      startIso,
      endIso,
      label: `${MONTH_NAMES[prev.getMonth()]} ${prev.getFullYear()}`,
    };
  }

  if (preset === 'quarter') {
    const q = Math.floor(m / 3);
    const startIso = toIsoDate(new Date(y, q * 3, 1));
    const endIso = toIsoDate(new Date(y, q * 3 + 3, 0));
    return { preset, startIso, endIso, label: `Q${q + 1} ${y}` };
  }

  if (preset === 'ytd') {
    const startIso = `${y}-01-01`;
    const endIso = toIsoDate(anchorDate);
    return { preset, startIso, endIso, label: `YTD ${y}` };
  }

  const startIso = customStart || toIsoDate(new Date(y, m, 1));
  const endIso = customEnd || toIsoDate(anchorDate);
  const normalizedStart = startIso <= endIso ? startIso : endIso;
  const normalizedEnd = startIso <= endIso ? endIso : startIso;
  return {
    preset: 'custom',
    startIso: normalizedStart,
    endIso: normalizedEnd,
    label: `${normalizedStart} – ${normalizedEnd}`,
  };
}

export function getDefaultSalesReportConfig(
  sales: SaleRecord[],
  storeName: string
): SalesReportConfig {
  const latestIso = getLatestSaleIsoDate(sales);
  const latestDate = parseIsoDate(latestIso);
  const year = latestDate.getFullYear();
  const monthIdx = latestDate.getMonth();
  const monthValue = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
  const quarter = (Math.floor(monthIdx / 3) + 1) as 1 | 2 | 3 | 4;
  const monthEnd = new Date(year, monthIdx + 1, 0);
  const slug = storeName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();

  return {
    periodType: 'monthly',
    monthValue,
    weekStart: getDefaultWeekStart(latestIso),
    quarter,
    year,
    customStart: `${year}-${String(monthIdx + 1).padStart(2, '0')}-01`,
    customEnd: toIsoDate(monthEnd),
    channelFilter: 'All',
    statusScope: 'all',
    websiteLabel: `www.${slug || 'tallyledger'}.app`,
    titlePrefix: 'MONTHLY',
    accentColor: REPORT_ACCENT_PRESETS[0].hex,
  };
}

function countDistinctClients(sales: SaleRecord[]): number {
  const set = new Set<string>();
  sales.forEach((sale) => {
    const normalized = sale.customerName.trim().toLowerCase();
    if (
      !normalized ||
      normalized.includes('walk-in') ||
      normalized.includes('walk in') ||
      normalized === 'guest'
    ) {
      set.add(`walkin:${sale.orderNumber || sale.id}`);
    } else {
      set.add(`client:${normalized}`);
    }
  });
  return set.size;
}

function countDistinctOrders(sales: SaleRecord[]): number {
  const set = new Set<string>();
  sales.forEach((sale) => {
    set.add(sale.orderNumber || sale.id);
  });
  return set.size;
}

function findTopProduct(sales: SaleRecord[]): string {
  const stats = new Map<string, { revenue: number; qty: number; name: string }>();
  sales.forEach((sale) => {
    const name = sale.itemName.trim();
    if (!name) return;
    const key = name.toLowerCase();
    const prev = stats.get(key) ?? { revenue: 0, qty: 0, name };
    prev.revenue += getSaleLineTotal(sale);
    prev.qty += sale.quantity;
    stats.set(key, prev);
  });

  let best: { revenue: number; qty: number; name: string } | null = null;
  stats.forEach((entry) => {
    if (
      !best ||
      entry.revenue > best.revenue ||
      (entry.revenue === best.revenue && entry.qty > best.qty)
    ) {
      best = entry;
    }
  });
  return best ? (best as { name: string }).name : '—';
}

function getAccentTextColor(hex: string): string {
  const preset = REPORT_ACCENT_PRESETS.find((p) => p.hex.toLowerCase() === hex.toLowerCase());
  if (preset) return preset.text;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#232323';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55 ? '#232323' : '#FFFFFF';
}

function formatShortDate(iso: string): string {
  const d = parseIsoDate(iso);
  return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function formatMediumDate(iso: string): string {
  const d = parseIsoDate(iso);
  return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function computeNiceChartMax(rawMax: number): number {
  if (rawMax <= 0) return 100;
  const roughStep = rawMax / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const normalized = roughStep / magnitude;
  let niceStep = 1;
  if (normalized <= 1) niceStep = 1;
  else if (normalized <= 1.5) niceStep = 1.5;
  else if (normalized <= 2) niceStep = 2;
  else if (normalized <= 2.5) niceStep = 2.5;
  else if (normalized <= 5) niceStep = 5;
  else niceStep = 10;
  return Math.ceil(niceStep * magnitude * 4);
}

interface BucketDefinition {
  id: string;
  label: string;
  shortLabel: string;
  startIso: string;
  endIso: string;
}

function buildRangeAndBuckets(config: SalesReportConfig): {
  rangeStartIso: string;
  rangeEndIso: string;
  yearLabel: string;
  defaultTitlePrefix: string;
  periodBadge: string;
  bucketColumnHeader: string;
  fileSlug: string;
  bucketDefs: BucketDefinition[];
} {
  if (config.periodType === 'weekly') {
    const start = parseIsoDate(config.weekStart);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const startIso = toIsoDate(start);
    const endIso = toIsoDate(end);

    const bucketDefs: BucketDefinition[] = [];
    for (let i = 0; i < 7; i += 1) {
      const cur = new Date(start);
      cur.setDate(start.getDate() + i);
      const iso = toIsoDate(cur);
      const dayName = SHORT_DAYS[cur.getDay()];
      bucketDefs.push({
        id: `day-${i}`,
        label: `${dayName} ${cur.getDate()}`,
        shortLabel: dayName,
        startIso: iso,
        endIso: iso,
      });
    }

    const sameYear = start.getFullYear() === end.getFullYear();
    const yearLabel = sameYear
      ? String(start.getFullYear())
      : `${start.getFullYear()}–${end.getFullYear()}`;
    const badge = `${SHORT_MONTHS[start.getMonth()].toUpperCase()} ${start.getDate()} – ${SHORT_MONTHS[end.getMonth()].toUpperCase()} ${end.getDate()}, ${end.getFullYear()}`;

    return {
      rangeStartIso: startIso,
      rangeEndIso: endIso,
      yearLabel,
      defaultTitlePrefix: 'WEEKLY',
      periodBadge: badge,
      bucketColumnHeader: 'Day',
      fileSlug: `weekly-${startIso}`,
      bucketDefs,
    };
  }

  if (config.periodType === 'monthly') {
    const [yStr, mStr] = config.monthValue.split('-');
    const year = Number(yStr) || new Date().getFullYear();
    const monthIndex = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const mm = String(monthIndex + 1).padStart(2, '0');
    const startIso = `${year}-${mm}-01`;
    const endIso = `${year}-${mm}-${String(daysInMonth).padStart(2, '0')}`;

    const ranges: [number, number][] = [
      [1, 7],
      [8, 14],
      [15, 21],
      [22, daysInMonth],
    ];
    const bucketDefs: BucketDefinition[] = ranges.map(([dStart, dEnd], idx) => ({
      id: `week-${idx + 1}`,
      label: `Week ${idx + 1}`,
      shortLabel: `Week ${idx + 1}`,
      startIso: `${year}-${mm}-${String(dStart).padStart(2, '0')}`,
      endIso: `${year}-${mm}-${String(dEnd).padStart(2, '0')}`,
    }));

    return {
      rangeStartIso: startIso,
      rangeEndIso: endIso,
      yearLabel: String(year),
      defaultTitlePrefix: 'MONTHLY',
      periodBadge: `${MONTH_NAMES[monthIndex].toUpperCase()} ${year}`,
      bucketColumnHeader: 'Week',
      fileSlug: `monthly-${year}-${mm}`,
      bucketDefs,
    };
  }

  if (config.periodType === 'quarterly') {
    const year = config.year;
    const startMonthIdx = (config.quarter - 1) * 3;
    const endMonthIdx = startMonthIdx + 2;
    const lastDay = new Date(year, endMonthIdx + 1, 0).getDate();
    const startIso = `${year}-${String(startMonthIdx + 1).padStart(2, '0')}-01`;
    const endIso = `${year}-${String(endMonthIdx + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const bucketDefs: BucketDefinition[] = [0, 1, 2].map((offset) => {
      const mIdx = startMonthIdx + offset;
      const mDays = new Date(year, mIdx + 1, 0).getDate();
      const mm = String(mIdx + 1).padStart(2, '0');
      return {
        id: `q-m-${offset}`,
        label: MONTH_NAMES[mIdx],
        shortLabel: SHORT_MONTHS[mIdx],
        startIso: `${year}-${mm}-01`,
        endIso: `${year}-${mm}-${String(mDays).padStart(2, '0')}`,
      };
    });

    return {
      rangeStartIso: startIso,
      rangeEndIso: endIso,
      yearLabel: String(year),
      defaultTitlePrefix: 'QUARTERLY',
      periodBadge: `Q${config.quarter} ${year} (${SHORT_MONTHS[startMonthIdx].toUpperCase()}–${SHORT_MONTHS[endMonthIdx].toUpperCase()})`,
      bucketColumnHeader: 'Month',
      fileSlug: `quarterly-${year}-q${config.quarter}`,
      bucketDefs,
    };
  }

  if (config.periodType === 'annual') {
    const year = config.year;
    const startIso = `${year}-01-01`;
    const endIso = `${year}-12-31`;

    const bucketDefs: BucketDefinition[] = [1, 2, 3, 4].map((q) => {
      const sm = (q - 1) * 3 + 1;
      const em = q * 3;
      const lastDay = new Date(year, em, 0).getDate();
      return {
        id: `q-${q}`,
        label: `Q${q} (${SHORT_MONTHS[sm - 1]}–${SHORT_MONTHS[em - 1]})`,
        shortLabel: `Q${q}`,
        startIso: `${year}-${String(sm).padStart(2, '0')}-01`,
        endIso: `${year}-${String(em).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
      };
    });

    return {
      rangeStartIso: startIso,
      rangeEndIso: endIso,
      yearLabel: String(year),
      defaultTitlePrefix: 'ANNUAL',
      periodBadge: `FULL YEAR ${year}`,
      bucketColumnHeader: 'Quarter',
      fileSlug: `annual-${year}`,
      bucketDefs,
    };
  }

  let startIso = config.customStart;
  let endIso = config.customEnd;
  if (startIso > endIso) {
    const tmp = startIso;
    startIso = endIso;
    endIso = tmp;
  }

  const startDate = parseIsoDate(startIso);
  const endDate = parseIsoDate(endIso);
  const diffDays = Math.max(
    1,
    Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1
  );

  const bucketDefs: BucketDefinition[] = [];
  let bucketColumnHeader = 'Period';

  if (diffDays <= 7) {
    bucketColumnHeader = 'Date';
    for (let i = 0; i < diffDays; i += 1) {
      const cur = new Date(startDate);
      cur.setDate(startDate.getDate() + i);
      const iso = toIsoDate(cur);
      bucketDefs.push({
        id: `c-day-${i}`,
        label: formatShortDate(iso),
        shortLabel: `${SHORT_MONTHS[cur.getMonth()]} ${cur.getDate()}`,
        startIso: iso,
        endIso: iso,
      });
    }
  } else if (diffDays <= 45) {
    bucketColumnHeader = 'Segment';
    const segmentCount = Math.min(5, Math.max(4, Math.ceil(diffDays / 7)));
    const chunkSize = Math.ceil(diffDays / segmentCount);
    for (let i = 0; i < segmentCount; i += 1) {
      const s = new Date(startDate);
      s.setDate(startDate.getDate() + i * chunkSize);
      if (s > endDate) break;
      const eDate = new Date(startDate);
      eDate.setDate(startDate.getDate() + (i + 1) * chunkSize - 1);
      const clampedEnd = eDate > endDate ? endDate : eDate;
      bucketDefs.push({
        id: `c-seg-${i}`,
        label: `Period ${i + 1}`,
        shortLabel: `P${i + 1}`,
        startIso: toIsoDate(s),
        endIso: toIsoDate(clampedEnd),
      });
    }
  } else {
    bucketColumnHeader = 'Month';
    let curY = startDate.getFullYear();
    let curM = startDate.getMonth();
    const endY = endDate.getFullYear();
    const endM = endDate.getMonth();
    let idx = 0;
    while ((curY < endY || (curY === endY && curM <= endM)) && idx < 6) {
      const mStart = new Date(curY, curM, 1);
      const mEnd = new Date(curY, curM + 1, 0);
      const bStart = mStart < startDate ? startDate : mStart;
      const bEnd = mEnd > endDate ? endDate : mEnd;
      bucketDefs.push({
        id: `c-m-${idx}`,
        label: `${SHORT_MONTHS[curM]} ${curY}`,
        shortLabel: SHORT_MONTHS[curM],
        startIso: toIsoDate(bStart),
        endIso: toIsoDate(bEnd),
      });
      curM += 1;
      if (curM > 11) {
        curM = 0;
        curY += 1;
      }
      idx += 1;
    }
  }

  const sameYear = startDate.getFullYear() === endDate.getFullYear();
  const yearLabel = sameYear
    ? String(startDate.getFullYear())
    : `${startDate.getFullYear()}–${endDate.getFullYear()}`;
  const periodBadge = sameYear
    ? `${formatShortDate(startIso).toUpperCase()} – ${formatShortDate(endIso).toUpperCase()}, ${endDate.getFullYear()}`
    : `${formatMediumDate(startIso).toUpperCase()} – ${formatMediumDate(endIso).toUpperCase()}`;

  return {
    rangeStartIso: startIso,
    rangeEndIso: endIso,
    yearLabel,
    defaultTitlePrefix: 'CUSTOM',
    periodBadge,
    bucketColumnHeader,
    fileSlug: `custom-${startIso}-to-${endIso}`,
    bucketDefs,
  };
}

export function buildSalesReportData(
  sales: SaleRecord[],
  inventory: InventoryItem[],
  config: SalesReportConfig,
  overrides?: {
    insights?: string[];
    challenges?: string[];
    nextSteps?: string[];
  }
): SalesReportData {
  const {
    rangeStartIso,
    rangeEndIso,
    yearLabel,
    defaultTitlePrefix,
    periodBadge,
    bucketColumnHeader,
    fileSlug,
    bucketDefs,
  } = buildRangeAndBuckets(config);

  const matchedSales = sales.filter((sale) => {
    if (isSaleVoided(sale)) return false;
    const iso = getSaleIsoDate(sale);
    if (iso < rangeStartIso || iso > rangeEndIso) return false;
    if (config.channelFilter !== 'All' && sale.channel !== config.channelFilter) {
      return false;
    }
    if (config.statusScope === 'completed' && !isSaleCompleted(sale)) {
      return false;
    }
    return true;
  });

  const invById = new Map<string, InventoryItem>();
  const invBySku = new Map<string, InventoryItem>();
  inventory.forEach((item) => {
    invById.set(item.id, item);
    invBySku.set(item.sku.toLowerCase(), item);
  });

  const buckets: SalesReportBucket[] = bucketDefs.map((def) => {
    const bSales = matchedSales.filter((s) => {
      const iso = getSaleIsoDate(s);
      return iso >= def.startIso && iso <= def.endIso;
    });
    const total = bSales.reduce((sum, s) => sum + getSaleLineTotal(s), 0);
    return {
      id: def.id,
      label: def.label,
      shortLabel: def.shortLabel,
      sales: total,
      clients: countDistinctClients(bSales),
      ordersCount: countDistinctOrders(bSales),
      topProduct: findTopProduct(bSales),
    };
  });

  const grossRevenue = matchedSales.reduce((sum, s) => sum + getSaleLineTotal(s), 0);
  let cogs = 0;
  matchedSales.forEach((sale) => {
    const inv =
      (sale.inventoryItemId ? invById.get(sale.inventoryItemId) : undefined) ??
      (sale.sku ? invBySku.get(sale.sku.toLowerCase()) : undefined);
    const unitCost = sale.unitCostSnapshot ?? inv?.unitCost ?? sale.unitPrice * 0.62;
    cogs += unitCost * sale.quantity;
  });

  const netProfit = grossRevenue - cogs;
  const profitMargin = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0;
  const newClients = countDistinctClients(matchedSales);
  const ordersCount = countDistinctOrders(matchedSales);
  const topSellingProduct = findTopProduct(matchedSales);

  const activeBuckets = buckets.filter((b) => b.sales > 0);
  const peakBucket = [...activeBuckets].sort((a, b) => b.sales - a.sales)[0];
  const quietBucket = [...buckets].sort((a, b) => a.sales - b.sales)[0];
  const pendingSales = matchedSales.filter((s) => !isSaleCompleted(s));
  const pendingTotal = pendingSales.reduce((sum, s) => sum + getSalePendingAmount(s), 0);

  const channelRevenue = new Map<SaleChannel, number>();
  matchedSales.forEach((s) => {
    channelRevenue.set(s.channel, (channelRevenue.get(s.channel) ?? 0) + getSaleLineTotal(s));
  });
  let topChannel: SaleChannel = 'In-Store';
  let topChannelAmt = 0;
  channelRevenue.forEach((amt, ch) => {
    if (amt > topChannelAmt) {
      topChannelAmt = amt;
      topChannel = ch;
    }
  });
  const topChannelShare = grossRevenue > 0 ? Math.round((topChannelAmt / grossRevenue) * 100) : 0;

  const lowStockItems = inventory.filter((i) => i.quantity <= i.reorderPoint);

  const autoInsights: string[] =
    matchedSales.length > 0
      ? [
          peakBucket
            ? `${peakBucket.label} achieved the highest revenue at ${formatCurrency(peakBucket.sales)} across ${peakBucket.ordersCount} ${peakBucket.ordersCount === 1 ? 'order' : 'orders'}.`
            : `Total recorded sales reached ${formatCurrency(grossRevenue)} during this period.`,
          topSellingProduct !== '—'
            ? `${topSellingProduct} led product demand as the top-performing SKU for the period.`
            : 'Sales were distributed across multiple product categories.',
          `${topChannel} contributed ${topChannelShare}% of total revenue (${formatNumber(newClients)} served ${newClients === 1 ? 'client' : 'clients'}).`,
        ]
      : [
          'No sales transactions were logged within the currently selected period.',
          'Adjust the period range or record new orders in Sales or POS to populate metrics.',
          'All financial highlights and charts recalculate automatically once sales exist.',
        ];

  const autoChallenges: string[] =
    matchedSales.length > 0
      ? [
          pendingSales.length > 0 && pendingTotal > 0
            ? `${pendingSales.length} pending or utang ${pendingSales.length === 1 ? 'entry' : 'entries'} totaling ${formatCurrency(pendingTotal)} remain awaiting collection.`
            : quietBucket && quietBucket.sales < (peakBucket?.sales ?? 0)
              ? `${quietBucket.label} recorded softer volume (${formatCurrency(quietBucket.sales)}) compared to peak activity.`
              : 'Sales activity was concentrated in a narrow window of the reporting period.',
          lowStockItems.length > 0
            ? `${lowStockItems.length} catalog ${lowStockItems.length === 1 ? 'item is' : 'items are'} at or below reorder levels, risking missed sales.`
            : 'Maintaining consistent traffic across slower days remains an opportunity.',
        ]
      : [
          'Zero sales matched the selected date range and channel scope.',
          'Verify whether historical notebook imports or POS entries fall in a different month.',
        ];

  const autoNextSteps: string[] =
    matchedSales.length > 0
      ? [
          topSellingProduct !== '—'
            ? `Prioritize restock and front-shelf placement for ${topSellingProduct} ahead of peak days.`
            : 'Bundle high-margin items to raise average basket value.',
          pendingTotal > 0
            ? `Follow up on ${formatCurrency(pendingTotal)} in pending receivables to improve cash conversion.`
            : lowStockItems.length > 0
              ? `Replenish ${lowStockItems[0].name} and other low-stock SKUs before next cycle.`
              : 'Review supplier unit costs to protect and expand net profit margin.',
          quietBucket
            ? `Run targeted promotions or returning-customer bundles during ${quietBucket.label} to lift baseline volume.`
            : 'Track returning buyer cadence to strengthen recurring revenue.',
        ]
      : [
          'Select a date range with active Sales, POS, or Notebook Archive entries.',
          'Import historical sales CSVs from the Sales page to build multi-month reports.',
          'Export completed reports in PDF, PNG, or JPG format for stakeholder reviews.',
        ];

  const cleanPrefix = (config.titlePrefix.trim() || defaultTitlePrefix).toUpperCase();

  return {
    websiteLabel: config.websiteLabel.trim() || 'www.tallyledger.app',
    yearLabel,
    titleLine1: cleanPrefix,
    titleLine2: 'SALES REPORT',
    periodBadge,
    bucketColumnHeader,
    currencySymbol: getCurrencySymbol(),
    accentColor: config.accentColor,
    accentTextColor: getAccentTextColor(config.accentColor),
    totalSales: grossRevenue,
    newClients,
    ordersCount,
    topSellingProduct,
    buckets,
    grossRevenue,
    cogs,
    netProfit,
    profitMargin,
    insights: overrides?.insights ?? autoInsights,
    challenges: overrides?.challenges ?? autoChallenges,
    nextSteps: overrides?.nextSteps ?? autoNextSteps,
    matchedSales,
    rangeStartIso,
    rangeEndIso,
    fileSlug,
  };
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines?: number
): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length === 0 || !words[0]) return [''];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);

  if (maxLines && lines.length > maxLines) {
    const trimmed = lines.slice(0, maxLines);
    let last = trimmed[maxLines - 1];
    while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 3) {
      last = last.slice(0, -1);
    }
    trimmed[maxLines - 1] = `${last.trimEnd()}…`;
    return trimmed;
  }

  return lines;
}

function drawRoundedTopRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h);
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
}

function drawPillRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.min(radius, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
}

export async function renderSalesReportToCanvas(
  report: SalesReportData
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback system fonts if font readiness fails
    }
  }

  const W = 1488;
  const H = 2104;
  const PAD_X = 92;
  const CONTENT_W = W - PAD_X * 2;
  const FONT = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const INK = '#262626';
  const INK_SOFT = '#3D3D3D';
  const LINE = '#262626';
  const GRID = '#E6E6E6';
  const ACCENT = report.accentColor;
  const ACCENT_TEXT = report.accentTextColor;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas context for export.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'top';

  ctx.fillStyle = INK;
  ctx.font = `600 22px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(report.websiteLabel, PAD_X, 72);

  ctx.font = `700 22px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(report.yearLabel, W - PAD_X, 72);

  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = `700 76px ${FONT}`;
  ctx.fillText(report.titleLine1, PAD_X, 140);
  ctx.fillText(report.titleLine2, PAD_X, 224);

  ctx.font = `700 22px ${FONT}`;
  const badgeMetrics = ctx.measureText(report.periodBadge);
  const pillW = Math.min(470, Math.max(290, badgeMetrics.width + 78));
  const pillH = 66;
  const pillX = W - PAD_X - pillW;
  const pillY = 172;
  ctx.fillStyle = ACCENT;
  drawPillRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);

  ctx.fillStyle = ACCENT_TEXT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const badgeDisplay =
    badgeMetrics.width > pillW - 44
      ? `${report.periodBadge.slice(0, 26)}…`
      : report.periodBadge;
  ctx.fillText(badgeDisplay, pillX + pillW / 2, pillY + pillH / 2 + 1);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  const div1Y = 344;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(PAD_X, div1Y);
  ctx.lineTo(W - PAD_X, div1Y);
  ctx.stroke();

  const kpiY = div1Y + 34;
  const kpiCols = [
    {
      label: 'Total Sales',
      value: formatCurrency(report.totalSales),
      x: PAD_X,
      maxW: 280,
    },
    {
      label: 'New Clients',
      value: formatNumber(report.newClients),
      x: PAD_X + 310,
      maxW: 220,
    },
    {
      label: 'Top-Selling Product',
      value: report.topSellingProduct,
      x: PAD_X + 560,
      maxW: CONTENT_W - 560,
    },
  ];

  kpiCols.forEach((col, idx) => {
    ctx.fillStyle = INK;
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText(col.label, col.x, kpiY);

    ctx.font = `400 ${idx === 2 && col.value.length > 26 ? 38 : 48}px ${FONT}`;
    const lines = wrapCanvasText(ctx, col.value, col.maxW, 1);
    ctx.fillText(lines[0], col.x, kpiY + 38);
  });

  const div2Y = 508;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(PAD_X, div2Y);
  ctx.lineTo(W - PAD_X, div2Y);
  ctx.stroke();

  const bodyTopY = div2Y + 42;
  const colGap = 54;
  const leftW = Math.round(CONTENT_W * 0.505);
  const rightX = PAD_X + leftW + colGap;
  const rightW = CONTENT_W - leftW - colGap;

  ctx.fillStyle = INK;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText('Sales Overview', PAD_X, bodyTopY);

  const tableY = bodyTopY + 52;
  const colWidths = [
    Math.round(leftW * 0.19),
    Math.round(leftW * 0.21),
    Math.round(leftW * 0.21),
    leftW - Math.round(leftW * 0.19) - Math.round(leftW * 0.21) - Math.round(leftW * 0.21),
  ];
  const headerH = 66;
  const rowCount = Math.max(1, report.buckets.length);
  const rowH = rowCount <= 4 ? 76 : rowCount <= 5 ? 64 : 52;
  const tableTotalH = headerH + rowCount * rowH;

  ctx.fillStyle = ACCENT;
  ctx.fillRect(PAD_X, tableY, leftW, headerH);

  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.strokeRect(PAD_X, tableY, leftW, tableTotalH);

  for (let r = 0; r <= rowCount; r += 1) {
    const y = tableY + headerH + r * rowH;
    ctx.beginPath();
    ctx.moveTo(PAD_X, y);
    ctx.lineTo(PAD_X + leftW, y);
    ctx.stroke();
  }
  let vx = PAD_X;
  for (let c = 0; c < colWidths.length - 1; c += 1) {
    vx += colWidths[c];
    ctx.beginPath();
    ctx.moveTo(vx, tableY);
    ctx.lineTo(vx, tableY + tableTotalH);
    ctx.stroke();
  }

  const headers = [
    report.bucketColumnHeader,
    `Sales (${report.currencySymbol})`,
    'Clients',
    'Top Product/Service',
  ];
  ctx.fillStyle = ACCENT_TEXT;
  ctx.font = `700 18px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let hx = PAD_X;
  headers.forEach((hText, i) => {
    ctx.fillText(hText, hx + colWidths[i] / 2, tableY + headerH / 2 + 1);
    hx += colWidths[i];
  });

  ctx.fillStyle = INK;
  ctx.font = `400 ${rowCount > 5 ? 16 : 18}px ${FONT}`;
  report.buckets.forEach((bucket, rIdx) => {
    const ry = tableY + headerH + rIdx * rowH;
    const centerY = ry + rowH / 2;
    let cx = PAD_X;

    ctx.textAlign = 'center';
    ctx.fillText(bucket.label, cx + colWidths[0] / 2, centerY);
    cx += colWidths[0];

    ctx.fillText(
      formatCurrency(bucket.sales, { maximumFractionDigits: bucket.sales >= 1000 ? 0 : 2 }),
      cx + colWidths[1] / 2,
      centerY
    );
    cx += colWidths[1];

    ctx.fillText(formatNumber(bucket.clients), cx + colWidths[2] / 2, centerY);
    cx += colWidths[2];

    ctx.textAlign = 'left';
    const prodLines = wrapCanvasText(ctx, bucket.topProduct, colWidths[3] - 24, 2);
    if (prodLines.length === 1) {
      ctx.fillText(prodLines[0], cx + 14, centerY);
    } else {
      ctx.fillText(prodLines[0], cx + 14, centerY - 10);
      ctx.fillText(prodLines[1], cx + 14, centerY + 11);
    }
  });
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  const chartSectionY = Math.max(tableY + tableTotalH + 60, 1020);
  ctx.fillStyle = INK;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText('Sales Trend Chart', PAD_X, chartSectionY);

  const legendY = chartSectionY + 56;
  const legendCenterX = PAD_X + leftW / 2;
  ctx.fillStyle = ACCENT;
  ctx.fillRect(legendCenterX - 36, legendY, 20, 20);
  ctx.fillStyle = INK_SOFT;
  ctx.font = `500 18px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('Sales', legendCenterX - 8, legendY + 1);

  const plotLeft = PAD_X + 76;
  const plotRight = PAD_X + leftW - 10;
  const plotTop = legendY + 44;
  const plotBottom = 1666;
  const plotW = plotRight - plotLeft;
  const plotH = Math.max(260, plotBottom - plotTop);

  const rawMax = Math.max(...report.buckets.map((b) => b.sales), 0);
  const niceMax = computeNiceChartMax(rawMax);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(niceMax * ratio));

  ticks.forEach((val) => {
    const y = plotBottom - (val / niceMax) * plotH;
    ctx.strokeStyle = GRID;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(plotLeft, y);
    ctx.lineTo(plotRight, y);
    ctx.stroke();

    ctx.fillStyle = INK_SOFT;
    ctx.font = `400 17px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatNumber(val), plotLeft - 14, y);
  });

  const count = Math.max(1, report.buckets.length);
  const slotW = plotW / count;
  const barW = Math.min(114, Math.max(36, slotW * 0.72));

  report.buckets.forEach((bucket, idx) => {
    const centerX = plotLeft + slotW * idx + slotW / 2;
    const barH = niceMax > 0 ? Math.max(bucket.sales > 0 ? 6 : 0, (bucket.sales / niceMax) * plotH) : 0;
    const bx = centerX - barW / 2;
    const by = plotBottom - barH;

    if (barH > 0) {
      ctx.fillStyle = ACCENT;
      drawRoundedTopRect(ctx, bx, by, barW, barH, 10);
    }

    ctx.fillStyle = INK_SOFT;
    ctx.font = `400 17px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(bucket.shortLabel, centerX, plotBottom + 14);
  });
  ctx.textAlign = 'left';

  let ry = bodyTopY;
  ctx.fillStyle = INK;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText('Insights & Challenges', rightX, ry);
  ry += 54;

  ctx.font = `700 25px ${FONT}`;
  ctx.fillText('Insights', rightX, ry);
  ry += 42;

  const drawBullets = (items: string[], startY: number, maxY: number): number => {
    let curY = startY;
    ctx.font = `400 22px ${FONT}`;
    ctx.fillStyle = INK_SOFT;
    const bulletIndent = 26;
    const lineHeight = 34;

    items.filter((t) => t.trim().length > 0).forEach((text) => {
      if (curY > maxY) return;
      const wrapped = wrapCanvasText(ctx, text, rightW - bulletIndent, 3);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(rightX + 8, curY + 12, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = INK_SOFT;
      wrapped.forEach((line, lIdx) => {
        ctx.fillText(line, rightX + bulletIndent, curY + lIdx * lineHeight);
      });
      curY += wrapped.length * lineHeight + 14;
    });
    return curY;
  };

  ry = drawBullets(report.insights, ry, 1000);
  ry += 16;

  ctx.fillStyle = INK;
  ctx.font = `700 25px ${FONT}`;
  ctx.fillText('Challenges', rightX, ry);
  ry += 42;

  ry = drawBullets(report.challenges, ry, 1240);

  const rightDivY = Math.max(ry + 18, 1264);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(rightX, rightDivY);
  ctx.lineTo(W - PAD_X, rightDivY);
  ctx.stroke();

  let nsY = rightDivY + 38;
  ctx.fillStyle = INK;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText('Next Steps', rightX, nsY);
  nsY += 50;

  drawBullets(report.nextSteps, nsY, 1690);

  const div3Y = 1756;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(PAD_X, div3Y);
  ctx.lineTo(W - PAD_X, div3Y);
  ctx.stroke();

  const finY = div3Y + 34;
  ctx.fillStyle = INK;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText('Financial Highlights', PAD_X, finY);

  const finMetricsY = finY + 58;
  const finCols = [
    { label: 'Gross Revenue:', value: formatCurrency(report.grossRevenue), x: PAD_X + 54 },
    { label: 'Cost of Goods Sold (COGS)', value: formatCurrency(report.cogs), x: PAD_X + 334 },
    { label: 'Net Profit', value: formatCurrency(report.netProfit), x: PAD_X + 768 },
    { label: 'Profit Margin', value: `${report.profitMargin.toFixed(1)}%`, x: PAD_X + 1044 },
  ];

  finCols.forEach((col) => {
    ctx.fillStyle = INK_SOFT;
    ctx.font = `400 21px ${FONT}`;
    ctx.fillText(col.label, col.x, finMetricsY);

    ctx.fillStyle = INK;
    ctx.font = `400 44px ${FONT}`;
    ctx.fillText(col.value, col.x, finMetricsY + 36);
  });

  const div4Y = 2010;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(PAD_X, div4Y);
  ctx.lineTo(W - PAD_X, div4Y);
  ctx.stroke();

  const barH = 18;
  ctx.fillStyle = '#9A9A9A';
  ctx.fillRect(0, H - barH, W / 2, barH);
  ctx.fillStyle = ACCENT;
  ctx.fillRect(W / 2, H - barH, W / 2, barH);

  return canvas;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function exportSalesReportAsPng(report: SalesReportData): Promise<string> {
  const canvas = await renderSalesReportToCanvas(report);
  const filename = `sales-report-${report.fileSlug}.png`;
  await new Promise<void>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('PNG export failed.'));
        return;
      }
      triggerBlobDownload(blob, filename);
      resolve();
    }, 'image/png');
  });
  return filename;
}

export async function exportSalesReportAsJpg(report: SalesReportData): Promise<string> {
  const canvas = await renderSalesReportToCanvas(report);
  const filename = `sales-report-${report.fileSlug}.jpg`;
  await new Promise<void>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('JPG export failed.'));
          return;
        }
        triggerBlobDownload(blob, filename);
        resolve();
      },
      'image/jpeg',
      0.95
    );
  });
  return filename;
}

export async function exportSalesReportAsPdf(report: SalesReportData): Promise<string> {
  const canvas = await renderSalesReportToCanvas(report);
  const imgData = canvas.toDataURL('image/png');
  const filename = `sales-report-${report.fileSlug}.pdf`;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.addImage(imgData, 'PNG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
  doc.save(filename);
  return filename;
}
