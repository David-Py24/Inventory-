import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  Globe,
  Layers,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  QrCode,
  Receipt,
  Search,
  SlidersHorizontal,
  Store,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  InventoryItem,
  NotebookArchive,
  PosOrder,
  PosPaymentMethod,
  SalesChannel,
  SalesStatus,
} from '../types';
import { downloadCsv, formatCurrency, formatNumber } from '../utils/format';
import { QrScannerModal } from '../components/QrScannerModal';
import { PageGuideButton } from '../components/PageGuideButton';
import { NotebookArchiveQrSystem } from '../components/NotebookArchiveQrSystem';
import { parseNotebookCodeFromScan } from '../utils/notebookQr';

interface SalesPageProps {
  storeName: string;
  cashierName?: string;
  orders: PosOrder[];
  inventory?: InventoryItem[];
  notebookArchives?: NotebookArchive[];
  initialNotebookCode?: string | null;
  onClearInitialNotebookCode?: () => void;
  onOpenPos: () => void;
  onAddSale?: (order: Omit<PosOrder, 'id' | 'receiptNo'> & { receiptNo?: string }) => void;
  onUpdateSale?: (order: PosOrder) => void;
  onDeleteSale?: (id: string) => void;
  onImportSales?: (orders: Array<Omit<PosOrder, 'id'>>) => void;
  onAddNotebookArchive?: (nb: Omit<NotebookArchive, 'id' | 'createdAt'>) => void;
  onUpdateNotebookArchive?: (nb: NotebookArchive) => void;
  onDeleteNotebookArchive?: (id: string) => void;
}

type SortField = 'order' | 'channel' | 'qty' | 'total';
type ViewMode = 'grouped' | 'flat';

const CHANNELS: SalesChannel[] = [
  'POS Register',
  'Notebook Archive',
  'Direct Sale',
  'Online Order',
];

function inferChannel(order: PosOrder): SalesChannel {
  if (order.channel) return order.channel;
  if (order.receiptNo.startsWith('NB-')) return 'Notebook Archive';
  if (order.receiptNo.startsWith('DIR-')) return 'Direct Sale';
  if (order.receiptNo.startsWith('ONL-')) return 'Online Order';
  return 'POS Register';
}

function inferStatus(order: PosOrder): SalesStatus {
  if (order.status) return order.status;
  return (order.pendingBalance ?? 0) > 0 ? 'Pending' : 'Completed';
}

function inferSaleDate(order: PosOrder): string {
  if (order.saleDate && /^\d{4}-\d{2}-\d{2}$/.test(order.saleDate)) {
    return order.saleDate;
  }
  const datePart = order.timestamp.split('·')[0]?.trim() ?? '';
  const parsed = new Date(datePart);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '2026-07-15';
}

function formatReadableDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
  }
  return isoDate;
}

function ChannelIcon({ channel, className }: { channel: SalesChannel; className?: string }) {
  if (channel === 'Notebook Archive') return <BookOpen className={className} />;
  if (channel === 'Online Order') return <Globe className={className} />;
  if (channel === 'Direct Sale') return <Tag className={className} />;
  return <Store className={className} />;
}

