import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  BookOpen,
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
  PosPaymentMethod,
  SaleRecord,
} from '../types';
import {
  buildNotebookQrPayload,
  computeNotebookStats,
  downloadAllNotebookStickersPdf,
  downloadNotebookBinderPdf,
  downloadNotebookStickerPng,
  generateNotebookQrDataUrl,
  getSaleAmount,
  getSaleDateIso,
  getSaleNotebookCode,
  getSalePageNumber,
  lintNotebookEntries,
  parseNotebookCodeFromScan,
} from '../utils/notebookQr';
import { formatCurrency, formatNumber } from '../utils/format';
import { QrScannerModal } from './QrScannerModal';
import { SalesNotebookActionModal } from './SalesNotebookActionModal';

interface NotebookArchiveQrSystemProps {
  storeName: string;
  operatorName: string;
  notebooks: NotebookArchive[];
  sales: SaleRecord[];
  inventory: InventoryItem[];
  initialNotebookCode?: string | null;
  onClose: () => void;
  onFilterLedgerByNotebook?: (notebookCode: string) => void;
  onSelectNotebook?: (notebookId: string) => void;
  onAddNotebook: (nb: Omit<NotebookArchive, 'id' | 'createdAt'>) => Promise<NotebookArchive | void> | void;
  onUpdateNotebook: (nb: NotebookArchive) => void;
  onDeleteNotebook: (id: string) => void;
  onAddSale?: (sale: Omit<SaleRecord, 'id'>, deductInventory: boolean) => void | Promise<void>;
  onUpdateSale?: (sale: SaleRecord) => void | Promise<void>;
  onVoidSale?: (saleId: string, notebookCode: string) => void | Promise<void>;
  onImportSalesToNotebooks?: (saleIds: string[], notebookIds: string[]) => Promise<{ sales: SaleRecord[]; importedCount: number; skipped: Array<{ orderNumber: string; notebookCode: string; reason: string }> }>;
  onTransferSalesToNotebook?: (saleIds: string[], targetNotebookId: string) => Promise<{ sales: SaleRecord[]; transferredCount: number; skipped: Array<{ orderNumber: string; reason: string }> }>;
}

type DetailTab = 'entries' | 'encode' | 'validate';

