import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PageGuideButton } from '../components/PageGuideButton';
import { HeaderMoreMenu } from '../components/HeaderMoreMenu';
import { SortControl } from '../components/SortControl';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRightLeft,
  BookOpen,
  CheckCircle2,
  Minus,
  Download,
  Upload,
  Pencil,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Trash2,
  X,
  Settings2,
} from 'lucide-react';
import { InventoryItem, NotebookArchive, PosMobileTab, PosOrder, SaleChannel, SaleRecord, SaleStatus, SalesFieldKey, ShortcutAction, WorkspaceSettings } from '../types';
import { downloadCsv, formatCurrency, formatNumber, getCurrencySymbol } from '../utils/format';
import { api } from '../api/client';
import type { UtangCustomer } from '../types';
import { NotebookImportModal, NotebookImportPreview, NotebookImportResult } from '../components/NotebookImportModal';
import { NotebookArchiveQrSystem } from '../components/NotebookArchiveQrSystem';
import { SalesNotebookActionModal } from '../components/SalesNotebookActionModal';
import { getSaleNotebookCode, parseNotebookCodeFromScan } from '../utils/notebookQr';
import { usePrompt } from '../components/PromptDialog';
import { QrScannerModal } from '../components/QrScannerModal';
import { extractScanCandidates, findInventoryByScan, getItemRetailPrice } from '../utils/qrCode';
import { PosPage } from './PosPage';

interface SalesPageProps {
  sales: SaleRecord[];
  inventory: InventoryItem[];
  onAddSale: (sale: Omit<SaleRecord, 'id'>, deductInventory: boolean) => void | Promise<void>;
  onAddSales?: (order: Omit<SaleRecord, 'id' | 'inventoryItemId' | 'itemName' | 'sku' | 'quantity' | 'unitPrice' | 'unitSold'> & { items: Array<{ inventoryItemId?: string; itemName: string; sku?: string; quantity: number; unitPrice: number; unitSold?: SaleRecord['unitSold'] }> }, deductInventory: boolean) => void | Promise<void>;
  onUpdateSale: (sale: SaleRecord) => void | Promise<void>;
  onDeleteSale: (id: string) => void | Promise<void>;
  onDeleteSales: (saleIds: string[]) => Promise<{ voidedSaleIds: string[]; blockedOrders: Array<{ orderNumber: string; reason: string }> }>;
  onPermanentlyDeleteSales: (saleIds: string[]) => Promise<string[]>;
  onVoidNotebookSale: (id: string, notebookCode: string) => void | Promise<void>;
  onArchiveSales: (saleIds: string[], archived: boolean) => void | Promise<void>;
  onImportSalesToNotebooks?: (saleIds: string[], notebookIds: string[]) => Promise<{ sales: SaleRecord[]; importedCount: number; skipped: Array<{ orderNumber: string; notebookCode: string; reason: string }> }>;
  onTransferSalesToNotebook?: (saleIds: string[], targetNotebookId: string) => Promise<{ sales: SaleRecord[]; transferredCount: number; skipped: Array<{ orderNumber: string; reason: string }> }>;
  requireCustomerName?: boolean;
  requireSaleStatus?: boolean;
  fieldVisibility?: Partial<Record<SalesFieldKey, boolean>>;
  keyboardShortcuts?: Partial<Record<ShortcutAction, string>>;
  onSaveSettings: (next: WorkspaceSettings) => void;
  settings: WorkspaceSettings;
  cashierName?: string;
  notebookArchives?: NotebookArchive[];
  initialNotebookCode?: string | null;
  onClearInitialNotebookCode?: () => void;
  onAddNotebookArchive?: (nb: Omit<NotebookArchive, 'id' | 'createdAt'>) => Promise<NotebookArchive | void> | void;
  onUpdateNotebookArchive?: (nb: NotebookArchive) => void;
  onDeleteNotebookArchive?: (id: string) => void;
}

type SortField = 'orderNumber' | 'date' | 'customerName' | 'channel' | 'quantity' | 'total' | 'status';
type SalesGroupBy = 'none' | 'channel' | 'status' | 'date';
type StatusFilter = 'All' | SaleStatus;
type ChannelFilter = 'All' | SaleChannel | 'Notebook Archive';

const CHANNELS: SaleChannel[] = ['In-Store', 'Online', 'Wholesale', 'POS'];
const UNASSIGNED_NOTEBOOK_FILTER = '__unassigned_notebook__';
const STATUSES: SaleStatus[] = ['Completed', 'Pending', 'UTANG', 'PARTIAL', 'FOR_DELIVERY'];

function getStatusBadgeClass(status: SaleStatus): string {
  if (status === 'Completed' || status === 'COMPLETED') {
    return 'bg-[#EEF2EA] text-[#2E3628] border-[#D8E0D0]';
  }
  if (status === 'Pending' || status === 'PENDING' || status === 'UTANG' || status === 'PARTIAL' || status === 'FOR_DELIVERY') {
    return 'bg-[#FBF3E4] text-[#8E6733] border-[#EAD8B8]';
  }
  return 'bg-[#F9ECE9] text-[#8C3A2B] border-[#E8C9C3]';
}

function distinctOrderCount(records: SaleRecord[]): number {
  return new Set(records.map((sale) => typeof sale.extraMetadata?.orderGroupId === 'string' ? sale.extraMetadata.orderGroupId : sale.orderNumber)).size;
}

function isNotebookSale(sale: SaleRecord): boolean {
  return sale.recordSource === 'NOTEBOOK_ARCHIVE' || String(sale.channel) === 'Notebook Archive';
}

