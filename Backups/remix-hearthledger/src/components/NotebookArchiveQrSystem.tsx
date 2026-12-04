import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  FileDown,
  FileImage,
  Filter,
  Link2,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  InventoryItem,
  NotebookArchive,
  NotebookArchiveStatus,
  PosOrder,
  PosPaymentMethod,
} from '../types';
import {
  buildNotebookQrPayload,
  computeNotebookStats,
  downloadAllNotebookStickersPdf,
  downloadNotebookBinderPdf,
  downloadNotebookStickerPng,
  generateNotebookQrDataUrl,
  getOrderDateIso,
  lintNotebookEntries,
  parseNotebookCodeFromScan,
} from '../utils/notebookQr';
import { formatCurrency, formatNumber } from '../utils/format';
import { QrScannerModal } from './QrScannerModal';

interface NotebookArchiveQrSystemProps {
  storeName: string;
  operatorName: string;
  notebooks: NotebookArchive[];
  orders: PosOrder[];
  inventory: InventoryItem[];
  initialNotebookCode?: string | null;
  onClose: () => void;
  onFilterLedgerByNotebook?: (notebookCode: string) => void;
  onAddNotebook: (nb: Omit<NotebookArchive, 'id' | 'createdAt'>) => void;
  onUpdateNotebook: (nb: NotebookArchive) => void;
  onDeleteNotebook: (id: string) => void;
  onAddSale?: (order: Omit<PosOrder, 'id' | 'receiptNo'> & { receiptNo?: string }) => void;
  onUpdateSale?: (order: PosOrder) => void;
}

type DetailTab = 'entries' | 'encode' | 'validate';

const STATUS_STYLE: Record<NotebookArchiveStatus, string> = {
  Prep: 'text-[#6E7166] dark:text-[#9A9E92]',
  Encoding: 'text-[#A16207] dark:text-[#E0B75E]',
  Validated: 'text-[#1D4ED8] dark:text-[#93C5FD]',
  Reconciled: 'text-[#2E5A36] dark:text-[#7BC488]',
};

const STATUS_LABEL: Record<NotebookArchiveStatus, string> = {
  Prep: 'Ready',
  Encoding: 'In Progress',
  Validated: 'Checked',
  Reconciled: 'Locked',
};