const STATUS_STYLE: Record<NotebookArchiveStatus, string> = {
  Prep: 'text-[#6E7166]',
  Encoding: 'text-[#A16207]',
  Validated: 'text-[#1D4ED8]',
  Reconciled: 'text-[#2E5A36]',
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
  sales,
  inventory,
  initialNotebookCode,
  onClose,
  onFilterLedgerByNotebook,
  onSelectNotebook,
  onAddNotebook,
  onUpdateNotebook,
  onDeleteNotebook,
  onAddSale,
  onUpdateSale,
  onVoidSale,
  onImportSalesToNotebooks,
  onTransferSalesToNotebook,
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
  const [saleToVoid, setSaleToVoid] = useState<SaleRecord | null>(null);
  const [voidingSale, setVoidingSale] = useState(false);
  const [voidError, setVoidError] = useState('');
  const [exporting, setExporting] = useState<'png' | 'pdf' | 'all' | null>(null);
  const [nbMenuOpen, setNbMenuOpen] = useState(false);
  const nbMenuRef = useRef<HTMLDivElement | null>(null);
  const [selectedSaleIds, setSelectedSaleIds] = useState<string[]>([]);
  const [notebookActionMode, setNotebookActionMode] = useState<'import' | 'transfer' | null>(null);
  const [notebookActionBusy, setNotebookActionBusy] = useState(false);
  const [notebookActionError, setNotebookActionError] = useState('');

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

  useEffect(() => {
    if (selectedNotebook) onSelectNotebook?.(selectedNotebook.id);
  }, [selectedNotebook?.id]);

  const salesByNotebookCode = useMemo(() => {
    const map = new Map<string, SaleRecord[]>();
    notebooks.forEach((notebook) => {
      map.set(notebook.id, sales.filter((sale) => {
        const metadataId = typeof sale.extraMetadata?.notebookId === 'string' ? sale.extraMetadata.notebookId : '';
        if (metadataId && notebooks.some((candidate) => candidate.id === metadataId)) return metadataId === notebook.id;
        return getSaleNotebookCode(sale)?.toUpperCase() === notebook.code.toUpperCase();
      }));
    });
    return map;
  }, [notebooks, sales]);

  const statsByCode = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeNotebookStats>>();
    notebooks.forEach((nb) => {
      const linked = salesByNotebookCode.get(nb.id) ?? [];
      map.set(nb.code, computeNotebookStats(linked));
    });
    return map;
  }, [notebooks, salesByNotebookCode]);

  const linkedSales = useMemo(() => {
    if (!selectedNotebook) return [];
    const list = salesByNotebookCode.get(selectedNotebook.id) ?? [];
    return [...list].sort(
      (a, b) =>
        (getSalePageNumber(b) ?? 0) - (getSalePageNumber(a) ?? 0) ||
        getSaleDateIso(b).localeCompare(getSaleDateIso(a))
    );
  }, [selectedNotebook, salesByNotebookCode]);

  const unassignedNotebookSales = useMemo(
    () =>
      sales.filter(
        (s) =>
          (s.recordSource === 'NOTEBOOK_ARCHIVE' || s.orderNumber.startsWith('NB-')) &&
          !getSaleNotebookCode(s)
      ),
    [sales]
  );

  const selectedStats = useMemo(() => computeNotebookStats(linkedSales), [linkedSales]);

  const lintReport = useMemo(() => {
    if (!selectedNotebook) return null;
    return lintNotebookEntries(selectedNotebook, linkedSales, inventory);
  }, [selectedNotebook, linkedSales, inventory]);

  useEffect(() => {
    if (!selectedNotebook) return;
    setStickyDate(selectedNotebook.endDate || selectedNotebook.startDate);
    setStickyPage(String(Math.max(1, selectedNotebook.encodedPages || 1)));
    setHandwrittenPageTotal('');
    setNbMenuOpen(false);
    setSelectedSaleIds([]);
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
  const currentPageSales = useMemo(
    () => linkedSales.filter((s) => getSalePageNumber(s) === activePageNum),
    [linkedSales, activePageNum]
  );
  const currentPageSum = useMemo(
    () => currentPageSales.reduce((sum, s) => sum + getSaleAmount(s), 0),
    [currentPageSales]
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
      const suggested = exact.unitPrice ?? Number((exact.unitCost * 1.4).toFixed(2));
      setEntryUnitPrice(suggested.toFixed(2));
    }
  };

  const handleFastPageEntrySubmit = async (e: React.FormEvent) => {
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
        (matchedCatalogItem
          ? matchedCatalogItem.unitPrice ?? Number((matchedCatalogItem.unitCost * 1.4).toFixed(2))
          : 0)
    );
    if (price <= 0) {
      setNotice('Enter a unit price greater than 0.');
      return;
    }

    const dateIso = stickyDate || selectedNotebook.startDate;
    const orderNumber = `${selectedNotebook.code}-P${String(activePageNum).padStart(3, '0')}-${String(
      currentPageSales.length + 1
    ).padStart(2, '0')}`;

    await onAddSale(
      {
        orderNumber,
        customerName: `${selectedNotebook.code} · Page ${activePageNum}`,
        channel: 'In-Store',
        inventoryItemId: matchedCatalogItem?.id,
        itemName,
        sku,
        quantity: qty,
        unitPrice: price,
        status: 'COMPLETED',
        date: dateIso,
        notes: `Payment: ${entryPayment} · Encoded by ${operatorName}`,
        recordSource: 'NOTEBOOK_ARCHIVE',
        deductStock: false,
        extraMetadata: {
          notebookId: selectedNotebook.id,
          notebookCode: selectedNotebook.code,
          pageNumber: activePageNum,
          paymentMethod: entryPayment,
        },
      },
      false
    );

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

  const handleVoidNotebookEntry = async () => {
    if (!saleToVoid || !selectedNotebook || !onVoidSale) return;
    setVoidingSale(true);
    setVoidError('');
    try {
      await onVoidSale(saleToVoid.id, selectedNotebook.code);
      setNotice(`Voided ${saleToVoid.orderNumber} in ${selectedNotebook.code}.`);
      setSaleToVoid(null);
    } catch (error) {
      setVoidError(error instanceof Error ? error.message : 'Could not void this notebook sale.');
    } finally {
      setVoidingSale(false);
    }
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

  const handleSaveNotebook = async (e: React.FormEvent) => {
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
      try {
        const created = await onAddNotebook({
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
        if (created) { setSelectedId(created.id); onSelectNotebook?.(created.id); }
        setNotice(`Registered ${cleanCode} with QR code and Documents folder.`);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : 'Could not create the notebook and its folder.');
        return;
      }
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
        linkedSales,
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
    <div className="space-y-4 sm:space-y-5">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => { if (selectedNotebook) onSelectNotebook?.(selectedNotebook.id); onClose(); }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Sales</span>
          </button>

          <h1 className="font-serif text-[22px] sm:text-[25px] font-semibold tracking-tight text-[#23281E] truncate">
            Sales Notebook
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 text-[#9B7849]" />
            <span>Scan QR</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
          className="flex items-center justify-between gap-3 rounded-lg border border-[#D4CBB9] bg-[#FCFBF8] px-4 py-2.5 text-[12.5px] text-[#2C3327]"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <Check className="h-4 w-4 text-[#2E5A36] shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11.5px] font-medium text-[#6E7166] hover:text-[#23281E] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        <aside className="lg:col-span-4 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#EFEAE0] px-4 py-3">
            <h2 className="text-[13px] font-semibold text-[#23281E]">
              Notebooks ({notebooks.length})
            </h2>
            <button
              type="button"
              disabled={notebooks.length === 0 || exporting !== null}
              onClick={handlePrintAllLabels}
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#6E7166] hover:text-[#23281E] disabled:opacity-45 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{exporting === 'all' ? 'Building…' : 'Print all PDF'}</span>
            </button>
          </div>

          {notebooks.length === 0 ? (
            <div className="p-6 text-center text-[12.5px] text-[#6E7166]">
              Register a physical notebook to generate its cover QR code.
            </div>
          ) : (
            <div className="divide-y divide-[#EFEAE0]">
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
                    onClick={() => { setSelectedId(nb.id); onSelectNotebook?.(nb.id); }}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      active ? 'bg-[#F3EDE0]' : 'hover:bg-[#F8F5EE]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] text-[#23281E]">
                        <span className="font-mono font-bold">{nb.code}</span>
                        <span className="mx-1.5 text-[#B4AEA0]">·</span>
                        <span className="font-medium text-[#5C6055]">{nb.periodLabel}</span>
                      </span>
                      <span className={`text-[11.5px] font-semibold shrink-0 ${STATUS_STYLE[nb.status]}`}>
                        {STATUS_LABEL[nb.status]}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center gap-3">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#E6E0D3]">
                        <div
                          className="h-full rounded-full bg-[#2C3327]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[11.5px] text-[#6E7166] tabular-nums shrink-0">
                        {nb.encodedPages}/{nb.totalPages}p · {formatCurrency(st?.totalRevenue ?? 0)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        <div className="lg:col-span-8 space-y-4">
          {!selectedNotebook ? (
            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-10 text-center text-[13px] text-[#6E7166]">
              Select or create a notebook to inspect its QR code and linked entries.
            </div>
          ) : (
            <>
              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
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

                  <div className="flex-1 min-w-0 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#6E7166]">
                          <span className="font-mono font-semibold text-[#23281E]">
                            {selectedNotebook.code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{selectedNotebook.periodLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-semibold ${STATUS_STYLE[selectedNotebook.status]}`}>
                            {STATUS_LABEL[selectedNotebook.status]}
                          </span>
                        </div>
                        <h2 className="mt-1 font-serif text-[20px] font-semibold text-[#23281E] leading-snug truncate">
                          {selectedNotebook.title}
                        </h2>
                      </div>

                      <div ref={nbMenuRef} className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() => setNbMenuOpen((v) => !v)}
                          aria-label="Notebook options"
                          className="rounded-lg border border-[#DDD6C7] bg-white p-2 text-[#5C6055] hover:bg-[#EFEAE0] hover:text-[#23281E] cursor-pointer"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>

                        {nbMenuOpen && (
                          <div className="absolute right-0 mt-1.5 z-30 w-48 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] py-1.5 shadow-lg">
                            <button
                              type="button"
                              onClick={() => {
                                setNbMenuOpen(false);
                                openEditModal(selectedNotebook);
                              }}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[#23281E] hover:bg-[#F5F1E8] cursor-pointer"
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
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[#23281E] hover:bg-[#F5F1E8] cursor-pointer"
                              >
                                <Filter className="h-3.5 w-3.5 text-[#6E7166]" />
                                <span>View in Sales Ledger</span>
                              </button>
                            )}

                            <div className="my-1 border-t border-[#EFEAE0]" />
                            <button
                              type="button"
                              onClick={() => {
                                setNbMenuOpen(false);
                                onDeleteNotebook(selectedNotebook.id);
                                setNotice(`Removed ${selectedNotebook.code}.`);
                              }}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[#B91C1C] hover:bg-[#FDF7F6] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete Notebook</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[#5C6055] tabular-nums">
                      <span>
                        {selectedNotebook.startDate} to {selectedNotebook.endDate}
                      </span>
                      <span aria-hidden="true" className="text-[#C8C2B4]">
                        ·
                      </span>
                      <span>
                        {selectedNotebook.encodedPages}/{selectedNotebook.totalPages} pages
                      </span>
                      <span aria-hidden="true" className="text-[#C8C2B4]">
                        ·
                      </span>
                      <span className="font-semibold text-[#23281E]">
                        {formatCurrency(selectedStats.totalRevenue)}
                      </span>
                      <span aria-hidden="true" className="text-[#C8C2B4]">
                        ·
                      </span>
                      <span className="truncate">{selectedNotebook.storageLocation}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={exporting !== null}
                        onClick={handleExportBinderPdf}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2C3327] px-3.5 py-1.5 text-[12px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        <span>{exporting === 'pdf' ? 'Building PDF…' : 'Binder PDF'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={exporting !== null}
                        onClick={handleExportStickerPng}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-white px-3 py-1.5 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <FileImage className="h-3.5 w-3.5 text-[#9B7849]" />
                        <span>{exporting === 'png' ? 'Rendering…' : 'Sticker PNG'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-white px-3 py-1.5 text-[12px] font-medium text-[#5C6055] hover:text-[#23281E] hover:bg-[#EFEAE0] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {copiedCode === selectedNotebook.code ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#2E5A36]" />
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

              <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] px-4 py-3">
                  <div
                    role="tablist"
                    aria-label="Notebook workspace sections"
                    className="flex items-center gap-1 rounded-lg bg-[#EAE4D7] p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={detailTab === 'entries'}
                      onClick={() => setDetailTab('entries')}
                      className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        detailTab === 'entries'
                          ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs'
                          : 'text-[#6E7166] hover:text-[#23281E]'
                      }`}
                    >
                      Sales ({linkedSales.length})
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={detailTab === 'encode'}
                      onClick={() => setDetailTab('encode')}
                      className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        detailTab === 'encode'
                          ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs'
                          : 'text-[#6E7166] hover:text-[#23281E]'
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
                          ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs'
                          : 'text-[#6E7166] hover:text-[#23281E]'
                      }`}
                    >
                      Validate &amp; Lock
                    </button>
                  </div>

                  {selectedNotebook.verifiedDate && (
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#2E5A36]">
                      <Lock className="h-3.5 w-3.5" />
                      <span>Verified {selectedNotebook.verifiedDate}</span>
                    </span>
                  )}
                </div>

                {detailTab === 'entries' && (
                  <div className="divide-y divide-[#EFEAE0]">
                    {selectedSaleIds.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F8F5EE] px-4 py-2.5 text-[12px]">
                        <span className="font-medium text-[#5C6055]">
                          {selectedSaleIds.length} {selectedSaleIds.length === 1 ? 'entry' : 'entries'} selected
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          {onTransferSalesToNotebook && (
                            <button
                              type="button"
                              disabled={selectedNotebook.status === 'Reconciled' || notebooks.length < 2 || notebookActionBusy}
                              onClick={() => {
                                setNotebookActionError('');
                                setNotebookActionMode('transfer');
                              }}
                              title={selectedNotebook.status === 'Reconciled' ? 'Unlock this notebook before transferring entries' : undefined}
                              className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6C7] bg-white px-2.5 py-1.5 font-medium text-[#2C3327] hover:bg-[#EFEAE0] disabled:opacity-50"
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5" />
                              Transfer to Notebook
                            </button>
                          )}
                          {onImportSalesToNotebooks && (
                            <button
                              type="button"
                              disabled={notebooks.length === 0 || notebookActionBusy}
                              onClick={() => {
                                setNotebookActionError('');
                                setNotebookActionMode('import');
                              }}
                              className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6C7] bg-white px-2.5 py-1.5 font-medium text-[#2C3327] hover:bg-[#EFEAE0] disabled:opacity-50"
                            >
                              <BookOpen className="h-3.5 w-3.5" />
                              Import to Notebook(s)
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={notebookActionBusy}
                            onClick={() => setSelectedSaleIds([])}
                            className="px-2 py-1 text-[#6E7166] hover:text-[#23281E] disabled:opacity-50"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                    )}
                    {linkedSales.length === 0 ? (
                      <div className="py-10 px-6 text-center space-y-2.5">
                        <p className="text-[13px] font-medium text-[#23281E]">
                          No entries linked to {selectedNotebook.code} yet
                        </p>
                        <button
                          type="button"
                          onClick={() => setDetailTab('encode')}
                          className="rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] cursor-pointer"
                        >
                          Start Fast Entry
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] text-[11.5px] font-semibold text-[#5C6055]">
                              <th className="py-2.5 pl-4 pr-2 w-8">
                                <input
                                  type="checkbox"
                                  aria-label={`Select all entries in ${selectedNotebook.code}`}
                                  checked={linkedSales.length > 0 && linkedSales.every((s) => selectedSaleIds.includes(s.id))}
                                  onChange={(e) => {
                                    setSelectedSaleIds(e.target.checked ? linkedSales.map((s) => s.id) : []);
                                  }}
                                />
                              </th>
                              <th className="py-2.5 px-2">Page</th>
                              <th className="py-2.5 px-2.5">Order #</th>
                              <th className="py-2.5 px-2.5">Date</th>
                              <th className="py-2.5 px-2.5">Item</th>
                              <th className="py-2.5 px-2.5 text-right">Qty</th>
                              <th className="py-2.5 px-2.5 text-right">Total</th>
                              {onVoidSale && <th className="py-2.5 pl-2.5 pr-4 text-right">Action</th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EFEAE0] text-[12.5px]">
                            {linkedSales.map((sale) => {
                              const pageNum = getSalePageNumber(sale);
                              const isSelected = selectedSaleIds.includes(sale.id);
                              return (
                                <tr key={sale.id} className={`hover:bg-[#F8F5EE]/70 ${isSelected ? 'bg-[#EEF2EA]/50' : ''}`}>
                                  <td className="py-2.5 pl-4 pr-2">
                                    <input
                                      type="checkbox"
                                      aria-label={`Select ${sale.orderNumber || sale.id}`}
                                      checked={isSelected}
                                      onChange={(e) => {
                                        const orderKey = typeof sale.extraMetadata?.orderGroupId === 'string' ? sale.extraMetadata.orderGroupId : sale.orderNumber;
                                        const groupIds = linkedSales
                                          .filter((candidate) => (typeof candidate.extraMetadata?.orderGroupId === 'string' ? candidate.extraMetadata.orderGroupId : candidate.orderNumber) === orderKey)
                                          .map((candidate) => candidate.id);
                                        setSelectedSaleIds((prev) =>
                                          e.target.checked
                                            ? [...new Set([...prev, ...groupIds])]
                                            : prev.filter((id) => !groupIds.includes(id))
                                        );
                                      }}
                                    />
                                  </td>
                                  <td className="py-2.5 px-2 font-mono text-[12px] font-semibold text-[#9B7849] whitespace-nowrap">
                                    {pageNum ? `P.${pageNum}` : '—'}
                                  </td>
                                  <td className="py-2.5 px-2.5 font-mono text-[12px] text-[#23281E] whitespace-nowrap">
                                    {sale.orderNumber || sale.id}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-[#5C6055] tabular-nums whitespace-nowrap">
                                    {getSaleDateIso(sale)}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-[#23281E] max-w-[260px] truncate">
                                    {sale.itemName}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-right tabular-nums text-[#6E7166]">
                                    {formatNumber(sale.quantity)}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-right font-semibold tabular-nums text-[#23281E]">
                                    {formatCurrency(getSaleAmount(sale))}
                                  </td>
                                  {onVoidSale && <td className="py-2.5 pl-2.5 pr-4 text-right">{sale.status === 'VOIDED' ? <span className="text-[10px] font-semibold uppercase tracking-wide text-[#8C3A2B]">Voided</span> : selectedNotebook.status === 'Reconciled' ? <span className="text-[10px] font-semibold uppercase tracking-wide text-[#6E7166]">Locked</span> : <button type="button" onClick={() => { setVoidError(''); setSaleToVoid(sale); }} aria-label={`Void ${sale.orderNumber} in ${selectedNotebook.code}`} className="rounded-md border border-[#E8C9C3] px-2 py-1 text-[10.5px] font-semibold text-[#8C3A2B] hover:bg-[#F9ECE9]">Void</button>}</td>}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {unassignedNotebookSales.length > 0 && onUpdateSale && (
                      <div className="px-4 py-3 bg-[#FAF7F1] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                        <span className="text-[#5C6055]">
                          {unassignedNotebookSales.length} unassigned notebook{' '}
                          {unassignedNotebookSales.length === 1 ? 'entry' : 'entries'} found.
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await Promise.all(
                              unassignedNotebookSales.map((s) =>
                                onUpdateSale({
                                  ...s,
                                  extraMetadata: {
                                    ...(s.extraMetadata ?? {}),
                                    notebookId: selectedNotebook.id,
                                    notebookCode: selectedNotebook.code,
                                    pageNumber: getSalePageNumber(s) ?? 1,
                                  },
                                })
                              )
                            );
                            setNotice(
                              `Linked ${unassignedNotebookSales.length} entries to ${selectedNotebook.code}.`
                            );
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-[#9B7849] hover:text-[#7A5D30] cursor-pointer"
                        >
                          <Link2 className="h-3.5 w-3.5" />
                          <span>Link all to {selectedNotebook.code}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {detailTab === 'encode' && (
                  <div className="p-4 sm:p-5 space-y-4">
                    {selectedNotebook.status === 'Reconciled' ? (
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-[#C6DEC8] bg-[#EEF6EF] p-4 text-[12.5px] text-[#2E5A36]">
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
                        <div className="flex flex-wrap items-center gap-3 pb-3 border-b border-[#EFEAE0]">
                          <div className="flex items-center gap-2">
                            <label className="text-[12px] font-medium text-[#6E7166]">Date</label>
                            <input
                              type="date"
                              value={stickyDate}
                              onChange={(e) => setStickyDate(e.target.value)}
                              className="rounded-lg border border-[#DDD6C7] bg-white px-2.5 py-1.5 text-[12.5px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <label className="text-[12px] font-medium text-[#6E7166]">Page</label>
                            <input
                              type="number"
                              min={1}
                              max={selectedNotebook.totalPages}
                              value={stickyPage}
                              onChange={(e) => setStickyPage(e.target.value)}
                              className="w-20 rounded-lg border border-[#DDD6C7] bg-white px-2.5 py-1.5 font-mono text-[12.5px] font-semibold text-[#23281E] focus:border-[#B89260] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={handleAdvancePage}
                              className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-2.5 py-1.5 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] cursor-pointer"
                            >
                              Next +1
                            </button>
                          </div>
                        </div>

                        <form
                          onSubmit={(e) => void handleFastPageEntrySubmit(e)}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                        >
                          <div className="sm:col-span-5">
                            <label className="block text-[11.5px] font-medium text-[#5C6055] mb-1">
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
                              className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12.5px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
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
                            <label className="block text-[11.5px] font-medium text-[#5C6055] mb-1">
                              Qty
                            </label>
                            <input
                              type="number"
                              min={1}
                              required
                              value={entryQty}
                              onChange={(e) => setEntryQty(e.target.value)}
                              className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12.5px] tabular-nums text-[#23281E] focus:border-[#B89260] focus:outline-none"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11.5px] font-medium text-[#5C6055] mb-1">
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
                              className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12.5px] tabular-nums text-[#23281E] focus:border-[#B89260] focus:outline-none"
                            />
                          </div>

                          <div className="sm:col-span-3 flex items-center gap-2">
                            <select
                              value={entryPayment}
                              onChange={(e) => setEntryPayment(e.target.value as PosPaymentMethod)}
                              aria-label="Payment method"
                              className="w-20 rounded-lg border border-[#DDD6C7] bg-white px-2 py-2 text-[12px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                            >
                              <option value="Cash">Cash</option>
                              <option value="Card">Card</option>
                              <option value="Transfer">Transfer</option>
                            </select>
                            <button
                              type="submit"
                              className="flex-1 rounded-lg bg-[#2C3327] px-3 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] whitespace-nowrap cursor-pointer"
                            >
                              Add
                            </button>
                          </div>
                        </form>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#EFEAE0]">
                          <div className="text-[12.5px] text-[#5C6055] tabular-nums">
                            Page {activePageNum} Entered Total:{' '}
                            <span className="font-semibold text-[#23281E]">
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
                              className="w-48 rounded-lg border border-[#DDD6C7] bg-white px-3 py-1.5 text-[12.5px] tabular-nums text-[#23281E] focus:border-[#B89260] focus:outline-none"
                            />

                            {checksumDiff !== null && (
                              <span
                                className={`inline-flex items-center gap-1.5 text-[12px] font-semibold tabular-nums ${
                                  Math.abs(checksumDiff) < 0.01 ? 'text-[#2E5A36]' : 'text-[#B91C1C]'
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

                {detailTab === 'validate' && lintReport && (
                  <div className="p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-[12.5px] text-[#5C6055]">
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
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-white px-3.5 py-2 text-[12px] font-semibold text-[#2C3327] hover:bg-[#EFEAE0] cursor-pointer"
                        >
                          <Unlock className="h-3.5 w-3.5" />
                          <span>Unlock</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={lintReport.errorCount > 0}
                          onClick={handleLockReconcile}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E5A36] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#24482B] disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>Lock as Reconciled</span>
                        </button>
                      )}
                    </div>

                    {lintReport.issues.length === 0 ? (
                      <div className="flex items-center gap-2 rounded-lg border border-[#C6DEC8] bg-[#EEF6EF] px-3.5 py-3 text-[12.5px] font-medium text-[#2E5A36]">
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
                                ? 'border-[#E5C9C5] bg-[#FDF7F6] text-[#B91C1C]'
                                : 'border-[#E6D9BE] bg-[#FAF6EC] text-[#7A5D30]'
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
                      <div className="pt-2 border-t border-[#EFEAE0] text-[12px] text-[#6E7166]">
                        Cover Sign-Off:{' '}
                        <span className="font-mono font-medium text-[#23281E]">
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingNotebook ? `Edit ${editingNotebook.code}` : 'New Physical Notebook'}
            className="w-full max-w-md rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6 shadow-xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0]">
              <h2 className="font-serif text-[19px] font-semibold text-[#23281E]">
                {editingNotebook ? `Edit ${editingNotebook.code}` : 'New Physical Notebook'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close notebook modal"
                className="rounded-lg p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNotebook} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    Notebook Tag
                  </label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="NB-04"
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 font-mono text-[13px] uppercase text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    Period Label
                  </label>
                  <input
                    type="text"
                    required
                    value={formPeriodLabel}
                    onChange={(e) => setFormPeriodLabel(e.target.value)}
                    placeholder="Aug–Oct 2026"
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#5C6055] mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Counter Ledger · Aug–Oct 2026"
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    Pages
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={formTotalPages}
                    onChange={(e) => setFormTotalPages(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] tabular-nums text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    Pages Entered
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formEncodedPages}
                    onChange={(e) => setFormEncodedPages(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] tabular-nums text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    Status
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as NotebookArchiveStatus)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-2.5 py-2 text-[12.5px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                  >
                    <option value="Prep">Ready</option>
                    <option value="Encoding">In Progress</option>
                    <option value="Validated">Checked</option>
                    <option value="Reconciled">Locked</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                  Storage Location
                </label>
                <input
                  type="text"
                  required
                  value={formStorage}
                  onChange={(e) => setFormStorage(e.target.value)}
                  placeholder="Sealed Storage Bin A · Shelf 2"
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#EFEAE0]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] cursor-pointer"
                >
                  {editingNotebook ? 'Save' : 'Create & Generate QR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
      {saleToVoid && selectedNotebook && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#1B1F17]/50 p-4 backdrop-blur-[1px]">
          <section role="dialog" aria-modal="true" aria-labelledby="void-notebook-sale-title" className="w-full max-w-md rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 shadow-xl">
            <h2 id="void-notebook-sale-title" className="font-serif text-[19px] font-semibold text-[#23281E]">Void this notebook sale?</h2>
            <p className="mt-2 text-[12.5px] leading-5 text-[#6E7166]">This will void <strong>{saleToVoid.orderNumber}</strong> in notebook <strong>{selectedNotebook.code}</strong> only. Sales in other notebooks will not be changed.</p>
            {voidError && <p role="alert" className="mt-3 rounded-lg border border-[#E8C9C3] bg-[#F9ECE9] px-3 py-2 text-[12px] text-[#8C3A2B]">{voidError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={voidingSale} onClick={() => setSaleToVoid(null)} className="rounded-lg border border-[#DDD6C7] bg-white px-3.5 py-2 text-[12px] font-medium text-[#5C6055] disabled:opacity-50">Cancel</button>
              <button type="button" disabled={voidingSale} onClick={() => void handleVoidNotebookEntry()} className="rounded-lg bg-[#8C3A2B] px-3.5 py-2 text-[12px] font-semibold text-white disabled:opacity-50">{voidingSale ? 'Voiding…' : 'Void this entry'}</button>
            </div>
          </section>
        </div>
      )}
      <SalesNotebookActionModal
        open={notebookActionMode !== null && selectedSaleIds.length > 0}
        mode={notebookActionMode ?? 'transfer'}
        notebooks={notebooks}
        selectedCount={selectedSaleIds.length}
        currentNotebookId={selectedNotebook?.id}
        busy={notebookActionBusy}
        error={notebookActionError}
        onClose={() => {
          if (!notebookActionBusy) {
            setNotebookActionMode(null);
            setNotebookActionError('');
          }
        }}
        onConfirm={async (targetNotebookIds) => {
          if (!notebookActionMode || targetNotebookIds.length === 0) return;
          setNotebookActionBusy(true);
          setNotebookActionError('');
          try {
            if (notebookActionMode === 'transfer' && onTransferSalesToNotebook) {
              const res = await onTransferSalesToNotebook(selectedSaleIds, targetNotebookIds[0]);
              const targetCode = notebooks.find((n) => n.id === targetNotebookIds[0])?.code ?? 'target notebook';
              setSelectedSaleIds([]);
              setNotebookActionMode(null);
              setNotice(`Transferred ${res.transferredCount} ${res.transferredCount === 1 ? 'entry' : 'entries'} from ${selectedNotebook?.code ?? 'notebook'} to ${targetCode}.`);
            } else if (notebookActionMode === 'import' && onImportSalesToNotebooks) {
              const res = await onImportSalesToNotebooks(selectedSaleIds, targetNotebookIds);
              setSelectedSaleIds([]);
              setNotebookActionMode(null);
              setNotice(`Imported ${res.importedCount} ${res.importedCount === 1 ? 'entry' : 'entries'} to ${targetNotebookIds.length} ${targetNotebookIds.length === 1 ? 'notebook' : 'notebooks'}.`);
            }
          } catch (error) {
            setNotebookActionError(error instanceof Error ? error.message : 'Could not complete notebook action.');
          } finally {
            setNotebookActionBusy(false);
          }
        }}
      />
    </div>
  );
};
