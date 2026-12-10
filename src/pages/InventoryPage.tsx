import React, { useEffect, useMemo, useState } from 'react';
import { PageGuideButton } from '../components/PageGuideButton';
import { HeaderMoreMenu } from '../components/HeaderMoreMenu';
import {
  ArrowLeft,
  ArrowUpDown,
  Download,
  Minus,
  Package,
  Pencil,
  Plus,
  QrCode,
  Search,
  Trash2,
  X,
  Settings2,
} from 'lucide-react';
import { InventoryCategory, InventoryColumnLabels, InventoryFieldKey, InventoryItem, InventoryStatus, ShortcutAction, WorkspaceSettings } from '../types';
import { api } from '../api/client';
import { downloadCsv, formatCurrency, formatNumber, getCurrencySymbol } from '../utils/format';
import { resolveInventoryColumnLabels } from '../utils/inventoryColumns';
import { StarterPage } from './StarterPage';
import { usePrompt } from '../components/PromptDialog';
import { QrScannerModal } from '../components/QrScannerModal';
import { ProductQrModal } from '../components/ProductQrModal';
import { extractScanCandidates, findInventoryByScan } from '../utils/qrCode';
import QRCode from 'qrcode';

interface InventoryPageProps {
  items: InventoryItem[];
  defaultReorderPoint?: number;
  lowStockAlerts?: boolean;
  enableUnitConversions?: boolean;
  columnLabels?: InventoryColumnLabels;
  onAddItem: (item: Omit<InventoryItem, 'id' | 'lastUpdated'>) => void;
  onUpdateItem: (item: InventoryItem) => void;
  onDeleteItem: (id: string) => void;
  onDeleteItems: (ids: string[]) => Promise<void>;
  onAdjustQuantity: (id: string, delta: number) => void;
  onReceiveStock: (id: string, quantity: number, unitCost: number, supplier: string) => Promise<void>;
  onReceiveRestock: (supplier: string, items: Array<{ inventoryItemId: string; quantity: number; unitCost: number }>) => Promise<string>;
  onBreakPack: (parentId: string, childId: string, parentQty: number) => Promise<void>;
  fieldVisibility?: Partial<Record<InventoryFieldKey, boolean>>;
  keyboardShortcuts?: Partial<Record<ShortcutAction, string>>;
  onSaveSettings: (next: WorkspaceSettings) => void;
  settings: WorkspaceSettings;
}

type SortField = 'sku' | 'name' | 'category' | 'quantity' | 'unitCost' | 'totalValue';
type StatusFilter = 'All' | InventoryStatus;

const CATEGORIES: InventoryCategory[] = [
  'General',
  'Grocery',
  'Beverages',
  'Hardware',
  'Agrivet',
  'Bakery',
  'School Supplies',
  'Equipment',
  'Electronics',
  'Office & Studio',
  'Packaging',
  'Raw Materials',
];

export function getStockStatus(item: InventoryItem, lowStockAlerts = true): InventoryStatus {
  if (item.quantity <= 0) return 'Out of Stock';
  if (lowStockAlerts && item.quantity <= item.reorderPoint) return 'Low Stock';
  return 'In Stock';
}

