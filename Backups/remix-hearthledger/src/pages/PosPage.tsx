import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  CreditCard,
  History,
  Minus,
  Plus,
  QrCode,
  Receipt,
  Search,
  ShoppingBag,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  InventoryCategory,
  InventoryItem,
  PosMobileTab,
  PosOrder,
  PosOrderItem,
  PosPaymentMethod,
} from '../types';
import { formatCurrency, formatNumber, getCurrencySymbol } from '../utils/format';
import { QrScannerModal } from '../components/QrScannerModal';
import { PageGuideButton } from '../components/PageGuideButton';

interface PosPageProps {
  storeName: string;
  cashierName: string;
  inventory: InventoryItem[];
  orders: PosOrder[];
  mobileTab?: PosMobileTab;
  onChangeMobileTab?: (tab: PosMobileTab) => void;
  onCartCountChange?: (count: number) => void;
  onCompleteSale: (order: Omit<PosOrder, 'id' | 'receiptNo' | 'timestamp'>) => PosOrder;
  onBackToSales?: () => void;
}

const CATEGORIES: ('All' | InventoryCategory)[] = [
  'All',
  'Beverages',
  'Snacks & Confectionery',
  'Canned & Pantry',
  'Dairy & Chilled',
  'Personal Care',
  'Household & Essentials',
];

const TAX_RATE = 0.08;

function getRetailPrice(item: InventoryItem): number {
  return Math.round(item.unitCost * 1.4 * 100) / 100;
}