export const NotebookArchiveQrSystem: React.FC<NotebookArchiveQrSystemProps> = ({
  storeName,
  operatorName,
  notebooks,
  orders,
  inventory,
  initialNotebookCode,
  onClose,
  onFilterLedgerByNotebook,
  onAddNotebook,
  onUpdateNotebook,
  onDeleteNotebook,
  onAddSale,
  onUpdateSale,
}) => {
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialNotebookCode) {
      const match = notebooks.find(
        (n) => n.code.toLowerCase() === initialNotebookCode.trim().toLowerCase()
      );
      if (match) return match.id;
    }
    return notebooks[0]?.id ?? '';
  });
  const [detailTab, setDetailTab] = useState<DetailTab>('entries');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'png' | 'pdf' | 'all' | null>(null);
  const [nbMenuOpen, setNbMenuOpen] = useState(false);
  const nbMenuRef = useRef<HTMLDivElement | null>(null);

  // Create / Edit Notebook Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNotebook, setEditingNotebook] = useState<NotebookArchive | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formPeriodLabel, setFormPeriodLabel] = useState('');
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formTotalPages, setFormTotalPages] = useState('160');
  const [formEncodedPages, setFormEncodedPages] = useState('0');
  const [formStorage, setFormStorage] = useState('Active Counter Desk');
  const [formStatus, setFormStatus] = useState<NotebookArchiveStatus>('Prep');
  const [formNotes, setFormNotes] = useState('');

  // Phase 2 Sticky-Default Page Entry & 10-Second Checksum State
  const [stickyDate, setStickyDate] = useState('');
  const [stickyPage, setStickyPage] = useState('1');
  const [entryItemQuery, setEntryItemQuery] = useState('');
  const [entryQty, setEntryQty] = useState('1');
  const [entryUnitPrice, setEntryUnitPrice] = useState('');
  const [entryPayment, setEntryPayment] = useState<PosPaymentMethod>('Cash');
  const [handwrittenPageTotal, setHandwrittenPageTotal] = useState('');
  const itemInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!nbMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (nbMenuRef.current && !nbMenuRef.current.contains(event.target as Node)) {
        setNbMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [nbMenuOpen]);

  useEffect(() => {
    if (!initialNotebookCode) return;
    const match = notebooks.find(
      (n) => n.code.toLowerCase() === initialNotebookCode.trim().toLowerCase()
    );
    if (match) {
      setSelectedId(match.id);
      setNotice(`Opened physical notebook ${match.code} via QR link.`);
    }
  }, [initialNotebookCode, notebooks]);

  const selectedNotebook = useMemo(
    () => notebooks.find((n) => n.id === selectedId) ?? notebooks[0] ?? null,
    [notebooks, selectedId]
  );

  const ordersByNotebookCode = useMemo(() => {
    const map = new Map<string, PosOrder[]>();
    notebooks.forEach((nb) => map.set(nb.code.toUpperCase(), []));
    orders.forEach((order) => {
      if (!order.notebookId) return;
      const key = order.notebookId.toUpperCase();
      const bucket = map.get(key);
      if (bucket) {
        bucket.push(order);
      } else {
        map.set(key, [order]);
      }
    });
    return map;
  }, [notebooks, orders]);

  const statsByCode = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeNotebookStats>>();
    notebooks.forEach((nb) => {
      const linked = ordersByNotebookCode.get(nb.code.toUpperCase()) ?? [];
      map.set(nb.code, computeNotebookStats(linked));
    });
    return map;
  }, [notebooks, ordersByNotebookCode]);

  const linkedOrders = useMemo(() => {
    if (!selectedNotebook) return [];
    const list = ordersByNotebookCode.get(selectedNotebook.code.toUpperCase()) ?? [];
    return [...list].sort(
      (a, b) =>
        (b.pageNumber ?? 0) - (a.pageNumber ?? 0) ||
        getOrderDateIso(b).localeCompare(getOrderDateIso(a))
    );
  }, [selectedNotebook, ordersByNotebookCode]);

  const unassignedNotebookOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          (o.channel === 'Notebook Archive' || o.receiptNo.startsWith('NB-')) &&
          !o.notebookId
      ),
    [orders]
  );

  const selectedStats = useMemo(
    () => computeNotebookStats(linkedOrders),
    [linkedOrders]
  );

  const lintReport = useMemo(() => {
    if (!selectedNotebook) return null;
    return lintNotebookEntries(selectedNotebook, linkedOrders, inventory);
  }, [selectedNotebook, linkedOrders, inventory]);

  useEffect(() => {
    if (!selectedNotebook) return;
    setStickyDate(selectedNotebook.endDate || selectedNotebook.startDate);
    setStickyPage(String(Math.max(1, selectedNotebook.encodedPages || 1)));
    setHandwrittenPageTotal('');
    setNbMenuOpen(false);
  }, [selectedNotebook?.id]);

  useEffect(() => {
    let active = true;
    if (!selectedNotebook) {
      setQrDataUrl('');
      return;
    }
    generateNotebookQrDataUrl(selectedNotebook.code, 280)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [selectedNotebook?.code]);

  const activePageNum = Math.max(1, parseInt(stickyPage, 10) || 1);
  const currentPageOrders = useMemo(
    () => linkedOrders.filter((o) => o.pageNumber === activePageNum),
    [linkedOrders, activePageNum]
  );
  const currentPageSum = useMemo(
    () => currentPageOrders.reduce((sum, o) => sum + o.total, 0),
    [currentPageOrders]
  );
  const parsedHandwritten =
    handwrittenPageTotal.trim() === '' ? null : parseFloat(handwrittenPageTotal);
  const checksumDiff =
    parsedHandwritten !== null && !Number.isNaN(parsedHandwritten)
      ? Math.round((currentPageSum - parsedHandwritten) * 100) / 100
      : null;

  const matchedCatalogItem = useMemo(() => {
    const q = entryItemQuery.trim().toLowerCase();
    if (!q) return null;
    return (
      inventory.find((i) => i.sku.toLowerCase() === q || i.name.toLowerCase() === q) ??
      inventory.find((i) => i.sku.toLowerCase().includes(q) || i.name.toLowerCase().includes(q)) ??
      null
    );
  }, [entryItemQuery, inventory]);

  const handleItemQueryChange = (val: string) => {
    setEntryItemQuery(val);
    const exact = inventory.find(
      (i) =>
        i.sku.toLowerCase() === val.trim().toLowerCase() ||
        i.name.toLowerCase() === val.trim().toLowerCase()
    );
    if (exact) {
      setEntryUnitPrice((exact.unitCost * 1.4).toFixed(2));
    }
  };

  const handleFastPageEntrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNotebook || !onAddSale) return;
    if (selectedNotebook.status === 'Reconciled') {
      setNotice(`${selectedNotebook.code} is locked. Unlock it in Validate & Lock first.`);
      return;
    }

    const qty = Math.max(1, parseInt(entryQty, 10) || 1);
    const isLumpDrawer = entryItemQuery.trim().toUpperCase() === 'LUMP-DRW';
    const itemName = isLumpDrawer
      ? 'Unlisted Drawer Cash (★)'
      : matchedCatalogItem?.name ?? (entryItemQuery.trim() || 'Notebook Line Entry');
    const sku = isLumpDrawer
      ? 'LUMP-DRW'
      : matchedCatalogItem?.sku ?? `NB-${selectedNotebook.code}`;
    const price = Math.max(
      0,
      parseFloat(entryUnitPrice) ||
        (matchedCatalogItem ? Number((matchedCatalogItem.unitCost * 1.4).toFixed(2)) : 0)
    );
    if (price <= 0) {
      setNotice('Enter a unit price greater than 0.');
      return;
    }

    const total = Number((qty * price).toFixed(2));
    const dateIso = stickyDate || selectedNotebook.startDate;
    const readable = new Date(`${dateIso}T12:00:00`).toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
    const receiptNo = `${selectedNotebook.code}-P${String(activePageNum).padStart(3, '0')}-${String(
      currentPageOrders.length + 1
    ).padStart(2, '0')}`;

    onAddSale({
      receiptNo,
      customerName: `${selectedNotebook.code} · Page ${activePageNum}`,
      cashierName: operatorName,
      paymentMethod: entryPayment,
      channel: 'Notebook Archive',
      saleDate: dateIso,
      status: 'Completed',
      pendingBalance: 0,
      notebookId: selectedNotebook.code,
      pageNumber: activePageNum,
      discountPercent: 0,
      subtotal: total,
      discountAmount: 0,
      taxAmount: 0,
      total,
      amountTendered: total,
      changeDue: 0,
      items: [
        {
          inventoryId: matchedCatalogItem?.id ?? 'custom',
          sku,
          name: itemName,
          unitPrice: price,
          quantity: qty,
        },
      ],
      timestamp: `${readable} · Page ${activePageNum}`,
    });

    if (activePageNum > selectedNotebook.encodedPages || selectedNotebook.status === 'Prep') {
      onUpdateNotebook({
        ...selectedNotebook,
        encodedPages: Math.max(selectedNotebook.encodedPages, activePageNum),
        status: selectedNotebook.status === 'Prep' ? 'Encoding' : selectedNotebook.status,
      });
    }

    setEntryItemQuery('');
    setEntryQty('1');
    setEntryUnitPrice('');
    setNotice(`Logged ${qty}× ${itemName} on ${selectedNotebook.code} Page ${activePageNum}.`);
    itemInputRef.current?.focus();
  };

  const handleAdvancePage = () => {
    if (!selectedNotebook) return;
    const next = Math.min(selectedNotebook.totalPages, activePageNum + 1);
    setStickyPage(String(next));
    setHandwrittenPageTotal('');
    if (next > selectedNotebook.encodedPages) {
      onUpdateNotebook({
        ...selectedNotebook,
        encodedPages: next,
        status: selectedNotebook.status === 'Prep' ? 'Encoding' : selectedNotebook.status,
      });
    }
    itemInputRef.current?.focus();
  };

  const openCreateModal = () => {
    const nextNum = notebooks.length + 1;
    const nextCode = `NB-${String(nextNum).padStart(2, '0')}`;
    const todayIso = new Date().toISOString().slice(0, 10);
    setEditingNotebook(null);
    setFormCode(nextCode);
    setFormTitle(`Counter Ledger · ${nextCode}`);
    setFormPeriodLabel(
      new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    );
    setFormStartDate(`${todayIso.slice(0, 7)}-01`);
    setFormEndDate(todayIso);
    setFormTotalPages('160');
    setFormEncodedPages('0');
    setFormStorage('Active Counter Desk');
    setFormStatus('Prep');
    setFormNotes('');
    setModalOpen(true);
  };

  const openEditModal = (nb: NotebookArchive) => {
    setEditingNotebook(nb);
    setFormCode(nb.code);
    setFormTitle(nb.title);
    setFormPeriodLabel(nb.periodLabel);
    setFormStartDate(nb.startDate);
    setFormEndDate(nb.endDate);
    setFormTotalPages(String(nb.totalPages));
    setFormEncodedPages(String(nb.encodedPages));
    setFormStorage(nb.storageLocation);
    setFormStatus(nb.status);
    setFormNotes(nb.notes ?? '');
    setModalOpen(true);
  };

  const handleSaveNotebook = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = formCode.trim().toUpperCase();
    if (!cleanCode) return;

    const duplicate = notebooks.some(
      (n) => n.code.toUpperCase() === cleanCode && n.id !== editingNotebook?.id
    );
    if (duplicate) {
      setNotice(`Notebook code ${cleanCode} already exists.`);
      return;
    }

    const totalPages = Math.max(1, parseInt(formTotalPages, 10) || 160);
    const encodedPages = Math.min(totalPages, Math.max(0, parseInt(formEncodedPages, 10) || 0));

    if (editingNotebook) {
      onUpdateNotebook({
        ...editingNotebook,
        code: cleanCode,
        title: formTitle.trim() || `${cleanCode} Ledger`,
        periodLabel: formPeriodLabel.trim() || `${formStartDate} – ${formEndDate}`,
        startDate: formStartDate,
        endDate: formEndDate,
        totalPages,
        encodedPages,
        storageLocation: formStorage.trim() || 'Active Counter Desk',
        status: formStatus,
        notes: formNotes.trim(),
      });
      setNotice(`Updated ${cleanCode}.`);
    } else {
      onAddNotebook({
        code: cleanCode,
        title: formTitle.trim() || `${cleanCode} Ledger`,
        periodLabel: formPeriodLabel.trim() || `${formStartDate} – ${formEndDate}`,
        startDate: formStartDate,
        endDate: formEndDate,
        totalPages,
        encodedPages,
        storageLocation: formStorage.trim() || 'Active Counter Desk',
        status: formStatus,
        notes: formNotes.trim(),
      });
      setNotice(`Registered ${cleanCode} with QR code.`);
    }
    setModalOpen(false);
  };

  const handleLockReconcile = () => {
    if (!selectedNotebook) return;
    const verifiedDate = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
    onUpdateNotebook({
      ...selectedNotebook,
      status: 'Reconciled',
      encodedPages: Math.max(selectedNotebook.encodedPages, selectedStats.highestPage),
      verifiedDate,
      verifiedBy: operatorName,
    });
    setNotice(`Locked ${selectedNotebook.code} as Reconciled (${verifiedDate}).`);
  };

  const handleUnlockNotebook = () => {
    if (!selectedNotebook) return;
    onUpdateNotebook({
      ...selectedNotebook,
      status: 'Encoding',
      verifiedDate: undefined,
      verifiedBy: undefined,
    });
    setNotice(`Unlocked ${selectedNotebook.code} for edits.`);
  };

  const handleCopyLink = async () => {
    if (!selectedNotebook) return;
    const payload = buildNotebookQrPayload(selectedNotebook.code);
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedCode(selectedNotebook.code);
      setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      setNotice(`QR Link: ${payload}`);
    }
  };

  const handleExportStickerPng = async () => {
    if (!selectedNotebook) return;
    setExporting('png');
    try {
      const file = await downloadNotebookStickerPng(selectedNotebook, selectedStats, storeName);
      setNotice(`Saved ${file}`);
    } finally {
      setExporting(null);
    }
  };

  const handleExportBinderPdf = async () => {
    if (!selectedNotebook) return;
    setExporting('pdf');
    try {
      const file = await downloadNotebookBinderPdf(
        selectedNotebook,
        linkedOrders,
        selectedStats,
        storeName
      );
      setNotice(`Saved ${file}`);
    } finally {
      setExporting(null);
    }
  };

  const handlePrintAllLabels = async () => {
    if (notebooks.length === 0) return;
    setExporting('all');
    try {
      const file = await downloadAllNotebookStickersPdf(notebooks, statsByCode, storeName);
      setNotice(`Exported ${notebooks.length} cover labels to ${file}`);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5 animate-section-enter">
      {/* Clean 2-action Header */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Sales</span>
          </button>

          <h1 className="font-serif text-[22px] sm:text-[25px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] truncate">
            Notebook QR Archives
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
            <span>Scan QR</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Notebook</span>
          </button>
        </div>
      </header>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-lg border border-[#D4CBB9] bg-[#FCFBF8] px-4 py-2.5 text-[12.5px] text-[#2C3327] dark:border-[#34392E] dark:bg-[#161813] dark:text-[#EAE7DE]"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <Check className="h-4 w-4 text-[#2E5A36] dark:text-[#7BC488] shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11.5px] font-medium text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Calm 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left: Compact Physical Notebooks List */}
        <aside className="lg:col-span-4 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#EFEAE0] dark:border-[#272B22] px-4 py-3">
            <h2 className="text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
              Notebooks ({notebooks.length})
            </h2>
            <button
              type="button"
              disabled={notebooks.length === 0 || exporting !== null}
              onClick={handlePrintAllLabels}
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#6E7166] hover:text-[#23281E] disabled:opacity-45 dark:text-[#9A9E92] dark:hover:text-[#F5F2EB] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{exporting === 'all' ? 'Building…' : 'Print all PDF'}</span>
            </button>
          </div>

          {notebooks.length === 0 ? (
            <div className="p-6 text-center text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
              Register a physical notebook to generate its cover QR code.
            </div>
          ) : (
            <div className="divide-y divide-[#EFEAE0] dark:divide-[#272B22]">
              {notebooks.map((nb) => {
                const st = statsByCode.get(nb.code);
                const pct =
                  nb.totalPages > 0
                    ? Math.min(100, Math.round((nb.encodedPages / nb.totalPages) * 100))
                    : 0;
                const active = selectedNotebook?.id === nb.id;
                return (
                  <button
                    key={nb.id}
                    type="button"
                    onClick={() => setSelectedId(nb.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F3EDE0] dark:bg-[#22261D]'
                        : 'hover:bg-[#F8F5EE] dark:hover:bg-[#1B1E17]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] text-[#23281E] dark:text-[#F5F2EB]">
                        <span className="font-mono font-bold">{nb.code}</span>
                        <span className="mx-1.5 text-[#B4AEA0] dark:text-[#555B4E]">·</span>
                        <span className="font-medium text-[#5C6055] dark:text-[#B5BAAC]">
                          {nb.periodLabel}
                        </span>
                      </span>
                      <span
                        className={`text-[11.5px] font-semibold shrink-0 ${STATUS_STYLE[nb.status]}`}
                      >
                        {STATUS_LABEL[nb.status]}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center gap-3">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#E6E0D3] dark:bg-[#2B3025]">
                        <div
                          className="h-full rounded-full bg-[#2C3327] dark:bg-[#B89260]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[11.5px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums shrink-0">
                        {nb.encodedPages}/{nb.totalPages}p · {formatCurrency(st?.totalRevenue ?? 0)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right: Selected Notebook QR Cover + Database Workspace */}
        <div className="lg:col-span-8 space-y-4">
          {!selectedNotebook ? (
            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-10 text-center text-[13px] text-[#6E7166] dark:text-[#9A9E92]">
              Select or create a notebook to inspect its QR code and linked entries.
            </div>
          ) : (
            <>
              {/* Airy QR Identity Card */}
              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                  {/* Scannable QR Code */}
                  <div className="flex flex-col items-center shrink-0">
                    <div className="rounded-lg border border-[#DDD6C7] bg-white p-2">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt={`QR code for ${selectedNotebook.code}`}
                          className="h-32 w-32 block"
                        />
                      ) : (
                        <div className="flex h-32 w-32 items-center justify-center bg-[#F8F5EE] text-[#8E9086]">
                          <QrCode className="h-7 w-7" />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Clean Metadata & Export Actions */}
                  <div className="flex-1 min-w-0 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#6E7166] dark:text-[#9A9E92]">
                          <span className="font-mono font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                            {selectedNotebook.code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{selectedNotebook.periodLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-semibold ${STATUS_STYLE[selectedNotebook.status]}`}>
                            {STATUS_LABEL[selectedNotebook.status]}
                          </span>
                        </div>
                        <h2 className="mt-1 font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB] leading-snug truncate">
                          {selectedNotebook.title}
                        </h2>
                      </div>

                      {/* Overflow menu for Edit / Filter / Delete */}
                      <div ref={nbMenuRef} className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() => setNbMenuOpen((v) => !v)}
                          aria-label="Notebook options"
                          className="rounded-lg border border-[#DDD6C7] bg-white p-2 text-[#5C6055] hover:bg-[#EFEAE0] hover:text-[#23281E] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#A4A89C] dark:hover:text-[#F5F2EB] cursor-pointer"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>

                        {nbMenuOpen && (
                          <div className="absolute right-0 mt-1.5 z-30 w-48 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] py-1.5 shadow-lg">
                            <button
                              type="button"
                              onClick={() => {
                                setNbMenuOpen(false);
                                openEditModal(selectedNotebook);
                              }}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[#23281E] hover:bg-[#F5F1E8] dark:text-[#F5F2EB] dark:hover:bg-[#22261D] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5 text-[#6E7166]" />
                              <span>Edit Details</span>
                            </button>

                            {onFilterLedgerByNotebook && (
                              <button
                                type="button"
                                onClick={() => {
                                  setNbMenuOpen(false);
                                  onFilterLedgerByNotebook(selectedNotebook.code);
                                }}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[#23281E] hover:bg-[#F5F1E8] dark:text-[#F5F2EB] dark:hover:bg-[#22261D] cursor-pointer"
                              >
                                <Filter className="h-3.5 w-3.5 text-[#6E7166]" />
                                <span>View in Sales Ledger</span>
                              </button>
                            )}

                            {notebooks.length > 1 && (
                              <>
                                <div className="my-1 border-t border-[#EFEAE0] dark:border-[#272B22]" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setNbMenuOpen(false);
                                    onDeleteNotebook(selectedNotebook.id);
                                    setNotice(`Removed ${selectedNotebook.code}.`);
                                  }}
                                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[#B91C1C] hover:bg-[#FDF7F6] dark:text-[#F1B8B3] dark:hover:bg-[#2D1A18] cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Delete Notebook</span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Single clean metadata summary line */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[#5C6055] dark:text-[#A4A89C] tabular-nums">
                      <span>
                        {selectedNotebook.startDate} to {selectedNotebook.endDate}
                      </span>
                      <span aria-hidden="true" className="text-[#C8C2B4] dark:text-[#444A3D]">
                        ·
                      </span>
                      <span>
                        {selectedNotebook.encodedPages}/{selectedNotebook.totalPages} pages
                      </span>
                      <span aria-hidden="true" className="text-[#C8C2B4] dark:text-[#444A3D]">
                        ·
                      </span>
                      <span className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                        {formatCurrency(selectedStats.totalRevenue)}
                      </span>
                      <span aria-hidden="true" className="text-[#C8C2B4] dark:text-[#444A3D]">
                        ·
                      </span>
                      <span className="truncate">{selectedNotebook.storageLocation}</span>
                    </div>

                    {/* Crisp Label Export Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={exporting !== null}
                        onClick={handleExportBinderPdf}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] px-3.5 py-1.5 text-[12px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] disabled:opacity-50 dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        <span>{exporting === 'pdf' ? 'Building PDF…' : 'Binder PDF'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={exporting !== null}
                        onClick={handleExportStickerPng}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-white px-3 py-1.5 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] disabled:opacity-50 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <FileImage className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                        <span>{exporting === 'png' ? 'Rendering…' : 'Sticker PNG'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-white px-3 py-1.5 text-[12px] font-medium text-[#5C6055] hover:text-[#23281E] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#A4A89C] dark:hover:text-[#F5F2EB] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {copiedCode === selectedNotebook.code ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#2E5A36] dark:text-[#7BC488]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy QR Link</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Streamlined Tabs Workspace */}
              <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] dark:border-[#272B22] px-4 py-3">
                  <div
                    role="tablist"
                    aria-label="Notebook workspace sections"
                    className="flex items-center gap-1 rounded-lg bg-[#EAE4D7] dark:bg-[#1D2019] p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={detailTab === 'entries'}
                      onClick={() => setDetailTab('entries')}
                      className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        detailTab === 'entries'
                          ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#2B3025] dark:text-[#F5F2EB]'
                          : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
                      }`}
                    >
                      Entries ({linkedOrders.length})
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={detailTab === 'encode'}
                      onClick={() => setDetailTab('encode')}
                      className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        detailTab === 'encode'
                          ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#2B3025] dark:text-[#F5F2EB]'
                          : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
                      }`}
                    >
                      Fast Entry
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={detailTab === 'validate'}
                      onClick={() => setDetailTab('validate')}
                      className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        detailTab === 'validate'
                          ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#2B3025] dark:text-[#F5F2EB]'
                          : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
                      }`}
                    >
                      Validate &amp; Lock
                    </button>
                  </div>

                  {selectedNotebook.verifiedDate && (
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#2E5A36] dark:text-[#7BC488]">
                      <Lock className="h-3.5 w-3.5" />
                      <span>Verified {selectedNotebook.verifiedDate}</span>
                    </span>
                  )}
                </div>

                {/* TAB 1: Linked Entries */}
                {detailTab === 'entries' && (
                  <div className="divide-y divide-[#EFEAE0] dark:divide-[#272B22]">
                    {linkedOrders.length === 0 ? (
                      <div className="py-10 px-6 text-center space-y-2.5">
                        <p className="text-[13px] font-medium text-[#23281E] dark:text-[#F5F2EB]">
                          No entries linked to {selectedNotebook.code} yet
                        </p>
                        <button
                          type="button"
                          onClick={() => setDetailTab('encode')}
                          className="rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] cursor-pointer"
                        >
                          Start Fast Entry
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#1D2019] text-[11.5px] font-semibold text-[#5C6055] dark:text-[#9A9E92]">
                              <th className="py-2.5 pl-4 pr-2">Page</th>
                              <th className="py-2.5 px-2.5">Receipt</th>
                              <th className="py-2.5 px-2.5">Date</th>
                              <th className="py-2.5 px-2.5">Items</th>
                              <th className="py-2.5 px-2.5 text-right">Qty</th>
                              <th className="py-2.5 pl-2.5 pr-4 text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] text-[12.5px]">
                            {linkedOrders.map((order) => {
                              const qty = order.items.reduce((s, i) => s + i.quantity, 0);
                              const itemSummary =
                                order.items.length === 1
                                  ? order.items[0].name
                                  : `${order.items[0]?.name ?? order.customerName} +${order.items.length - 1}`;
                              return (
                                <tr
                                  key={order.id}
                                  className="hover:bg-[#F8F5EE]/70 dark:hover:bg-[#1D2019]/70"
                                >
                                  <td className="py-2.5 pl-4 pr-2 font-mono text-[12px] font-semibold text-[#9B7849] dark:text-[#D4AE78] whitespace-nowrap">
                                    {order.pageNumber ? `P.${order.pageNumber}` : '—'}
                                  </td>
                                  <td className="py-2.5 px-2.5 font-mono text-[12px] text-[#23281E] dark:text-[#F5F2EB] whitespace-nowrap">
                                    {order.receiptNo}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-[#5C6055] dark:text-[#A4A89C] tabular-nums whitespace-nowrap">
                                    {getOrderDateIso(order)}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-[#23281E] dark:text-[#F5F2EB] max-w-[260px] truncate">
                                    {itemSummary}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-right tabular-nums text-[#6E7166] dark:text-[#9A9E92]">
                                    {formatNumber(qty)}
                                  </td>
                                  <td className="py-2.5 pl-2.5 pr-4 text-right font-semibold tabular-nums text-[#23281E] dark:text-[#F5F2EB]">
                                    {formatCurrency(order.total)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {unassignedNotebookOrders.length > 0 && onUpdateSale && (
                      <div className="px-4 py-3 bg-[#FAF7F1] dark:bg-[#1B1E17] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                        <span className="text-[#5C6055] dark:text-[#A4A89C]">
                          {unassignedNotebookOrders.length} unassigned notebook{' '}
                          {unassignedNotebookOrders.length === 1 ? 'entry' : 'entries'} found.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            unassignedNotebookOrders.forEach((o) =>
                              onUpdateSale({
                                ...o,
                                notebookId: selectedNotebook.code,
                                pageNumber: o.pageNumber ?? 1,
                              })
                            );
                            setNotice(
                              `Linked ${unassignedNotebookOrders.length} entries to ${selectedNotebook.code}.`
                            );
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-[#9B7849] hover:text-[#7A5D30] dark:text-[#D4AE78] cursor-pointer"
                        >
                          <Link2 className="h-3.5 w-3.5" />
                          <span>Link all to {selectedNotebook.code}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: Fast Sticky Entry & Page Checksum */}
                {detailTab === 'encode' && (
                  <div className="p-4 sm:p-5 space-y-4">
                    {selectedNotebook.status === 'Reconciled' ? (
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-[#C6DEC8] bg-[#EEF6EF] dark:border-[#2D4A32] dark:bg-[#1A2B1D] p-4 text-[12.5px] text-[#2E5A36] dark:text-[#7BC488]">
                        <span>
                          <strong>{selectedNotebook.code}</strong> is locked as Reconciled.
                        </span>
                        <button
                          type="button"
                          onClick={() => setDetailTab('validate')}
                          className="font-semibold underline underline-offset-2 cursor-pointer"
                        >
                          Unlock in Validate &amp; Lock
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* Sticky Date & Page Row */}
                        <div className="flex flex-wrap items-center gap-3 pb-3 border-b border-[#EFEAE0] dark:border-[#272B22]">
                          <div className="flex items-center gap-2">
                            <label className="text-[12px] font-medium text-[#6E7166] dark:text-[#9A9E92]">
                              Date
                            </label>
                            <input
                              type="date"
                              value={stickyDate}
                              onChange={(e) => setStickyDate(e.target.value)}
                              className="rounded-lg border border-[#DDD6C7] bg-white px-2.5 py-1.5 text-[12.5px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <label className="text-[12px] font-medium text-[#6E7166] dark:text-[#9A9E92]">
                              Page
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={selectedNotebook.totalPages}
                              value={stickyPage}
                              onChange={(e) => setStickyPage(e.target.value)}
                              className="w-20 rounded-lg border border-[#DDD6C7] bg-white px-2.5 py-1.5 font-mono text-[12.5px] font-semibold text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                            />
                            <button
                              type="button"
                              onClick={handleAdvancePage}
                              className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-2.5 py-1.5 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] cursor-pointer"
                            >
                              Next +1
                            </button>
                          </div>
                        </div>

                        {/* Single-Row Keyboard Entry */}
                        <form
                          onSubmit={handleFastPageEntrySubmit}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                        >
                          <div className="sm:col-span-5">
                            <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1">
                              Item or Code (LUMP-DRW for ★ drawer)
                            </label>
                            <input
                              ref={itemInputRef}
                              type="text"
                              list="notebook-catalog-items"
                              required
                              value={entryItemQuery}
                              onChange={(e) => handleItemQueryChange(e.target.value)}
                              placeholder="e.g., CR-BEV-101"
                              className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12.5px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                            />
                            <datalist id="notebook-catalog-items">
                              <option value="LUMP-DRW">Unlisted Drawer Cash (★)</option>
                              {inventory.map((item) => (
                                <option key={item.id} value={item.sku}>
                                  {item.name}
                                </option>
                              ))}
                            </datalist>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1">
                              Qty
                            </label>
                            <input
                              type="number"
                              min={1}
                              required
                              value={entryQty}
                              onChange={(e) => setEntryQty(e.target.value)}
                              className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12.5px] tabular-nums text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11.5px] font-medium text-[#5C6055] dark:text-[#A4A89C] mb-1">
                              Unit Price
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              required
                              value={entryUnitPrice}
                              onChange={(e) => setEntryUnitPrice(e.target.value)}
                              placeholder="0.00"
                              className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12.5px] tabular-nums text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                            />
                          </div>

                          <div className="sm:col-span-3 flex items-center gap-2">
                            <select
                              value={entryPayment}
                              onChange={(e) => setEntryPayment(e.target.value as PosPaymentMethod)}
                              aria-label="Payment method"
                              className="w-20 rounded-lg border border-[#DDD6C7] bg-white px-2 py-2 text-[12px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                            >
                              <option value="Cash">Cash</option>
                              <option value="Card">Card</option>
                              <option value="Transfer">Transfer</option>
                            </select>
                            <button
                              type="submit"
                              className="flex-1 rounded-lg bg-[#2C3327] px-3 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] whitespace-nowrap cursor-pointer"
                            >
                              Add
                            </button>
                          </div>
                        </form>

                        {/* Compact Page Total Check Row */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#EFEAE0] dark:border-[#272B22]">
                          <div className="text-[12.5px] text-[#5C6055] dark:text-[#A4A89C] tabular-nums">
                            Page {activePageNum} Entered Total:{' '}
                            <span className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                              {formatCurrency(currentPageSum)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={handwrittenPageTotal}
                              onChange={(e) => setHandwrittenPageTotal(e.target.value)}
                              placeholder="Handwritten page total..."
                              className="w-48 rounded-lg border border-[#DDD6C7] bg-white px-3 py-1.5 text-[12.5px] tabular-nums text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                            />

                            {checksumDiff !== null && (
                              <span
                                className={`inline-flex items-center gap-1.5 text-[12px] font-semibold tabular-nums ${
                                  Math.abs(checksumDiff) < 0.01
                                    ? 'text-[#2E5A36] dark:text-[#7BC488]'
                                    : 'text-[#B91C1C] dark:text-[#F1B8B3]'
                                }`}
                              >
                                {Math.abs(checksumDiff) < 0.01 ? (
                                  <>
                                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                                    <span>Exact match</span>
                                  </>
                                ) : (
                                  <>
                                    <AlertTriangle className="h-4 w-4 shrink-0" />
                                    <span>
                                      Off by {checksumDiff > 0 ? '+' : ''}
                                      {formatCurrency(checksumDiff)}
                                    </span>
                                  </>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* TAB 3: Validate & Lock */}
                {detailTab === 'validate' && lintReport && (
                  <div className="p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-[12.5px] text-[#5C6055] dark:text-[#A4A89C]">
                        Checked {lintReport.checkedEntries} linked records against{' '}
                        <span className="tabular-nums">
                          {selectedNotebook.startDate} – {selectedNotebook.endDate}
                        </span>{' '}
                        and product catalog.
                      </p>

                      {selectedNotebook.status === 'Reconciled' ? (
                        <button
                          type="button"
                          onClick={handleUnlockNotebook}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-white px-3.5 py-2 text-[12px] font-semibold text-[#2C3327] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] cursor-pointer"
                        >
                          <Unlock className="h-3.5 w-3.5" />
                          <span>Unlock</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={lintReport.errorCount > 0}
                          onClick={handleLockReconcile}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E5A36] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#24482B] disabled:opacity-45 dark:bg-[#4E8C59] dark:hover:bg-[#3F7749] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>Lock as Reconciled</span>
                        </button>
                      )}
                    </div>

                    {lintReport.issues.length === 0 ? (
                      <div className="flex items-center gap-2 rounded-lg border border-[#C6DEC8] bg-[#EEF6EF] dark:border-[#2D4A32] dark:bg-[#1A2B1D] px-3.5 py-3 text-[12.5px] font-medium text-[#2E5A36] dark:text-[#7BC488]">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>All checks passed — ready to lock and sign the cover.</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {lintReport.issues.map((issue) => (
                          <div
                            key={issue.id}
                            className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-[12px] ${
                              issue.severity === 'error'
                                ? 'border-[#E5C9C5] bg-[#FDF7F6] text-[#B91C1C] dark:border-[#7A3832] dark:bg-[#2D1A18] dark:text-[#F1B8B3]'
                                : 'border-[#E6D9BE] bg-[#FAF6EC] text-[#7A5D30] dark:border-[#493D22] dark:bg-[#221D13] dark:text-[#E0B75E]'
                            }`}
                          >
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                            <span>
                              {issue.pageNumber ? `[P.${issue.pageNumber}] ` : ''}
                              {issue.message}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {selectedNotebook.verifiedDate && (
                      <div className="pt-2 border-t border-[#EFEAE0] dark:border-[#272B22] text-[12px] text-[#6E7166] dark:text-[#9A9E92]">
                        Cover Sign-Off:{' '}
                        <span className="font-mono font-medium text-[#23281E] dark:text-[#F5F2EB]">
                          ENTERED &amp; VERIFIED [{selectedNotebook.verifiedDate}] ·{' '}
                          {selectedNotebook.verifiedBy ?? operatorName}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create / Edit Physical Notebook Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 dark:bg-black/75 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingNotebook ? `Edit ${editingNotebook.code}` : 'New Physical Notebook'}
            className="w-full max-w-md rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6 shadow-xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0] dark:border-[#272B22]">
              <h2 className="font-serif text-[19px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                {editingNotebook ? `Edit ${editingNotebook.code}` : 'New Physical Notebook'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close notebook modal"
                className="rounded-lg p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] dark:text-[#9A9E92] dark:hover:bg-[#22261D] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNotebook} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Notebook Tag
                  </label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="NB-04"
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 font-mono text-[13px] uppercase text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Period Label
                  </label>
                  <input
                    type="text"
                    required
                    value={formPeriodLabel}
                    onChange={(e) => setFormPeriodLabel(e.target.value)}
                    placeholder="Aug–Oct 2026"
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Counter Ledger · Aug–Oct 2026"
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Pages
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={formTotalPages}
                    onChange={(e) => setFormTotalPages(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] tabular-nums text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Pages Entered
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formEncodedPages}
                    onChange={(e) => setFormEncodedPages(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] tabular-nums text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Status
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as NotebookArchiveStatus)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-2.5 py-2 text-[12.5px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  >
                    <option value="Prep">Ready</option>
                    <option value="Encoding">In Progress</option>
                    <option value="Validated">Checked</option>
                    <option value="Reconciled">Locked</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                  Storage Location
                </label>
                <input
                  type="text"
                  required
                  value={formStorage}
                  onChange={(e) => setFormStorage(e.target.value)}
                  placeholder="Sealed Storage Bin A · Shelf 2"
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#EFEAE0] dark:border-[#272B22]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] cursor-pointer"
                >
                  {editingNotebook ? 'Save' : 'Create & Generate QR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Physical Notebook QR Scanner Modal */}
      <QrScannerModal
        open={scannerOpen}
        contextTitle="Scan Physical Notebook QR"
        helperText="Scan a notebook cover sticker or enter its code (e.g., NB-01)."
        placeholder="e.g., NB-01"
        suggestions={notebooks.slice(0, 4).map((nb) => ({
          code: nb.code,
          label: `${nb.code} · ${nb.periodLabel}`,
        }))}
        onClose={() => setScannerOpen(false)}
        onScanCode={(raw) => {
          const found = parseNotebookCodeFromScan(raw, notebooks);
          if (!found) {
            return {
              ok: false,
              message: `No notebook matches "${raw.trim()}".`,
            };
          }
          setSelectedId(found.id);
          setDetailTab('entries');
          setNotice(`Opened ${found.code} (${found.periodLabel}).`);
          return {
            ok: true,
            message: `Opened ${found.code}`,
            autoClose: true,
          };
        }}
      />
    </div>
  );
};