export const InventoryPage: React.FC<InventoryPageProps> = ({
  items,
  defaultReorderPoint = 8,
  lowStockAlerts = true,
  enableUnitConversions = true,
  columnLabels,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onDeleteItems,
  onAdjustQuantity,
  onReceiveStock,
  onReceiveRestock,
  onBreakPack,
  fieldVisibility = {},
  keyboardShortcuts = {},
  onSaveSettings,
  settings,
}) => {
  const { showAlert, showPrompt } = usePrompt();
  const labels = resolveInventoryColumnLabels(columnLabels);
  const [view, setView] = useState<'home' | 'inventory' | 'starter'>('home');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | InventoryCategory>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [sortField, setSortField] = useState<SortField>('sku');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('General');
  const [location, setLocation] = useState('');
  const [supplier, setSupplier] = useState('');
  const [quantity, setQuantity] = useState('0');
  const [reorderPoint, setReorderPoint] = useState(String(defaultReorderPoint));
  const [unitCost, setUnitCost] = useState('0');
  const [unitPrice, setUnitPrice] = useState('0');
  const [baseUnit, setBaseUnit] = useState<NonNullable<InventoryItem['baseUnit']>>('pc');
  const [aliasesText, setAliasesText] = useState('');
  const [parentProductId, setParentProductId] = useState('');
  const [conversionFactor, setConversionFactor] = useState('1');
  const [sellingUnit, setSellingUnit] = useState<NonNullable<InventoryItem['sellingUnit']>>('pc');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCategory, setBulkCategory] = useState<InventoryCategory>('General');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkDeleteBusy, setBulkDeleteBusy] = useState(false);
  const [confirmBulkDeleteOpen, setConfirmBulkDeleteOpen] = useState(false);
  const [movementItem, setMovementItem] = useState<InventoryItem | null>(null);
  const [movementRows, setMovementRows] = useState<Array<{ id: string; type: string; quantityDelta: number; reason: string; createdAt: string; reference?: string }>>([]);
  const [restockOpen, setRestockOpen] = useState(false);
  const [restockSupplier, setRestockSupplier] = useState('');
  const [restockLines, setRestockLines] = useState<Array<{ inventoryItemId: string; quantity: number; unitCost: number }>>([]);
  const [restockBusy, setRestockBusy] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrLabelItem, setQrLabelItem] = useState<Pick<InventoryItem, 'id' | 'sku' | 'name' | 'unitCost' | 'unitPrice'> | null>(null);
  const [qrLabelDataUrl, setQrLabelDataUrl] = useState('');
  const [visibleFields, setVisibleFields] = useState(fieldVisibility);
  const visible = (key: InventoryFieldKey) => visibleFields[key] !== false;

  useEffect(() => setVisibleFields(fieldVisibility), [fieldVisibility]);

  const saveFieldVisibility = (key: InventoryFieldKey, checked: boolean) => {
    const nextVisibility = { ...visibleFields, [key]: checked };
    setVisibleFields(nextVisibility);
    onSaveSettings({ ...settings, inventoryFieldVisibility: nextVisibility });
  };
  const shortcutMatches = (event: KeyboardEvent, shortcut?: string) => {
    if (!shortcut) return false;
    const parts = shortcut.toLowerCase().split('+').map((part) => part.trim());
    return event.key.toLowerCase() === parts[parts.length - 1] && event.altKey === parts.includes('alt') && event.ctrlKey === parts.includes('ctrl') && event.shiftKey === parts.includes('shift') && event.metaKey === parts.includes('meta');
  };

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
      if (shortcutMatches(event, keyboardShortcuts.newInventoryItem) && !typing) { event.preventDefault(); setView('inventory'); openAddModal(); }
      else if (shortcutMatches(event, keyboardShortcuts.bulkEditInventory) && !typing) { event.preventDefault(); setSelectedIds(items.map((item) => item.id)); }
      else if (shortcutMatches(event, keyboardShortcuts.searchInventory) && !typing) { event.preventDefault(); document.querySelector<HTMLInputElement>('[aria-label="Search inventory"]')?.focus(); }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [keyboardShortcuts]);

  const summary = useMemo(() => {
    const totalSkus = items.length;
    const totalUnits = items.reduce((sum, i) => sum + i.quantity, 0);
    const totalValue = items.reduce((sum, i) => sum + i.quantity * i.unitCost, 0);
    const attentionCount = items.filter((i) => getStockStatus(i, lowStockAlerts) !== 'In Stock').length;
    return { totalSkus, totalUnits, totalValue, attentionCount };
  }, [items, lowStockAlerts]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      const status = getStockStatus(item, lowStockAlerts);
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.sku.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.supplier.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      let comparison = 0;
      if (sortField === 'sku') comparison = a.sku.localeCompare(b.sku);
      else if (sortField === 'name') comparison = a.name.localeCompare(b.name);
      else if (sortField === 'category') comparison = a.category.localeCompare(b.category);
      else if (sortField === 'quantity') comparison = a.quantity - b.quantity;
      else if (sortField === 'unitCost') comparison = a.unitCost - b.unitCost;
      else if (sortField === 'totalValue')
        comparison = a.quantity * a.unitCost - b.quantity * b.unitCost;
      return sortDir === 'asc' ? comparison : -comparison;
    });
  }, [items, search, categoryFilter, statusFilter, sortField, sortDir, lowStockAlerts]);

  const filteredTotalUnits = useMemo(
    () => filteredItems.reduce((sum, i) => sum + i.quantity, 0),
    [filteredItems]
  );
  const filteredTotalValue = useMemo(
    () => filteredItems.reduce((sum, i) => sum + i.quantity * i.unitCost, 0),
    [filteredItems]
  );

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const breakPack = async (parent: InventoryItem) => {
    const child = items.find((candidate) => candidate.parentProductId === parent.id);
    if (!child) {
      await showAlert({
        title: 'No linked child product',
        message: 'Add a child product and link it to this bulk product first before opening a pack.',
        tone: 'warning',
      });
      return;
    }
    const unitLabel = parent.baseUnit ?? 'units';
    const rawQty = await showPrompt({
      title: 'Break Bulk Pack',
      message: `How many ${unitLabel} of ${parent.name} would you like to open?`,
      label: `Quantity (${unitLabel})`,
      defaultValue: '1',
      inputType: 'number',
      min: 0.01,
      step: 'any',
      confirmLabel: 'Convert Stock',
      validate: (value) => {
        const parsed = Number(value);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          return 'Enter a quantity greater than zero.';
        }
        return null;
      },
    });
    if (rawQty === null) return;
    const parentQty = Number(rawQty);
    try {
      await onBreakPack(parent.id, child.id, parentQty);
    } catch (error) {
      await showAlert({
        title: 'Could not convert stock',
        message: error instanceof Error ? error.message : 'Could not convert stock',
        tone: 'error',
      });
    }
  };

  const receiveStock = async (item: InventoryItem) => {
    const rawQty = window.prompt(`Quantity received for ${item.name}`, '1');
    if (rawQty === null) return;
    const quantity = Number(rawQty);
    const rawCost = window.prompt('New unit cost', String(item.unitCost));
    if (rawCost === null) return;
    const unitCost = Number(rawCost);
    const supplier = window.prompt('Supplier', item.supplier) ?? item.supplier;
    try { await onReceiveStock(item.id, quantity, unitCost, supplier); }
    catch (error) { window.alert(error instanceof Error ? error.message : 'Could not receive stock'); }
  };

  const showMovements = async (item: InventoryItem) => {
    try { setMovementRows(await api.getInventoryMovements(item.id)); setMovementItem(item); }
    catch (error) { window.alert(error instanceof Error ? error.message : 'Could not load stock history'); }
  };

  const openRestock = () => {
    const low = items.filter((item) => item.quantity <= item.reorderPoint);
    if (!low.length) { void showAlert({ title: 'Stock levels look good', message: 'There are no items at or below their reorder points.', tone: 'info' }); return; }
    setRestockSupplier(low[0].supplier || '');
    setRestockLines(low.map((item) => ({ inventoryItemId: item.id, quantity: Math.max(1, Math.ceil(item.reorderPoint * 2 - item.quantity)), unitCost: item.unitCost })));
    setRestockOpen(true);
  };

  const submitRestock = async () => {
    if (!restockSupplier.trim() || restockLines.length === 0) { await showAlert({ title: 'Supplier required', message: 'Enter a supplier and keep at least one item in the restock.', tone: 'warning' }); return; }
    setRestockBusy(true);
    try {
      const receiptNumber = await onReceiveRestock(restockSupplier.trim(), restockLines);
      setRestockOpen(false);
      await showAlert({ title: 'Restock received', message: `${receiptNumber} was recorded and stock levels were updated.`, tone: 'success' });
    } catch (error) { await showAlert({ title: 'Could not receive restock', message: error instanceof Error ? error.message : 'The restock could not be recorded.', tone: 'error' }); }
    finally { setRestockBusy(false); }
  };

  const applyBulkCategory = async () => {
    setBulkBusy(true);
    try {
      await Promise.all(items.filter((item) => selectedIds.includes(item.id)).map((item) => onUpdateItem({ ...item, category: bulkCategory, lastUpdated: 'Today' })));
      setSelectedIds([]);
    } finally { setBulkBusy(false); }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    setBulkDeleteBusy(true);
    try {
      await onDeleteItems(selectedIds);
      setSelectedIds([]);
      setConfirmBulkDeleteOpen(false);
    } catch (error) {
      await showAlert({ title: 'Could not delete inventory', message: error instanceof Error ? error.message : 'The selected inventory could not be deleted.', tone: 'error' });
    } finally { setBulkDeleteBusy(false); }
  };

  const openAddModal = () => {
    setView('inventory');
    setEditingItem(null);
    setSku('');
    setName('');
    setCategory('General');
    setLocation('Aisle A · Bin 01');
    setSupplier('');
    setQuantity('12');
    setReorderPoint(String(defaultReorderPoint));
    setUnitCost('45.00');
    setUnitPrice('60.75');
    setBaseUnit('pc');
    setSellingUnit('pc');
    setAliasesText('');
    setParentProductId('');
    setConversionFactor('1');
    setModalOpen(true);
  };

  const openAddModalWithSku = (prefillSku: string) => {
    openAddModal();
    setSku(prefillSku);
  };

  useEffect(() => {
    const trimmed = sku.trim();
    if (!modalOpen || !trimmed) {
      setQrLabelDataUrl('');
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(trimmed, {
      width: 140,
      margin: 1,
      color: { dark: '#23281E', light: '#FCFBF8' },
    })
      .then((url) => {
        if (!cancelled) setQrLabelDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrLabelDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [modalOpen, sku]);

  const openEditModal = (item: InventoryItem) => {
    setView('inventory');
    setEditingItem(item);
    setSku(item.sku);
    setName(item.name);
    setCategory(item.category);
    setLocation(item.location);
    setSupplier(item.supplier);
    setQuantity(String(item.quantity));
    setReorderPoint(String(item.reorderPoint));
    setUnitCost(String(item.unitCost));
    setUnitPrice(String(item.unitPrice ?? 0));
    setBaseUnit(item.baseUnit ?? 'pc');
    setSellingUnit(item.sellingUnit ?? item.baseUnit ?? 'pc');
    setAliasesText((item.aliases ?? []).join(', '));
    setParentProductId(item.parentProductId ?? '');
    setConversionFactor(String(item.conversionFactor ?? 1));
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedQty = Math.max(0, parseFloat(quantity) || 0);
    const parsedReorder = Math.max(0, parseFloat(reorderPoint) || 0);
    const parsedCost = Math.max(0, parseFloat(unitCost) || 0);
    const parsedPrice = Math.max(0, parseFloat(unitPrice) || 0);
    if (!name.trim()) return;

    if (editingItem) {
      onUpdateItem({
        ...editingItem,
        sku: sku.trim(),
        name: name.trim(),
        category,
        location: location.trim() || 'Unassigned',
        supplier: supplier.trim() || 'General Vendor',
        quantity: parsedQty,
        reorderPoint: parsedReorder,
        unitCost: parsedCost,
        unitPrice: parsedPrice,
        baseUnit,
        sellingUnit,
        aliases: aliasesText.split(',').map((value) => value.trim()).filter(Boolean),
        parentProductId: parentProductId || undefined,
        conversionFactor: Math.max(0.001, parseFloat(conversionFactor) || 1),
        lastUpdated: 'Today',
      });
    } else {
      onAddItem({
        sku: sku.trim(),
        name: name.trim(),
        category,
        location: location.trim() || 'Unassigned',
        supplier: supplier.trim() || 'General Vendor',
        quantity: parsedQty,
        reorderPoint: parsedReorder,
        unitCost: parsedCost,
        unitPrice: parsedPrice,
        baseUnit,
        sellingUnit,
        aliases: aliasesText.split(',').map((value) => value.trim()).filter(Boolean),
        parentProductId: parentProductId || undefined,
        conversionFactor: Math.max(0.001, parseFloat(conversionFactor) || 1),
      });
    }
    setModalOpen(false);
  };

  const handleExportCsv = () => {
    downloadCsv(
      'tallyledger-inventory.csv',
      [
        labels.sku,
        labels.name,
        labels.category,
        labels.location,
        labels.supplier,
        labels.quantity,
        labels.reorderPoint,
        labels.unitCost,
        labels.totalValue,
        labels.status,
      ],
      filteredItems.map((i) => [
        i.sku,
        i.name,
        i.category,
        i.location,
        i.supplier,
        i.quantity,
        i.reorderPoint,
        i.unitCost.toFixed(2),
        (i.quantity * i.unitCost).toFixed(2),
        getStockStatus(i, lowStockAlerts),
      ])
    );
  };

  if (modalOpen) {
    const parsedQty = Math.max(0, parseFloat(quantity) || 0);
    const parsedReorder = Math.max(0, parseFloat(reorderPoint) || 0);
    const parsedCost = Math.max(0, parseFloat(unitCost) || 0);
    const parsedPrice = Math.max(0, parseFloat(unitPrice) || 0);
    const inventoryValue = parsedQty * parsedCost;
    const retailValue = parsedQty * parsedPrice;
    const unitMargin = parsedPrice - parsedCost;
    const marginPercent = parsedPrice > 0 ? (unitMargin / parsedPrice) * 100 : 0;
    const draftStatus: InventoryStatus =
      parsedQty <= 0 ? 'Out of Stock' : lowStockAlerts && parsedQty <= parsedReorder ? 'Low Stock' : 'In Stock';

    const adjustDraftQty = (delta: number) => {
      const next = Math.max(0, Math.round((parsedQty + delta) * 1000) / 1000);
      setQuantity(String(next));
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              aria-label="Back to inventory"
              className="rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] p-2 text-[#5C6055] hover:bg-[#EFEAE0]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9B7849]">
                Item inventory · {editingItem ? 'Edit item' : 'New item'}
              </p>
              <h1 className="truncate font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E]">
                {editingItem ? editingItem.name : name.trim() || 'New Inventory Item'}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {editingItem && (
              <button
                type="button"
                onClick={() => void showMovements(editingItem)}
                className="rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0]"
              >
                Stock history
              </button>
            )}
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="item-inventory-form"
              className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333]"
            >
              {editingItem ? 'Save Changes' : 'Create Item'}
            </button>
          </div>
        </div>

        <form id="item-inventory-form" onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <section className="rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6 shadow-sm space-y-4">
              <div className="border-b border-[#EFEAE0] pb-3">
                <h2 className="font-serif text-[18px] font-semibold text-[#23281E]">Item details</h2>
                <p className="text-[12px] text-[#7D8075]">Core identity, SKU code, category, and search aliases.</p>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                  {labels.name}
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Brass Counterweight Scale Set"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    {labels.sku}
                  </label>
                  <input
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="Leave blank to generate a SKU"
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 font-mono text-[13px] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    {labels.category}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5C6055]">Aliases (comma separated)</label>
                <input
                  value={aliasesText}
                  onChange={(e) => setAliasesText(e.target.value)}
                  placeholder="Common spelling or local name"
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none"
                />
              </div>
            </section>

            <section className="rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6 shadow-sm space-y-4">
              <div className="border-b border-[#EFEAE0] pb-3">
                <h2 className="font-serif text-[18px] font-semibold text-[#23281E]">Stock & storage</h2>
                <p className="text-[12px] text-[#7D8075]">Adjust on-hand quantity, reorder threshold, bin location, and supplier.</p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    {labels.quantity}
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => adjustDraftQty(-1)}
                      aria-label="Decrease quantity by 1"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] text-[#2C3327] hover:bg-[#EFEAE0]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      min="0"
                      step="0.001"
                      required
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-center text-[13px] tabular-nums focus:border-[#B89260] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => adjustDraftQty(1)}
                      aria-label="Increase quantity by 1"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] text-[#2C3327] hover:bg-[#EFEAE0]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    {labels.reorderPoint}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    required
                    value={reorderPoint}
                    onChange={(e) => setReorderPoint(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] tabular-nums focus:border-[#B89260] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    {labels.location}
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    {labels.supplier}
                  </label>
                  <input
                    type="text"
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6 shadow-sm space-y-4">
              <div className="border-b border-[#EFEAE0] pb-3">
                <h2 className="font-serif text-[18px] font-semibold text-[#23281E]">Pricing & units</h2>
                <p className="text-[12px] text-[#7D8075]">Unit cost, retail selling price, and pack conversions.</p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    {labels.unitCost} ({getCurrencySymbol()})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] tabular-nums focus:border-[#B89260] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-[#5C6055]">
                    Default selling price ({getCurrencySymbol()})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] tabular-nums focus:border-[#B89260] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-[#5C6055]">Base unit</label>
                  <select value={baseUnit} onChange={(e) => setBaseUnit(e.target.value as typeof baseUnit)} className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px]">
                    {['pc', 'pack', 'kg', 'g', 'meter', 'liter', 'sack', 'box', 'sheet', 'tasa', 'tray', 'ream'].map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-[#5C6055]">Default selling unit</label>
                  <select value={sellingUnit} onChange={(e) => setSellingUnit(e.target.value as typeof sellingUnit)} className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px]">
                    {['pc', 'pack', 'kg', 'g', 'meter', 'liter', 'sack', 'box', 'sheet', 'tasa', 'tray', 'ream'].map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                  </select>
                </div>
              </div>

              {enableUnitConversions && (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#5C6055]">Parent bulk product (optional)</label>
                    <select value={parentProductId} onChange={(e) => setParentProductId(e.target.value)} className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px]">
                      <option value="">None</option>
                      {items.filter((candidate) => candidate.id !== editingItem?.id).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
                    </select>
                  </div>
                  {parentProductId && (
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[#5C6055]">Child units yielded from one parent unit</label>
                      <input type="number" min="0.001" step="0.001" value={conversionFactor} onChange={(e) => setConversionFactor(e.target.value)} className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px]" />
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          <div className="space-y-5">
            <section className="rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#EFEAE0] pb-3">
                <h2 className="font-serif text-[18px] font-semibold text-[#23281E]">Stock summary</h2>
                <span
                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    draftStatus === 'In Stock'
                      ? 'border-[#D8E0D0] bg-[#EEF2EA] text-[#2E3628]'
                      : draftStatus === 'Low Stock'
                      ? 'border-[#EAD8B8] bg-[#FBF3E4] text-[#8E6733]'
                      : 'border-[#E8C9C3] bg-[#F9ECE9] text-[#8C3A2B]'
                  }`}
                >
                  {draftStatus}
                </span>
              </div>

              <dl className="space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between">
                  <dt className="text-[#6E7166]">On hand</dt>
                  <dd className="font-semibold tabular-nums text-[#23281E]">{formatNumber(parsedQty)} {baseUnit}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#6E7166]">Inventory cost value</dt>
                  <dd className="font-semibold tabular-nums text-[#23281E]">{formatCurrency(inventoryValue)}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#6E7166]">Estimated retail value</dt>
                  <dd className="font-semibold tabular-nums text-[#23281E]">{formatCurrency(retailValue)}</dd>
                </div>
                <div className="flex items-center justify-between border-t border-[#EFEAE0] pt-2.5">
                  <dt className="text-[#6E7166]">Unit margin</dt>
                  <dd className={`font-semibold tabular-nums ${unitMargin >= 0 ? 'text-[#2E5A36]' : 'text-[#8C3A2B]'}`}>
                    {formatCurrency(unitMargin)} ({marginPercent.toFixed(1)}%)
                  </dd>
                </div>
              </dl>
            </section>

            <section className="rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 shadow-sm space-y-3">
              <div className="border-b border-[#EFEAE0] pb-3">
                <h2 className="font-serif text-[18px] font-semibold text-[#23281E]">Product QR label</h2>
                <p className="text-[12px] text-[#7D8075]">Scan at the register or download for shelf labels.</p>
              </div>

              {qrLabelDataUrl && sku.trim() ? (
                <div className="space-y-3 rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] p-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={qrLabelDataUrl}
                      alt={`QR code for ${sku.trim()}`}
                      className="h-16 w-16 shrink-0 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] p-1"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold text-[#23281E]">{name.trim() || 'Unnamed item'}</div>
                      <div className="truncate font-mono text-[11.5px] text-[#6E7166]">{sku.trim()}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setQrLabelItem({
                          id: editingItem?.id ?? 'preview',
                          sku: sku.trim(),
                          name: name.trim() || sku.trim(),
                          unitCost: parsedCost,
                          unitPrice: parsedPrice,
                        })
                      }
                      className="flex-1 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFEAE0]"
                    >
                      Share / Print
                    </button>
                    <a
                      href={qrLabelDataUrl}
                      download={`${sku.trim().replace(/[^a-zA-Z0-9_-]/g, '_')}-qr.png`}
                      className="flex-1 rounded-lg bg-[#2C3327] px-3 py-2 text-center text-[12px] font-medium text-[#FCFBF8] hover:bg-[#3A4333]"
                    >
                      Download
                    </a>
                  </div>
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-4 text-center text-[12px] text-[#7D8075]">
                  Enter a SKU to preview and download this item&apos;s QR label.
                </p>
              )}
            </section>
          </div>
        </form>

        {movementItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4">
            <div className="w-full max-w-xl rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] shadow-xl">
              <div className="flex items-center justify-between border-b border-[#EFEAE0] px-5 py-4"><div><h2 className="font-serif text-lg font-semibold text-[#23281E]">Stock history</h2><p className="text-xs text-[#6E7166]">{movementItem.name}</p></div><button type="button" onClick={() => setMovementItem(null)} aria-label="Close history" className="rounded-lg p-2 hover:bg-[#EFEAE0]"><X className="h-4 w-4" /></button></div>
              <div className="max-h-[60vh] overflow-auto p-4">
                {movementRows.length === 0 ? <p className="py-8 text-center text-sm text-[#6E7166]">No stock movements recorded yet.</p> : <div className="divide-y divide-[#EFEAE0]">{movementRows.map((row) => <div key={row.id} className="flex items-start justify-between gap-4 py-3 text-sm"><div><div className="font-medium text-[#23281E]">{row.type.replaceAll('_', ' ')}</div><div className="text-xs text-[#6E7166]">{row.reason}{row.reference ? ` · ${row.reference}` : ''}</div><div className="text-[11px] text-[#8A8D83]">{new Date(row.createdAt).toLocaleString()}</div></div><strong className={row.quantityDelta < 0 ? 'text-[#8C3A2B]' : 'text-[#2E5A36]'}>{row.quantityDelta > 0 ? '+' : ''}{formatNumber(row.quantityDelta)}</strong></div>)}</div>}
              </div>
            </div>
          </div>
        )}
        <ProductQrModal
          item={qrLabelItem}
          storeName={settings.storeName}
          onClose={() => setQrLabelItem(null)}
        />
      </div>
    );
  }

  if (view === 'home') {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-6 py-2 sm:py-6">
        <div className="space-y-2 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9B7849]">Inventory workspace</p>
          <h1 className="font-serif text-[30px] font-semibold tracking-tight text-[#23281E] sm:text-[36px]">Where would you like to start?</h1>
          <p className="mx-auto max-w-xl text-[13px] leading-6 text-[#6E7166]">Open your product catalog or go to stock planning and supplier restocks.</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <section className="flex min-h-[260px] flex-col rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 shadow-sm sm:p-7">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#EEF2EA] text-[#2C3327]"><Package className="h-5 w-5" /></div>
            <h2 className="font-serif text-[22px] font-semibold text-[#23281E]">Product inventory</h2>
            <p className="mt-2 flex-1 text-[13px] leading-6 text-[#6E7166]">Browse and manage item details, quantities, QR labels, and the active stock catalog.</p>
            <div className="mt-5 flex items-center justify-between gap-3">
              <span className="text-[12px] text-[#7D8075]">{formatNumber(items.length)} catalog items</span>
              <button type="button" onClick={() => setView('inventory')} className="rounded-lg bg-[#2C3327] px-4 py-2.5 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333]">Open inventory</button>
            </div>
          </section>

          <section className="flex min-h-[260px] flex-col rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 shadow-sm sm:p-7">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#F5EFE4] text-[#8E6733]"><QrCode className="h-5 w-5" /></div>
            <h2 className="font-serif text-[22px] font-semibold text-[#23281E]">Stock planning</h2>
            <p className="mt-2 flex-1 text-[13px] leading-6 text-[#6E7166]">Review low-stock items, prepare supplier restocks, and use the stock planning tools.</p>
            <div className="mt-5 flex items-center justify-between gap-3">
              <span className="text-[12px] text-[#7D8075]">{formatNumber(summary.attentionCount)} items need attention</span>
              <button type="button" onClick={() => setView('starter')} className="rounded-lg border border-[#CFC5B2] bg-white px-4 py-2.5 text-[12.5px] font-semibold text-[#2C3327] hover:bg-[#F8F5EE]">Open stocks</button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  if (view === 'starter') {
    return (
      <div className="space-y-4 sm:space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E]">
            Stock planning
          </h1>
          <button
            type="button"
            onClick={() => setView('home')}
            className="rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0]"
          >
            Back to Inventory home
          </button>
        </div>
        <StarterPage />
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={() => setView('home')} aria-label="Back to Inventory home" className="rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] p-2 text-[#5C6055] hover:bg-[#EFEAE0]"><ArrowLeft className="h-4 w-4" /></button>
          <h1 className="font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E]">
            Inventory
          </h1>
          <PageGuideButton pageId="inventory" />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            title="Scan QR Code"
            aria-label="Scan QR Code"
            className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] transition-colors whitespace-nowrap shrink-0"
          >
            <QrCode className="h-3.5 w-3.5 text-[#9B7849]" />
            <span>Scan QR</span>
          </button>
          <HeaderMoreMenu
            ariaLabel="More inventory actions"
            items={[
              {
                id: 'restock',
                label: 'Prepare restock',
                icon: <Package className="h-3.5 w-3.5 text-[#9B7849]" />,
                onClick: openRestock,
              },
              {
                id: 'export-csv',
                label: 'Export CSV',
                icon: <Download className="h-3.5 w-3.5 text-[#6E7166]" />,
                onClick: handleExportCsv,
                dividerBefore: true,
              },
            ]}
          />
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Total SKUs
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {formatNumber(summary.totalSkus)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">catalog items</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Units on Hand
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {formatNumber(summary.totalUnits)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">in stock</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Total Value
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {formatCurrency(summary.totalValue)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">cost basis</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Low / Out
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {summary.attentionCount}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">need reorder</div>
        </div>
      </div>

      <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8]">
        <div className="flex flex-col gap-3 border-b border-[#EFEAE0] p-3.5 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#85877C]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU or item..."
                aria-label="Search inventory"
                className="w-full rounded-lg border border-[#E3DDD0] bg-white py-2 pl-8 pr-3 text-[12.5px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | InventoryCategory)}
              className="rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[12.5px] font-medium text-[#2C3327] focus:border-[#B89260] focus:outline-none"
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <div className="relative">
              <button type="button" onClick={() => setSettingsOpen((open) => !open)} aria-label="Inventory display settings" className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12.5px] font-medium text-[#2C3327]"><Settings2 className="h-4 w-4" /><span className="hidden sm:inline">View</span></button>
              {settingsOpen && <div className="absolute right-0 z-20 mt-2 w-56 rounded-lg border border-[#E3DDD0] bg-white p-3 shadow-lg"><div className="mb-2 text-xs font-semibold">Show fields</div>{(['sku', 'name', 'category', 'location', 'supplier', 'quantity', 'unitCost'] as InventoryFieldKey[]).map((key) => <label key={key} className="flex items-center gap-2 py-1 text-xs capitalize"><input type="checkbox" checked={visible(key)} onChange={(e) => saveFieldVisibility(key, e.target.checked)} />{key.replace(/[A-Z]/g, (m) => ` ${m.toLowerCase()}`)}</label>)}</div>}
            </div>
            <button
              type="button"
              onClick={() => setView('starter')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] transition-colors whitespace-nowrap shrink-0"
            >
              <Package className="h-3.5 w-3.5 text-[#6E7166]" />
              <span>Stocks</span>
            </button>
          </div>

          <div
            role="group"
            aria-label="Filter by stock status"
            className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#EFEAE0] p-1"
          >
            {(['All', 'In Stock', 'Low Stock', 'Out of Stock'] as StatusFilter[]).map((status) => {
              const active = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`rounded-md px-2.5 sm:px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${active
                    ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs'
                    : 'text-[#6E7166] hover:text-[#23281E]'
                    }`}
                >
                  {status}
                </button>
              );
            })}
          </div>
        </div>
        {selectedIds.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEAE0] px-4 py-2 text-xs"><span>{selectedIds.length} items selected</span><div className="flex flex-wrap gap-2"><select aria-label="Bulk inventory category" value={bulkCategory} onChange={(e) => setBulkCategory(e.target.value as InventoryCategory)} className="rounded border px-2 py-1">{CATEGORIES.map((categoryOption) => <option key={categoryOption}>{categoryOption}</option>)}</select><button type="button" disabled={bulkBusy || bulkDeleteBusy} onClick={applyBulkCategory} className="rounded bg-[#2C3327] px-3 py-1 text-white disabled:opacity-50">Apply category</button><button type="button" disabled={bulkBusy || bulkDeleteBusy} onClick={() => setConfirmBulkDeleteOpen(true)} className="rounded bg-[#8C3A2B] px-3 py-1 text-white disabled:opacity-50">Delete selected</button><button type="button" onClick={() => setSelectedIds([])}>Clear</button></div></div>}

        {items.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <div className="text-[14px] font-medium text-[#23281E]">
              Your inventory table is empty
            </div>
            <p className="mt-1 text-[12.5px] text-[#6E7166]">
              Add your first product or item to start tracking stock levels and costs.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-medium text-[#FAF8F3] hover:bg-[#3A4333]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Item</span>
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <div className="text-[14px] font-medium text-[#23281E]">
              No inventory items match your filters
            </div>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('All');
                setStatusFilter('All');
              }}
              className="mt-3 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC]"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <>
            <div className="divide-y divide-[#EFEAE0] md:hidden">
              {filteredItems.map((item) => {
                const status = getStockStatus(item, lowStockAlerts);
                const totalValue = item.quantity * item.unitCost;
                const statusColor =
                  status === 'In Stock'
                    ? 'text-[#2E5A36]'
                    : status === 'Low Stock'
                      ? 'text-[#A16207]'
                      : 'text-[#B91C1C]';
                const markerColor =
                  status === 'In Stock'
                    ? 'bg-[#2E5A36]'
                    : status === 'Low Stock'
                      ? 'bg-[#D97706]'
                      : 'bg-[#DC2626]';

                return (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <input className="mr-2" aria-label={`Select ${item.name}`} type="checkbox" checked={selectedIds.includes(item.id)} onChange={(e) => setSelectedIds((ids) => e.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id))} />
                        {visible('sku') && <div className="font-mono text-[11.5px] text-[#6E7166]">{item.sku}</div>}
                        {visible('name') && <div className="mt-0.5 text-[14px] font-semibold text-[#23281E] leading-snug">
                          {item.name}
                        </div>}
                        {(visible('category') || visible('location')) && <div className="mt-0.5 text-[12px] text-[#6E7166]">
                          {visible('category') ? item.category : ''}{visible('category') && visible('location') ? ' · ' : ''}{visible('location') ? item.location : ''}
                        </div>}
                      </div>
                      <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium shrink-0 ${statusColor}`}>
                        <span className={`h-1.5 w-1.5 rounded-[1px] ${markerColor}`} aria-hidden="true" />
                        <span>{status}</span>
                      </span>
                    </div>

                    {enableUnitConversions && items.some((candidate) => candidate.parentProductId === item.id) && (
                      <button type="button" onClick={() => breakPack(item)} className="rounded-lg border border-[#DDD6C7] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#2C3327]">Break pack into child units</button>
                    )}
                    <div className="flex gap-2">
                      <button type="button" onClick={() => void receiveStock(item)} className="rounded-lg border border-[#DDD6C7] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#2C3327]">Receive stock</button>
                      <button type="button" onClick={() => void showMovements(item)} className="rounded-lg border border-[#DDD6C7] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#2C3327]">Stock history</button>
                    </div>

                    <div className="flex items-center justify-between pt-1 gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onAdjustQuantity(item.id, -1)}
                          disabled={item.quantity <= 0}
                          aria-label={`Decrease quantity for ${item.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E0D9CA] bg-white text-[#4B4E44] active:bg-[#EFEAE0] disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[32px] text-center text-[14px] font-semibold text-[#23281E] tabular-nums">
                          {formatNumber(item.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onAdjustQuantity(item.id, 1)}
                          aria-label={`Increase quantity for ${item.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E0D9CA] bg-white text-[#4B4E44] active:bg-[#EFEAE0]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="text-right tabular-nums">
                        <div className="text-[14px] font-semibold text-[#23281E]">
                          {formatCurrency(totalValue)}
                        </div>
                        <div className="text-[11.5px] text-[#7D8075]">
                          {formatCurrency(item.unitCost)} each
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#F4F0E6]">
                      {confirmDeleteId === item.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteItem(item.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-lg px-3 py-1.5 text-[12px] font-medium bg-[#B91C1C] text-white"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg px-3 py-1.5 text-[12px] font-medium text-[#6E7166]"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setQrLabelItem(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#9B7849] hover:bg-[#EFEAE0]"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            <span>QR</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#4B4E44] hover:bg-[#EFEAE0]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#B91C1C] hover:bg-[#FEE2E2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] text-[11.5px] font-semibold text-[#5C6055]">
                    <th className="py-3 pl-5 pr-3 whitespace-nowrap"><input aria-label="Select all visible inventory" type="checkbox" checked={filteredItems.length > 0 && filteredItems.every((item) => selectedIds.includes(item.id))} onChange={(e) => setSelectedIds(e.target.checked ? filteredItems.map((item) => item.id) : [])} /></th>
                    {visible('sku') && <th className="py-3 pl-5 pr-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('sku')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E]"
                      >
                        <span>{labels.sku}</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>}
                    {visible('name') && <th className="py-3 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('name')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E]"
                      >
                        <span>{labels.name}</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>}
                    {visible('category') && <th className="py-3 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('category')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E]"
                      >
                        <span>{labels.category}</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>}
                    {visible('location') && <th className="py-3 px-3 whitespace-nowrap">{labels.location}</th>}
                    {visible('quantity') && <th className="py-3 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('quantity')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E]"
                      >
                        <span>{labels.quantity}</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>}
                    {visible('unitCost') && <th className="py-3 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('unitCost')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E]"
                      >
                        <span>{labels.unitCost}</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>}
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('totalValue')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E]"
                      >
                        <span>{labels.totalValue}</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-3 whitespace-nowrap">{labels.status}</th>
                    <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0] text-[13px]">
                  {filteredItems.map((item) => {
                    const status = getStockStatus(item, lowStockAlerts);
                    const totalValue = item.quantity * item.unitCost;
                    const statusColor =
                      status === 'In Stock'
                        ? 'text-[#2E5A36]'
                        : status === 'Low Stock'
                          ? 'text-[#A16207]'
                          : 'text-[#B91C1C]';
                    const markerColor =
                      status === 'In Stock'
                        ? 'bg-[#2E5A36]'
                        : status === 'Low Stock'
                          ? 'bg-[#D97706]'
                          : 'bg-[#DC2626]';

                    return (
                      <tr key={item.id} className="hover:bg-[#F8F5EE]/70 transition-colors">
                        <td className="py-3 pl-5 pr-3"><input aria-label={`Select ${item.name}`} type="checkbox" checked={selectedIds.includes(item.id)} onChange={(e) => setSelectedIds((ids) => e.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id))} /></td>
                        {visible('sku') && <td className="py-3 pl-5 pr-3 font-mono text-[12px] text-[#4B4E44] whitespace-nowrap">
                          {item.sku}
                        </td>}
                        {visible('name') && <td className="py-3 px-3">
                          <div className="font-medium text-[#23281E]">{item.name}</div>
                          {visible('supplier') && <div className="text-[11.5px] text-[#7D8075]">{item.supplier}</div>}
                        </td>}
                        {visible('category') && <td className="py-3 px-3 text-[#4B4E44] whitespace-nowrap">
                          {item.category}
                        </td>}
                        {visible('location') && <td className="py-3 px-3 text-[12.5px] text-[#6E7166] whitespace-nowrap">
                          {item.location}
                        </td>}
                        {visible('quantity') && <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onAdjustQuantity(item.id, -1)}
                              disabled={item.quantity <= 0}
                              aria-label={`Decrease quantity for ${item.name}`}
                              className="flex h-6 w-6 items-center justify-center rounded border border-[#E0D9CA] bg-white text-[#4B4E44] hover:bg-[#EFEAE0] disabled:opacity-40"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-[32px] text-center font-semibold text-[#23281E] tabular-nums">
                              {formatNumber(item.quantity)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onAdjustQuantity(item.id, 1)}
                              aria-label={`Increase quantity for ${item.name}`}
                              className="flex h-6 w-6 items-center justify-center rounded border border-[#E0D9CA] bg-white text-[#4B4E44] hover:bg-[#EFEAE0]"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </td>}
                        {visible('unitCost') && <td className="py-3 px-3 text-right text-[#23281E] tabular-nums whitespace-nowrap">
                          {formatCurrency(item.unitCost)}
                        </td>}
                        <td className="py-3 px-3 text-right font-medium text-[#23281E] tabular-nums whitespace-nowrap">
                          {formatCurrency(totalValue)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-2 text-[12.5px] font-medium ${statusColor}`}>
                            <span className={`h-1.5 w-1.5 rounded-[1px] ${markerColor}`} aria-hidden="true" />
                            <span>{status}</span>
                          </span>
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          {confirmDeleteId === item.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteItem(item.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded px-2 py-1 text-[11.5px] font-medium bg-[#B91C1C] text-white"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded px-2 py-1 text-[11.5px] font-medium text-[#6E7166]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button type="button" onClick={() => setQrLabelItem(item)} title={`QR Label for ${item.sku}`} aria-label={`QR Label for ${item.name}`} className="rounded-md p-1.5 text-[#9B7849] hover:bg-[#EFEAE0]"><QrCode className="h-3.5 w-3.5" /></button>
                              <button type="button" onClick={() => void receiveStock(item)} className="rounded-md px-2 py-1 text-[11px] text-[#2C3327] hover:bg-[#EFEAE0]">Receive</button>
                              <button type="button" onClick={() => void showMovements(item)} className="rounded-md px-2 py-1 text-[11px] text-[#2C3327] hover:bg-[#EFEAE0]">History</button>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                aria-label={`Edit ${item.name}`}
                                className="rounded-md p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              {enableUnitConversions && items.some((candidate) => candidate.parentProductId === item.id) && <button type="button" onClick={() => breakPack(item)} aria-label={`Break pack for ${item.name}`} className="rounded-md px-2 py-1 text-[11px] text-[#2C3327] hover:bg-[#EFEAE0]">Break</button>}
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label={`Delete ${item.name}`}
                                className="rounded-md p-1.5 text-[#6E7166] hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex flex-col gap-1.5 border-t border-[#E6E0D3] bg-[#F8F5EE] px-4 sm:px-5 py-3 text-[12px] text-[#5C6055] sm:flex-row sm:items-center sm:justify-between rounded-b-xl">
          <span>
            {filteredItems.length} of {items.length} SKUs
          </span>
          <div className="flex items-center gap-5 tabular-nums">
            <span>
              Units: <strong className="font-semibold text-[#23281E]">{formatNumber(filteredTotalUnits)}</strong>
            </span>
            <span>
              Value: <strong className="font-semibold text-[#23281E]">{formatCurrency(filteredTotalValue)}</strong>
            </span>
          </div>
        </div>
      </div>

      {confirmBulkDeleteOpen && selectedIds.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 shadow-xl">
            <h3 className="font-serif text-[18px] font-semibold text-[#23281E]">Delete selected inventory?</h3>
            <p className="mt-2 text-[13px] leading-5 text-[#6E7166]">
              This permanently removes {selectedIds.length} selected item(s), their stock movement history, and purchase receipt rows. Historical sale snapshots remain.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button type="button" disabled={bulkDeleteBusy} onClick={() => setConfirmBulkDeleteOpen(false)} className="rounded-lg border border-[#DDD6C7] bg-white px-4 py-2 text-[12.5px] font-medium text-[#2C3327] disabled:opacity-50">Cancel</button>
              <button type="button" disabled={bulkDeleteBusy} onClick={() => void handleBulkDelete()} className="rounded-lg bg-[#8C3A2B] px-4 py-2 text-[12.5px] font-semibold text-white disabled:opacity-50">{bulkDeleteBusy ? 'Deleting…' : 'Delete selected'}</button>
            </div>
          </div>
        </div>
      )}
      {movementItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#EFEAE0] px-5 py-4"><div><h2 className="font-serif text-lg font-semibold text-[#23281E]">Stock history</h2><p className="text-xs text-[#6E7166]">{movementItem.name}</p></div><button type="button" onClick={() => setMovementItem(null)} aria-label="Close history" className="rounded-lg p-2 hover:bg-[#EFEAE0]"><X className="h-4 w-4" /></button></div>
            <div className="max-h-[60vh] overflow-auto p-4">
              {movementRows.length === 0 ? <p className="py-8 text-center text-sm text-[#6E7166]">No stock movements recorded yet.</p> : <div className="divide-y divide-[#EFEAE0]">{movementRows.map((row) => <div key={row.id} className="flex items-start justify-between gap-4 py-3 text-sm"><div><div className="font-medium text-[#23281E]">{row.type.replaceAll('_', ' ')}</div><div className="text-xs text-[#6E7166]">{row.reason}{row.reference ? ` · ${row.reference}` : ''}</div><div className="text-[11px] text-[#8A8D83]">{new Date(row.createdAt).toLocaleString()}</div></div><strong className={row.quantityDelta < 0 ? 'text-[#8C3A2B]' : 'text-[#2E5A36]'}>{row.quantityDelta > 0 ? '+' : ''}{formatNumber(row.quantityDelta)}</strong></div>)}</div>}
            </div>
          </div>
        </div>
      )}
      {restockOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#EFEAE0] px-5 py-4"><div><h2 className="font-serif text-lg font-semibold text-[#23281E]">Prepare restock</h2><p className="text-xs text-[#6E7166]">Items at or below reorder point · {restockLines.length} items</p></div><button type="button" onClick={() => setRestockOpen(false)} aria-label="Close restock" className="rounded-lg p-2 hover:bg-[#EFEAE0]"><X className="h-4 w-4" /></button></div>
            <div className="space-y-4 p-5">
              <label className="block text-xs font-medium text-[#55584F]">Supplier<input value={restockSupplier} onChange={(event) => setRestockSupplier(event.target.value)} className="mt-1 block w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-sm" placeholder="Supplier for this receipt" /></label>
              <div className="max-h-[45vh] overflow-auto rounded-lg border border-[#EFEAE0]"><table className="w-full text-left text-xs"><thead className="sticky top-0 bg-[#F8F5EE] text-[#6E7166]"><tr><th className="p-2.5">Item</th><th className="p-2.5">On hand</th><th className="p-2.5">Receive qty</th><th className="p-2.5">Unit cost</th><th /></tr></thead><tbody className="divide-y divide-[#EFEAE0]">{restockLines.map((line) => { const item = items.find((candidate) => candidate.id === line.inventoryItemId); if (!item) return null; return <tr key={line.inventoryItemId}><td className="p-2.5"><div className="font-medium text-[#23281E]">{item.name}</div><div className="text-[10px] text-[#7D8075]">{item.sku}</div></td><td className="p-2.5 tabular-nums">{formatNumber(item.quantity)} / {formatNumber(item.reorderPoint)}</td><td className="p-2.5"><input aria-label={`Receive quantity for ${item.name}`} type="number" min="0.001" step="0.001" value={line.quantity} onChange={(event) => setRestockLines((current) => current.map((row) => row.inventoryItemId === line.inventoryItemId ? { ...row, quantity: Number(event.target.value) } : row))} className="w-24 rounded border border-[#DDD6C7] bg-white px-2 py-1.5" /></td><td className="p-2.5"><input aria-label={`Unit cost for ${item.name}`} type="number" min="0" step="0.01" value={line.unitCost} onChange={(event) => setRestockLines((current) => current.map((row) => row.inventoryItemId === line.inventoryItemId ? { ...row, unitCost: Number(event.target.value) } : row))} className="w-24 rounded border border-[#DDD6C7] bg-white px-2 py-1.5" /></td><td className="p-2"><button type="button" onClick={() => setRestockLines((current) => current.filter((row) => row.inventoryItemId !== line.inventoryItemId))} className="text-[#8C3A2B]">Remove</button></td></tr>; })}</tbody></table></div>
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setRestockOpen(false)} className="rounded-lg border border-[#DDD6C7] px-4 py-2 text-xs">Cancel</button><button type="button" disabled={restockBusy || !restockLines.length} onClick={() => void submitRestock()} className="rounded-lg bg-[#2C3327] px-4 py-2 text-xs font-medium text-white disabled:opacity-50">{restockBusy ? 'Receiving…' : 'Receive restock'}</button></div>
            </div>
          </div>
        </div>
      )}

      <QrScannerModal
        open={qrOpen}
        contextTitle="Inventory QR Scanner"
        helperText="Scan an item QR code, SKU, or alias to locate and edit its stock."
        placeholder="e.g., HL-EQ-104"
        suggestions={items.slice(0, 4).map((i) => ({ code: i.sku, label: i.name }))}
        onClose={() => setQrOpen(false)}
        onScanCode={(code) => {
          const match = findInventoryByScan(items, code);
          if (match) {
            setSearch(match.item.sku);
            openEditModal(match.item);
            return {
              ok: true,
              message: `Opened ${match.item.name} (${match.item.sku}) via ${match.matchedBy.toUpperCase()}.`,
              autoClose: true,
            };
          }
          const candidateSku = extractScanCandidates(code)[0] ?? code.trim();
          return {
            ok: false,
            message: `No inventory item found for "${candidateSku}".`,
            actionLabel: 'Add Item with SKU',
            onAction: () => {
              setQrOpen(false);
              openAddModalWithSku(candidateSku);
            },
          };
        }}
      />
      <ProductQrModal
        item={qrLabelItem}
        storeName={settings.storeName}
        onClose={() => setQrLabelItem(null)}
      />
    </div>
  );
};
