import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Boxes,
  Download,
  History,
  Minus,
  PackageCheck,
  Pencil,
  Plus,
  QrCode,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { InventoryCategory, InventoryItem, InventoryStatus } from '../types';
import { downloadCsv, formatCurrency, formatNumber, getCurrencySymbol } from '../utils/format';
import { ScrollReveal } from '../components/ScrollReveal';
import { QrScannerModal } from '../components/QrScannerModal';
import { PageGuideButton } from '../components/PageGuideButton';

interface InventoryPageProps {
  items: InventoryItem[];
  defaultReorderPoint?: number;
  lowStockAlerts?: boolean;
  onAddItem: (item: Omit<InventoryItem, 'id' | 'lastUpdated'>) => void;
  onUpdateItem: (item: InventoryItem) => void;
  onDeleteItem: (id: string) => void;
  onAdjustQuantity: (id: string, delta: number) => void;
}

type SortField = 'sku' | 'name' | 'category' | 'quantity' | 'unitCost' | 'totalValue';
type StatusFilter = 'All' | InventoryStatus;

const CATEGORIES: InventoryCategory[] = [
  'Beverages',
  'Snacks & Confectionery',
  'Canned & Pantry',
  'Dairy & Chilled',
  'Personal Care',
  'Household & Essentials',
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
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onAdjustQuantity,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | InventoryCategory>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [sortField, setSortField] = useState<SortField>('sku');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [modalOpen, setModalOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [restockOpen, setRestockOpen] = useState(false);
  const [historyItem, setHistoryItem] = useState<InventoryItem | null>(null);
  const [showLocationMeta, setShowLocationMeta] = useState(true);
  const [stocksOnly, setStocksOnly] = useState(false);
  const [tableOptionsOpen, setTableOptionsOpen] = useState(false);
  const tableOptionsRef = useRef<HTMLDivElement | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!tableOptionsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (tableOptionsRef.current && !tableOptionsRef.current.contains(e.target as Node)) {
        setTableOptionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [tableOptionsOpen]);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('Beverages');
  const [location, setLocation] = useState('');
  const [supplier, setSupplier] = useState('');
  const [quantity, setQuantity] = useState('0');
  const [reorderPoint, setReorderPoint] = useState(String(defaultReorderPoint));
  const [unitCost, setUnitCost] = useState('0');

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
      if (stocksOnly && status === 'In Stock') return false;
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
  }, [items, search, categoryFilter, statusFilter, sortField, sortDir, lowStockAlerts, stocksOnly]);

  const restockCandidates = useMemo(
    () => items.filter((i) => getStockStatus(i, lowStockAlerts) !== 'In Stock'),
    [items, lowStockAlerts]
  );

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredItems.length && filteredItems.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredItems.map((i) => i.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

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

  const openAddModal = () => {
    setEditingItem(null);
    setSku(`CR-NEW-${Math.floor(100 + Math.random() * 899)}`);
    setName('');
    setCategory('Beverages');
    setLocation('Aisle 1 · Shelf A');
    setSupplier('');
    setQuantity('24');
    setReorderPoint(String(defaultReorderPoint));
    setUnitCost('1.25');
    setModalOpen(true);
  };

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setSku(item.sku);
    setName(item.name);
    setCategory(item.category);
    setLocation(item.location);
    setSupplier(item.supplier);
    setQuantity(String(item.quantity));
    setReorderPoint(String(item.reorderPoint));
    setUnitCost(String(item.unitCost));
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedQty = Math.max(0, parseInt(quantity, 10) || 0);
    const parsedReorder = Math.max(0, parseInt(reorderPoint, 10) || 0);
    const parsedCost = Math.max(0, parseFloat(unitCost) || 0);
    if (!sku.trim() || !name.trim()) return;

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
      });
    }
    setModalOpen(false);
  };

  const handleExportCsv = () => {
    downloadCsv(
      'hearthledger-inventory.csv',
      ['Item Code', 'Item Name', 'Category', 'Location', 'Supplier', 'Quantity', 'Reorder Point', 'Unit Cost', 'Total Value', 'Status'],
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

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <h1 className="font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
            Inventory
          </h1>
          <PageGuideButton pageId="inventory" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap shrink-0"
          >
            <QrCode className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
            <span>Scan QR</span>
          </button>
          <button
            type="button"
            onClick={() => setRestockOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap shrink-0"
          >
            <PackageCheck className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
            <span>Prepare restock</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-[#6E7166] dark:text-[#9A9E92]" />
            <span>Export Spreadsheet</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
            Total Products
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
            {formatNumber(summary.totalSkus)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">catalog items</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
            Units on Hand
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
            {formatNumber(summary.totalUnits)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">in stock</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
            Total Value
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
            {formatCurrency(summary.totalValue)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">cost basis</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
            Low / Out
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
            {summary.attentionCount}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">need reorder</div>
        </div>
      </div>

      <ScrollReveal delayMs={40}>
        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813]">
        <div className="flex flex-col gap-2.5 border-b border-[#EFEAE0] dark:border-[#272B22] px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center min-w-0">
            <div className="relative w-full sm:w-[210px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#85877C] dark:text-[#7E8276]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search code or item..."
                aria-label="Search inventory items"
                className="w-full rounded-lg border border-[#E3DDD0] bg-white py-1.5 pl-8 pr-3 text-[12.5px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | InventoryCategory)}
              className="rounded-lg border border-[#E3DDD0] bg-white px-2.5 py-1.5 text-[12.5px] font-medium text-[#2C3327] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 sm:justify-end shrink-0">
            <div
              role="group"
              aria-label="Filter by stock status"
              className="inline-flex items-center gap-0.5 overflow-x-auto rounded-lg bg-[#EFEAE0] dark:bg-[#1D2019] p-0.5"
            >
              {(
                [
                  { id: 'All', label: 'All' },
                  { id: 'In Stock', label: 'In Stock' },
                  { id: 'Low Stock', label: 'Low' },
                  { id: 'Out of Stock', label: 'Out' },
                ] as { id: StatusFilter; label: string }[]
              ).map((opt) => {
                const active = statusFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#282D22] dark:text-[#F5F2EB]'
                        : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="relative" ref={tableOptionsRef}>
              <button
                type="button"
                onClick={() => setTableOptionsOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={tableOptionsOpen}
                aria-label="Table display options"
                title="Display & stock filters"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors shrink-0 ${
                  stocksOnly || !showLocationMeta
                    ? 'border-[#2C3327] bg-[#2C3327] text-[#FCFBF8] dark:border-[#B89260] dark:bg-[#B89260] dark:text-[#161813]'
                    : 'border-[#E3DDD0] bg-white text-[#5C6055] hover:bg-[#F8F5EE] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#B5BAAC] dark:hover:bg-[#262B20]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>

              {tableOptionsOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-30 mt-1.5 w-60 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-2 shadow-lg dark:border-[#2D3227] dark:bg-[#161813] space-y-1"
                >
                  <label className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-[12.5px] text-[#23281E] hover:bg-[#EFEAE0] dark:text-[#F5F2EB] dark:hover:bg-[#22261D] cursor-pointer">
                    <span>Show location &amp; supplier</span>
                    <input
                      type="checkbox"
                      checked={showLocationMeta}
                      onChange={(e) => setShowLocationMeta(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#2C3327] dark:accent-[#B89260] rounded cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-[12.5px] text-[#23281E] hover:bg-[#EFEAE0] dark:text-[#F5F2EB] dark:hover:bg-[#22261D] cursor-pointer">
                    <span className="inline-flex items-center gap-1.5">
                      <Boxes className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                      <span>Low &amp; out of stock only</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={stocksOnly}
                      onChange={(e) => setStocksOnly(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#2C3327] dark:accent-[#B89260] rounded cursor-pointer"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <div className="text-[14px] font-medium text-[#23281E] dark:text-[#F5F2EB]">
              No inventory items match your filters
            </div>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('All');
                setStatusFilter('All');
              }}
              className="mt-3 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20]"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <>
            <div className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] md:hidden">
              {filteredItems.map((item) => {
                const status = getStockStatus(item, lowStockAlerts);
                const totalValue = item.quantity * item.unitCost;
                const statusColor =
                  status === 'In Stock'
                    ? 'text-[#2E5A36] dark:text-[#7BC488]'
                    : status === 'Low Stock'
                      ? 'text-[#A16207] dark:text-[#E0B75E]'
                      : 'text-[#B91C1C] dark:text-[#F1B8B3]';
                const markerColor =
                  status === 'In Stock'
                    ? 'bg-[#2E5A36] dark:bg-[#7BC488]'
                    : status === 'Low Stock'
                      ? 'bg-[#D97706] dark:bg-[#E0B75E]'
                      : 'bg-[#DC2626] dark:bg-[#F1B8B3]';

                return (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-[11.5px] text-[#6E7166] dark:text-[#9A9E92]">{item.sku}</div>
                        <div className="mt-0.5 text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB] leading-snug">
                          {item.name}
                        </div>
                        <div className="mt-0.5 text-[12px] text-[#6E7166] dark:text-[#9A9E92]">
                          {item.category} · {item.location}
                        </div>
                      </div>
                      <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium shrink-0 ${statusColor}`}>
                        <span className={`h-1.5 w-1.5 rounded-[1px] ${markerColor}`} aria-hidden="true" />
                        <span>{status}</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1 gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onAdjustQuantity(item.id, -1)}
                          disabled={item.quantity <= 0}
                          aria-label={`Decrease quantity for ${item.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E0D9CA] bg-white text-[#4B4E44] active:bg-[#EFEAE0] disabled:opacity-40 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA] dark:active:bg-[#282D22]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[32px] text-center text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
                          {formatNumber(item.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onAdjustQuantity(item.id, 1)}
                          aria-label={`Increase quantity for ${item.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E0D9CA] bg-white text-[#4B4E44] active:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA] dark:active:bg-[#282D22]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="text-right tabular-nums">
                        <div className="text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                          {formatCurrency(totalValue)}
                        </div>
                        <div className="text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
                          {formatCurrency(item.unitCost)} each
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#F4F0E6] dark:border-[#272B22]">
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
                            className="rounded-lg px-3 py-1.5 text-[12px] font-medium text-[#6E7166] dark:text-[#9A9E92]"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#4B4E44] hover:bg-[#EFEAE0] dark:text-[#B5BAAC] dark:hover:bg-[#22261D]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#B91C1C] hover:bg-[#FEE2E2] dark:text-[#F1B8B3] dark:hover:bg-[#2D1A18]"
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

            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] text-[11.5px] font-semibold text-[#5C6055] dark:border-[#272B22] dark:bg-[#1D2019] dark:text-[#9A9E92]">
                    <th className="w-9 py-3 pl-4 pr-1.5">
                      <input
                        type="checkbox"
                        checked={
                          filteredItems.length > 0 &&
                          selectedIds.length === filteredItems.length
                        }
                        onChange={toggleSelectAll}
                        aria-label="Select all inventory rows"
                        className="h-4 w-4 rounded border-[#D6CFC2] accent-[#2C3327] dark:accent-[#B89260] cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('sku')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E] dark:hover:text-[#F5F2EB]"
                      >
                        <span>Item Code</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('name')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E] dark:hover:text-[#F5F2EB]"
                      >
                        <span>Item</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('category')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E] dark:hover:text-[#F5F2EB]"
                      >
                        <span>Category</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('quantity')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E] dark:hover:text-[#F5F2EB]"
                      >
                        <span>Qty</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('unitCost')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E] dark:hover:text-[#F5F2EB]"
                      >
                        <span>Unit Cost</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('totalValue')}
                        className="inline-flex items-center gap-1 hover:text-[#23281E] dark:hover:text-[#F5F2EB]"
                      >
                        <span>Total Value</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-2 whitespace-nowrap">Status</th>
                    <th className="py-3 pl-1.5 pr-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] text-[13px]">
                  {filteredItems.map((item) => {
                    const status = getStockStatus(item, lowStockAlerts);
                    const totalValue = item.quantity * item.unitCost;
                    const statusColor =
                      status === 'In Stock'
                        ? 'text-[#2E5A36] dark:text-[#7BC488]'
                        : status === 'Low Stock'
                          ? 'text-[#A16207] dark:text-[#E0B75E]'
                          : 'text-[#B91C1C] dark:text-[#F1B8B3]';
                    const markerColor =
                      status === 'In Stock'
                        ? 'bg-[#2E5A36] dark:bg-[#7BC488]'
                        : status === 'Low Stock'
                          ? 'bg-[#D97706] dark:bg-[#E0B75E]'
                          : 'bg-[#DC2626] dark:bg-[#F1B8B3]';

                    return (
                      <tr key={item.id} className="hover:bg-[#F8F5EE]/70 dark:hover:bg-[#1D2019]/70 transition-colors">
                        <td className="py-3 pl-4 pr-1.5">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(item.id)}
                            onChange={() => toggleSelectOne(item.id)}
                            aria-label={`Select ${item.name}`}
                            className="h-4 w-4 rounded border-[#D6CFC2] accent-[#2C3327] dark:accent-[#B89260] cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-2 font-mono text-[11.5px] text-[#4B4E44] dark:text-[#B5BAAC] whitespace-nowrap">
                          {item.sku}
                        </td>
                        <td className="py-3 px-2 min-w-0">
                          <div className="font-medium text-[#23281E] dark:text-[#F5F2EB] leading-snug">
                            {item.name}
                          </div>
                          {showLocationMeta && (
                            <div className="text-[11px] text-[#7D8075] dark:text-[#7E8276] truncate max-w-[240px]">
                              {item.supplier} · {item.location}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-2 text-[12px] text-[#4B4E44] dark:text-[#B5BAAC] whitespace-nowrap">
                          {item.category}
                        </td>
                        <td className="py-3 px-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onAdjustQuantity(item.id, -1)}
                              disabled={item.quantity <= 0}
                              aria-label={`Decrease quantity for ${item.name}`}
                              className="flex h-6 w-6 items-center justify-center rounded border border-[#E0D9CA] bg-white text-[#4B4E44] hover:bg-[#EFEAE0] disabled:opacity-40 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA] dark:hover:bg-[#282D22]"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-[28px] text-center font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
                              {formatNumber(item.quantity)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onAdjustQuantity(item.id, 1)}
                              aria-label={`Increase quantity for ${item.name}`}
                              className="flex h-6 w-6 items-center justify-center rounded border border-[#E0D9CA] bg-white text-[#4B4E44] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA] dark:hover:bg-[#282D22]"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-2 text-right text-[12.5px] text-[#23281E] dark:text-[#F5F2EB] tabular-nums whitespace-nowrap">
                          {formatCurrency(item.unitCost)}
                        </td>
                        <td className="py-3 px-2 text-right text-[12.5px] font-medium text-[#23281E] dark:text-[#F5F2EB] tabular-nums whitespace-nowrap">
                          {formatCurrency(totalValue)}
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium ${statusColor}`}>
                            <span className={`h-1.5 w-1.5 rounded-[1px] ${markerColor}`} aria-hidden="true" />
                            <span>{status}</span>
                          </span>
                        </td>
                        <td className="py-3 pl-1.5 pr-4 text-right whitespace-nowrap">
                          {confirmDeleteId === item.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteItem(item.id);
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
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onAdjustQuantity(item.id, Math.max(1, item.reorderPoint))}
                                title={`Receive +${Math.max(1, item.reorderPoint)} units`}
                                className="rounded px-1.5 py-1 text-[11.5px] font-medium text-[#2E5A36] hover:bg-[#EFEAE0] dark:text-[#7BC488] dark:hover:bg-[#22261D]"
                              >
                                Receive
                              </button>
                              <button
                                type="button"
                                onClick={() => setHistoryItem(item)}
                                title="Stock history"
                                aria-label={`History for ${item.name}`}
                                className="rounded px-1.5 py-1 text-[11.5px] font-medium text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:bg-[#22261D] dark:hover:text-[#F5F2EB]"
                              >
                                History
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                aria-label={`Edit ${item.name}`}
                                className="rounded-md p-1 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:bg-[#22261D] dark:hover:text-[#F5F2EB]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label={`Delete ${item.name}`}
                                className="rounded-md p-1 text-[#6E7166] hover:bg-[#FEE2E2] hover:text-[#B91C1C] dark:text-[#9A9E92] dark:hover:bg-[#2D1A18] dark:hover:text-[#F1B8B3]"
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

        <div className="flex flex-col gap-1.5 border-t border-[#E6E0D3] bg-[#F8F5EE] dark:border-[#272B22] dark:bg-[#1D2019] px-4 sm:px-5 py-3 text-[12px] text-[#5C6055] dark:text-[#9A9E92] sm:flex-row sm:items-center sm:justify-between rounded-b-xl">
          <span>
            {filteredItems.length} of {items.length} items
          </span>
          <div className="flex items-center gap-5 tabular-nums">
            <span>
              Units: <strong className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">{formatNumber(filteredTotalUnits)}</strong>
            </span>
            <span>
              Value: <strong className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">{formatCurrency(filteredTotalValue)}</strong>
            </span>
          </div>
        </div>
      </div>
      </ScrollReveal>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 dark:bg-black/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0] dark:border-[#272B22]">
              <h2 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                {editingItem ? 'Edit Inventory Item' : 'Add Inventory Item'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close item form"
                className="rounded-lg p-2 text-[#6E7166] hover:bg-[#EFEAE0] dark:text-[#9A9E92] dark:hover:bg-[#22261D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Item Code
                  </label>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 font-mono text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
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
                <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                  Item Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Cobra Energy Drink Original 240ml"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Location / Bin
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Supplier
                  </label>
                  <input
                    type="text"
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] tabular-nums focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Reorder Pt.
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={reorderPoint}
                    onChange={(e) => setReorderPoint(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] tabular-nums focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Unit Cost ({getCurrencySymbol()})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] tabular-nums focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#EFEAE0] dark:border-[#272B22]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA] dark:hover:bg-[#262B20]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78]"
                >
                  {editingItem ? 'Save Changes' : 'Create Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Prepare Restock Modal */}
      {restockOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 dark:bg-black/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6 shadow-xl max-h-[88vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0] dark:border-[#272B22]">
              <h2 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                Prepare Restock ({restockCandidates.length})
              </h2>
              <button
                type="button"
                onClick={() => setRestockOpen(false)}
                aria-label="Close restock planner"
                className="rounded-lg p-2 text-[#6E7166] hover:bg-[#EFEAE0] dark:text-[#9A9E92] dark:hover:bg-[#22261D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {restockCandidates.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[#6E7166] dark:text-[#9A9E92]">
                All items are currently above their reorder points.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[#EFEAE0] dark:divide-[#272B22]">
                {restockCandidates.map((item) => {
                  const needed = Math.max(1, item.reorderPoint * 2 - item.quantity);
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB] truncate">
                          {item.name}
                        </div>
                        <div className="text-[11.5px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums">
                          {item.sku} · On hand: {item.quantity} (Reorder pt: {item.reorderPoint})
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAdjustQuantity(item.id, needed)}
                        className="rounded-lg border border-[#C6DEC8] bg-[#EEF6EF] px-3 py-1.5 text-[12px] font-medium text-[#2E5A36] hover:bg-[#E1F0E3] dark:border-[#2D4A32] dark:bg-[#1A2B1D] dark:text-[#7BC488] whitespace-nowrap shrink-0"
                      >
                        + Receive {needed}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Stock History Modal */}
      {historyItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 dark:bg-black/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6 shadow-xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0] dark:border-[#272B22]">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#9B7849] dark:text-[#D4AE78]" />
                <h2 className="font-serif text-[18px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Stock Snapshot
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setHistoryItem(null)}
                aria-label="Close history modal"
                className="rounded-lg p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] dark:text-[#9A9E92] dark:hover:bg-[#22261D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-[13px]">
              <div className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                {historyItem.name}
              </div>
              <div className="flex justify-between text-[#6E7166] dark:text-[#9A9E92]">
                <span>Item Code</span>
                <span className="font-mono text-[#23281E] dark:text-[#F5F2EB]">{historyItem.sku}</span>
              </div>
              <div className="flex justify-between text-[#6E7166] dark:text-[#9A9E92]">
                <span>Location</span>
                <span className="text-[#23281E] dark:text-[#F5F2EB]">{historyItem.location}</span>
              </div>
              <div className="flex justify-between text-[#6E7166] dark:text-[#9A9E92]">
                <span>Supplier</span>
                <span className="text-[#23281E] dark:text-[#F5F2EB]">{historyItem.supplier}</span>
              </div>
              <div className="flex justify-between text-[#6E7166] dark:text-[#9A9E92]">
                <span>Current Stock / Reorder Pt</span>
                <span className="tabular-nums text-[#23281E] dark:text-[#F5F2EB]">
                  {historyItem.quantity} / {historyItem.reorderPoint}
                </span>
              </div>
              <div className="flex justify-between text-[#6E7166] dark:text-[#9A9E92]">
                <span>Last Updated</span>
                <span className="text-[#23281E] dark:text-[#F5F2EB]">{historyItem.lastUpdated}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      <QrScannerModal
        open={qrOpen}
        contextTitle="Inventory QR Scanner"
        helperText="Scan a product QR code to locate it or add a new item."
        placeholder="e.g., CR-BEV-101"
        suggestions={items.slice(0, 4).map((i) => ({ code: i.sku, label: i.name }))}
        onClose={() => setQrOpen(false)}
        onScanCode={(code) => {
          const normalized = code.trim().toLowerCase();
          const matched = items.find(
            (i) => i.sku.toLowerCase() === normalized || i.id.toLowerCase() === normalized
          );
          if (matched) {
            setCategoryFilter('All');
            setStatusFilter('All');
            setStocksOnly(false);
            setSearch(matched.sku);
            return {
              ok: true,
              message: `Located ${matched.name} (${matched.sku}) · ${matched.quantity} in stock.`,
              autoClose: true,
            };
          }
          setEditingItem(null);
          setSku(code.trim().toUpperCase());
          setName('');
          setCategory('Beverages');
          setLocation('Aisle 1 · Shelf A');
          setSupplier('');
          setQuantity('1');
          setReorderPoint(String(defaultReorderPoint));
          setUnitCost('0.00');
          setModalOpen(true);
          return {
            ok: true,
            message: `New item code "${code.trim().toUpperCase()}" opened in item form.`,
            autoClose: true,
          };
        }}
      />
    </div>
  );
};