export const PosPage: React.FC<PosPageProps> = ({
  storeName,
  cashierName,
  inventory,
  orders,
  mobileTab = 'kiosk',
  onChangeMobileTab,
  onCartCountChange,
  onCompleteSale,
  onBackToSales,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | InventoryCategory>('All');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState('');
  const [discountPercent, setDiscountPercent] = useState<0 | 5 | 10 | 15>(0);
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('Card');
  const [cashTenderedInput, setCashTenderedInput] = useState('');
  const [latestReceipt, setLatestReceipt] = useState<PosOrder | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [qrMode, setQrMode] = useState<'pos' | 'sales' | null>(null);

  const inventoryMap = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    inventory.forEach((item) => map.set(item.id, item));
    return map;
  }, [inventory]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [inventory, search, categoryFilter]);

  const cartItems: PosOrderItem[] = useMemo(() => {
    const list: PosOrderItem[] = [];
    Object.entries(cart).forEach(([id, qty]) => {
      if (qty <= 0) return;
      const item = inventoryMap.get(id);
      if (!item) return;
      list.push({
        inventoryId: item.id,
        sku: item.sku,
        name: item.name,
        unitPrice: getRetailPrice(item),
        quantity: Math.min(qty, item.quantity),
      });
    });
    return list;
  }, [cart, inventoryMap]);

  const totals = useMemo(() => {
    const subtotal = cartItems.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
    const discountAmount = Math.round(subtotal * (discountPercent / 100) * 100) / 100;
    const taxable = Math.max(0, subtotal - discountAmount);
    const taxAmount = Math.round(taxable * TAX_RATE * 100) / 100;
    const total = Math.round((taxable + taxAmount) * 100) / 100;
    const unitCount = cartItems.reduce((sum, line) => sum + line.quantity, 0);
    return { subtotal, discountAmount, taxAmount, total, unitCount };
  }, [cartItems, discountPercent]);

  useEffect(() => {
    onCartCountChange?.(totals.unitCount);
  }, [totals.unitCount, onCartCountChange]);

  const shiftStats = useMemo(() => {
    const grossSales = orders.reduce((sum, o) => sum + o.total, 0);
    const orderCount = orders.length;
    const itemsSold = orders.reduce(
      (sum, o) => sum + o.items.reduce((s, line) => s + line.quantity, 0),
      0
    );
    const avgTicket = orderCount > 0 ? grossSales / orderCount : 0;
    return { grossSales, orderCount, itemsSold, avgTicket };
  }, [orders]);

  const parsedTendered = parseFloat(cashTenderedInput);
  const cashTendered = Number.isNaN(parsedTendered) ? totals.total : parsedTendered;
  const changeDue = paymentMethod === 'Cash' ? Math.max(0, cashTendered - totals.total) : 0;
  const isCashInsufficient =
    paymentMethod === 'Cash' &&
    cashTenderedInput.trim() !== '' &&
    parsedTendered < totals.total;

  const addToCart = (item: InventoryItem) => {
    if (item.quantity <= 0) return;
    setCart((prev) => {
      const current = prev[item.id] ?? 0;
      if (current >= item.quantity) return prev;
      return { ...prev, [item.id]: current + 1 };
    });
  };

  const updateCartQty = (id: string, delta: number) => {
    const item = inventoryMap.get(id);
    if (!item) return;
    setCart((prev) => {
      const next = (prev[id] ?? 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: Math.min(next, item.quantity) };
    });
  };

  const clearCart = () => {
    setCart({});
    setCustomerName('');
    setDiscountPercent(0);
    setCashTenderedInput('');
  };

  const handleCheckout = () => {
    if (cartItems.length === 0 || isCashInsufficient) return;
    const created = onCompleteSale({
      customerName: customerName.trim() || 'Walk-in Customer',
      cashierName,
      paymentMethod,
      discountPercent,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      total: totals.total,
      amountTendered: paymentMethod === 'Cash' ? cashTendered : totals.total,
      changeDue: paymentMethod === 'Cash' ? changeDue : 0,
      items: cartItems,
    });
    setLatestReceipt(created);
    clearCart();
  };

  return (
    <div className="space-y-4 sm:space-y-5 md:h-full md:space-y-0">
      {/* ================= MOBILE POS LAYOUT (< md) ================= */}
      <div className="md:hidden">
        {onBackToSales && (
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={onBackToSales}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-1.5 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Sales</span>
            </button>
            <span className="text-[11.5px] text-[#7D8075] dark:text-[#9A9E92]">
              Register #01
            </span>
          </div>
        )}
        {mobileTab === 'kiosk' && (
          /* Customer Order Kiosk Only (no products or metrics) */
          <section
            key="mobile-kiosk"
            className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 animate-section-enter"
          >
            <div className="flex items-center justify-between border-b border-[#EFEAE0] dark:border-[#272B22] pb-3.5">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-[#2C3327] dark:text-[#D4AE78]" />
                <h1 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Current Order
                </h1>
                {totals.unitCount > 0 && (
                  <span className="text-[12.5px] text-[#7D8075] dark:text-[#9A9E92] tabular-nums">
                    ({totals.unitCount})
                  </span>
                )}
                <PageGuideButton pageId="pos" />
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setQrMode('pos')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-2.5 py-1 text-[11.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] whitespace-nowrap"
                >
                  <QrCode className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                  <span>Scan QR</span>
                </button>
                {cartItems.length > 0 && (
                  <button
                    type="button"
                    onClick={clearCart}
                    className="text-[12px] font-medium text-[#9B3B2B] dark:text-[#F1B8B3] hover:underline underline-offset-4"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="mt-3.5">
              <label
                htmlFor="mobile-pos-customer"
                className="mb-1 block text-[11.5px] font-medium text-[#5C6055] dark:text-[#9A9E92]"
              >
                Customer / Reference
              </label>
              <input
                id="mobile-pos-customer"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in Customer"
                className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
              />
            </div>

            <div className="mt-4 max-h-[260px] overflow-y-auto divide-y divide-[#EFEAE0] dark:divide-[#272B22] border-t border-b border-[#EFEAE0] dark:border-[#272B22]">
              {cartItems.length === 0 ? (
                <div className="py-10 text-center space-y-2.5">
                  <p className="text-[13.5px] font-medium text-[#6E7166] dark:text-[#9A9E92]">Ticket is empty</p>
                  <p className="text-[12px] text-[#8E9086] dark:text-[#7E8276]">
                    Select items from Products to build an order.
                  </p>
                  {onChangeMobileTab && (
                    <button
                      type="button"
                      onClick={() => onChangeMobileTab('products')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Browse Products</span>
                    </button>
                  )}
                </div>
              ) : (
                cartItems.map((line) => {
                  const stock = inventoryMap.get(line.inventoryId)?.quantity ?? line.quantity;
                  return (
                    <div
                      key={line.inventoryId}
                      className="py-3 flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                          {line.name}
                        </div>
                        <div className="text-[11.5px] text-[#7D8075] dark:text-[#7E8276] tabular-nums">
                          {formatCurrency(line.unitPrice)} each
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.inventoryId, -1)}
                          aria-label={`Decrease quantity of ${line.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-[#DDD6C7] bg-[#F8F5EE] text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-6 text-center text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={line.quantity >= stock}
                          onClick={() => updateCartQty(line.inventoryId, 1)}
                          aria-label={`Increase quantity of ${line.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-[#DDD6C7] bg-[#F8F5EE] text-[#2C3327] disabled:opacity-40 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="w-[68px] text-right text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
                          {formatCurrency(line.unitPrice * line.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.inventoryId, -line.quantity)}
                          aria-label={`Remove ${line.name}`}
                          className="rounded p-1 text-[#8E9086] hover:text-[#B91C1C] dark:text-[#7E8276] dark:hover:text-[#F1B8B3]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-3.5 flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92]">Discount</span>
              <div className="flex items-center gap-1 rounded-lg bg-[#EFEAE0] dark:bg-[#1D2019] p-1">
                {([0, 5, 10, 15] as const).map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setDiscountPercent(pct)}
                    className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium tabular-nums transition-colors ${
                      discountPercent === pct
                        ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#282D22] dark:text-[#F5F2EB]'
                        : 'text-[#6E7166] dark:text-[#9A9E92]'
                    }`}
                  >
                    {pct === 0 ? 'None' : `${pct}%`}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3.5 space-y-1.5 border-t border-[#EFEAE0] dark:border-[#272B22] pt-3 text-[13px]">
              <div className="flex items-center justify-between text-[#5C6055] dark:text-[#9A9E92]">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-[#23281E] dark:text-[#F5F2EB]">
                  {formatCurrency(totals.subtotal)}
                </span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex items-center justify-between text-[#2E5A36] dark:text-[#7BC488]">
                  <span>Discount ({discountPercent}%)</span>
                  <span className="tabular-nums font-medium">
                    -{formatCurrency(totals.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-[#5C6055] dark:text-[#9A9E92]">
                <span>Tax (8%)</span>
                <span className="tabular-nums font-medium text-[#23281E] dark:text-[#F5F2EB]">
                  {formatCurrency(totals.taxAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-[#EFEAE0] dark:border-[#272B22] pt-2.5 text-[16px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                <span>Total Due</span>
                <span className="tabular-nums">{formatCurrency(totals.total)}</span>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <div className="text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92]">Payment Method</div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'Card', icon: CreditCard },
                    { id: 'Cash', icon: Banknote },
                    { id: 'Transfer', icon: Smartphone },
                  ] as const
                ).map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPaymentMethod(id)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-[12px] font-medium transition-colors ${
                      paymentMethod === id
                        ? 'border-[#2C3327] bg-[#2C3327] text-[#FCFBF8] dark:border-[#B89260] dark:bg-[#B89260] dark:text-[#161813]'
                        : 'border-[#DDD6C7] bg-[#F8F5EE] text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{id}</span>
                  </button>
                ))}
              </div>

              {paymentMethod === 'Cash' && totals.total > 0 && (
                <div className="rounded-lg border border-[#E6E0D3] bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#1D2019] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="mobile-pos-cash"
                      className="text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92]"
                    >
                      Cash Tendered ({getCurrencySymbol()})
                    </label>
                    <input
                      id="mobile-pos-cash"
                      type="number"
                      min="0"
                      step="0.01"
                      value={cashTenderedInput}
                      onChange={(e) => setCashTenderedInput(e.target.value)}
                      placeholder={totals.total.toFixed(2)}
                      className="w-28 rounded-md border border-[#DDD6C7] bg-white px-2.5 py-1 text-right text-[13px] font-medium tabular-nums focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#161813] dark:text-[#F5F2EB]"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-[#6E7166] dark:text-[#9A9E92]">Change Due</span>
                    <span
                      className={`font-semibold tabular-nums ${
                        isCashInsufficient ? 'text-[#B91C1C] dark:text-[#F1B8B3]' : 'text-[#2E5A36] dark:text-[#7BC488]'
                      }`}
                    >
                      {isCashInsufficient ? 'Insufficient cash' : formatCurrency(changeDue)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={cartItems.length === 0 || isCashInsufficient}
              onClick={handleCheckout}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#2C3327] px-4 py-3 text-[13.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Receipt className="h-4 w-4" />
              <span>
                {cartItems.length === 0
                  ? 'Select Items to Checkout'
                  : `Complete Sale · ${formatCurrency(totals.total)}`}
              </span>
            </button>
          </section>
        )}

        {mobileTab === 'products' && (
          <section key="mobile-products" className="space-y-3.5 animate-section-enter">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h1 className="font-serif text-[22px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
                  Products
                </h1>
                <PageGuideButton pageId="pos" />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQrMode('pos')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-2.5 py-1.5 text-[12px] font-medium text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] whitespace-nowrap"
                >
                  <QrCode className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                  <span>Scan QR</span>
                </button>
                {totals.unitCount > 0 && onChangeMobileTab && (
                  <button
                    type="button"
                    onClick={() => onChangeMobileTab('kiosk')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] dark:bg-[#B89260] dark:text-[#161813] px-3 py-1.5 text-[12px] font-medium text-[#FCFBF8] tabular-nums whitespace-nowrap"
                  >
                    <ShoppingBag className="h-3.5 w-3.5 text-[#E0B75E] dark:text-[#161813]" />
                    <span>Order ({totals.unitCount})</span>
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-3.5 space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#85877C] dark:text-[#7E8276]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Scan code or search products..."
                  aria-label="Search mobile POS products"
                  className="w-full rounded-lg border border-[#E3DDD0] bg-white py-2 pl-8 pr-3 text-[13px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#EFEAE0] dark:bg-[#1D2019] p-1">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      categoryFilter === cat
                        ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#282D22] dark:text-[#F5F2EB]'
                        : 'text-[#6E7166] dark:text-[#9A9E92]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredCatalog.length === 0 ? (
              <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] py-10 px-4 text-center text-[13px] text-[#6E7166] dark:text-[#9A9E92]">
                No catalog items match your search.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredCatalog.map((item) => {
                  const retailPrice = getRetailPrice(item);
                  const inCartQty = cart[item.id] ?? 0;
                  const remaining = Math.max(0, item.quantity - inCartQty);
                  const isOut = item.quantity <= 0;
                  const isLow = !isOut && item.quantity <= item.reorderPoint;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={remaining <= 0}
                      onClick={() => addToCart(item)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                        inCartQty > 0
                          ? 'border-[#B89260] bg-[#FCFBF8] ring-1 ring-[#B89260]/30 dark:bg-[#161813]'
                          : 'border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813]'
                      } ${remaining <= 0 ? 'opacity-55 cursor-not-allowed' : ''}`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="font-mono text-[#7D8075] dark:text-[#7E8276]">{item.sku}</span>
                          <span
                            className={`font-medium tabular-nums ${
                              isOut
                                ? 'text-[#B91C1C] dark:text-[#F1B8B3]'
                                : isLow
                                  ? 'text-[#8C6D43] dark:text-[#E0B75E]'
                                  : 'text-[#2E5A36] dark:text-[#7BC488]'
                            }`}
                          >
                            · {isOut ? 'Out of Stock' : `${remaining} avail.`}
                          </span>
                        </div>
                        <div className="mt-1 truncate text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                          {item.name}
                        </div>
                        <div className="text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">{item.category}</div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span className="text-[15px] font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
                          {formatCurrency(retailPrice)}
                        </span>
                        {inCartQty > 0 ? (
                          <span className="rounded-md bg-[#2C3327] dark:bg-[#B89260] dark:text-[#161813] px-2.5 py-0.5 text-[11px] font-medium text-[#FCFBF8] tabular-nums">
                            {inCartQty} in cart
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#DDD6C7] bg-[#F8F5EE] px-2.5 py-0.5 text-[11px] font-medium text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA]">
                            <Plus className="h-3 w-3" />
                            <span>Add</span>
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {mobileTab === 'sales_log' && (
          <section key="mobile-sales-log" className="space-y-3.5 animate-section-enter">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <h1 className="font-serif text-[22px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
                  Sales Log
                </h1>
                <span className="text-[12px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums">
                  {orders.length} orders
                </span>
              </div>
              <button
                type="button"
                onClick={() => setQrMode('sales')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-1.5 text-[12px] font-medium text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] whitespace-nowrap"
              >
                <QrCode className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                <span>Scan QR</span>
              </button>
            </div>

            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] divide-y divide-[#EFEAE0] dark:divide-[#272B22]">
              {orders.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-2">
                  <p className="text-[13.5px] font-medium text-[#6E7166] dark:text-[#9A9E92]">
                    No POS orders recorded yet
                  </p>
                  <p className="text-[12px] text-[#8E9086] dark:text-[#7E8276]">
                    Completed checkouts from the Order Kiosk appear here.
                  </p>
                </div>
              ) : (
                orders.map((order) => (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => setLatestReceipt(order)}
                    className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-[#F8F5EE] dark:hover:bg-[#1D2019]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[12px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                          {order.receiptNo}
                        </span>
                        <span className="truncate text-[13px] font-medium text-[#23281E] dark:text-[#F5F2EB]">
                          · {order.customerName}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
                        {order.timestamp} · {order.paymentMethod} ·{' '}
                        {order.items.reduce((s, i) => s + i.quantity, 0)} items
                      </div>
                    </div>
                    <span className="font-semibold text-[14px] text-[#23281E] dark:text-[#F5F2EB] tabular-nums shrink-0">
                      {formatCurrency(order.total)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>
        )}

        {mobileTab === 'metrics' && (
          <section key="mobile-metrics" className="space-y-3.5 animate-section-enter">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-serif text-[22px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
                  POS Metrics
                </h1>
                <PageGuideButton pageId="pos" />
              </div>
              <p className="mt-0.5 text-[12px] text-[#6E7166] dark:text-[#9A9E92]">
                {storeName} · Register #01 · {cashierName}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4">
                <div className="text-[11px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
                  Shift Gross Sales
                </div>
                <div className="mt-1.5 text-[20px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
                  {formatCurrency(shiftStats.grossSales)}
                </div>
                <div className="mt-1.5 text-[11px] text-[#7D8075] dark:text-[#7E8276]">completed orders</div>
              </div>

              <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4">
                <div className="text-[11px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
                  Transactions
                </div>
                <div className="mt-1.5 text-[20px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
                  {formatNumber(shiftStats.orderCount)}
                </div>
                <div className="mt-1.5 text-[11px] text-[#7D8075] dark:text-[#7E8276]">receipts issued</div>
              </div>

              <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4">
                <div className="text-[11px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
                  Units Sold
                </div>
                <div className="mt-1.5 text-[20px] font-semibold tracking-tight text-[#2E5A36] dark:text-[#7BC488] tabular-nums leading-none">
                  {formatNumber(shiftStats.itemsSold)}
                </div>
                <div className="mt-1.5 text-[11px] text-[#7D8075] dark:text-[#7E8276]">synced with stock</div>
              </div>

              <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4">
                <div className="text-[11px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
                  Avg. Ticket
                </div>
                <div className="mt-1.5 text-[20px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
                  {formatCurrency(shiftStats.avgTicket)}
                </div>
                <div className="mt-1.5 text-[11px] text-[#7D8075] dark:text-[#7E8276]">per transaction</div>
              </div>
            </div>

            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 space-y-2.5">
              <div className="text-[12px] font-semibold text-[#5C6055] dark:text-[#9A9E92]">
                Tender Breakdown
              </div>
              {(['Card', 'Cash', 'Transfer'] as const).map((method) => {
                const methodOrders = orders.filter((o) => o.paymentMethod === method);
                const methodSum = methodOrders.reduce((s, o) => s + o.total, 0);
                return (
                  <div
                    key={method}
                    className="flex items-center justify-between text-[13px] py-1.5 border-t border-[#EFEAE0] dark:border-[#272B22] first:border-t-0"
                  >
                    <span className="text-[#4B4E44] dark:text-[#B5BAAC]">
                      {method} ({methodOrders.length})
                    </span>
                    <span className="font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
                      {formatCurrency(methodSum)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* ================= DESKTOP POS LAYOUT (>= md) ================= */}
      <div className="hidden md:flex md:h-full md:gap-5 md:overflow-hidden">
        {/* Left/Center Pane: Independent Scroll #1 (Header, KPIs & Product Catalog) */}
        <div className="flex-1 min-w-0 h-full overflow-y-auto overscroll-contain space-y-5">
          {/* Header */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
                  Point of Sale
                </h1>
                <PageGuideButton pageId="pos" />
              </div>
              <p className="mt-0.5 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
                {storeName} · Register #01 · Cashier: {cashierName}
              </p>
            </div>

            <div className="flex items-center gap-2.5 self-start sm:self-auto">
              {onBackToSales && (
                <button
                  type="button"
                  onClick={onBackToSales}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Sales</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setQrMode('pos')}
                className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap"
              >
                <QrCode className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                <span>Scan QR</span>
              </button>
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap"
              >
                <History className="h-3.5 w-3.5" />
                <span>Sales Log ({orders.length})</span>
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4">
              <div className="text-[11px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
                Shift Gross Sales
              </div>
              <div className="mt-1.5 text-[20px] xl:text-[22px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
                {formatCurrency(shiftStats.grossSales)}
              </div>
              <div className="mt-1.5 text-[11px] text-[#7D8075] dark:text-[#7E8276]">completed orders</div>
            </div>

            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4">
              <div className="text-[11px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
                Transactions
              </div>
              <div className="mt-1.5 text-[20px] xl:text-[22px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
                {formatNumber(shiftStats.orderCount)}
              </div>
              <div className="mt-1.5 text-[11px] text-[#7D8075] dark:text-[#7E8276]">receipts issued</div>
            </div>

            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4">
              <div className="text-[11px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
                Units Sold
              </div>
              <div className="mt-1.5 text-[20px] xl:text-[22px] font-semibold tracking-tight text-[#2E5A36] dark:text-[#7BC488] tabular-nums leading-none">
                {formatNumber(shiftStats.itemsSold)}
              </div>
              <div className="mt-1.5 text-[11px] text-[#7D8075] dark:text-[#7E8276]">synced with stock</div>
            </div>

            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4">
              <div className="text-[11px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
                Avg. Ticket
              </div>
              <div className="mt-1.5 text-[20px] xl:text-[22px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
                {formatCurrency(shiftStats.avgTicket)}
              </div>
              <div className="mt-1.5 text-[11px] text-[#7D8075] dark:text-[#7E8276]">per transaction</div>
            </div>
          </div>

          {/* Search & Category Filter Bar */}
          <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-3.5 space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#85877C] dark:text-[#7E8276]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Scan code or search products..."
                aria-label="Search POS items"
                className="w-full rounded-lg border border-[#E3DDD0] bg-white py-2 pl-8 pr-3 text-[13px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
              />
            </div>

            <div
              role="group"
              aria-label="Filter catalog by category"
              className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#EFEAE0] dark:bg-[#1D2019] p-1"
            >
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    categoryFilter === cat
                      ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#282D22] dark:text-[#F5F2EB]'
                      : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Catalog Grid */}
          {filteredCatalog.length === 0 ? (
            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] py-12 px-4 text-center text-[13px] text-[#6E7166] dark:text-[#9A9E92]">
              No catalog items match your search or category filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3 pb-2">
              {filteredCatalog.map((item) => {
                const retailPrice = getRetailPrice(item);
                const inCartQty = cart[item.id] ?? 0;
                const remaining = Math.max(0, item.quantity - inCartQty);
                const isOut = item.quantity <= 0;
                const isLow = !isOut && item.quantity <= item.reorderPoint;

                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={remaining <= 0}
                    onClick={() => addToCart(item)}
                    className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                      inCartQty > 0
                        ? 'border-[#B89260] bg-[#FCFBF8] ring-1 ring-[#B89260]/30 dark:bg-[#161813]'
                        : 'border-[#E6E0D3] bg-[#FCFBF8] hover:border-[#B89260] dark:border-[#2D3227] dark:bg-[#161813] dark:hover:border-[#B89260]'
                    } ${remaining <= 0 ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-[#7D8075] dark:text-[#7E8276]">{item.sku}</span>
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium tabular-nums ${
                            isOut
                              ? 'text-[#B91C1C] dark:text-[#F1B8B3]'
                              : isLow
                                ? 'text-[#8C6D43] dark:text-[#E0B75E]'
                                : 'text-[#2E5A36] dark:text-[#7BC488]'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-[1px] ${
                              isOut
                                ? 'bg-[#DC2626] dark:bg-[#F1B8B3]'
                                : isLow
                                  ? 'bg-[#B89260] dark:bg-[#E0B75E]'
                                  : 'bg-[#2E5A36] dark:bg-[#7BC488]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{isOut ? 'Out of Stock' : `${remaining} avail.`}</span>
                        </span>
                      </div>

                      <div className="mt-2 text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB] leading-snug line-clamp-2">
                        {item.name}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">{item.category}</div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#EFEAE0] dark:border-[#272B22] pt-3">
                      <span className="text-[16px] font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
                        {formatCurrency(retailPrice)}
                      </span>

                      {inCartQty > 0 ? (
                        <span className="rounded-md bg-[#2C3327] dark:bg-[#B89260] dark:text-[#161813] px-2.5 py-1 text-[11.5px] font-medium text-[#FCFBF8] tabular-nums">
                          {inCartQty} in cart
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#DDD6C7] bg-[#F8F5EE] px-2.5 py-1 text-[11.5px] font-medium text-[#2C3327] group-hover:bg-[#B89260] group-hover:border-[#B89260] group-hover:text-[#FCFBF8] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA] dark:group-hover:bg-[#B89260] dark:group-hover:text-[#161813] transition-colors">
                          <Plus className="h-3 w-3" />
                          <span>Add</span>
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Pane: Full-height Customer Order Kiosk (slightly wider than sidebar) with Independent Scroll #2 */}
        <aside className="w-[276px] lg:w-[292px] shrink-0 h-full flex flex-col rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 overflow-hidden">
          {/* Pinned Kiosk Header */}
          <div className="shrink-0 flex items-center justify-between gap-2 border-b border-[#EFEAE0] dark:border-[#272B22] pb-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <ShoppingBag className="h-4 w-4 shrink-0 text-[#2C3327] dark:text-[#D4AE78]" />
              <h2 className="font-serif text-[16.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB] truncate">
                Current Order
              </h2>
              {totals.unitCount > 0 && (
                <span className="text-[11.5px] text-[#7D8075] dark:text-[#9A9E92] tabular-nums shrink-0">
                  ({totals.unitCount})
                </span>
              )}
            </div>

            {cartItems.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="shrink-0 text-[11.5px] font-medium text-[#9B3B2B] dark:text-[#F1B8B3] hover:underline underline-offset-4"
              >
                Clear
              </button>
            )}
          </div>

          {/* Independent Scroll #2 inside Order Kiosk */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-3 py-3">
            {/* Customer Name */}
            <div>
              <label
                htmlFor="pos-customer"
                className="mb-1 block text-[11px] font-medium text-[#5C6055] dark:text-[#9A9E92]"
              >
                Customer / Reference
              </label>
              <input
                id="pos-customer"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in Customer"
                className="w-full rounded-lg border border-[#DDD6C7] bg-white px-2.5 py-1.5 text-[12px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
              />
            </div>

            {/* Cart Items */}
            <div className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] border-t border-b border-[#EFEAE0] dark:border-[#272B22]">
              {cartItems.length === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-[12.5px] font-medium text-[#6E7166] dark:text-[#9A9E92]">Ticket is empty</p>
                  <p className="mt-0.5 text-[11px] text-[#8E9086] dark:text-[#7E8276]">
                    Select items from the catalog to build an order.
                  </p>
                </div>
              ) : (
                cartItems.map((line) => {
                  const stock = inventoryMap.get(line.inventoryId)?.quantity ?? line.quantity;
                  return (
                    <div key={line.inventoryId} className="py-2.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                            {line.name}
                          </div>
                          <div className="text-[11px] text-[#7D8075] dark:text-[#7E8276] tabular-nums">
                            {formatCurrency(line.unitPrice)} each
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.inventoryId, -line.quantity)}
                          aria-label={`Remove ${line.name}`}
                          className="shrink-0 rounded p-1 text-[#8E9086] hover:bg-[#FEE2E2] hover:text-[#B91C1C] dark:text-[#7E8276] dark:hover:bg-[#2D1A18] dark:hover:text-[#F1B8B3]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(line.inventoryId, -1)}
                            aria-label={`Decrease quantity of ${line.name}`}
                            className="flex h-6 w-6 items-center justify-center rounded-md border border-[#DDD6C7] bg-[#F8F5EE] text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA] dark:hover:bg-[#262B20]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-5 text-center text-[12px] font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={line.quantity >= stock}
                            onClick={() => updateCartQty(line.inventoryId, 1)}
                            aria-label={`Increase quantity of ${line.name}`}
                            className="flex h-6 w-6 items-center justify-center rounded-md border border-[#DDD6C7] bg-[#F8F5EE] text-[#2C3327] hover:bg-[#EFE9DC] disabled:opacity-40 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA] dark:hover:bg-[#262B20]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <span className="text-[12.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
                          {formatCurrency(line.unitPrice * line.quantity)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Discount Selector */}
            <div className="space-y-1.5">
              <div className="text-[11.5px] font-medium text-[#5C6055] dark:text-[#9A9E92]">Discount</div>
              <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#EFEAE0] dark:bg-[#1D2019] p-1">
                {([0, 5, 10, 15] as const).map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setDiscountPercent(pct)}
                    className={`rounded-md py-1 text-[11px] font-medium tabular-nums transition-colors ${
                      discountPercent === pct
                        ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#282D22] dark:text-[#F5F2EB]'
                        : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
                    }`}
                  >
                    {pct === 0 ? 'None' : `${pct}%`}
                  </button>
                ))}
              </div>
            </div>

            {/* Totals Breakdown */}
            <div className="space-y-1.5 border-t border-[#EFEAE0] dark:border-[#272B22] pt-2.5 text-[12px]">
              <div className="flex items-center justify-between text-[#5C6055] dark:text-[#9A9E92]">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-[#23281E] dark:text-[#F5F2EB]">
                  {formatCurrency(totals.subtotal)}
                </span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex items-center justify-between text-[#2E5A36] dark:text-[#7BC488]">
                  <span>Discount ({discountPercent}%)</span>
                  <span className="tabular-nums font-medium">
                    -{formatCurrency(totals.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-[#5C6055] dark:text-[#9A9E92]">
                <span>Tax (8%)</span>
                <span className="tabular-nums font-medium text-[#23281E] dark:text-[#F5F2EB]">
                  {formatCurrency(totals.taxAmount)}
                </span>
              </div>
            </div>

            {/* Payment Method */}
            <div className="space-y-2 border-t border-[#EFEAE0] dark:border-[#272B22] pt-2.5">
              <div className="text-[11.5px] font-medium text-[#5C6055] dark:text-[#9A9E92]">Payment Method</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'Card', icon: CreditCard },
                    { id: 'Cash', icon: Banknote },
                    { id: 'Transfer', icon: Smartphone },
                  ] as const
                ).map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPaymentMethod(id)}
                    className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border py-1.5 px-1 text-[11px] font-medium transition-colors ${
                      paymentMethod === id
                        ? 'border-[#2C3327] bg-[#2C3327] text-[#FCFBF8] dark:border-[#B89260] dark:bg-[#B89260] dark:text-[#161813]'
                        : 'border-[#DDD6C7] bg-[#F8F5EE] text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA] dark:hover:bg-[#262B20]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{id}</span>
                  </button>
                ))}
              </div>

              {paymentMethod === 'Cash' && totals.total > 0 && (
                <div className="rounded-lg border border-[#E6E0D3] bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#1D2019] p-2.5 space-y-1.5">
                  <label
                    htmlFor="pos-cash-tendered"
                    className="block text-[11px] font-medium text-[#5C6055] dark:text-[#9A9E92]"
                  >
                    Cash Tendered ({getCurrencySymbol()})
                  </label>
                  <input
                    id="pos-cash-tendered"
                    type="number"
                    min="0"
                    step="0.01"
                    value={cashTenderedInput}
                    onChange={(e) => setCashTenderedInput(e.target.value)}
                    placeholder={totals.total.toFixed(2)}
                    className="w-full rounded-md border border-[#DDD6C7] bg-white px-2.5 py-1 text-right text-[12.5px] font-medium tabular-nums focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#161813] dark:text-[#F5F2EB]"
                  />
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="text-[#6E7166] dark:text-[#9A9E92]">Change Due</span>
                    <span
                      className={`font-semibold tabular-nums ${
                        isCashInsufficient ? 'text-[#B91C1C] dark:text-[#F1B8B3]' : 'text-[#2E5A36] dark:text-[#7BC488]'
                      }`}
                    >
                      {isCashInsufficient ? 'Insufficient' : formatCurrency(changeDue)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Pinned Kiosk Checkout Footer */}
          <div className="shrink-0 border-t border-[#EFEAE0] dark:border-[#272B22] pt-2.5">
            <div className="flex items-center justify-between text-[14.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
              <span>Total Due</span>
              <span className="tabular-nums">{formatCurrency(totals.total)}</span>
            </div>

            <button
              type="button"
              disabled={cartItems.length === 0 || isCashInsufficient}
              onClick={handleCheckout}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2C3327] px-3 py-2.5 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Receipt className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {cartItems.length === 0
                  ? 'Select Items'
                  : `Checkout · ${formatCurrency(totals.total)}`}
              </span>
            </button>
          </div>
        </aside>
      </div>

      {/* Receipt Confirmation Modal */}
      {latestReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 dark:bg-black/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6 shadow-xl"
          >
            <div className="flex items-start justify-between border-b border-[#EFEAE0] dark:border-[#272B22] pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EEF6EF] text-[#2E5A36] dark:bg-[#1A2B1D] dark:text-[#7BC488]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-serif text-[19px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                    Sale Completed
                  </h2>
                  <p className="text-[12px] text-[#6E7166] dark:text-[#9A9E92] font-mono">
                    {latestReceipt.receiptNo} · {latestReceipt.timestamp}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLatestReceipt(null)}
                aria-label="Close receipt"
                className="rounded-lg p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] dark:text-[#9A9E92] dark:hover:bg-[#22261D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 text-[12.5px] text-[#5C6055] dark:text-[#9A9E92]">
              <div className="flex justify-between">
                <span>Customer</span>
                <span className="font-medium text-[#23281E] dark:text-[#F5F2EB]">{latestReceipt.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span>Payment</span>
                <span className="font-medium text-[#23281E] dark:text-[#F5F2EB]">{latestReceipt.paymentMethod}</span>
              </div>
            </div>

            <div className="mt-3.5 max-h-[180px] overflow-y-auto divide-y divide-[#EFEAE0] dark:divide-[#272B22] border-t border-b border-[#EFEAE0] dark:border-[#272B22] text-[12.5px]">
              {latestReceipt.items.map((line) => (
                <div key={line.inventoryId} className="flex items-center justify-between py-2 gap-2">
                  <span className="text-[#23281E] dark:text-[#F5F2EB] truncate">
                    {line.quantity}× {line.name}
                  </span>
                  <span className="font-medium text-[#23281E] dark:text-[#F5F2EB] tabular-nums shrink-0">
                    {formatCurrency(line.unitPrice * line.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-3.5 space-y-1 text-[13px]">
              <div className="flex justify-between text-[#5C6055] dark:text-[#9A9E92]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(latestReceipt.subtotal)}</span>
              </div>
              {latestReceipt.discountAmount > 0 && (
                <div className="flex justify-between text-[#2E5A36] dark:text-[#7BC488]">
                  <span>Discount ({latestReceipt.discountPercent}%)</span>
                  <span className="tabular-nums">-{formatCurrency(latestReceipt.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#5C6055] dark:text-[#9A9E92]">
                <span>Tax</span>
                <span className="tabular-nums">{formatCurrency(latestReceipt.taxAmount)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#EFEAE0] dark:border-[#272B22] text-[15px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                <span>Total Paid</span>
                <span className="tabular-nums">{formatCurrency(latestReceipt.total)}</span>
              </div>
              {latestReceipt.paymentMethod === 'Cash' && (latestReceipt.changeDue ?? 0) > 0 && (
                <div className="flex justify-between text-[12.5px] font-medium text-[#2E5A36] dark:text-[#7BC488]">
                  <span>Change Due</span>
                  <span className="tabular-nums">
                    {formatCurrency(latestReceipt.changeDue ?? 0)}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setLatestReceipt(null)}
                className="w-full rounded-lg bg-[#2C3327] px-4 py-2.5 text-[13px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78]"
              >
                New Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Order History Modal */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 dark:bg-black/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6 shadow-xl max-h-[85vh] flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0] dark:border-[#272B22]">
              <h2 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                POS Sales Log
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQrMode('sales')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-2.5 py-1.5 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap"
                >
                  <QrCode className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                  <span>Scan QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryOpen(false)}
                  aria-label="Close sales log"
                  className="rounded-lg p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] dark:text-[#9A9E92] dark:hover:bg-[#22261D]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-3 overflow-y-auto divide-y divide-[#EFEAE0] dark:divide-[#272B22]">
              {orders.length === 0 ? (
                <p className="py-10 text-center text-[13px] text-[#6E7166] dark:text-[#9A9E92]">
                  No POS orders completed in this session yet.
                </p>
              ) : (
                orders.map((order) => (
                  <div key={order.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[12px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                          {order.receiptNo}
                        </span>
                        <span className="text-[12.5px] font-medium text-[#23281E] dark:text-[#F5F2EB] truncate">
                          · {order.customerName}
                        </span>
                      </div>
                      <div className="text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
                        {order.timestamp} · {order.paymentMethod} ·{' '}
                        {order.items.reduce((s, i) => s + i.quantity, 0)} items
                      </div>
                    </div>
                    <span className="font-semibold text-[14px] text-[#23281E] dark:text-[#F5F2EB] tabular-nums shrink-0">
                      {formatCurrency(order.total)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      <QrScannerModal
        open={qrMode !== null}
        contextTitle={qrMode === 'sales' ? 'Sales Receipt QR Scanner' : 'POS Product QR Scanner'}
        helperText={
          qrMode === 'sales'
            ? 'Scan a receipt QR code (e.g., POS-1001) to view its order summary.'
            : 'Scan a product QR code to add it directly to the current order.'
        }
        placeholder={qrMode === 'sales' ? 'e.g., POS-1001' : 'e.g., CR-BEV-101'}
        suggestions={
          qrMode === 'sales'
            ? orders.slice(0, 4).map((o) => ({ code: o.receiptNo, label: o.customerName }))
            : inventory
                .filter((i) => i.quantity > 0)
                .slice(0, 4)
                .map((i) => ({ code: i.sku, label: i.name }))
        }
        onClose={() => setQrMode(null)}
        onScanCode={(code) => {
          const normalized = code.trim().toLowerCase();
          if (qrMode === 'sales') {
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
                    ? 'No sales receipts recorded in this session yet.'
                    : `No receipt found matching "${code.trim()}".`,
              };
            }
            setHistoryOpen(false);
            setLatestReceipt(matchedOrder);
            return {
              ok: true,
              message: `Opened receipt ${matchedOrder.receiptNo} (${matchedOrder.customerName}).`,
              autoClose: true,
            };
          }

          const matchedItem = inventory.find(
            (i) => i.sku.toLowerCase() === normalized || i.id.toLowerCase() === normalized
          );
          if (!matchedItem) {
            return { ok: false, message: `No catalog item found for "${code.trim()}".` };
          }
          if (matchedItem.quantity <= 0) {
            return { ok: false, message: `${matchedItem.name} is currently out of stock.` };
          }
          const inCart = cart[matchedItem.id] ?? 0;
          if (inCart >= matchedItem.quantity) {
            return {
              ok: false,
              message: `Maximum available stock (${matchedItem.quantity}) already in order.`,
            };
          }
          addToCart(matchedItem);
          return {
            ok: true,
            message: `Added ${matchedItem.name} (${matchedItem.sku}) to current order.`,
          };
        }}
      />
    </div>
  );
};