function getDisplayChannel(sale: SaleRecord): string {
  return isNotebookSale(sale) ? 'Notebook Archive' : sale.channel;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (char === '"' && quoted && input[i + 1] === '"') { cell += '"'; i += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && input[i + 1] === '\n') i += 1;
      row.push(cell); cell = '';
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else cell += char;
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

export const SalesPage: React.FC<SalesPageProps> = ({
  sales,
  inventory,
  onAddSale,
  onAddSales,
  onUpdateSale,
  onDeleteSale,
  onDeleteSales,
  onPermanentlyDeleteSales,
  onVoidNotebookSale,
  onArchiveSales,
  requireCustomerName = false,
  requireSaleStatus = false,
  fieldVisibility = {},
  keyboardShortcuts = {},
  onSaveSettings,
  settings,
  cashierName = 'Cashier',
  notebookArchives = [],
  initialNotebookCode = null,
  onClearInitialNotebookCode,
  onAddNotebookArchive,
  onUpdateNotebookArchive,
  onDeleteNotebookArchive,
  onImportSalesToNotebooks,
  onTransferSalesToNotebook,
}) => {
  const [search, setSearch] = useState('');
  const [salesLandingOpen, setSalesLandingOpen] = useState(!initialNotebookCode);
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('All');
  const [notebookFilter, setNotebookFilter] = useState('All');
  const [activeNotebookId, setActiveNotebookId] = useState(() => notebookArchives.find((notebook) => notebook.code.toLowerCase() === initialNotebookCode?.toLowerCase())?.id ?? '');
  const activeNotebook = notebookArchives.find((notebook) => notebook.id === activeNotebookId) ?? null;
  const selectActiveNotebook = (notebookId: string) => {
    setActiveNotebookId(notebookId);
    const notebook = notebookArchives.find((entry) => entry.id === notebookId);
    if (notebook) { setNotebookFilter(notebook.id); setChannelFilter('Notebook Archive'); }
  };
  const addSaleToActiveNotebook = (sale: Omit<SaleRecord, 'id'>, deductInventory: boolean) => {
    if (!activeNotebook) return Promise.reject(new Error('Select or create a Sales Notebook before recording sales.'));
    return onAddSale({ ...sale, extraMetadata: { ...(sale.extraMetadata ?? {}), notebookId: activeNotebook.id, notebookCode: activeNotebook.code } }, deductInventory);
  };
  const addOrderToActiveNotebook = (order: Parameters<NonNullable<typeof onAddSales>>[0], deductInventory: boolean) => {
    if (!activeNotebook) return Promise.reject(new Error('Select or create a Sales Notebook before recording sales.'));
    if (!onAddSales) return Promise.reject(new Error('Multi-item checkout is unavailable.'));
    return onAddSales({ ...order, extraMetadata: { ...(order.extraMetadata ?? {}), notebookId: activeNotebook.id, notebookCode: activeNotebook.code } }, deductInventory);
  };
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [sortField, setSortField] = useState<SortField>('orderNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [groupBy, setGroupBy] = useState<SalesGroupBy>('none');

  const [modalOpen, setModalOpen] = useState(false);
  const [quickSaleOpen, setQuickSaleOpen] = useState(false);
  const [quickQrOpen, setQuickQrOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [quickSaleError, setQuickSaleError] = useState('');
  const [quickSaleBusy, setQuickSaleBusy] = useState(false);
  const [quickPaymentMode, setQuickPaymentMode] = useState<'Cash' | 'UTANG'>('Cash');
  const [quickCustomerId, setQuickCustomerId] = useState('');
  const [quickCustomerName, setQuickCustomerName] = useState('Walk-in');
  const [quickCart, setQuickCart] = useState<Array<{ inventoryItemId: string; itemName: string; sku?: string; quantity: number; unitPrice: number; unitSold?: SaleRecord['unitSold'] }>>([]);
  const quickSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [editingSale, setEditingSale] = useState<SaleRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmBulkDeleteOpen, setConfirmBulkDeleteOpen] = useState(false);
  const [confirmPermanentDeleteOpen, setConfirmPermanentDeleteOpen] = useState(false);
  const [notebookActionMode, setNotebookActionMode] = useState<'import' | 'transfer' | null>(null);
  const [notebookActionBusy, setNotebookActionBusy] = useState(false);
  const [notebookActionError, setNotebookActionError] = useState('');

  const [orderNumber, setOrderNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [channel, setChannel] = useState<SaleChannel>('In-Store');
  const [selectedInventoryId, setSelectedInventoryId] = useState('');
  const [itemName, setItemName] = useState('');
  const [sku, setSku] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('0');
  const [status, setStatus] = useState<SaleStatus>('Completed');
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [deductInventory, setDeductInventory] = useState(true);
  const [customerId, setCustomerId] = useState('');
  const [creditCustomers, setCreditCustomers] = useState<UtangCustomer[]>([]);
  const [discountAmount, setDiscountAmount] = useState('0');
  const [amountPaid, setAmountPaid] = useState('0');
  const [saleCart, setSaleCart] = useState<Array<{ inventoryItemId?: string; itemName: string; sku?: string; quantity: number; unitPrice: number; unitSold?: SaleRecord['unitSold'] }>>([]);
  const { showAlert } = usePrompt();
  const [importingNotebook, setImportingNotebook] = useState(false);
  const [notebookPreview, setNotebookPreview] = useState<NotebookImportPreview | null>(null);
  const [notebookResult, setNotebookResult] = useState<NotebookImportResult | null>(null);
  const [notebookImportError, setNotebookImportError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [visibleFields, setVisibleFields] = useState(fieldVisibility);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkChannel, setBulkChannel] = useState<SaleChannel>('In-Store');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState('');
  const [bulkNotice, setBulkNotice] = useState('');
  const [bulkDeleteBusy, setBulkDeleteBusy] = useState(false);
  const [permanentDeleteBusy, setPermanentDeleteBusy] = useState(false);
  const [showArchivedSales, setShowArchivedSales] = useState(false);
  const [posOpen, setPosOpen] = useState(false);
  const [posMobileTab, setPosMobileTab] = useState<PosMobileTab>('kiosk');
  const [posCartCount, setPosCartCount] = useState(0);
  const [posOrders, setPosOrders] = useState<PosOrder[]>([]);
  const [qrOpen, setQrOpen] = useState(false);
  const [notebookQrOpen, setNotebookQrOpen] = useState(Boolean(initialNotebookCode));
  const [focusedNotebookCode, setFocusedNotebookCode] = useState<string | null>(initialNotebookCode);
  const visible = (key: SalesFieldKey) => visibleFields[key] !== false;

  useEffect(() => setVisibleFields(fieldVisibility), [fieldVisibility]);

  useEffect(() => {
    if (!quickSaleOpen) return;
    const timer = window.setTimeout(() => quickSearchInputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [quickSaleOpen]);

  useEffect(() => {
    if (initialNotebookCode) {
      const notebook = notebookArchives.find((entry) => entry.code.toLowerCase() === initialNotebookCode.toLowerCase());
      if (notebook) setActiveNotebookId(notebook.id);
      setFocusedNotebookCode(initialNotebookCode);
      setNotebookQrOpen(true);
      setSalesLandingOpen(false);
    }
  }, [initialNotebookCode, notebookArchives]);

  const shortcutMatches = (event: KeyboardEvent, shortcut?: string) => {
    if (!shortcut) return false;
    const parts = shortcut.toLowerCase().split('+').map((part) => part.trim());
    const key = parts[parts.length - 1];
    return event.key.toLowerCase() === key && event.altKey === parts.includes('alt') &&
      event.ctrlKey === parts.includes('ctrl') && event.shiftKey === parts.includes('shift') && event.metaKey === parts.includes('meta');
  };

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
      if (shortcutMatches(event, keyboardShortcuts.newSale) && !typing) { event.preventDefault(); openQuickSale(); }
      else if (shortcutMatches(event, keyboardShortcuts.bulkEditSales) && !typing) { event.preventDefault(); setSelectedIds(sales.map((sale) => sale.id)); }
      else if (shortcutMatches(event, keyboardShortcuts.searchSales) && !typing) {
        event.preventDefault(); document.querySelector<HTMLInputElement>('[aria-label="Search sales orders"]')?.focus();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [keyboardShortcuts]);

  const isArchived = (sale: SaleRecord) => typeof sale.extraMetadata?.archivedAt === 'string';
  const viewSales = useMemo(() => sales.filter((sale) => isArchived(sale) === showArchivedSales), [sales, showArchivedSales]);
  const notebookFilterOptions = useMemo(() => {
    const knownCodes = new Map<string, string>();
    const idForCode = new Map(notebookArchives.map((notebook) => [notebook.code.toUpperCase(), notebook.id]));
    notebookArchives.forEach((notebook) => knownCodes.set(notebook.id, notebook.title ? `${notebook.code} · ${notebook.title}` : notebook.code));
    sales.forEach((sale) => {
      const code = getSaleNotebookCode(sale);
      if (code) {
        const notebookId = typeof sale.extraMetadata?.notebookId === 'string' && notebookArchives.some((notebook) => notebook.id === sale.extraMetadata?.notebookId)
          ? sale.extraMetadata.notebookId
          : idForCode.get(code.toUpperCase()) ?? code;
        if (!knownCodes.has(notebookId)) knownCodes.set(notebookId, code);
      }
    });
    return [...knownCodes.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [notebookArchives, sales]);
  const hasUnassignedNotebookSales = sales.some((sale) => isNotebookSale(sale) && !getSaleNotebookCode(sale));

  useEffect(() => {
    if (notebookFilter === UNASSIGNED_NOTEBOOK_FILTER && !hasUnassignedNotebookSales) setNotebookFilter('All');
  }, [notebookFilter, hasUnassignedNotebookSales]);

  const saveFieldVisibility = (key: SalesFieldKey, checked: boolean) => {
    const nextVisibility = { ...visibleFields, [key]: checked };
    setVisibleFields(nextVisibility);
    onSaveSettings({ ...settings, salesFieldVisibility: nextVisibility });
  };

  const toggleOrderSelection = (sale: SaleRecord, checked: boolean) => {
    const orderKey = typeof sale.extraMetadata?.orderGroupId === 'string' ? sale.extraMetadata.orderGroupId : sale.orderNumber;
    const orderIds = sales.filter((candidate) => (typeof candidate.extraMetadata?.orderGroupId === 'string' ? candidate.extraMetadata.orderGroupId : candidate.orderNumber) === orderKey).map((candidate) => candidate.id);
    setSelectedIds((ids) => checked ? [...new Set([...ids, ...orderIds])] : ids.filter((id) => !orderIds.includes(id)));
  };

  const applyBulkArchive = async (archived: boolean) => {
    setBulkBusy(true);
    setBulkError('');
    setBulkNotice('');
    try {
      await onArchiveSales(selectedIds, archived);
      const orderCount = distinctOrderCount(sales.filter((sale) => selectedIds.includes(sale.id)));
      setSelectedIds([]);
      setBulkNotice(`${orderCount} ${orderCount === 1 ? 'order' : 'orders'} ${archived ? 'archived' : 'restored'}.`);
    } catch (error) {
      setBulkError(error instanceof Error ? error.message : 'Could not update archived sales.');
    } finally { setBulkBusy(false); }
  };

  const handleBulkDelete = async () => {
    setBulkDeleteBusy(true);
    setBulkError('');
    setBulkNotice('');
    try {
      const result = await onDeleteSales(selectedIds);
      setSelectedIds([]);
      setConfirmBulkDeleteOpen(false);
      if (result.blockedOrders.length) {
        const blockedNames = result.blockedOrders.slice(0, 3).map((order) => order.orderNumber).join(', ');
        const remainder = result.blockedOrders.length > 3 ? `, plus ${result.blockedOrders.length - 3} more` : '';
        setBulkNotice(`${result.voidedSaleIds.length} sale lines voided. ${result.blockedOrders.length} orders were skipped because their credit balances are unsettled: ${blockedNames}${remainder}.`);
      } else {
        setBulkNotice(`${result.voidedSaleIds.length} sale lines voided. Their records remain in sales history.`);
      }
    } catch (error) {
      setBulkError(error instanceof Error ? error.message : 'Could not delete selected sales.');
    } finally {
      setBulkDeleteBusy(false);
    }
  };

  const handlePermanentDeleteSales = async () => {
    setPermanentDeleteBusy(true);
    setBulkError('');
    setBulkNotice('');
    try {
      const deletedIds = await onPermanentlyDeleteSales(selectedIds);
      setSelectedIds([]);
      setConfirmPermanentDeleteOpen(false);
      setBulkNotice(`${deletedIds.length} sale rows permanently deleted. Linked stock was returned where applicable.`);
    } catch (error) {
      setBulkError(error instanceof Error ? error.message : 'Could not permanently delete selected sales.');
    } finally { setPermanentDeleteBusy(false); }
  };

  const applyBulkChannel = async () => {
    setBulkBusy(true);
    try {
      await Promise.all(sales.filter((sale) => selectedIds.includes(sale.id)).map((sale) => onUpdateSale({ ...sale, channel: bulkChannel })));
      setSelectedIds([]);
    } finally { setBulkBusy(false); }
  };

  const handleNotebookActionConfirm = async (targetNotebookIds: string[]) => {
    if (!notebookActionMode || targetNotebookIds.length === 0) return;
    setNotebookActionBusy(true);
    setNotebookActionError('');
    setBulkError('');
    setBulkNotice('');
    try {
      if (notebookActionMode === 'import' && onImportSalesToNotebooks) {
        const result = await onImportSalesToNotebooks(selectedIds, targetNotebookIds);
        setSelectedIds([]);
        setNotebookActionMode(null);
        const skippedNote = result.skipped.length > 0 ? ` (${result.skipped.length} skipped because already in target notebook.)` : '';
        setBulkNotice(
          `Imported ${result.importedCount} sale ${result.importedCount === 1 ? 'line' : 'lines'} to ${targetNotebookIds.length} ${targetNotebookIds.length === 1 ? 'notebook' : 'notebooks'}.${skippedNote}`
        );
      } else if (notebookActionMode === 'transfer' && onTransferSalesToNotebook) {
        const result = await onTransferSalesToNotebook(selectedIds, targetNotebookIds[0]);
        setSelectedIds([]);
        setNotebookActionMode(null);
        const skippedNote = result.skipped.length > 0 ? ` (${result.skipped.length} already in target notebook.)` : '';
        setBulkNotice(
          `Transferred ${result.transferredCount} sale ${result.transferredCount === 1 ? 'line' : 'lines'} to the selected notebook.${skippedNote}`
        );
      }
    } catch (error) {
      setNotebookActionError(error instanceof Error ? error.message : 'Could not complete notebook action.');
    } finally {
      setNotebookActionBusy(false);
    }
  };

  useEffect(() => {
    api.getUtangCustomers().then(setCreditCustomers).catch(() => setCreditCustomers([]));
  }, []);

  const summary = useMemo(() => {
    const completed = viewSales.filter((s) => s.status === 'Completed' || s.status === 'COMPLETED');
    const pending = viewSales.filter((s) => ['Pending', 'PENDING', 'UTANG', 'PARTIAL', 'FOR_DELIVERY'].includes(s.status));
    const totalRevenue = completed.reduce((sum, s) => sum + s.quantity * s.unitPrice - (s.discountAmount ?? 0), 0);
    const pendingTotal = pending.reduce((sum, s) => sum + Math.max(0, s.quantity * s.unitPrice - (s.discountAmount ?? 0) - (s.amountPaid ?? 0)), 0);
    const totalOrders = distinctOrderCount(viewSales);
    const completedOrders = distinctOrderCount(completed);
    const pendingOrders = distinctOrderCount(pending);
    const avgOrderValue = completedOrders > 0 ? totalRevenue / completedOrders : 0;

    return {
      totalRevenue,
      totalOrders,
      completedCount: completedOrders,
      avgOrderValue,
      pendingTotal,
      pendingCount: pendingOrders,
    };
  }, [viewSales]);

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = viewSales.filter((sale) => {
      if (channelFilter === 'Notebook Archive' && !isNotebookSale(sale)) return false;
      if (channelFilter !== 'All' && channelFilter !== 'Notebook Archive' && sale.channel !== channelFilter) return false;
      if (notebookFilter === UNASSIGNED_NOTEBOOK_FILTER && (!isNotebookSale(sale) || getSaleNotebookCode(sale))) return false;
      if (notebookFilter !== 'All' && notebookFilter !== UNASSIGNED_NOTEBOOK_FILTER) {
        const code = getSaleNotebookCode(sale);
        const metadataId = typeof sale.extraMetadata?.notebookId === 'string' ? sale.extraMetadata.notebookId : '';
        const belongsToNotebook = metadataId === notebookFilter ||
          notebookArchives.some((notebook) => notebook.id === notebookFilter && notebook.code.toUpperCase() === code?.toUpperCase()) ||
          (!notebookArchives.some((notebook) => notebook.id === notebookFilter) && code?.toUpperCase() === notebookFilter.toUpperCase());
        if (!belongsToNotebook) return false;
      }
      if (statusFilter !== 'All' && sale.status !== statusFilter) return false;
      if (!q) return true;
      return (
        sale.orderNumber.toLowerCase().includes(q) ||
        sale.customerName.toLowerCase().includes(q) ||
        sale.itemName.toLowerCase().includes(q) ||
        (sale.sku ?? '').toLowerCase().includes(q) ||
        getDisplayChannel(sale).toLowerCase().includes(q) ||
        (getSaleNotebookCode(sale) ?? '').toLowerCase().includes(q)
      );
    });

    const getGroupValue = (sale: SaleRecord) => {
      if (groupBy === 'channel') return getDisplayChannel(sale);
      if (groupBy === 'status') return sale.status;
      if (groupBy === 'date') return sale.date.slice(0, 10);
      return '';
    };

    return [...list].sort((a, b) => {
      if (groupBy !== 'none') {
        const groupCmp =
          groupBy === 'date'
            ? getGroupValue(b).localeCompare(getGroupValue(a))
            : getGroupValue(a).localeCompare(getGroupValue(b));
        if (groupCmp !== 0) return groupCmp;
      }
      let comparison = 0;
      if (sortField === 'orderNumber') comparison = a.orderNumber.localeCompare(b.orderNumber);
      else if (sortField === 'date') comparison = a.date.localeCompare(b.date);
      else if (sortField === 'customerName') comparison = a.customerName.localeCompare(b.customerName);
      else if (sortField === 'channel') comparison = getDisplayChannel(a).localeCompare(getDisplayChannel(b));
      else if (sortField === 'quantity') comparison = a.quantity - b.quantity;
      else if (sortField === 'total')
        comparison = (a.quantity * a.unitPrice - (a.discountAmount ?? 0)) - (b.quantity * b.unitPrice - (b.discountAmount ?? 0));
      else if (sortField === 'status') comparison = a.status.localeCompare(b.status);
      return sortDir === 'asc' ? comparison : -comparison;
    });
  }, [viewSales, search, channelFilter, notebookFilter, notebookArchives, statusFilter, sortField, sortDir, groupBy]);

  const filteredUnits = useMemo(
    () => filteredSales.reduce((sum, s) => sum + s.quantity, 0),
    [filteredSales]
  );

  const filteredRevenue = useMemo(
    () =>
      filteredSales
        .filter((s) => s.status !== 'Refunded' && s.status !== 'REFUNDED' && s.status !== 'VOIDED')
        .reduce((sum, s) => sum + s.quantity * s.unitPrice - (s.discountAmount ?? 0), 0),
    [filteredSales]
  );

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const formatToday = () =>
    new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });

  const openQuickSale = () => {
    if (!activeNotebook) { setNotebookQrOpen(true); return; }
    setQuickCart([]);
    setQuickSearch('');
    setQuickSaleError('');
    setQuickPaymentMode('Cash');
    setQuickCustomerId('');
    setQuickCustomerName(requireCustomerName ? '' : 'Walk-in');
    setQuickSaleOpen(true);
  };

  const closeQuickSale = () => {
    setQuickQrOpen(false);
    setQuickSaleOpen(false);
  };

  const addQuickItem = (item: InventoryItem) => {
    const existing = quickCart.find((line) => line.inventoryItemId === item.id);
    if (item.quantity <= 0 || (existing?.quantity ?? 0) + 1 > item.quantity) {
      setQuickSaleError(`${item.name} has no more available stock to add.`);
      return false;
    }
    setQuickCart((current) => {
      const found = current.find((line) => line.inventoryItemId === item.id);
      if (found) {
        return current.map((line) => line.inventoryItemId === item.id ? { ...line, quantity: line.quantity + 1 } : line);
      }
      return [...current, {
        inventoryItemId: item.id,
        itemName: item.name,
        sku: item.sku || undefined,
        quantity: 1,
        unitPrice: getItemRetailPrice(item),
        unitSold: item.sellingUnit ?? item.baseUnit ?? 'pc',
      }];
    });
    setQuickSearch('');
    setQuickSaleError('');
    return true;
  };

  const changeQuickQuantity = (itemId: string, delta: number) => {
    const line = quickCart.find((candidate) => candidate.inventoryItemId === itemId);
    const item = inventory.find((candidate) => candidate.id === itemId);
    if (!line || !item) return;
    const nextQuantity = line.quantity + delta;
    if (nextQuantity <= 0) {
      setQuickCart((current) => current.filter((candidate) => candidate.inventoryItemId !== itemId));
      return;
    }
    if (nextQuantity > item.quantity) {
      setQuickSaleError(`Only ${formatNumber(item.quantity)} ${item.sellingUnit ?? item.baseUnit ?? 'pc'} available for ${item.name}.`);
      return;
    }
    setQuickCart((current) => current.map((candidate) => candidate.inventoryItemId === itemId ? { ...candidate, quantity: nextQuantity } : candidate));
    setQuickSaleError('');
  };

  const submitQuickSale = async () => {
    if (quickSaleBusy) return;
    if (!quickCart.length) {
      setQuickSaleError('Scan or search for an item to start this sale.');
      return;
    }
    if (quickPaymentMode === 'UTANG' && !quickCustomerId) {
      setQuickSaleError('Choose a customer for this utang sale.');
      return;
    }
    if (requireCustomerName && !quickCustomerId && !quickCustomerName.trim()) {
      setQuickSaleError('Enter the customer name to complete this sale.');
      return;
    }
    if (!onAddSales) {
      setQuickSaleError('Quick checkout is unavailable. Use Record Sale instead.');
      return;
    }

    const total = quickCart.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
    const creditCustomer = creditCustomers.find((customer) => customer.id === quickCustomerId);
    setQuickSaleBusy(true);
    setQuickSaleError('');
    try {
      await addOrderToActiveNotebook({
        orderNumber: `POS-${Date.now()}`,
        customerName: creditCustomer?.fullName ?? (quickCustomerName.trim() || 'Walk-in'),
        channel: 'POS',
        status: quickPaymentMode === 'UTANG' ? 'UTANG' : 'Completed',
        date: formatToday(),
        amountPaid: quickPaymentMode === 'UTANG' ? 0 : total,
        discountAmount: 0,
        customerId: quickCustomerId || undefined,
        recordSource: 'POS_LIVE',
        deductStock: true,
        items: quickCart,
      }, true);
      closeQuickSale();
      setQuickCart([]);
    } catch (error) {
      setQuickSaleError(error instanceof Error ? error.message : 'Could not save sale. Your basket is still here.');
    } finally {
      setQuickSaleBusy(false);
    }
  };

  const openAddModal = () => {
    if (!activeNotebook) { setNotebookQrOpen(true); return; }
    setSalesLandingOpen(false);
    setSubmitError('');
    setEditingSale(null);
    setOrderNumber(`SO-2026-${Math.floor(1050 + Math.random() * 899)}`);
    setCustomerName('');
    setChannel('In-Store');
    setSelectedInventoryId('');
    setItemName('');
    setSku('');
    setQuantity('1');
    setUnitPrice('0.00');
    setStatus('Completed');
    setDate(formatToday());
    setNotes('');
    setDeductInventory(true);
    setCustomerId('');
    setDiscountAmount('0');
    setAmountPaid('0');
    setSaleCart([]);
    setModalOpen(true);
  };

  const openEditModal = (sale: SaleRecord) => {
    setSalesLandingOpen(false);
    setEditingSale(sale);
    setOrderNumber(sale.orderNumber);
    setCustomerName(sale.customerName);
    setCustomerId(sale.customerId ?? '');
    setChannel(sale.channel);
    setSelectedInventoryId(sale.inventoryItemId ?? '');
    setItemName(sale.itemName);
    setSku(sale.sku ?? '');
    setQuantity(String(sale.quantity));
    setUnitPrice(String(sale.unitPrice));
    setStatus(sale.status);
    setDate(sale.date);
    setNotes(sale.notes ?? '');
    setDiscountAmount(String(sale.discountAmount ?? 0));
    setAmountPaid(String(sale.amountPaid ?? 0));
    setDeductInventory(false);
    setModalOpen(true);
  };

  const handleInventorySelect = (id: string) => {
    setSelectedInventoryId(id);
    if (!id) return;
    const found = inventory.find((item) => item.id === id);
    if (found) {
      setItemName(found.name);
      setSku(found.sku);
      // Suggest a default retail markup over unit cost if price is currently 0
      if ((parseFloat(unitPrice) || 0) === 0) {
        setUnitPrice((found.unitPrice || found.unitCost * 1.35).toFixed(2));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    const parsedQty = Math.max(0.001, parseFloat(quantity) || 0.001);
    const parsedPrice = Math.max(0, parseFloat(unitPrice) || 0);
    const parsedDiscount = Math.max(0, parseFloat(discountAmount) || 0);
    const parsedPaid = Math.max(0, parseFloat(amountPaid) || 0);
    const selectedCustomer = creditCustomers.find((customer) => customer.id === customerId);
    const items = [...saleCart, ...(itemName.trim() ? [{ inventoryItemId: selectedInventoryId || undefined, itemName: itemName.trim(), sku: sku.trim() || undefined, quantity: parsedQty, unitPrice: parsedPrice, unitSold: inventory.find((item) => item.id === selectedInventoryId)?.sellingUnit ?? inventory.find((item) => item.id === selectedInventoryId)?.baseUnit ?? 'pc' as const }] : [])];
    if (!orderNumber.trim() || (!customerId && !customerName.trim()) || items.length === 0) {
      setSubmitError('Enter an order number, customer or walk-in name, and at least one item.');
      return;
    }
    if (items.length > 1 && !onAddSales) { setSubmitError('Multi-item checkout is unavailable.'); return; }
    if (['UTANG', 'PARTIAL'].includes(status) && !customerId) {
      setSubmitError('Choose a utang customer for a credit sale.');
      return;
    }

    const payload = {
      orderNumber: orderNumber.trim(),
      customerName: selectedCustomer?.fullName ?? customerName.trim(),
      channel,
      inventoryItemId: selectedInventoryId || undefined,
      itemName: itemName.trim(),
      sku: sku.trim() || undefined,
      quantity: parsedQty,
      unitPrice: parsedPrice,
      unitSold: inventory.find((item) => item.id === selectedInventoryId)?.sellingUnit ?? inventory.find((item) => item.id === selectedInventoryId)?.baseUnit ?? 'pc',
      discountAmount: parsedDiscount,
      amountPaid: status === 'Completed' ? items.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0) - parsedDiscount : parsedPaid,
      ...(customerId ? { customerId } : {}),
      recordSource: 'POS_LIVE' as const,
      deductStock: deductInventory,
      status,
      date: date.trim() || formatToday(),
      notes: notes.trim() || undefined,
    };

    try {
      if (editingSale) {
        await onUpdateSale({ ...editingSale, ...payload });
      } else if (saleCart.length > 0 && onAddSales) {
        const { inventoryItemId: _inventoryItemId, itemName: _itemName, sku: _sku, quantity: _quantity, unitPrice: _unitPrice, unitSold: _unitSold, ...order } = payload;
        await addOrderToActiveNotebook({ ...order, items }, deductInventory && status !== 'Refunded' && status !== 'VOIDED');
      } else {
        await addSaleToActiveNotebook({ ...payload, ...(items[0] ?? {}) }, deductInventory && Boolean(items[0]?.inventoryItemId) && status !== 'Refunded' && status !== 'VOIDED');
      }
      setModalOpen(false);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Could not save sale');
    }
  };

  const handleExportCsv = () => {
    const headers = ['Order #', 'Customer', 'Channel', 'SKU', 'Item', 'Quantity', 'Unit Price', 'Total', 'Status', 'Date'];
    const rows = filteredSales.map((s) => [
        s.orderNumber,
        s.customerName,
        s.channel,
        s.sku ?? '',
        s.itemName,
        s.quantity,
        s.unitPrice.toFixed(2),
        (s.quantity * s.unitPrice - (s.discountAmount ?? 0)).toFixed(2),
        s.status,
        s.date,
      ]);
    const filename = activeNotebook ? `sales-${activeNotebook.code.toLowerCase()}.csv` : 'tallyledger-sales.csv';
    if (activeNotebook && window.tallyLedger?.salesNotebook) {
      const csvCell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
      const csv = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
      void window.tallyLedger.salesNotebook.saveArtifact({
        code: activeNotebook.code,
        title: activeNotebook.title,
        filename,
        bytes: new TextEncoder().encode(csv),
      }).then(() => setBulkNotice(`Exported ${filename} to the Sales Notebook Documents folder.`))
        .catch((error) => setBulkError(error instanceof Error ? error.message : 'Could not save the notebook export.'));
      return;
    }
    downloadCsv(filename, headers, rows);
  };

  const handleDelete = async (id: string) => {
    setDeleteError('');
    try {
      await onDeleteSale(id);
      setConfirmDeleteId(null);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Could not void sale');
    }
  };

  const handleNotebookImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = parseCsvRows(await file.text());
      if (parsed.length < 2) throw new Error('CSV needs a header row and at least one data row');
      const header = parsed[0].map((value) => value.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
      const findColumn = (...names: string[]) => header.findIndex((value) => names.includes(value));
      const dateColumn = findColumn('date', 'soldat');
      const quantityColumn = findColumn('qty', 'quantity');
      const productColumn = findColumn('product', 'item', 'productname');
      const salesColumn = findColumn('sales', 'total', 'amount');
      if ([dateColumn, quantityColumn, productColumn, salesColumn].some((index) => index < 0)) {
        throw new Error('CSV headers must include Date, Qty, Product, and Sales');
      }
      const rows = parsed.slice(1).map((cells, index) => ({
        rowNumber: index + 2,
        date: cells[dateColumn] ?? '',
        quantity: Number(cells[quantityColumn]),
        product: cells[productColumn] ?? '',
        sales: Number(String(cells[salesColumn] ?? '').replace(/[,₱$\s]/g, '')),
      }));
      const importId = `${file.name.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 20)}-${file.lastModified}-${file.size}`;
      setNotebookImportError(null);
      setNotebookResult(null);
      setNotebookPreview({ importId, fileName: file.name, rows });
    } catch (error) {
      await showAlert({
        title: 'Invalid Notebook CSV',
        message: error instanceof Error ? error.message : 'Could not read notebook CSV file.',
        tone: 'error',
      });
    }
  };

  const confirmNotebookImport = async () => {
    if (!notebookPreview) return;
    setImportingNotebook(true);
    setNotebookImportError(null);
    try {
      if (!activeNotebook) throw new Error('Select or create a Sales Notebook before importing sales.');
      const result = await api.importNotebookSales(notebookPreview.importId, activeNotebook.id, notebookPreview.rows);
      setNotebookPreview(null);
      setNotebookResult({ imported: result.imported, skipped: result.skipped });
    } catch (error) {
      setNotebookImportError(error instanceof Error ? error.message : 'Could not import notebook CSV');
    } finally {
      setImportingNotebook(false);
    }
  };

  const finishNotebookImport = () => {
    const shouldReload = Boolean(notebookResult && notebookResult.imported > 0);
    setNotebookResult(null);
    setNotebookPreview(null);
    setNotebookImportError(null);
    if (shouldReload) {
      window.location.reload();
    }
  };

  const handleCompletePosSale = (
    orderData: Omit<PosOrder, 'id' | 'receiptNo' | 'timestamp'>
  ): PosOrder => {
    const nextIndex = posOrders.length + 1001;
    const receiptNo = `POS-${nextIndex}`;
    const now = new Date();
    const timestamp = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const today = now.toISOString().slice(0, 10);

    const createdOrder: PosOrder = {
      ...orderData,
      id: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      receiptNo,
      timestamp,
    };

    setPosOrders((prev) => [createdOrder, ...prev]);

    const totalBeforeDiscount = orderData.items.reduce(
      (sum, line) => sum + line.unitPrice * line.quantity,
      0
    );

    void (async () => {
      for (let idx = 0; idx < orderData.items.length; idx += 1) {
        const line = orderData.items[idx];
        const lineGross = line.unitPrice * line.quantity;
        const lineDiscount =
          orderData.discountAmount > 0 && totalBeforeDiscount > 0
            ? Math.round(orderData.discountAmount * (lineGross / totalBeforeDiscount) * 100) / 100
            : 0;
        const orderNumber =
          orderData.items.length > 1 ? `${receiptNo}-${idx + 1}` : receiptNo;

        await addSaleToActiveNotebook(
          {
            orderNumber,
            customerName: orderData.customerName,
            channel: 'POS',
            inventoryItemId: line.inventoryId,
            itemName: line.name,
            sku: line.sku,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            discountAmount: lineDiscount,
            amountPaid: Math.max(0, lineGross - lineDiscount),
            status: 'Completed',
            date: today,
            notes: `POS ${orderData.paymentMethod} · ${orderData.cashierName}`,
          },
          true
        );
      }
    })();

    return createdOrder;
  };

  if (posOpen) {
    const mobileTabs: { id: PosMobileTab; label: string }[] = [
      { id: 'kiosk', label: posCartCount > 0 ? `Order (${posCartCount})` : 'Order' },
      { id: 'products', label: 'Products' },
      { id: 'sales_log', label: `Log (${posOrders.length})` },
      { id: 'metrics', label: 'Shift' },
    ];

    return (
      <div className="flex flex-col gap-4 md:h-[calc(100vh-3rem)] lg:h-[calc(100vh-3.5rem)]">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPosOpen(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-1.5 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Sales</span>
            </button>
            <h1 className="font-serif text-[22px] sm:text-[24px] font-semibold tracking-tight text-[#23281E]">
              Point of Sale
            </h1>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] p-1 md:hidden">
            {mobileTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPosMobileTab(tab.id)}
                className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${posMobileTab === tab.id
                  ? 'bg-[#2C3327] text-[#FCFBF8]'
                  : 'text-[#6E7166] hover:text-[#23281E]'
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 min-h-0">
          <PosPage
            storeName={settings.storeName || 'TallyLedger'}
            cashierName={cashierName}
            inventory={inventory}
            orders={posOrders}
            mobileTab={posMobileTab}
            onChangeMobileTab={setPosMobileTab}
            onCartCountChange={setPosCartCount}
            onCompleteSale={handleCompletePosSale}
          />
        </div>
      </div>
    );
  }

  if (notebookQrOpen && onAddNotebookArchive && onUpdateNotebookArchive && onDeleteNotebookArchive) {
    return (
      <NotebookArchiveQrSystem
        storeName={settings.storeName || 'TallyLedger'}
        operatorName={cashierName}
        notebooks={notebookArchives}
        sales={sales}
        inventory={inventory}
        initialNotebookCode={focusedNotebookCode}
        onSelectNotebook={selectActiveNotebook}
        onClose={() => {
          setNotebookQrOpen(false);
          setFocusedNotebookCode(null);
          onClearInitialNotebookCode?.();
        }}
        onFilterLedgerByNotebook={(notebookCode) => {
          setNotebookQrOpen(false);
          setFocusedNotebookCode(null);
          onClearInitialNotebookCode?.();
          setSearch('');
          setNotebookFilter(notebookArchives.find((notebook) => notebook.code.toUpperCase() === notebookCode.toUpperCase())?.id ?? notebookCode);
          setChannelFilter('Notebook Archive');
        }}
        onAddNotebook={onAddNotebookArchive}
        onUpdateNotebook={onUpdateNotebookArchive}
        onDeleteNotebook={onDeleteNotebookArchive}
        onAddSale={addSaleToActiveNotebook}
        onUpdateSale={onUpdateSale}
        onVoidSale={onVoidNotebookSale}
        onImportSalesToNotebooks={onImportSalesToNotebooks}
        onTransferSalesToNotebook={onTransferSalesToNotebook}
      />
    );
  }

  if (modalOpen) {
    const draftSubtotal = saleCart.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
      + (itemName.trim() ? (parseFloat(quantity) || 0) * (parseFloat(unitPrice) || 0) : 0);
    const draftTotal = Math.max(0, draftSubtotal - (parseFloat(discountAmount) || 0));
    const draftItemCount = saleCart.length + (itemName.trim() ? 1 : 0);

    return (
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              aria-label="Back to sales"
              className="rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] p-2 text-[#5C6055] hover:bg-[#EFEAE0]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9B7849]">
                  Item sale · {editingSale ? 'Edit order' : 'New sale'}
                </p>
                {activeNotebook && (
                  <span className="inline-flex items-center rounded-full border border-[#E6E0D3] bg-[#F8F5EE] px-2.5 py-0.5 text-[11px] font-medium text-[#5C6055]">
                    Notebook: {activeNotebook.code} — {activeNotebook.title}
                  </span>
                )}
              </div>
              <h1 className="truncate font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E]">
                {editingSale ? `Edit Order ${editingSale.orderNumber}` : 'New Item Sale'}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="item-sale-form"
              className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333]"
            >
              {editingSale ? 'Save Changes' : 'Create Sale'}
            </button>
          </div>
        </div>

        <form id="item-sale-form" onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <section className="rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6 shadow-sm space-y-4">
              <div className="border-b border-[#EFEAE0] pb-3">
                <h2 className="font-serif text-[18px] font-semibold text-[#23281E]">Item entry</h2>
                <p className="text-[12px] text-[#7D8075]">Select an inventory item or enter a custom product, quantity, and price.</p>
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-[#55584F]">
                  Link Inventory Item (Optional)
                </label>
                <select
                  value={selectedInventoryId}
                  onChange={(e) => handleInventorySelect(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                >
                  <option value="">Custom / Unlinked Item</option>
                  {inventory.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.sku} — {inv.name} ({inv.quantity} in stock)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11.5px] font-semibold text-[#55584F]">
                    Item Name
                  </label>
                  <input
                    type="text"
                    required={saleCart.length === 0}
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="Product or service name"
                    className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] font-semibold text-[#55584F]">SKU</label>
                  <input
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="Optional"
                    className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 font-mono text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-[11.5px] font-semibold text-[#55584F]">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min={0.001}
                    step="0.001"
                    required={saleCart.length === 0}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[13px] tabular-nums text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] font-semibold text-[#55584F]">
                    Unit Price ({getCurrencySymbol()})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[13px] tabular-nums text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>

                {(requireSaleStatus || customerId) && (
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[#55584F]">Status</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as SaleStatus)}
                      className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                    >
                      {STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {!editingSale && (
                <div className="rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[12.5px] font-semibold text-[#2C3327]">Order items</div>
                      <div className="text-[11px] text-[#7D8075]">
                        {saleCart.length} {saleCart.length === 1 ? 'item added' : 'items added'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!itemName.trim()) {
                          setSubmitError('Enter an item name before adding it to the order.');
                          return;
                        }
                        setSaleCart((current) => [
                          ...current,
                          {
                            inventoryItemId: selectedInventoryId || undefined,
                            itemName: itemName.trim(),
                            sku: sku.trim() || undefined,
                            quantity: Math.max(0.001, Number(quantity) || 0.001),
                            unitPrice: Math.max(0, Number(unitPrice) || 0),
                            unitSold:
                              inventory.find((item) => item.id === selectedInventoryId)?.sellingUnit ??
                              inventory.find((item) => item.id === selectedInventoryId)?.baseUnit ??
                              'pc',
                          },
                        ]);
                        setSelectedInventoryId('');
                        setItemName('');
                        setSku('');
                        setQuantity('1');
                        setUnitPrice('0.00');
                        setSubmitError('');
                      }}
                      className="rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-xs font-medium text-[#2C3327] hover:bg-[#EFEAE0]"
                    >
                      Add current item
                    </button>
                  </div>
                  {saleCart.length > 0 && (
                    <div className="mt-3 divide-y divide-[#E6E0D3] rounded-lg border border-[#E6E0D3] bg-white px-3">
                      {saleCart.map((line, index) => (
                        <div key={`${line.inventoryItemId ?? line.itemName}-${index}`} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                          <div className="min-w-0">
                            <div className="truncate font-medium text-[#2C3327]">{line.itemName}</div>
                            <div className="mt-0.5 text-[11px] text-[#7D8075]">
                              {line.quantity} × {formatCurrency(line.unitPrice)}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-3">
                            <span className="font-semibold tabular-nums text-[#23281E]">
                              {formatCurrency(line.quantity * line.unitPrice)}
                            </span>
                            <button
                              type="button"
                              aria-label={`Remove ${line.itemName}`}
                              onClick={() => setSaleCart((current) => current.filter((_, i) => i !== index))}
                              className="rounded-md px-1.5 py-1 text-[#8C3A2B] hover:bg-[#F9ECE9]"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6 shadow-sm space-y-4">
              <div className="border-b border-[#EFEAE0] pb-3">
                <h2 className="font-serif text-[18px] font-semibold text-[#23281E]">Order & customer details</h2>
                <p className="text-[12px] text-[#7D8075]">Order reference, customer or utang ledger, channel, and notes.</p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[11.5px] font-semibold text-[#55584F]">
                    Order Number
                  </label>
                  <input
                    type="text"
                    required
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 font-mono text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] font-semibold text-[#55584F]">Date</label>
                  <input
                    type="text"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    placeholder="Jul 15, 2026"
                    className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[11.5px] font-semibold text-[#55584F]">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    required={requireCustomerName && !customerId}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Alder & Oak Studio"
                    className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] font-semibold text-[#55584F]">Utang customer (optional)</label>
                  <select
                    value={customerId}
                    onChange={(e) => {
                      setCustomerId(e.target.value);
                      const found = creditCustomers.find((c) => c.id === e.target.value);
                      if (found) setCustomerName(found.fullName);
                    }}
                    className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[13px] text-[#23281E]"
                  >
                    <option value="">Walk-in / no ledger</option>
                    {creditCustomers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.fullName} · ₱{customer.currentBalance.toFixed(2)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[11.5px] font-semibold text-[#55584F]">
                    Sales Channel
                  </label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as SaleChannel)}
                    className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  >
                    {CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11.5px] font-semibold text-[#55584F]">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Payment terms, delivery note, etc."
                    className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
              </div>
            </section>
          </div>

          <div className="space-y-5">
            <section className="rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 shadow-sm space-y-4">
              <div className="border-b border-[#EFEAE0] pb-3">
                <h2 className="font-serif text-[18px] font-semibold text-[#23281E]">Checkout summary</h2>
                <p className="text-[12px] text-[#7D8075]">
                  {draftItemCount} {draftItemCount === 1 ? 'item' : 'items'} in this order
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11.5px] font-semibold text-[#55584F]">
                    Discount ({getCurrencySymbol()})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[13px] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-[#55584F]">
                    Amount paid ({getCurrencySymbol()})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                    disabled={status === 'Completed'}
                    className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[13px] tabular-nums disabled:opacity-60"
                  />
                </div>
              </div>

              {!editingSale && (selectedInventoryId || saleCart.some((line) => line.inventoryItemId)) && status !== 'Refunded' && (
                <label className="flex items-center gap-2.5 rounded-lg border border-[#E6E0D3] bg-[#F8F5EE] px-3.5 py-2.5 text-[12.5px] text-[#23281E]">
                  <input
                    type="checkbox"
                    checked={deductInventory}
                    onChange={(e) => setDeductInventory(e.target.checked)}
                    className="h-4 w-4 rounded border-[#CFC7B5] text-[#2C3327] focus:ring-[#B89260]"
                  />
                  <span>Deduct sold quantity from inventory stock</span>
                </label>
              )}

              <dl className="space-y-2 border-t border-[#EFEAE0] pt-3 text-[13px]">
                <div className="flex items-center justify-between">
                  <dt className="text-[#6E7166]">Subtotal</dt>
                  <dd className="font-medium tabular-nums text-[#23281E]">{formatCurrency(draftSubtotal)}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#6E7166]">Order total</dt>
                  <dd className="font-serif text-[20px] font-semibold tabular-nums text-[#23281E]">
                    {formatCurrency(draftTotal)}
                  </dd>
                </div>
              </dl>

              {submitError && (
                <p role="alert" className="rounded-lg border border-[#E8C9C3] bg-[#F9ECE9] px-3 py-2 text-[12px] text-[#8C3A2B]">
                  {submitError}
                </p>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#2C3327] px-4 py-2.5 text-[13px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333]"
                >
                  {editingSale ? 'Save Changes' : 'Create Sale'}
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="w-full rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0]"
                >
                  Cancel
                </button>
              </div>
            </section>
          </div>
        </form>
      </div>
    );
  }

  if (salesLandingOpen) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-6 py-2 sm:py-6">
        <div className="space-y-2 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9B7849]">Sales workspace</p>
          <h1 className="font-serif text-[30px] font-semibold tracking-tight text-[#23281E] sm:text-[36px]">Where would you like to start?</h1>
          <p className="mx-auto max-w-xl text-[13px] leading-6 text-[#6E7166]">Open the sales register or work with sales recorded in your physical notebooks.</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <section className="flex min-h-[260px] flex-col rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 shadow-sm sm:p-7">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#EEF2EA] text-[#2C3327]"><ShoppingBag className="h-5 w-5" /></div>
            <h2 className="font-serif text-[22px] font-semibold text-[#23281E]">Existing sales</h2>
            <p className="mt-2 flex-1 text-[13px] leading-6 text-[#6E7166]">Review, search, and manage recorded orders, including sales you have archived.</p>
            <div className="mt-5 flex items-center justify-between gap-3">
              <span className="text-[12px] text-[#7D8075]">{formatNumber(distinctOrderCount(sales))} orders recorded</span>
              <button type="button" onClick={() => setSalesLandingOpen(false)} className="rounded-lg bg-[#2C3327] px-4 py-2.5 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333]">Open sales</button>
            </div>
          </section>

          <section className="flex min-h-[260px] flex-col rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 shadow-sm sm:p-7">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#F5EFE4] text-[#8E6733]"><BookOpen className="h-5 w-5" /></div>
            <h2 className="font-serif text-[22px] font-semibold text-[#23281E]">Sales Notebook</h2>
            <p className="mt-2 flex-1 text-[13px] leading-6 text-[#6E7166]">Choose an existing notebook or create a new one to enter, review, and reconcile handwritten sales.</p>
            <div className="mt-5 flex items-center justify-between gap-3">
              <span className="text-[12px] text-[#7D8075]">{formatNumber(notebookArchives.length)} notebooks</span>
              <button type="button" onClick={() => setNotebookQrOpen(true)} disabled={!onAddNotebookArchive || !onUpdateNotebookArchive || !onDeleteNotebookArchive} className="rounded-lg border border-[#CFC5B2] bg-white px-4 py-2.5 text-[12.5px] font-semibold text-[#2C3327] hover:bg-[#F8F5EE] disabled:cursor-not-allowed disabled:opacity-50">Open notebooks</button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const orderSubtotal = saleCart.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
    + (itemName.trim() ? (parseFloat(quantity) || 0) * (parseFloat(unitPrice) || 0) : 0);
  const orderTotal = Math.max(0, orderSubtotal - (parseFloat(discountAmount) || 0));
  const quickQuery = quickSearch.trim().toLocaleLowerCase();
  const quickSearchResults = inventory
    .filter((item) => !quickQuery || item.name.toLocaleLowerCase().includes(quickQuery))
    .sort((a, b) => {
      if (!quickQuery) return a.name.localeCompare(b.name);
      const aStarts = a.name.toLocaleLowerCase().startsWith(quickQuery);
      const bStarts = b.name.toLocaleLowerCase().startsWith(quickQuery);
      return Number(bStarts) - Number(aStarts) || a.name.localeCompare(b.name);
    })
    .slice(0, 8);
  const quickTotal = quickCart.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={() => setSalesLandingOpen(true)} aria-label="Back to Sales home" className="rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] p-2 text-[#5C6055] hover:bg-[#EFEAE0]"><ArrowLeft className="h-4 w-4" /></button>
          <h1 className="font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E]">
            Sales
          </h1>
          <PageGuideButton pageId="sales" />
        </div>

        <div className="flex items-center gap-2">
          <HeaderMoreMenu
            ariaLabel="More sales actions"
            items={[
              {
                id: 'pos',
                label: 'Open POS Terminal',
                icon: <ShoppingBag className="h-3.5 w-3.5 text-[#9B7849]" />,
                onClick: () => { if (!activeNotebook) setNotebookQrOpen(true); else setPosOpen(true); },
              },
              ...(onAddNotebookArchive
                ? [
                    {
                      id: 'notebook-qr',
                      label: 'Notebook QR',
                      icon: <BookOpen className="h-3.5 w-3.5 text-[#9B7849]" />,
                      onClick: () => setNotebookQrOpen(true),
                    },
                  ]
                : []),
              {
                id: 'scan-qr',
                label: 'Scan QR Code',
                icon: <QrCode className="h-3.5 w-3.5 text-[#9B7849]" />,
                onClick: () => setQrOpen(true),
              },
              {
                id: 'import-notebook',
                label: importingNotebook ? 'Importing…' : 'Import notebook CSV',
                icon: <Upload className="h-3.5 w-3.5 text-[#6E7166]" />,
                disabled: importingNotebook,
                dividerBefore: true,
                fileInput: {
                  accept: '.csv,text/csv',
                  onChange: handleNotebookImport,
                },
              },
              {
                id: 'export-csv',
                label: 'Export CSV',
                icon: <Download className="h-3.5 w-3.5 text-[#6E7166]" />,
                onClick: handleExportCsv,
              },
            ]}
          />
          <button
            type="button"
            onClick={openQuickSale}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] transition-colors whitespace-nowrap shrink-0"
          >
            <QrCode className="h-3.5 w-3.5 text-[#D4AE78]" />
            <span>Quick Sale</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Record Sale</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Total Revenue
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {formatCurrency(summary.totalRevenue)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">
            {summary.completedCount} completed orders
          </div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Total Orders
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {formatNumber(summary.totalOrders)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">recorded entries</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Avg Order Value
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {formatCurrency(summary.avgOrderValue)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">per completed sale</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Pending Balance
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {formatCurrency(summary.pendingTotal)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">
            {summary.pendingCount} awaiting settlement
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8]">
        <div className="flex flex-col gap-3 border-b border-[#EFEAE0] p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#85877C]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search order, customer, SKU..."
                  aria-label="Search sales orders"
                  className="w-full rounded-lg border border-[#E3DDD0] bg-white py-2 pl-8 pr-3 text-[12.5px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
                />
              </div>

              <select
                aria-label="Filter by channel"
                value={channelFilter}
                onChange={(e) => { const next = e.target.value as ChannelFilter; setChannelFilter(next); if (next !== 'Notebook Archive') setNotebookFilter('All'); }}
                className="rounded-lg border border-[#E3DDD0] bg-white px-2.5 py-2 text-[12px] font-medium text-[#2C3327] focus:border-[#B89260] focus:outline-none"
              >
                <option value="All">All Channels</option>
                {CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
                <option value="Notebook Archive">Notebook Archive</option>
              </select>
              <select aria-label="Filter by notebook" value={notebookFilter} onChange={(e) => { const next = e.target.value; setNotebookFilter(next); if (next !== 'All') setChannelFilter('Notebook Archive'); }} className="max-w-[165px] truncate rounded-lg border border-[#E3DDD0] bg-white px-2.5 py-2 text-[12px] font-medium text-[#2C3327] focus:border-[#B89260] focus:outline-none">
                <option value="All">All notebooks</option>
                {notebookFilterOptions.map(([notebookId, label]) => <option key={notebookId} value={notebookId}>{label}</option>)}
                {hasUnassignedNotebookSales && <option value={UNASSIGNED_NOTEBOOK_FILTER}>Unassigned notebook sales</option>}
              </select>
              <select aria-label="Filter by sale status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as StatusFilter)} className="rounded-lg border border-[#E3DDD0] bg-white px-2.5 py-2 text-[12px] font-medium text-[#2C3327] focus:border-[#B89260] focus:outline-none">
                {(['All', ...STATUSES, 'Refunded', 'VOIDED'] as StatusFilter[]).map((statusOption) => <option key={statusOption} value={statusOption}>{statusOption === 'All' ? 'All statuses' : statusOption}</option>)}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => { setShowArchivedSales((value) => !value); setSelectedIds([]); }}
                aria-label={showArchivedSales ? 'Show active sales' : 'Show archived sales'}
                title={showArchivedSales ? 'Show active sales' : 'Show archived sales'}
                className={`inline-flex items-center justify-center rounded-lg border p-2 transition-colors ${showArchivedSales ? 'border-[#2C3327] bg-[#2C3327] text-[#FCFBF8]' : 'border-[#E3DDD0] bg-white text-[#2C3327] hover:bg-[#F8F5EE]'}`}
              >
                {showArchivedSales ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSettingsOpen((open) => !open)}
                  aria-label="Sales display settings"
                  title="Show fields"
                  className="inline-flex items-center justify-center rounded-lg border border-[#DDD6C7] bg-white p-2 text-[#2C3327] hover:bg-[#F8F5EE]"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                </button>
                {settingsOpen && <div className="absolute right-0 z-20 mt-2 w-56 rounded-lg border border-[#E3DDD0] bg-white p-3 shadow-lg"><div className="mb-2 text-xs font-semibold">Show fields</div>{(['customerName', 'channel', 'inventoryItem', 'sku', 'quantity', 'unitPrice', 'status', 'date', 'notes'] as SalesFieldKey[]).map((key) => <label key={key} className="flex items-center gap-2 py-1 text-xs capitalize"><input type="checkbox" checked={visible(key)} onChange={(e) => saveFieldVisibility(key, e.target.checked)} />{key === 'inventoryItem' ? 'Item' : key.replace(/[A-Z]/g, (m) => ` ${m.toLowerCase()}`)}</label>)}</div>}
              </div>
              <SortControl
                ariaLabel="Sort sales orders"
                sortField={sortField}
                sortDir={sortDir}
                onChangeField={(field) => {
                  setSortField(field);
                  setSortDir(field === 'date' || field === 'total' || field === 'orderNumber' ? 'desc' : 'asc');
                }}
                onChangeDir={(dir) => setSortDir(dir)}
                onToggleDir={() => setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                groupBy={groupBy}
                onChangeGroupBy={(next) => setGroupBy(next)}
                groupOptions={[
                  { value: 'none', label: 'None' },
                  { value: 'channel', label: 'Channel' },
                  { value: 'status', label: 'Status' },
                  { value: 'date', label: 'Date' },
                ]}
                options={[
                  { value: 'orderNumber', label: 'Order #' },
                  { value: 'date', label: 'Date' },
                  { value: 'customerName', label: 'Customer' },
                  { value: 'channel', label: 'Channel' },
                  { value: 'quantity', label: 'Quantity' },
                  { value: 'total', label: 'Total' },
                  { value: 'status', label: 'Status' },
                ]}
              />
            </div>
          </div>
        {selectedIds.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F8F5EE] px-3.5 py-2.5 text-xs"><span className="font-medium text-[#5C6055]">{distinctOrderCount(sales.filter((sale) => selectedIds.includes(sale.id)))} orders selected</span><div className="flex flex-wrap items-center gap-2">{!showArchivedSales && <><select aria-label="Bulk sale channel" value={bulkChannel} onChange={(e) => setBulkChannel(e.target.value as SaleChannel)} className="rounded border bg-white px-2 py-1.5">{CHANNELS.map((value) => <option key={value}>{value}</option>)}</select><button type="button" disabled={bulkBusy || bulkDeleteBusy || permanentDeleteBusy} onClick={applyBulkChannel} className="rounded bg-[#2C3327] px-3 py-1.5 text-white disabled:opacity-50">Apply channel</button>{notebookArchives.length > 0 && onImportSalesToNotebooks && <button type="button" disabled={bulkBusy || bulkDeleteBusy || permanentDeleteBusy} onClick={() => { setNotebookActionError(''); setNotebookActionMode('import'); }} className="inline-flex items-center gap-1.5 rounded border border-[#DDD6C7] bg-white px-3 py-1.5 font-medium text-[#2C3327] hover:bg-[#EFEAE0] disabled:opacity-50"><BookOpen className="h-3.5 w-3.5" />Import to Notebook(s)</button>}{notebookArchives.length > 0 && onTransferSalesToNotebook && <button type="button" disabled={bulkBusy || bulkDeleteBusy || permanentDeleteBusy} onClick={() => { setNotebookActionError(''); setNotebookActionMode('transfer'); }} className="inline-flex items-center gap-1.5 rounded border border-[#DDD6C7] bg-white px-3 py-1.5 font-medium text-[#2C3327] hover:bg-[#EFEAE0] disabled:opacity-50"><ArrowRightLeft className="h-3.5 w-3.5" />Transfer to Notebook</button>}<button type="button" disabled={bulkBusy || bulkDeleteBusy || permanentDeleteBusy} onClick={() => void applyBulkArchive(true)} className="rounded border border-[#DDD6C7] bg-white px-3 py-1.5 text-[#2C3327] disabled:opacity-50">Archive selected</button></>}{showArchivedSales && <button type="button" disabled={bulkBusy || bulkDeleteBusy || permanentDeleteBusy} onClick={() => void applyBulkArchive(false)} className="rounded bg-[#2C3327] px-3 py-1.5 text-white disabled:opacity-50">Restore selected</button>}<button type="button" disabled={bulkBusy || bulkDeleteBusy || permanentDeleteBusy} onClick={() => { setBulkError(''); setBulkNotice(''); setConfirmBulkDeleteOpen(true); }} className="inline-flex items-center gap-1.5 rounded border border-[#DDD6C7] bg-white px-3 py-1.5 font-medium text-[#5C6055] disabled:opacity-50">Void selected</button><button type="button" disabled={bulkBusy || bulkDeleteBusy || permanentDeleteBusy} onClick={() => { setBulkError(''); setBulkNotice(''); setConfirmPermanentDeleteOpen(true); }} className="inline-flex items-center gap-1.5 rounded border border-[#E8C9C3] bg-white px-3 py-1.5 font-semibold text-[#8C3A2B] disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />Delete permanently</button><button type="button" disabled={bulkBusy || bulkDeleteBusy || permanentDeleteBusy} onClick={() => setSelectedIds([])} className="px-2 py-1.5 text-[#6E7166] disabled:opacity-50">Clear</button></div></div>}
          {bulkError && <p role="alert" className="border-t border-[#E8C9C3] bg-[#F9ECE9] px-4 py-2 text-xs text-[#8C3A2B]">{bulkError}</p>}
          {bulkNotice && <p role="status" className="rounded-lg border border-[#D8E0D0] bg-[#EEF2EA] px-3.5 py-2 text-xs text-[#2E3628]">{bulkNotice}</p>}
        </div>

        {sales.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <div className="text-[14px] font-medium text-[#23281E]">
              Your sales table is empty
            </div>
            <p className="mt-1 text-[12.5px] text-[#6E7166]">
              Record your first sale to start tracking orders and revenue.
            </p>
            <button
              type="button"
              onClick={openQuickSale}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-medium text-[#FAF8F3] hover:bg-[#3A4333]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Quick Sale</span>
            </button>
          </div>
        ) : filteredSales.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <div className="text-[14px] font-medium text-[#23281E]">
              No sales orders match your filters
            </div>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setChannelFilter('All');
                setStatusFilter('All');
              }}
              className="mt-3 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC]"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <>
            {/* Mobile card layout */}
            <div className="divide-y divide-[#EFEAE0] md:hidden">
              {filteredSales.map((sale, idx) => {
                const getLabel = (entry: SaleRecord) =>
                  groupBy === 'channel'
                    ? getDisplayChannel(entry)
                    : groupBy === 'status'
                      ? entry.status
                      : groupBy === 'date'
                        ? entry.date.slice(0, 10)
                        : '';
                const groupLabel = getLabel(sale);
                const prevGroupLabel = idx > 0 ? getLabel(filteredSales[idx - 1]) : '';
                const showGroupHeader = groupBy !== 'none' && (idx === 0 || groupLabel !== prevGroupLabel);
                const total = sale.quantity * sale.unitPrice - (sale.discountAmount ?? 0);
                return (
                  <React.Fragment key={sale.id}>
                    {showGroupHeader && (
                      <div className="bg-[#F8F5EE] px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#5C6055]">
                        {groupLabel}
                      </div>
                    )}
                    <div className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <input className="mr-2" aria-label={`Select order ${sale.orderNumber}`} type="checkbox" checked={selectedIds.includes(sale.id)} onChange={(e) => toggleOrderSelection(sale, e.target.checked)} />
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11.5px] font-semibold text-[#6E7166]">
                            {sale.orderNumber}
                          </span>
                          {visible('date') && <span className="text-[11px] text-[#8A8C82]">{sale.date}</span>}
                        </div>
                        {visible('customerName') && <div className="mt-0.5 truncate text-[14px] font-semibold text-[#23281E]">
                          {sale.customerName}
                        </div>}
                        {visible('inventoryItem') && <div className="truncate text-[12.5px] text-[#6E7166]">
                          {sale.itemName} · {sale.quantity} × {formatCurrency(sale.unitPrice)}
                        </div>}
                      </div>
                      {visible('status') && <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                          sale.status
                        )}`}
                      >
                        {sale.status}
                      </span>}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      {visible('channel') && <div className="text-[12px] text-[#6E7166]">
                        Channel: <span className="font-medium text-[#23281E]">{getDisplayChannel(sale)}</span>
                      </div>}
                      <div className="text-[14.5px] font-semibold text-[#23281E] tabular-nums">
                        {formatCurrency(total)}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      {(sale.status === 'Pending' || sale.status === 'PENDING') && (
                        <button
                          type="button"
                          onClick={() => onUpdateSale({ ...sale, status: 'Completed' })}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#D8E0D0] bg-[#EEF2EA] px-2.5 py-1 text-[11.5px] font-medium text-[#2E3628]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Mark Paid</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(sale)}
                        aria-label={`Edit ${sale.orderNumber}`}
                        className="rounded-lg border border-[#E3DDD0] bg-white p-1.5 text-[#6E7166] hover:text-[#23281E]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(sale.id)}
                        aria-label={`Delete ${sale.orderNumber}`}
                        className="rounded-lg border border-[#E3DDD0] bg-white p-1.5 text-[#8C3A2B] hover:bg-[#F9ECE9]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </React.Fragment>
                );
              })}
            </div>

            {/* Desktop table layout */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFEAE0] bg-[#F8F5EE]/70 text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
                    <th className="py-3 pl-5 pr-3"><input aria-label="Select all visible sales" type="checkbox" checked={filteredSales.length > 0 && filteredSales.every((sale) => selectedIds.includes(sale.id))} onChange={(e) => { const visibleOrderKeys = new Set(filteredSales.map((sale) => typeof sale.extraMetadata?.orderGroupId === 'string' ? sale.extraMetadata.orderGroupId : sale.orderNumber)); const visibleIds = sales.filter((sale) => visibleOrderKeys.has(typeof sale.extraMetadata?.orderGroupId === 'string' ? sale.extraMetadata.orderGroupId : sale.orderNumber)).map((sale) => sale.id); setSelectedIds(e.target.checked ? [...new Set([...selectedIds, ...visibleIds])] : selectedIds.filter((id) => !visibleIds.includes(id))); }} /></th>
                    <th className="py-3 pl-5 pr-3">Order #</th>
                    {visible('customerName') && <th className="px-3 py-3">Customer</th>}
                    {visible('inventoryItem') && <th className="px-3 py-3">Item</th>}
                    {visible('channel') && <th className="px-3 py-3">Channel</th>}
                    {visible('quantity') && <th className="px-3 py-3 text-right">Qty</th>}
                    <th className="px-3 py-3 text-right">Total</th>
                    {visible('status') && <th className="px-3 py-3">Status</th>}
                    <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0] text-[13px]">
                  {filteredSales.map((sale, idx) => {
                    const getLabel = (entry: SaleRecord) =>
                      groupBy === 'channel'
                        ? getDisplayChannel(entry)
                        : groupBy === 'status'
                          ? entry.status
                          : groupBy === 'date'
                            ? entry.date.slice(0, 10)
                            : '';
                    const groupLabel = getLabel(sale);
                    const prevGroupLabel = idx > 0 ? getLabel(filteredSales[idx - 1]) : '';
                    const showGroupHeader = groupBy !== 'none' && (idx === 0 || groupLabel !== prevGroupLabel);
                    const total = sale.quantity * sale.unitPrice - (sale.discountAmount ?? 0);
                    return (
                      <React.Fragment key={sale.id}>
                        {showGroupHeader && (
                          <tr className="bg-[#F8F5EE]">
                            <td
                              colSpan={9}
                              className="py-2 pl-5 pr-3 text-[11px] font-semibold uppercase tracking-wider text-[#5C6055]"
                            >
                              {groupLabel}
                            </td>
                          </tr>
                        )}
                        <tr className="hover:bg-[#F8F5EE]/60 transition-colors">
                        <td className="py-3.5 pl-5 pr-3 align-top"><input aria-label={`Select order ${sale.orderNumber}`} type="checkbox" checked={selectedIds.includes(sale.id)} onChange={(e) => toggleOrderSelection(sale, e.target.checked)} /></td>
                        <td className="py-3.5 pl-5 pr-3 align-top">
                          <div className="font-mono text-[12px] font-semibold text-[#23281E]">
                            {sale.orderNumber}
                          </div>
                          {visible('date') && <div className="text-[11px] text-[#7D8075]">{sale.date}</div>}
                        </td>
                        {visible('customerName') && <td className="px-3 py-3.5 align-top">
                          <div className="font-medium text-[#23281E]">{sale.customerName}</div>
                          {visible('notes') && sale.notes && (
                            <div className="mt-0.5 max-w-[200px] truncate text-[11px] text-[#7D8075]">
                              {sale.notes}
                            </div>
                          )}
                        </td>}
                        {visible('inventoryItem') && <td className="px-3 py-3.5 align-top">
                          <div className="text-[#23281E]">{sale.itemName}</div>
                          {visible('sku') && sale.sku && (
                            <div className="font-mono text-[11px] text-[#7D8075]">{sale.sku}</div>
                          )}
                        </td>}
                        {visible('channel') && <td className="px-3 py-3.5 align-top text-[#55584F]">{getDisplayChannel(sale)}</td>}
                        {visible('quantity') && <td className="px-3 py-3.5 align-top text-right tabular-nums text-[#23281E]">
                          {formatNumber(sale.quantity)}
                        </td>}
                        <td className="px-3 py-3.5 align-top text-right tabular-nums">
                          <div className="font-semibold text-[#23281E]">{formatCurrency(total)}</div>
                          {visible('unitPrice') && <div className="text-[11px] text-[#7D8075]">
                            {formatCurrency(sale.unitPrice)} ea
                          </div>}
                        </td>
                        {visible('status') && <td className="px-3 py-3.5 align-top">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                              sale.status
                            )}`}
                          >
                            {sale.status}
                          </span>
                        </td>}
                        <td className="py-3.5 pl-3 pr-5 align-top text-right">
                          <div className="inline-flex items-center gap-1">
                            {(sale.status === 'Pending' || sale.status === 'PENDING') && (
                              <button
                                type="button"
                                onClick={() => onUpdateSale({ ...sale, status: 'Completed' })}
                                title="Mark as Completed"
                                aria-label={`Mark ${sale.orderNumber} as completed`}
                                className="rounded-lg p-1.5 text-[#2E3628] hover:bg-[#EEF2EA] transition-colors"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(sale)}
                              title="Edit sale"
                              aria-label={`Edit ${sale.orderNumber}`}
                              className="rounded-lg p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(sale.id)}
                              title="Delete sale"
                              aria-label={`Delete ${sale.orderNumber}`}
                              className="rounded-lg p-1.5 text-[#8C3A2B] hover:bg-[#F9ECE9] transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-1 border-t border-[#EFEAE0] bg-[#F8F5EE]/50 px-5 py-3 text-[12px] text-[#6E7166] sm:flex-row sm:items-center sm:justify-between">
              <span>
                Showing <strong className="text-[#23281E]">{distinctOrderCount(filteredSales)}</strong> of{' '}
                {summary.totalOrders} orders ({formatNumber(filteredUnits)} units)
              </span>
              <span className="tabular-nums">
                Active Revenue:{' '}
                <strong className="text-[#23281E]">{formatCurrency(filteredRevenue)}</strong>
              </span>
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Sale Modal */}
      {quickSaleOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/55 p-3 backdrop-blur-[1px] sm:p-4">
          <section className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] shadow-2xl sm:max-h-[calc(100dvh-2rem)]" role="dialog" aria-modal="true" aria-labelledby="quick-sale-title">
            <header className="flex shrink-0 items-center justify-between border-b border-[#EFEAE0] px-4 py-3.5 sm:px-6">
              <div>
                <h2 id="quick-sale-title" className="font-serif text-[19px] font-semibold text-[#23281E]">Quick Sale</h2>
                <p className="mt-0.5 text-[12px] text-[#6E7166]">Scan product QR codes or search inventory by name.</p>
              </div>
              <button type="button" onClick={closeQuickSale} aria-label="Close quick sale" className="rounded-lg p-1.5 text-[#6E7166] hover:bg-[#EFEAE0]"><X className="h-4 w-4" /></button>
            </header>

            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 md:grid-cols-2 md:overflow-hidden sm:p-6">
              <div className="flex min-h-[250px] flex-col gap-3">
                <button type="button" onClick={() => setQuickQrOpen(true)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#2C3327] px-4 py-3 text-[13px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333]">
                  <QrCode className="h-4 w-4 text-[#D4AE78]" /> Scan QR code
                </button>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#85877C]" />
                  <input
                    ref={quickSearchInputRef}
                    type="search"
                    value={quickSearch}
                    onChange={(event) => setQuickSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && quickSearchResults[0]) {
                        event.preventDefault();
                        addQuickItem(quickSearchResults[0]);
                      }
                    }}
                    placeholder="Search item name"
                    aria-label="Search inventory by item name"
                    className="w-full rounded-xl border border-[#DDD6C7] bg-white py-3 pl-10 pr-3 text-[13px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
                  />
                </div>
                <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-[#E6E0D3] bg-white">
                  {quickSearchResults.length ? quickSearchResults.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      disabled={item.quantity <= 0}
                      onClick={() => addQuickItem(item)}
                      className="flex w-full items-center justify-between gap-3 border-b border-[#EFEAE0] px-3.5 py-3 text-left last:border-0 hover:bg-[#F8F5EE] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="min-w-0"><span className="block truncate text-[13px] font-semibold text-[#23281E]">{item.name}</span><span className="mt-0.5 block text-[11px] text-[#6E7166]">{formatNumber(item.quantity)} {item.sellingUnit ?? item.baseUnit ?? 'pc'} available</span></span>
                      <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[#2C3327]">{formatCurrency(getItemRetailPrice(item))}</span>
                    </button>
                  )) : <p className="px-4 py-8 text-center text-[12px] text-[#6E7166]">No inventory item names match.</p>}
                </div>
                <p className="text-[10.5px] text-[#7D8075]">A USB QR reader works after opening Scan QR. Camera scanning stays active between items.</p>
              </div>

              <div className="flex min-h-[250px] flex-col rounded-xl border border-[#E6E0D3] bg-[#F8F5EE]">
                <div className="flex items-center justify-between border-b border-[#E6E0D3] px-3.5 py-3"><h3 className="text-[13px] font-semibold text-[#23281E]">Basket</h3><span className="text-[11px] text-[#6E7166]">{quickCart.length} {quickCart.length === 1 ? 'item' : 'items'}</span></div>
                <div className="min-h-0 flex-1 overflow-auto px-3.5">
                  {quickCart.length ? quickCart.map((line) => {
                    const inventoryItem = inventory.find((item) => item.id === line.inventoryItemId);
                    return <div key={line.inventoryItemId} className="flex items-center justify-between gap-2 border-b border-[#E6E0D3] py-3 last:border-0">
                      <div className="min-w-0 flex-1"><div className="truncate text-[12.5px] font-semibold text-[#23281E]">{line.itemName}</div><div className="mt-0.5 text-[11px] text-[#6E7166]">{formatCurrency(line.unitPrice)} each</div></div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button type="button" aria-label={`Decrease ${line.itemName} quantity`} onClick={() => changeQuickQuantity(line.inventoryItemId, -1)} className="rounded-md border border-[#DDD6C7] bg-[#FCFBF8] p-1.5 text-[#2C3327] hover:bg-[#EFEAE0]"><Minus className="h-3 w-3" /></button>
                        <input aria-label={`${line.itemName} quantity`} type="number" min="0.001" max={inventoryItem?.quantity ?? undefined} step="0.001" value={line.quantity} onChange={(event) => {
                          const nextQuantity = Number(event.target.value);
                          if (!Number.isFinite(nextQuantity) || nextQuantity <= 0) return;
                          if (inventoryItem && nextQuantity > inventoryItem.quantity) { setQuickSaleError(`Only ${formatNumber(inventoryItem.quantity)} available for ${line.itemName}.`); return; }
                          setQuickCart((current) => current.map((candidate) => candidate.inventoryItemId === line.inventoryItemId ? { ...candidate, quantity: nextQuantity } : candidate));
                          setQuickSaleError('');
                        }} className="w-14 rounded-md border border-[#DDD6C7] bg-[#FCFBF8] px-1.5 py-1.5 text-center text-[12px] tabular-nums text-[#23281E]" />
                        <button type="button" aria-label={`Increase ${line.itemName} quantity`} onClick={() => changeQuickQuantity(line.inventoryItemId, 1)} className="rounded-md border border-[#DDD6C7] bg-[#FCFBF8] p-1.5 text-[#2C3327] hover:bg-[#EFEAE0]"><Plus className="h-3 w-3" /></button>
                        <button type="button" aria-label={`Remove ${line.itemName}`} onClick={() => setQuickCart((current) => current.filter((candidate) => candidate.inventoryItemId !== line.inventoryItemId))} className="ml-0.5 rounded-md p-1.5 text-[#8C3A2B] hover:bg-[#F9ECE9]"><X className="h-3.5 w-3.5" /></button>
                      </div>
                      <div className="w-20 shrink-0 text-right text-[12px] font-semibold tabular-nums text-[#23281E]">{formatCurrency(line.quantity * line.unitPrice)}</div>
                    </div>;
                  }) : <div className="flex h-full min-h-32 items-center justify-center text-center text-[12px] text-[#7D8075]">Scan or search to add the first item.</div>}
                </div>

                <div className="space-y-3 border-t border-[#E6E0D3] bg-[#FCFBF8] p-3.5">
                  <div className="flex items-center justify-between"><span className="text-[12px] font-medium text-[#6E7166]">Total</span><strong className="text-[21px] tabular-nums text-[#23281E]">{formatCurrency(quickTotal)}</strong></div>
                  <div className="flex gap-2">
                    {(['Cash', 'UTANG'] as const).map((mode) => <button key={mode} type="button" aria-pressed={quickPaymentMode === mode} onClick={() => { setQuickPaymentMode(mode); setQuickSaleError(''); }} className={`flex-1 rounded-lg border px-3 py-2 text-[12px] font-semibold ${quickPaymentMode === mode ? 'border-[#2C3327] bg-[#2C3327] text-[#FCFBF8]' : 'border-[#DDD6C7] bg-white text-[#5C6055]'}`}>{mode === 'Cash' ? 'Cash' : 'Utang'}</button>)}
                  </div>
                  {quickPaymentMode === 'UTANG' && <select aria-label="Select utang customer" value={quickCustomerId} onChange={(event) => { setQuickCustomerId(event.target.value); setQuickSaleError(''); }} className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12px] text-[#23281E]"><option value="">Choose customer</option>{creditCustomers.map((customer) => <option key={customer.id} value={customer.id}>{customer.fullName} · {formatCurrency(customer.currentBalance)}</option>)}</select>}
                  {requireCustomerName && quickPaymentMode !== 'UTANG' && <input type="text" required value={quickCustomerName} onChange={(event) => setQuickCustomerName(event.target.value)} placeholder="Customer name" aria-label="Customer name" className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12px] text-[#23281E]" />}
                  {!requireCustomerName && quickPaymentMode === 'Cash' && <details className="text-[11px] text-[#6E7166]"><summary className="cursor-pointer select-none">Add customer name (optional)</summary><input type="text" value={quickCustomerName === 'Walk-in' ? '' : quickCustomerName} onChange={(event) => setQuickCustomerName(event.target.value || 'Walk-in')} placeholder="Customer name" className="mt-2 w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12px] text-[#23281E]" /></details>}
                  {quickSaleError && <p role="alert" className="rounded-lg border border-[#E8C9C3] bg-[#F9ECE9] px-3 py-2 text-[11.5px] text-[#8C3A2B]">{quickSaleError}</p>}
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={closeQuickSale} className="rounded-lg border border-[#DDD6C7] bg-white px-3.5 py-2 text-[12px] font-medium text-[#5C6055]">Cancel</button>
                    <button type="button" disabled={!quickCart.length || quickSaleBusy} onClick={() => void submitQuickSale()} className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] disabled:cursor-not-allowed disabled:opacity-45">{quickSaleBusy ? 'Saving…' : quickPaymentMode === 'UTANG' ? 'Complete Utang Sale' : 'Complete Sale'}</button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-sm rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 shadow-xl">
            <h3 className="font-serif text-[18px] font-semibold text-[#23281E]">Void Sale Order?</h3>
            <p className="mt-2 text-[13px] text-[#6E7166]">
              The order will be marked void and any deducted inventory for its items will be returned.
            </p>
            {deleteError && <p role="alert" className="mt-3 rounded-lg border border-[#E8C9C3] bg-[#F9ECE9] px-3 py-2 text-[12px] text-[#8C3A2B]">{deleteError}</p>}
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(confirmDeleteId)}
                className="rounded-lg bg-[#8C3A2B] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#732E22]"
              >
                Void sale
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmBulkDeleteOpen && selectedIds.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4 backdrop-blur-[1px]">
          <section role="dialog" aria-modal="true" aria-labelledby="bulk-delete-sales-title" className="w-full max-w-md rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 shadow-xl">
            <h3 id="bulk-delete-sales-title" className="font-serif text-[18px] font-semibold text-[#23281E]">Void selected orders?</h3>
            <p className="mt-2 text-[13px] leading-5 text-[#6E7166]">This applies the existing delete behavior to {distinctOrderCount(sales.filter((sale) => selectedIds.includes(sale.id)))} selected orders: records will be marked VOIDED, linked stock will be returned, and sales history will be retained. Orders with unsettled credit balances will be skipped.</p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button type="button" disabled={bulkDeleteBusy} onClick={() => setConfirmBulkDeleteOpen(false)} className="rounded-lg border border-[#DDD6C7] bg-white px-4 py-2 text-[12.5px] font-medium text-[#2C3327] disabled:opacity-50">Cancel</button>
              <button type="button" disabled={bulkDeleteBusy} onClick={() => void handleBulkDelete()} className="rounded-lg bg-[#8C3A2B] px-4 py-2 text-[12.5px] font-semibold text-white disabled:opacity-50">{bulkDeleteBusy ? 'Deleting…' : 'Delete selected'}</button>
            </div>
          </section>
        </div>
      )}

      {confirmPermanentDeleteOpen && selectedIds.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4 backdrop-blur-[1px]">
          <section role="dialog" aria-modal="true" aria-labelledby="permanent-delete-sales-title" className="w-full max-w-md rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 shadow-xl">
            <h3 id="permanent-delete-sales-title" className="font-serif text-[18px] font-semibold text-[#23281E]">Permanently delete sales?</h3>
            <p className="mt-2 text-[13px] leading-5 text-[#6E7166]">This removes {distinctOrderCount(sales.filter((sale) => selectedIds.includes(sale.id)))} selected order(s) from the database and removes their linked sale movement rows. Deducted stock is returned. UTANG/PARTIAL rows are blocked to protect the customer ledger. This cannot be undone.</p>
            {bulkError && <p role="alert" className="mt-3 rounded-lg border border-[#E8C9C3] bg-[#F9ECE9] px-3 py-2 text-[12px] text-[#8C3A2B]">{bulkError}</p>}
            <div className="mt-5 flex justify-end gap-2.5">
              <button type="button" disabled={permanentDeleteBusy} onClick={() => setConfirmPermanentDeleteOpen(false)} className="rounded-lg border border-[#DDD6C7] bg-white px-4 py-2 text-[12.5px] font-medium text-[#2C3327] disabled:opacity-50">Cancel</button>
              <button type="button" disabled={permanentDeleteBusy} onClick={() => void handlePermanentDeleteSales()} className="rounded-lg bg-[#8C3A2B] px-4 py-2 text-[12.5px] font-semibold text-white disabled:opacity-50">{permanentDeleteBusy ? 'Deleting…' : 'Permanently delete'}</button>
            </div>
          </section>
        </div>
      )}

      <SalesNotebookActionModal
        open={notebookActionMode !== null && selectedIds.length > 0}
        mode={notebookActionMode ?? 'import'}
        notebooks={notebookArchives}
        selectedCount={distinctOrderCount(sales.filter((sale) => selectedIds.includes(sale.id)))}
        busy={notebookActionBusy}
        error={notebookActionError}
        onClose={() => {
          if (!notebookActionBusy) {
            setNotebookActionMode(null);
            setNotebookActionError('');
          }
        }}
        onConfirm={handleNotebookActionConfirm}
      />

      <NotebookImportModal
        preview={notebookPreview}
        result={notebookResult}
        importing={importingNotebook}
        error={notebookImportError}
        onCancel={() => {
          setNotebookPreview(null);
          setNotebookImportError(null);
        }}
        onConfirm={() => void confirmNotebookImport()}
        onDone={finishNotebookImport}
      />

      <QrScannerModal
        open={quickQrOpen}
        contextTitle="Quick Sale QR Scanner"
        helperText="Scan product QR codes continuously. A USB QR reader can use the focused input."
        placeholder="Scan product QR code"
        qrOnly
        continuous
        onClose={() => setQuickQrOpen(false)}
        onScanCode={(code) => {
          const match = findInventoryByScan(inventory, code);
          if (!match) {
            return { ok: false, message: 'QR code not recognized. Search for the item by name instead.' };
          }
          if (!addQuickItem(match.item)) {
            return { ok: false, message: `${match.item.name} is out of stock or the available quantity is already in the basket.` };
          }
          return { ok: true, message: `Added ${match.item.name} · ${formatCurrency(getItemRetailPrice(match.item))}.` };
        }}
      />

      <QrScannerModal
        open={qrOpen}
        contextTitle="Sales QR Scanner"
        helperText="Scan an order number or a product QR label to open or prepare a sale."
        placeholder="e.g., POS-1001 or product QR"
        suggestions={
          sales.length > 0
            ? sales.slice(0, 4).map((s) => ({ code: s.orderNumber, label: s.customerName }))
            : []
        }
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

          const candidates = extractScanCandidates(code);
          const lowerCandidates = candidates.map((c) => c.toLowerCase());
          const matchedSale = sales.find((s) =>
            lowerCandidates.some(
              (c) => s.orderNumber.toLowerCase() === c || s.id.toLowerCase() === c
            )
          );
          if (matchedSale) {
            setSearch(matchedSale.orderNumber);
            openEditModal(matchedSale);
            return {
              ok: true,
              message: `Opened sale ${matchedSale.orderNumber} (${matchedSale.customerName}).`,
              autoClose: true,
            };
          }

          const match = findInventoryByScan(inventory, code);
          if (match) {
            const matchedItem = match.item;
            openAddModal();
            setSelectedInventoryId(matchedItem.id);
            setItemName(matchedItem.name);
            setSku(matchedItem.sku);
            setUnitPrice(String(getItemRetailPrice(matchedItem)));
            return {
              ok: true,
              message: `Loaded ${matchedItem.name} into New Sale.`,
              autoClose: true,
            };
          }

          return {
            ok: false,
            message: `No sale order or product QR code found matching "${code.trim()}".`,
          };
        }}
      />
    </div>
  );
};