export const SalesPage: React.FC<SalesPageProps> = ({
  storeName,
  cashierName = 'Store Administrator',
  orders,
  inventory = [],
  notebookArchives = [],
  initialNotebookCode = null,
  onClearInitialNotebookCode,
  onOpenPos,
  onAddSale,
  onUpdateSale,
  onDeleteSale,
  onImportSales,
  onAddNotebookArchive,
  onUpdateNotebookArchive,
  onDeleteNotebookArchive,
}) => {
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<'All' | SalesChannel>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | SalesStatus>('All');
  const [viewMode, setViewMode] = useState<ViewMode>('grouped');
  const [sortField, setSortField] = useState<SortField>('order');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedReceipt, setSelectedReceipt] = useState<PosOrder | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [notebookQrOpen, setNotebookQrOpen] = useState(Boolean(initialNotebookCode));
  const [focusedNotebookCode, setFocusedNotebookCode] = useState<string | null>(
    initialNotebookCode
  );
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!actionsMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(event.target as Node)) {
        setActionsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [actionsMenuOpen]);

  useEffect(() => {
    if (initialNotebookCode) {
      setFocusedNotebookCode(initialNotebookCode);
      setNotebookQrOpen(true);
    }
  }, [initialNotebookCode]);

  // Record / Edit Sale modal state
  const [saleModalOpen, setSaleModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<PosOrder | null>(null);
  const [formCustomer, setFormCustomer] = useState('Walk-in Customer');
  const [formChannel, setFormChannel] = useState<SalesChannel>('Direct Sale');
  const [formDate, setFormDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formStatus, setFormStatus] = useState<SalesStatus>('Completed');
  const [formPayment, setFormPayment] = useState<PosPaymentMethod>('Cash');
  const [formNotebookId, setFormNotebookId] = useState('');
  const [formPageNumber, setFormPageNumber] = useState('');
  const [formItemId, setFormItemId] = useState('');
  const [formItemName, setFormItemName] = useState('');
  const [formSku, setFormSku] = useState('');
  const [formQty, setFormQty] = useState('1');
  const [formUnitPrice, setFormUnitPrice] = useState('0');

  const summary = useMemo(() => {
    const completed = orders.filter((o) => inferStatus(o) === 'Completed');
    const pending = orders.filter((o) => inferStatus(o) === 'Pending');
    const totalRevenue = completed.reduce((sum, o) => sum + o.total, 0);
    const totalOrders = orders.length;
    const avgOrderValue = completed.length > 0 ? totalRevenue / completed.length : 0;
    const pendingBalance = pending.reduce(
      (sum, o) => sum + (o.pendingBalance ?? o.total),
      0
    );
    return {
      totalRevenue,
      completedCount: completed.length,
      totalOrders,
      avgOrderValue,
      pendingBalance,
      pendingCount: pending.length,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = orders.filter((order) => {
      const ch = inferChannel(order);
      const st = inferStatus(order);
      if (channelFilter !== 'All' && ch !== channelFilter) return false;
      if (statusFilter !== 'All' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        order.receiptNo.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.cashierName.toLowerCase().includes(q) ||
        (order.notebookId?.toLowerCase().includes(q) ?? false) ||
        ch.toLowerCase().includes(q) ||
        inferSaleDate(order).includes(q) ||
        order.items.some(
          (line) =>
            line.sku.toLowerCase().includes(q) || line.name.toLowerCase().includes(q)
        )
      );
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'order') {
        const dA = inferSaleDate(a);
        const dB = inferSaleDate(b);
        cmp = dA.localeCompare(dB) || a.receiptNo.localeCompare(b.receiptNo);
      } else if (sortField === 'channel') {
        cmp = inferChannel(a).localeCompare(inferChannel(b));
      } else if (sortField === 'qty') {
        const qA = a.items.reduce((s, i) => s + i.quantity, 0);
        const qB = b.items.reduce((s, i) => s + i.quantity, 0);
        cmp = qA - qB;
      } else if (sortField === 'total') {
        cmp = a.total - b.total;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [orders, search, channelFilter, statusFilter, sortField, sortDir]);

  // Grouped by every unique Date + Source (Channel)
  const groupedSales = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        dateIso: string;
        dateLabel: string;
        channel: SalesChannel;
        orders: PosOrder[];
        totalUnits: number;
        totalRevenue: number;
        pendingTotal: number;
      }
    >();

    filteredOrders.forEach((order) => {
      const dateIso = inferSaleDate(order);
      const channel = inferChannel(order);
      const key = `${dateIso}__${channel}`;
      const qty = order.items.reduce((s, l) => s + l.quantity, 0);
      const pendingAmt =
        inferStatus(order) === 'Pending' ? order.pendingBalance ?? order.total : 0;

      const existing = map.get(key);
      if (existing) {
        existing.orders.push(order);
        existing.totalUnits += qty;
        existing.totalRevenue += order.total;
        existing.pendingTotal += pendingAmt;
      } else {
        map.set(key, {
          key,
          dateIso,
          dateLabel: formatReadableDate(dateIso),
          channel,
          orders: [order],
          totalUnits: qty,
          totalRevenue: order.total,
          pendingTotal: pendingAmt,
        });
      }
    });

    return Array.from(map.values()).sort(
      (a, b) => b.dateIso.localeCompare(a.dateIso) || a.channel.localeCompare(b.channel)
    );
  }, [filteredOrders]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'total' || field === 'qty' ? 'desc' : 'asc');
    }
  };

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleExpandAll = () => {
    const anyCollapsed = groupedSales.some((g) => collapsedGroups[g.key]);
    if (anyCollapsed) {
      setCollapsedGroups({});
    } else {
      const next: Record<string, boolean> = {};
      groupedSales.forEach((g) => {
        next[g.key] = true;
      });
      setCollapsedGroups(next);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredOrders.length && filteredOrders.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredOrders.map((o) => o.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openRecordSaleModal = () => {
    const firstInv = inventory[0];
    setEditingOrder(null);
    setFormCustomer('Walk-in Customer');
    setFormChannel('Direct Sale');
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormStatus('Completed');
    setFormPayment('Cash');
    setFormNotebookId(notebookArchives[0]?.code ?? '');
    setFormPageNumber('');
    setFormItemId(firstInv?.id ?? '');
    setFormItemName(firstInv?.name ?? 'Custom Item');
    setFormSku(firstInv?.sku ?? 'CR-CUSTOM-01');
    setFormQty('1');
    setFormUnitPrice(firstInv ? (firstInv.unitCost * 1.4).toFixed(2) : '25.00');
    setSaleModalOpen(true);
  };

  const openEditSaleModal = (order: PosOrder) => {
    const firstLine = order.items[0];
    setEditingOrder(order);
    setFormCustomer(order.customerName);
    setFormChannel(inferChannel(order));
    setFormDate(inferSaleDate(order));
    setFormStatus(inferStatus(order));
    setFormPayment(order.paymentMethod);
    setFormNotebookId(order.notebookId ?? notebookArchives[0]?.code ?? '');
    setFormPageNumber(order.pageNumber ? String(order.pageNumber) : '');
    setFormItemId(firstLine?.inventoryId ?? '');
    setFormItemName(firstLine?.name ?? 'Sale Item');
    setFormSku(firstLine?.sku ?? 'CR-ITEM');
    setFormQty(String(firstLine?.quantity ?? 1));
    setFormUnitPrice(String(firstLine?.unitPrice ?? order.total));
    setSaleModalOpen(true);
  };

  const handleInventorySelectChange = (invId: string) => {
    setFormItemId(invId);
    const match = inventory.find((i) => i.id === invId);
    if (match) {
      setFormItemName(match.name);
      setFormSku(match.sku);
      setFormUnitPrice((match.unitCost * 1.4).toFixed(2));
    }
  };

  const handleSaveSale = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.max(1, Math.round(Number(formQty) || 1));
    const unitPrice = Math.max(0, Number(formUnitPrice) || 0);
    const subtotal = qty * unitPrice;
    const total = subtotal;
    const pendingBalance = formStatus === 'Pending' ? total : 0;
    const dateLabel = formatReadableDate(formDate);
    const timeLabel = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (editingOrder && onUpdateSale) {
      const updatedItems =
        editingOrder.items.length > 1
          ? editingOrder.items
          : [
              {
                inventoryId: formItemId || editingOrder.items[0]?.inventoryId || 'custom',
                sku: formSku.trim() || 'CR-ITEM',
                name: formItemName.trim() || 'Sale Item',
                unitPrice,
                quantity: qty,
              },
            ];
      const computedTotal =
        editingOrder.items.length > 1 ? editingOrder.total : total;

      const linkedNb =
        formChannel === 'Notebook Archive' && formNotebookId.trim()
          ? formNotebookId.trim().toUpperCase()
          : undefined;
      const parsedPage =
        formChannel === 'Notebook Archive' && parseInt(formPageNumber, 10) > 0
          ? parseInt(formPageNumber, 10)
          : undefined;

      onUpdateSale({
        ...editingOrder,
        customerName: formCustomer.trim() || 'Walk-in Customer',
        channel: formChannel,
        saleDate: formDate,
        status: formStatus,
        pendingBalance: formStatus === 'Pending' ? computedTotal : 0,
        notebookId: linkedNb,
        pageNumber: parsedPage,
        paymentMethod: formPayment,
        subtotal: editingOrder.items.length > 1 ? editingOrder.subtotal : subtotal,
        total: computedTotal,
        amountTendered: formStatus === 'Completed' ? computedTotal : 0,
        changeDue: 0,
        items: updatedItems,
        timestamp: `${dateLabel} · ${timeLabel}`,
      });
    } else if (onAddSale) {
      const prefix =
        formChannel === 'Notebook Archive'
          ? 'NB'
          : formChannel === 'Direct Sale'
            ? 'DIR'
            : formChannel === 'Online Order'
              ? 'ONL'
              : 'POS';
      const linkedNb =
        formChannel === 'Notebook Archive' && formNotebookId.trim()
          ? formNotebookId.trim().toUpperCase()
          : undefined;
      const parsedPage =
        formChannel === 'Notebook Archive' && parseInt(formPageNumber, 10) > 0
          ? parseInt(formPageNumber, 10)
          : undefined;
      onAddSale({
        receiptNo: `${prefix}-${formDate.replace(/-/g, '')}-${String(orders.length + 1).padStart(2, '0')}`,
        customerName: formCustomer.trim() || 'Walk-in Customer',
        cashierName,
        paymentMethod: formPayment,
        channel: formChannel,
        saleDate: formDate,
        status: formStatus,
        pendingBalance,
        notebookId: linkedNb,
        pageNumber: parsedPage,
        discountPercent: 0,
        subtotal,
        discountAmount: 0,
        taxAmount: 0,
        total,
        amountTendered: formStatus === 'Completed' ? total : 0,
        changeDue: 0,
        items: [
          {
            inventoryId: formItemId || 'custom',
            sku: formSku.trim() || 'CR-CUSTOM',
            name: formItemName.trim() || 'Sale Item',
            unitPrice,
            quantity: qty,
          },
        ],
        timestamp: `${dateLabel} · ${timeLabel}`,
      });
    }

    setSaleModalOpen(false);
  };

  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImportSales) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        setImportNotice('Spreadsheet file needs a header row and at least one sale row.');
        window.setTimeout(() => setImportNotice(null), 3000);
        return;
      }

      const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
      const parsedOrders: Array<Omit<PosOrder, 'id'>> = [];

      for (let i = 1; i < lines.length; i += 1) {
        const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        if (cols.length < 2) continue;
        const getCol = (names: string[]) => {
          const idx = headers.findIndex((h) => names.some((n) => h.includes(n)));
          return idx >= 0 ? cols[idx] ?? '' : '';
        };

        const rawDate = getCol(['date']) || new Date().toISOString().slice(0, 10);
        const saleDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
          ? rawDate
          : new Date().toISOString().slice(0, 10);
        const itemName = getCol(['item', 'product', 'name']) || `Notebook Entry #${i}`;
        const sku = getCol(['sku', 'code']) || `NB-SKU-${String(i).padStart(3, '0')}`;
        const qty = Math.max(1, Number(getCol(['qty', 'quantity', 'units'])) || 1);
        const rawTotal = Number(getCol(['total', 'amount']).replace(/[^0-9.-]/g, '')) || 0;
        const rawUnit = Number(getCol(['price', 'unit']).replace(/[^0-9.-]/g, '')) || 0;
        const unitPrice = rawUnit > 0 ? rawUnit : qty > 0 ? rawTotal / qty : 0;
        const total = rawTotal > 0 ? rawTotal : unitPrice * qty;
        const rawChannel = getCol(['channel', 'source']);
        const channel: SalesChannel = CHANNELS.includes(rawChannel as SalesChannel)
          ? (rawChannel as SalesChannel)
          : 'Notebook Archive';
        const receiptNo =
          getCol(['order', 'receipt']) || `NB-${saleDate.replace(/-/g, '')}-${String(i).padStart(2, '0')}`;
        const customerName = getCol(['customer']) || 'Notebook Import';
        const rawNotebookId = getCol(['notebook_id', 'notebook']);
        const rawPage = parseInt(getCol(['page_number', 'page']), 10);
        const notebookId =
          channel === 'Notebook Archive'
            ? (rawNotebookId || notebookArchives[0]?.code || 'NB-01').toUpperCase()
            : undefined;
        const pageNumber = !Number.isNaN(rawPage) && rawPage > 0 ? rawPage : undefined;

        parsedOrders.push({
          receiptNo,
          customerName,
          cashierName,
          paymentMethod: 'Cash',
          channel,
          saleDate,
          status: 'Completed',
          pendingBalance: 0,
          notebookId,
          pageNumber,
          discountPercent: 0,
          subtotal: total,
          discountAmount: 0,
          taxAmount: 0,
          total,
          amountTendered: total,
          changeDue: 0,
          items: [
            {
              inventoryId: `nb-${Date.now()}-${i}`,
              sku,
              name: itemName,
              unitPrice,
              quantity: qty,
            },
          ],
          timestamp: `${formatReadableDate(saleDate)} · Imported`,
        });
      }

      if (parsedOrders.length > 0) {
        onImportSales(parsedOrders);
        setImportNotice(`Imported ${parsedOrders.length} notebook sale entries.`);
      } else {
        setImportNotice('No valid sale rows found in file.');
      }
      window.setTimeout(() => setImportNotice(null), 3200);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportSales = () => {
    downloadCsv(
      'hearthledger-sales-ledger.csv',
      [
        'Order #',
        'Date',
        'Source',
        'Item',
        'Item Code',
        'Customer',
        'Qty',
        'Total',
        'Status',
      ],
      filteredOrders.map((order) => {
        const firstLine = order.items[0];
        const qty = order.items.reduce((sum, line) => sum + line.quantity, 0);
        return [
          order.receiptNo,
          inferSaleDate(order),
          inferChannel(order),
          firstLine?.name ?? 'Sale Item',
          firstLine?.sku ?? '',
          order.customerName,
          qty,
          order.total.toFixed(2),
          inferStatus(order),
        ];
      })
    );
  };

  const handleBulkMarkCompleted = () => {
    if (!onUpdateSale) return;
    selectedIds.forEach((id) => {
      const target = orders.find((o) => o.id === id);
      if (target && inferStatus(target) !== 'Completed') {
        onUpdateSale({
          ...target,
          status: 'Completed',
          pendingBalance: 0,
          amountTendered: target.total,
        });
      }
    });
    setSelectedIds([]);
  };

  const handleBulkDelete = () => {
    if (!onDeleteSale) return;
    selectedIds.forEach((id) => onDeleteSale(id));
    setSelectedIds([]);
  };

  const renderOrderRow = (order: PosOrder) => {
    const firstLine = order.items[0];
    const extraCount = Math.max(0, order.items.length - 1);
    const qty = order.items.reduce((sum, line) => sum + line.quantity, 0);
    const channel = inferChannel(order);
    const status = inferStatus(order);
    const saleDate = inferSaleDate(order);
    const unitHint =
      firstLine && order.items.length === 1
        ? `${formatCurrency(firstLine.unitPrice)} ea`
        : `${order.items.length} line items`;
    const isChecked = selectedIds.includes(order.id);

    return (
      <tr
        key={order.id}
        className="hover:bg-[#F8F5EE]/75 dark:hover:bg-[#1D2019]/75 transition-colors"
      >
        <td className="py-3 pl-4 pr-2 align-top">
          <input
            type="checkbox"
            checked={isChecked}
            onChange={() => toggleSelectOne(order.id)}
            aria-label={`Select ${order.receiptNo}`}
            className="mt-1 h-4 w-4 rounded border-[#D6CFC2] accent-[#2C3327] dark:accent-[#B89260] cursor-pointer"
          />
        </td>

        <td className="py-3 px-2.5 align-top">
          <button
            type="button"
            onClick={() => setSelectedReceipt(order)}
            className="text-left group"
          >
            <div className="font-mono text-[12.5px] font-semibold text-[#23281E] group-hover:text-[#9B7849] dark:text-[#F5F2EB] dark:group-hover:text-[#D4AE78] break-all">
              {order.receiptNo}
            </div>
            <div className="mt-0.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276] tabular-nums">
              {saleDate}
            </div>
          </button>
        </td>

        <td className="py-3 px-2.5 align-top">
          <div className="font-medium text-[#23281E] dark:text-[#F5F2EB] leading-snug">
            {firstLine?.name ?? order.customerName}
            {extraCount > 0 && (
              <span className="ml-1.5 text-[11.5px] font-normal text-[#8C6D43] dark:text-[#D4AE78]">
                +{extraCount} more
              </span>
            )}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-[#7D8075] dark:text-[#7E8276] truncate max-w-[260px]">
            {firstLine?.sku ?? order.customerName}
          </div>
        </td>

        <td className="py-3 px-2.5 align-top whitespace-nowrap">
          <div className="inline-flex items-center gap-1.5 text-[12.5px] text-[#4B4E44] dark:text-[#B5BAAC]">
            <ChannelIcon
              channel={channel}
              className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78] shrink-0"
            />
            <span>{channel}</span>
          </div>
          {order.notebookId && (
            <button
              type="button"
              onClick={() => {
                setFocusedNotebookCode(order.notebookId ?? null);
                setNotebookQrOpen(true);
              }}
              className="mt-0.5 block font-mono text-[11px] font-semibold text-[#9B7849] hover:underline dark:text-[#D4AE78] cursor-pointer"
              title={`Open physical notebook ${order.notebookId} QR record`}
            >
              {order.notebookId}
              {order.pageNumber ? ` · P.${order.pageNumber}` : ''}
            </button>
          )}
          <div className="mt-0.5 text-[11px] text-[#7D8075] dark:text-[#7E8276]">
            {order.customerName}
          </div>
        </td>

        <td className="py-3 px-2.5 align-top text-right tabular-nums text-[#23281E] dark:text-[#F5F2EB] whitespace-nowrap">
          {formatNumber(qty)}
        </td>

        <td className="py-3 px-2.5 align-top text-right whitespace-nowrap">
          <div className="font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
            {formatCurrency(order.total)}
          </div>
          <div
            className={`mt-0.5 text-[11px] tabular-nums ${
              status === 'Pending'
                ? 'font-medium text-[#A16207] dark:text-[#E0B75E]'
                : 'text-[#7D8075] dark:text-[#7E8276]'
            }`}
          >
            {status === 'Pending' ? 'Pending settlement' : unitHint}
          </div>
        </td>

        <td className="py-3 pl-2 pr-4 align-top text-right whitespace-nowrap">
          {confirmDeleteId === order.id ? (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  onDeleteSale?.(order.id);
                  setConfirmDeleteId(null);
                }}
                className="rounded px-2 py-1 text-[11px] font-medium bg-[#B91C1C] text-white"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="rounded px-2 py-1 text-[11px] font-medium text-[#6E7166] dark:text-[#9A9E92]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setSelectedReceipt(order)}
                title="View sale details"
                aria-label={`Inspect ${order.receiptNo}`}
                className="rounded-md p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:bg-[#22261D] dark:hover:text-[#F5F2EB]"
              >
                <Eye className="h-3.5 w-3.5" />
              </button>
              {onUpdateSale && (
                <button
                  type="button"
                  onClick={() => openEditSaleModal(order)}
                  title="Edit sale entry"
                  aria-label={`Edit ${order.receiptNo}`}
                  className="rounded-md p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:bg-[#22261D] dark:hover:text-[#F5F2EB]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
              {onDeleteSale && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(order.id)}
                  title="Delete sale entry"
                  aria-label={`Delete ${order.receiptNo}`}
                  className="rounded-md p-1.5 text-[#6E7166] hover:bg-[#FEE2E2] hover:text-[#B91C1C] dark:text-[#9A9E92] dark:hover:bg-[#2D1A18] dark:hover:text-[#F1B8B3]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </td>
      </tr>
    );
  };

  if (notebookQrOpen && onAddNotebookArchive && onUpdateNotebookArchive && onDeleteNotebookArchive) {
    return (
      <NotebookArchiveQrSystem
        storeName={storeName}
        operatorName={cashierName}
        notebooks={notebookArchives}
        orders={orders}
        inventory={inventory}
        initialNotebookCode={focusedNotebookCode}
        onClose={() => {
          setNotebookQrOpen(false);
          setFocusedNotebookCode(null);
          onClearInitialNotebookCode?.();
        }}
        onFilterLedgerByNotebook={(nbCode) => {
          setNotebookQrOpen(false);
          setFocusedNotebookCode(null);
          onClearInitialNotebookCode?.();
          setChannelFilter('Notebook Archive');
          setSearch(nbCode);
        }}
        onAddNotebook={onAddNotebookArchive}
        onUpdateNotebook={onUpdateNotebookArchive}
        onDeleteNotebook={onDeleteNotebookArchive}
        onAddSale={onAddSale}
        onUpdateSale={onUpdateSale}
      />
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {onImportSales && (
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleImportCsv}
          className="hidden"
        />
      )}

      {/* Clean, uncluttered Sales header */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
            Sales
          </h1>
          <PageGuideButton pageId="sales" />
        </div>

        <div className="flex items-center gap-2">
          {onAddNotebookArchive && (
            <button
              type="button"
              onClick={() => setNotebookQrOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
              <span>Notebook QR</span>
            </button>
          )}

          {/* Secondary tools grouped cleanly into a single dropdown */}
          <div ref={actionsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setActionsMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={actionsMenuOpen}
              aria-label="More sales actions"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MoreHorizontal className="h-4 w-4 text-[#6E7166] dark:text-[#9A9E92]" />
              <span className="hidden sm:inline">More</span>
            </button>

            {actionsMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 z-30 w-52 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] py-1.5 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    onOpenPos();
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[#23281E] hover:bg-[#F5F1E8] dark:text-[#F5F2EB] dark:hover:bg-[#22261D] cursor-pointer"
                >
                  <Store className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                  <span>Open POS Terminal</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    setQrOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[#23281E] hover:bg-[#F5F1E8] dark:text-[#F5F2EB] dark:hover:bg-[#22261D] cursor-pointer"
                >
                  <QrCode className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                  <span>Scan QR Code</span>
                </button>

                <div className="my-1 border-t border-[#EFEAE0] dark:border-[#272B22]" />

                {onImportSales && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActionsMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[#23281E] hover:bg-[#F5F1E8] dark:text-[#F5F2EB] dark:hover:bg-[#22261D] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5 text-[#6E7166] dark:text-[#9A9E92]" />
                    <span>Import Notebook Sheet</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  disabled={filteredOrders.length === 0}
                  onClick={() => {
                    setActionsMenuOpen(false);
                    handleExportSales();
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[#23281E] hover:bg-[#F5F1E8] disabled:opacity-45 dark:text-[#F5F2EB] dark:hover:bg-[#22261D] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[#6E7166] dark:text-[#9A9E92]" />
                  <span>Export Spreadsheet</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onAddSale ? openRecordSaleModal : onOpenPos}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0 shadow-xs cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Record Sale</span>
          </button>
        </div>
      </header>

      {importNotice && (
        <div
          role="status"
          className="rounded-xl border border-[#C6DEC8] bg-[#EEF6EF] px-4 py-2.5 text-[12.5px] font-medium text-[#2E5A36] dark:border-[#2D4A32] dark:bg-[#1A2B1D] dark:text-[#7BC488]"
        >
          {importNotice}
        </div>
      )}

      {/* 4 KPI Summary Cards matching reference layout */}
      <section aria-label="Sales Summary" className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
          <div className="text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
            Total Revenue
          </div>
          <div className="mt-2 text-[22px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
            {formatCurrency(summary.totalRevenue)}
          </div>
          <div className="mt-2 text-[11.5px] text-[#7D8075] dark:text-[#7E8276] tabular-nums">
            {formatNumber(summary.completedCount)} completed orders
          </div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
          <div className="text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
            Total Orders
          </div>
          <div className="mt-2 text-[22px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
            {formatNumber(summary.totalOrders)}
          </div>
          <div className="mt-2 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
            recorded entries
          </div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
          <div className="text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
            Avg Order Value
          </div>
          <div className="mt-2 text-[22px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
            {formatCurrency(summary.avgOrderValue)}
          </div>
          <div className="mt-2 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
            per completed sale
          </div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
          <div className="text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
            Pending Balance
          </div>
          <div className="mt-2 text-[22px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
            {formatCurrency(summary.pendingBalance)}
          </div>
          <div className="mt-2 text-[11.5px] text-[#7D8075] dark:text-[#7E8276] tabular-nums">
            {formatNumber(summary.pendingCount)} awaiting settlement
          </div>
        </div>
      </section>

      {/* Unified Sales Ledger Card (Toolbar + Grouped/Flat Table with NO horizontal scrollbar) */}
      <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-[#EFEAE0] dark:border-[#272B22] p-3.5 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative w-full sm:w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#85877C] dark:text-[#7E8276]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search order, customer, item code..."
                aria-label="Search sales"
                className="w-full rounded-lg border border-[#E3DDD0] bg-white py-2 pl-8 pr-3 text-[12.5px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
              />
            </div>

            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as 'All' | SalesChannel)}
              aria-label="Filter by source channel"
              className="rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[12.5px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
            >
              <option value="All">All Channels</option>
              {CHANNELS.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | SalesStatus)}
              aria-label="Filter by status"
              className="rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[12.5px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
            >
              <option value="All">All statuses</option>
              <option value="Completed">Completed</option>
              <option value="Pending">Pending</option>
            </select>

            <button
              type="button"
              onClick={() => setViewMode((prev) => (prev === 'grouped' ? 'flat' : 'grouped'))}
              title="Toggle Grouped by Date & Source vs Flat List"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#F8F5EE] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap"
            >
              {viewMode === 'grouped' ? (
                <Layers className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
              ) : (
                <List className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
              )}
              <span>View: {viewMode === 'grouped' ? 'Date & Source' : 'Flat'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {viewMode === 'grouped' && groupedSales.length > 0 && (
              <button
                type="button"
                onClick={toggleExpandAll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3DDD0] bg-[#F8F5EE] px-3 py-1.5 text-[12px] font-medium text-[#5C6055] hover:text-[#23281E] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB] transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="h-3 w-3" />
                <span>
                  {groupedSales.some((g) => collapsedGroups[g.key])
                    ? 'Expand all groups'
                    : 'Collapse all'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Bulk Selection Bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] bg-[#F8F5EE] px-4 py-2.5 text-[12px] dark:border-[#272B22] dark:bg-[#1D2019]">
            <span className="font-medium text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
              {selectedIds.length} {selectedIds.length === 1 ? 'sale' : 'sales'} selected
            </span>
            <div className="flex items-center gap-2">
              {onUpdateSale && (
                <button
                  type="button"
                  onClick={handleBulkMarkCompleted}
                  className="rounded-md border border-[#C6DEC8] bg-[#EEF6EF] px-2.5 py-1 font-medium text-[#2E5A36] dark:border-[#2D4A32] dark:bg-[#1A2B1D] dark:text-[#7BC488]"
                >
                  Mark Completed
                </button>
              )}
              {onDeleteSale && (
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="rounded-md border border-[#E5C9C5] bg-[#FDF7F6] px-2.5 py-1 font-medium text-[#B91C1C] dark:border-[#7A3832] dark:bg-[#2D1A18] dark:text-[#F1B8B3]"
                >
                  Delete Selected
                </button>
              )}
            </div>
          </div>
        )}

        {filteredOrders.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D4AE78]">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[14.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                {orders.length === 0 ? 'No sales recorded yet' : 'No matching sales found'}
              </p>
              <p className="mt-1 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
                Try adjusting your search, channel filter, or record a new sale.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Table (clean fit with NO horizontal scrollbar) */}
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#EFEAE0] bg-[#F8F5EE] text-[11.5px] font-semibold text-[#5C6055] dark:border-[#272B22] dark:bg-[#1D2019] dark:text-[#9A9E92]">
                    <th className="w-10 py-3 pl-4 pr-2">
                      <input
                        type="checkbox"
                        checked={
                          filteredOrders.length > 0 &&
                          selectedIds.length === filteredOrders.length
                        }
                        onChange={toggleSelectAll}
                        aria-label="Select all visible sales"
                        className="h-4 w-4 rounded border-[#D6CFC2] accent-[#2C3327] dark:accent-[#B89260] cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-2.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('order')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E] dark:hover:text-[#F5F2EB]"
                      >
                        <span>Order #</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-2.5">Item</th>
                    <th className="py-3 px-2.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('channel')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E] dark:hover:text-[#F5F2EB]"
                      >
                        <span>Source</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('qty')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E] dark:hover:text-[#F5F2EB]"
                      >
                        <span>Qty</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('total')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E] dark:hover:text-[#F5F2EB]"
                      >
                        <span>Total</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 pl-2 pr-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] text-[13px]">
                  {viewMode === 'flat'
                    ? filteredOrders.map((order) => renderOrderRow(order))
                    : groupedSales.map((group) => {
                        const isCollapsed = !!collapsedGroups[group.key];
                        return (
                          <React.Fragment key={group.key}>
                            {/* Date + Source Group Header Row */}
                            <tr className="bg-[#F6F2E9] dark:bg-[#1B1E17] border-y border-[#E6E0D3] dark:border-[#2B3025]">
                              <td colSpan={7} className="px-4 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => toggleGroup(group.key)}
                                  className="flex w-full items-center justify-between gap-4 text-left"
                                >
                                  <div className="flex flex-wrap items-center gap-3 min-w-0">
                                    {isCollapsed ? (
                                      <ChevronRight className="h-4 w-4 text-[#6E7166] dark:text-[#9A9E92] shrink-0" />
                                    ) : (
                                      <ChevronDown className="h-4 w-4 text-[#6E7166] dark:text-[#9A9E92] shrink-0" />
                                    )}
                                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                                      <Calendar className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                                      <span>{group.dateLabel}</span>
                                      <span className="font-mono text-[11px] font-normal text-[#7D8075] dark:text-[#7E8276]">
                                        ({group.dateIso})
                                      </span>
                                    </span>
                                    <span className="text-[#C8C2B4] dark:text-[#42473A]">·</span>
                                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#8C6D43] dark:text-[#D4AE78]">
                                      <ChannelIcon
                                        channel={group.channel}
                                        className="h-3.5 w-3.5 shrink-0"
                                      />
                                      <span>{group.channel}</span>
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-3 text-[12px] tabular-nums shrink-0">
                                    <span className="text-[#6E7166] dark:text-[#9A9E92]">
                                      {formatNumber(group.orders.length)}{' '}
                                      {group.orders.length === 1 ? 'order' : 'orders'} ·{' '}
                                      {formatNumber(group.totalUnits)}{' '}
                                      {group.totalUnits === 1 ? 'unit' : 'units'}
                                    </span>
                                    {group.pendingTotal > 0 && (
                                      <span className="font-medium text-[#A16207] dark:text-[#E0B75E]">
                                        Pending: {formatCurrency(group.pendingTotal)}
                                      </span>
                                    )}
                                    <span className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                                      {formatCurrency(group.totalRevenue)}
                                    </span>
                                  </div>
                                </button>
                              </td>
                            </tr>

                            {!isCollapsed && group.orders.map((order) => renderOrderRow(order))}
                          </React.Fragment>
                        );
                      })}
                </tbody>
              </table>
            </div>

            {/* Mobile Grouped / Flat List (< md) */}
            <div className="md:hidden divide-y divide-[#EFEAE0] dark:divide-[#272B22]">
              {groupedSales.map((group) => {
                const isCollapsed = !!collapsedGroups[group.key];
                return (
                  <div key={group.key}>
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.key)}
                      className="flex w-full items-center justify-between gap-2 bg-[#F6F2E9] dark:bg-[#1B1E17] px-4 py-2.5 text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isCollapsed ? (
                          <ChevronRight className="h-4 w-4 shrink-0 text-[#6E7166]" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-[#6E7166]" />
                        )}
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB] truncate">
                            {group.dateLabel} · {group.channel}
                          </div>
                          <div className="text-[11px] text-[#7D8075] dark:text-[#7E8276] tabular-nums">
                            {group.orders.length} orders · {group.totalUnits} units
                          </div>
                        </div>
                      </div>
                      <span className="text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums shrink-0">
                        {formatCurrency(group.totalRevenue)}
                      </span>
                    </button>

                    {!isCollapsed && (
                      <div className="divide-y divide-[#EFEAE0] dark:divide-[#272B22]">
                        {group.orders.map((order) => {
                          const firstLine = order.items[0];
                          const qty = order.items.reduce((s, l) => s + l.quantity, 0);
                          return (
                            <button
                              key={order.id}
                              type="button"
                              onClick={() => setSelectedReceipt(order)}
                              className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-[#F8F5EE] dark:hover:bg-[#1D2019] transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="font-mono text-[11.5px] font-semibold text-[#9B7849] dark:text-[#D4AE78]">
                                  {order.receiptNo}
                                </div>
                                <div className="truncate text-[13.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                                  {firstLine?.name ?? order.customerName}
                                </div>
                                <div className="mt-0.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
                                  {order.customerName} · {qty} {qty === 1 ? 'unit' : 'units'}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
                                  {formatCurrency(order.total)}
                                </div>
                                {inferStatus(order) === 'Pending' && (
                                  <div className="text-[11px] font-medium text-[#A16207] dark:text-[#E0B75E]">
                                    Pending
                                  </div>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Record / Edit Sale Modal */}
      {saleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 dark:bg-black/75 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6 shadow-xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0] dark:border-[#272B22]">
              <h2 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                {editingOrder ? `Edit ${editingOrder.receiptNo}` : 'Record New Sale'}
              </h2>
              <button
                type="button"
                onClick={() => setSaleModalOpen(false)}
                aria-label="Close sale modal"
                className="rounded-lg p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] dark:text-[#9A9E92] dark:hover:bg-[#22261D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSale} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Sale Date
                  </label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Source Channel
                  </label>
                  <select
                    value={formChannel}
                    onChange={(e) => setFormChannel(e.target.value as SalesChannel)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  >
                    {CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {formChannel === 'Notebook Archive' && (
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E6E0D3] bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#1B1E17] p-2.5">
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                      Physical Notebook
                    </label>
                    <select
                      value={formNotebookId}
                      onChange={(e) => setFormNotebookId(e.target.value)}
                      className="w-full rounded-lg border border-[#DDD6C7] bg-white px-2.5 py-1.5 text-[12.5px] font-mono focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                    >
                      <option value="">Unassigned</option>
                      {notebookArchives.map((nb) => (
                        <option key={nb.id} value={nb.code}>
                          {nb.code} · {nb.periodLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                      Page #
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="e.g. 14"
                      value={formPageNumber}
                      onChange={(e) => setFormPageNumber(e.target.value)}
                      className="w-full rounded-lg border border-[#DDD6C7] bg-white px-2.5 py-1.5 text-[12.5px] tabular-nums focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                    />
                  </div>
                </div>
              )}

              {inventory.length > 0 && (!editingOrder || editingOrder.items.length <= 1) && (
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Catalog Item (Optional)
                  </label>
                  <select
                    value={formItemId}
                    onChange={(e) => handleInventorySelectChange(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  >
                    <option value="">Custom item entry</option>
                    {inventory.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.sku})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(!editingOrder || editingOrder.items.length <= 1) && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                      Item Name
                    </label>
                    <input
                      type="text"
                      required
                      value={formItemName}
                      onChange={(e) => setFormItemName(e.target.value)}
                      className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                      Item Code
                    </label>
                    <input
                      type="text"
                      value={formSku}
                      onChange={(e) => setFormSku(e.target.value)}
                      className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] font-mono focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Qty
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    disabled={Boolean(editingOrder && editingOrder.items.length > 1)}
                    value={formQty}
                    onChange={(e) => setFormQty(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] tabular-nums focus:border-[#B89260] focus:outline-none disabled:opacity-60 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Unit Price
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    disabled={Boolean(editingOrder && editingOrder.items.length > 1)}
                    value={formUnitPrice}
                    onChange={(e) => setFormUnitPrice(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] tabular-nums focus:border-[#B89260] focus:outline-none disabled:opacity-60 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                  Customer / Ledger Note
                </label>
                <input
                  type="text"
                  required
                  value={formCustomer}
                  onChange={(e) => setFormCustomer(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Payment Method
                  </label>
                  <select
                    value={formPayment}
                    onChange={(e) => setFormPayment(e.target.value as PosPaymentMethod)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Transfer">Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Settlement Status
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as SalesStatus)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  >
                    <option value="Completed">Completed</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#EFEAE0] dark:border-[#272B22]">
                <button
                  type="button"
                  onClick={() => setSaleModalOpen(false)}
                  className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78]"
                >
                  {editingOrder ? 'Save Changes' : 'Record Sale'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Inspector Modal */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 dark:bg-black/75 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Receipt ${selectedReceipt.receiptNo}`}
            className="w-full max-w-md rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6 shadow-xl"
          >
            <div className="flex items-start justify-between border-b border-[#EFEAE0] dark:border-[#272B22] pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E0D3] bg-[#F8F5EE] text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D4AE78]">
                  <Receipt className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="font-serif text-[19px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                    {selectedReceipt.receiptNo}
                  </h2>
                  <p className="text-[12px] text-[#6E7166] dark:text-[#9A9E92]">
                    {inferSaleDate(selectedReceipt)} · {inferChannel(selectedReceipt)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                aria-label="Close receipt details"
                className="rounded-lg p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] dark:text-[#9A9E92] dark:hover:bg-[#22261D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 text-[12.5px] text-[#5C6055] dark:text-[#9A9E92]">
              <div className="flex justify-between gap-2">
                <span>Customer</span>
                <span className="font-medium text-[#23281E] dark:text-[#F5F2EB]">
                  {selectedReceipt.customerName}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Cashier / Operator</span>
                <span className="font-medium text-[#23281E] dark:text-[#F5F2EB]">
                  {selectedReceipt.cashierName}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Payment &amp; Status</span>
                <span className="font-medium text-[#23281E] dark:text-[#F5F2EB]">
                  {selectedReceipt.paymentMethod} · {inferStatus(selectedReceipt)}
                </span>
              </div>
              {selectedReceipt.notebookId && (
                <div className="flex justify-between gap-2">
                  <span>Physical Notebook</span>
                  <button
                    type="button"
                    onClick={() => {
                      const code = selectedReceipt.notebookId ?? null;
                      setSelectedReceipt(null);
                      setFocusedNotebookCode(code);
                      setNotebookQrOpen(true);
                    }}
                    className="font-mono font-semibold text-[#9B7849] hover:underline dark:text-[#D4AE78] cursor-pointer"
                  >
                    {selectedReceipt.notebookId}
                    {selectedReceipt.pageNumber ? ` · Page ${selectedReceipt.pageNumber}` : ''}
                  </button>
                </div>
              )}
            </div>

            <div className="mt-3.5 max-h-[200px] overflow-y-auto divide-y divide-[#EFEAE0] dark:divide-[#272B22] border-t border-b border-[#EFEAE0] dark:border-[#272B22] text-[12.5px]">
              {selectedReceipt.items.map((line, idx) => (
                <div
                  key={`${line.inventoryId}-${idx}`}
                  className="flex items-center justify-between py-2.5 gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[#23281E] dark:text-[#F5F2EB] font-medium truncate">
                      {line.quantity}× {line.name}
                    </div>
                    <div className="font-mono text-[11px] text-[#7D8075] dark:text-[#7E8276]">
                      {line.sku} · {formatCurrency(line.unitPrice)} each
                    </div>
                  </div>
                  <span className="font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums shrink-0">
                    {formatCurrency(line.unitPrice * line.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-3.5 space-y-1 text-[13px]">
              <div className="flex justify-between text-[#5C6055] dark:text-[#9A9E92]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(selectedReceipt.subtotal)}</span>
              </div>
              {selectedReceipt.discountAmount > 0 && (
                <div className="flex justify-between text-[#2E5A36] dark:text-[#7BC488]">
                  <span>Discount ({selectedReceipt.discountPercent}%)</span>
                  <span className="tabular-nums">
                    -{formatCurrency(selectedReceipt.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#5C6055] dark:text-[#9A9E92]">
                <span>Tax</span>
                <span className="tabular-nums">{formatCurrency(selectedReceipt.taxAmount)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#EFEAE0] dark:border-[#272B22] text-[15px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(selectedReceipt.total)}</span>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2.5">
              {inferStatus(selectedReceipt) === 'Pending' && onUpdateSale && (
                <button
                  type="button"
                  onClick={() => {
                    const updated: PosOrder = {
                      ...selectedReceipt,
                      status: 'Completed',
                      pendingBalance: 0,
                      amountTendered: selectedReceipt.total,
                    };
                    onUpdateSale(updated);
                    setSelectedReceipt(updated);
                  }}
                  className="flex-1 rounded-lg border border-[#C6DEC8] bg-[#EEF6EF] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#2E5A36] dark:border-[#2D4A32] dark:bg-[#1A2B1D] dark:text-[#7BC488]"
                >
                  Mark Completed
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedReceipt(null);
                  onOpenPos();
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2.5 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20]"
              >
                <Store className="h-3.5 w-3.5" />
                <span>Open POS</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="flex-1 rounded-lg bg-[#2C3327] px-4 py-2.5 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sales Receipt & Physical Notebook QR Scanner */}
      <QrScannerModal
        open={qrOpen}
        contextTitle="Sales & Physical Notebook QR Scanner"
        helperText="Scan a physical notebook cover QR (e.g., NB-01), receipt code (POS-1003), or item code."
        placeholder="e.g., NB-01, POS-1003, or CR-BEV-101"
        suggestions={[
          ...notebookArchives.slice(0, 2).map((nb) => ({
            code: nb.code,
            label: `${nb.code} · ${nb.periodLabel}`,
          })),
          ...orders.slice(0, 2).map((o) => ({ code: o.receiptNo, label: o.customerName })),
        ]}
        onClose={() => setQrOpen(false)}
        onScanCode={(code) => {
          const matchedNotebook = parseNotebookCodeFromScan(code, notebookArchives);
          if (matchedNotebook) {
            setFocusedNotebookCode(matchedNotebook.code);
            setNotebookQrOpen(true);
            return {
              ok: true,
              message: `Opened physical notebook ${matchedNotebook.code} (${matchedNotebook.periodLabel}).`,
              autoClose: true,
            };
          }

          const normalized = code.trim().toLowerCase();
          const matchedOrder = orders.find(
            (o) =>
              o.receiptNo.toLowerCase() === normalized ||
              o.id.toLowerCase() === normalized ||
              o.customerName.toLowerCase() === normalized ||
              o.items.some((line) => line.sku.toLowerCase() === normalized)
          );
          if (!matchedOrder) {
            return {
              ok: false,
              message:
                orders.length === 0
                  ? 'No sales receipts recorded yet.'
                  : `No notebook or receipt found matching "${code.trim()}".`,
            };
          }
          setSelectedReceipt(matchedOrder);
          return {
            ok: true,
            message: `Opened receipt ${matchedOrder.receiptNo} (${matchedOrder.customerName}).`,
            autoClose: true,
          };
        }}
      />
    </div>
  );
};
