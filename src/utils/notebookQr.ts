import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { InventoryItem, NotebookArchive, SaleRecord } from '../types';
import { formatCurrency, formatNumber } from './format';

export interface NotebookStats {
  entryCount: number;
  totalUnits: number;
  totalRevenue: number;
  pendingCount: number;
  pendingBalance: number;
  distinctPages: number;
  highestPage: number;
}

export interface NotebookLintIssue {
  id: string;
  severity: 'error' | 'warning';
  orderReceipt?: string;
  pageNumber?: number;
  message: string;
}

export interface NotebookLintReport {
  checkedEntries: number;
  errorCount: number;
  warningCount: number;
  issues: NotebookLintIssue[];
  passed: boolean;
}

export function getSaleNotebookCode(sale: SaleRecord): string | undefined {
  const raw = sale.extraMetadata?.notebookCode ?? sale.extraMetadata?.notebookId;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined;
}

export function getSalePageNumber(sale: SaleRecord): number | undefined {
  const raw = sale.extraMetadata?.pageNumber;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === 'string') {
    const parsed = parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

export function getSaleAmount(sale: SaleRecord): number {
  return Math.max(0, sale.quantity * sale.unitPrice - (sale.discountAmount ?? 0));
}

function isSaleVoided(sale: SaleRecord): boolean {
  return sale.status === 'VOIDED' || sale.status === 'REFUNDED' || sale.status === 'Refunded';
}

function isSalePending(sale: SaleRecord): boolean {
  return ['UTANG', 'PARTIAL', 'PENDING', 'Pending', 'FOR_DELIVERY'].includes(sale.status);
}

/**
 * Generates the canonical scannable deep-link URL encoded inside each physical notebook QR code.
 */
export function buildNotebookQrPayload(code: string): string {
  const cleanCode = code.trim().toUpperCase();
  if (typeof window !== 'undefined' && window.location?.origin) {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}#/sales?nb=${encodeURIComponent(cleanCode)}`;
  }
  return `TL-NB:${cleanCode}`;
}

/**
 * Parses a scanned QR string (full URL, hash fragment, TL-NB:/HL-NB: prefix, or bare code like NB-01)
 * and resolves it to a matching notebook if present.
 */
export function parseNotebookCodeFromScan(
  raw: string,
  notebooks: NotebookArchive[]
): NotebookArchive | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  let candidate = cleaned;

  const queryMatch = cleaned.match(/[?&#]nb=([^&#\s]+)/i);
  if (queryMatch?.[1]) {
    try {
      candidate = decodeURIComponent(queryMatch[1]).trim();
    } catch {
      candidate = queryMatch[1].trim();
    }
  } else if (/^(tl|hl)-nb:/i.test(cleaned)) {
    candidate = cleaned.replace(/^(tl|hl)-nb:/i, '').trim();
  }

  const normalized = candidate.toLowerCase();
  return (
    notebooks.find(
      (nb) =>
        nb.code.toLowerCase() === normalized ||
        nb.id.toLowerCase() === normalized ||
        `${nb.code} | ${nb.periodLabel}`.toLowerCase() === normalized
    ) ?? null
  );
}

export function getSaleDateIso(sale: SaleRecord): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(sale.date)) {
    return sale.date.slice(0, 10);
  }
  const parsed = new Date(sale.date);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

export function computeNotebookStats(linkedSales: SaleRecord[]): NotebookStats {
  let totalUnits = 0;
  let totalRevenue = 0;
  let pendingCount = 0;
  let pendingBalance = 0;
  const pages = new Set<number>();
  let highestPage = 0;

  linkedSales.forEach((sale) => {
    if (isSaleVoided(sale)) return;
    const total = getSaleAmount(sale);
    totalRevenue += total;
    totalUnits += sale.quantity;
    if (isSalePending(sale)) {
      pendingCount += 1;
      pendingBalance += Math.max(0, total - (sale.amountPaid ?? 0));
    }
    const pageNumber = getSalePageNumber(sale);
    if (pageNumber) {
      pages.add(pageNumber);
      if (pageNumber > highestPage) highestPage = pageNumber;
    }
  });

  return {
    entryCount: linkedSales.length,
    totalUnits,
    totalRevenue,
    pendingCount,
    pendingBalance,
    distinctPages: pages.size,
    highestPage,
  };
}

export function lintNotebookEntries(
  notebook: NotebookArchive,
  linkedSales: SaleRecord[],
  inventory: InventoryItem[]
): NotebookLintReport {
  const issues: NotebookLintIssue[] = [];
  const catalogSkus = new Set(inventory.map((i) => i.sku.trim().toLowerCase()));
  const catalogNames = new Set(inventory.map((i) => i.name.trim().toLowerCase()));

  if (linkedSales.length === 0) {
    issues.push({
      id: 'empty-notebook',
      severity: 'warning',
      message: 'No database sales records are linked to this physical notebook yet.',
    });
  }

  linkedSales.forEach((sale) => {
    const pageNumber = getSalePageNumber(sale);
    const iso = getSaleDateIso(sale);
    const total = getSaleAmount(sale);
    const receipt = sale.orderNumber || sale.id;

    if (!iso) {
      issues.push({
        id: `missing-date-${sale.id}`,
        severity: 'error',
        orderReceipt: receipt,
        pageNumber,
        message: `${receipt}: Missing or invalid sale date.`,
      });
    } else if (iso < notebook.startDate || iso > notebook.endDate) {
      issues.push({
        id: `range-date-${sale.id}`,
        severity: 'error',
        orderReceipt: receipt,
        pageNumber,
        message: `${receipt}: Date ${iso} falls outside ${notebook.code} window (${notebook.startDate} to ${notebook.endDate}).`,
      });
    }

    if (total <= 0) {
      issues.push({
        id: `nonpositive-${sale.id}`,
        severity: 'error',
        orderReceipt: receipt,
        pageNumber,
        message: `${receipt}: Entry total must be greater than zero.`,
      });
    } else if (total > 5000) {
      issues.push({
        id: `outlier-${sale.id}`,
        severity: 'warning',
        orderReceipt: receipt,
        pageNumber,
        message: `${receipt}: High single-entry amount (${formatCurrency(total)}) — double-check for transposed digits.`,
      });
    }

    if (isSalePending(sale)) {
      const due = Math.max(0, total - (sale.amountPaid ?? 0));
      issues.push({
        id: `pending-${sale.id}`,
        severity: 'warning',
        orderReceipt: receipt,
        pageNumber,
        message: `${receipt}: Pending balance (${formatCurrency(due)}) not yet settled.`,
      });
    }

    const skuMatch = sale.sku && catalogSkus.has(sale.sku.trim().toLowerCase());
    const nameMatch = catalogNames.has(sale.itemName.trim().toLowerCase());
    const isLumpDrawer =
      sale.sku?.toUpperCase() === 'LUMP-DRW' ||
      sale.itemName.toLowerCase().includes('unlisted drawer');
    if (!skuMatch && !nameMatch && !isLumpDrawer) {
      issues.push({
        id: `unrecognized-${sale.id}`,
        severity: 'warning',
        orderReceipt: receipt,
        pageNumber,
        message: `${receipt}: "${sale.itemName}" is not in your master inventory catalog.`,
      });
    }
  });

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return {
    checkedEntries: linkedSales.length,
    errorCount,
    warningCount,
    issues,
    passed: errorCount === 0 && linkedSales.length > 0,
  };
}

export async function generateNotebookQrDataUrl(
  code: string,
  width = 320
): Promise<string> {
  const payload = buildNotebookQrPayload(code);
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width,
    color: {
      dark: '#1F231B',
      light: '#FFFFFF',
    },
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load QR code image.'));
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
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
}

export async function renderNotebookStickerCanvas(
  notebook: NotebookArchive,
  stats: NotebookStats,
  storeName: string
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // fallback to system fonts
    }
  }

  const W = 1040;
  const H = 600;
  const FONT = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#23281E';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 18);
  ctx.stroke();

  ctx.fillStyle = '#2C3327';
  drawRoundedRect(ctx, 18, 18, W - 36, 98, 18);
  ctx.fill();
  ctx.fillRect(18, 92, W - 36, 24);

  ctx.fillStyle = '#B89260';
  ctx.fillRect(18, 114, W - 36, 6);

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#E8DFCF';
  ctx.font = `600 18px ${FONT}`;
  ctx.fillText(`${storeName.toUpperCase()}  ·  PHYSICAL NOTEBOOK ARCHIVE LABEL`, 48, 36);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText(`${notebook.code}  |  ${notebook.periodLabel}`, 48, 64);

  ctx.textAlign = 'right';
  ctx.fillStyle = notebook.status === 'Reconciled' ? '#A7E2B3' : '#F2C97D';
  ctx.font = `700 22px ${MONO}`;
  ctx.fillText(notebook.status.toUpperCase(), W - 48, 68);
  ctx.textAlign = 'left';

  const qrDataUrl = await generateNotebookQrDataUrl(notebook.code, 360);
  const qrImg = await loadImage(qrDataUrl);

  const qrBoxX = 48;
  const qrBoxY = 148;
  const qrBoxSize = 336;
  ctx.strokeStyle = '#D6CFC2';
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 14);
  ctx.stroke();
  ctx.drawImage(qrImg, qrBoxX + 12, qrBoxY + 12, qrBoxSize - 24, qrBoxSize - 24);

  ctx.fillStyle = '#5C6055';
  ctx.font = `600 16px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText(`SCAN TO OPEN ${notebook.code} IN DB`, qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize + 16);
  ctx.textAlign = 'left';

  const infoX = 420;
  const infoW = W - infoX - 48;

  ctx.fillStyle = '#23281E';
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText(notebook.title, infoX, 152);

  const rows: [string, string][] = [
    ['Date Window', `${notebook.startDate}  to  ${notebook.endDate}`],
    ['Written Pages', `${notebook.encodedPages} / ${notebook.totalPages} pages encoded`],
    ['Linked DB Sales', `${formatNumber(stats.entryCount)} entries  ·  ${formatCurrency(stats.totalRevenue)}`],
    ['Storage Bin', notebook.storageLocation || 'Unassigned'],
    ['Archive Key', `TL-NB:${notebook.code}`],
  ];

  let ry = 204;
  rows.forEach(([label, val]) => {
    ctx.fillStyle = '#6E7166';
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(label, infoX, ry);

    ctx.fillStyle = '#23281E';
    ctx.font = `600 19px ${FONT}`;
    ctx.fillText(val, infoX + 168, ry - 1);

    ctx.strokeStyle = '#EFEAE0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(infoX, ry + 34);
    ctx.lineTo(infoX + infoW, ry + 34);
    ctx.stroke();
    ry += 48;
  });

  const signY = 460;
  ctx.fillStyle = '#FAF7F1';
  drawRoundedRect(ctx, infoX, signY, infoW, 92, 10);
  ctx.fill();
  ctx.strokeStyle = '#D6CFC2';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#5C6055';
  ctx.font = `700 15px ${MONO}`;
  ctx.fillText('PHASE 3 PHYSICAL SIGN-OFF', infoX + 18, signY + 14);

  if (notebook.verifiedDate) {
    ctx.fillStyle = '#2E5A36';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText(`ENCODED & VERIFIED  ${notebook.verifiedDate}`, infoX + 18, signY + 42);
    if (notebook.verifiedBy) {
      ctx.fillStyle = '#5C6055';
      ctx.font = `500 15px ${FONT}`;
      ctx.fillText(`Verified by ${notebook.verifiedBy}`, infoX + 18, signY + 68);
    }
  } else {
    ctx.fillStyle = '#23281E';
    ctx.font = `600 18px ${MONO}`;
    ctx.fillText('ENCODED & VERIFIED:  ____ / ____ / ______', infoX + 18, signY + 48);
  }

  return canvas;
}

async function saveNotebookArtifact(notebook: NotebookArchive, blob: Blob, filename: string): Promise<void> {
  if (window.tallyLedger?.salesNotebook) {
    await window.tallyLedger.salesNotebook.saveArtifact({ code: notebook.code, title: notebook.title, filename, bytes: new Uint8Array(await blob.arrayBuffer()) });
    return;
  }
  triggerBlobDownload(blob, filename);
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

export async function downloadNotebookStickerPng(
  notebook: NotebookArchive,
  stats: NotebookStats,
  storeName: string
): Promise<string> {
  const canvas = await renderNotebookStickerCanvas(notebook, stats, storeName);
  const filename = `notebook-qr-${notebook.code.toLowerCase()}.png`;
  await new Promise<void>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('PNG creation failed.'));
        return;
      }
      void saveNotebookArtifact(notebook, blob, filename).then(resolve, reject);
    }, 'image/png');
  });
  return filename;
}

export async function downloadNotebookBinderPdf(
  notebook: NotebookArchive,
  linkedSales: SaleRecord[],
  stats: NotebookStats,
  storeName: string
): Promise<string> {
  const stickerCanvas = await renderNotebookStickerCanvas(notebook, stats, storeName);
  const stickerData = stickerCanvas.toDataURL('image/png');

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const margin = 36;
  const contentW = pageW - margin * 2;
  const stickerH = (contentW * 600) / 1040;

  doc.addImage(stickerData, 'PNG', margin, 34, contentW, stickerH, undefined, 'FAST');

  let y = 34 + stickerH + 28;
  doc.setDrawColor(44, 51, 39);
  doc.setLineWidth(1);
  doc.line(margin, y, pageW - margin, y);
  y += 20;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(35, 40, 30);
  doc.text(`Database Reconciliation Ledger — ${notebook.code}`, margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(92, 96, 85);
  doc.text(
    `Period: ${notebook.startDate} to ${notebook.endDate}  |  Entries: ${stats.entryCount}  |  Units: ${stats.totalUnits}  |  Status: ${notebook.status}`,
    margin,
    y
  );
  y += 20;

  doc.setFillColor(246, 242, 233);
  doc.rect(margin, y - 12, contentW, 20, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(35, 40, 30);
  doc.text('Page', margin + 8, y + 1);
  doc.text('Order #', margin + 52, y + 1);
  doc.text('Date', margin + 158, y + 1);
  doc.text('Primary Item / Note', margin + 230, y + 1);
  doc.text('Total', pageW - margin - 8, y + 1, { align: 'right' });
  y += 18;

  doc.setFont('helvetica', 'normal');
  const maxRows = Math.min(linkedSales.length, 16);
  for (let i = 0; i < maxRows; i += 1) {
    const sale = linkedSales[i];
    const pageNumber = getSalePageNumber(sale);
    const primaryItem = sale.itemName || sale.customerName;
    const itemText = primaryItem.length > 36 ? `${primaryItem.slice(0, 35)}...` : primaryItem;
    const total = getSaleAmount(sale);
    const safeTotal = formatCurrency(total).replace(/[^\x20-\x7E]/g, (c) =>
      c === '₱' ? 'PHP ' : c === '€' ? 'EUR ' : c === '£' ? 'GBP ' : c === '¥' ? 'JPY ' : ''
    );

    doc.setTextColor(35, 40, 30);
    doc.text(pageNumber ? `P.${pageNumber}` : '-', margin + 8, y);
    doc.text(sale.orderNumber || sale.id, margin + 52, y);
    doc.text(getSaleDateIso(sale) || '-', margin + 158, y);
    doc.text(itemText, margin + 230, y);
    doc.text(safeTotal, pageW - margin - 8, y, { align: 'right' });

    doc.setDrawColor(235, 230, 220);
    doc.setLineWidth(0.5);
    doc.line(margin, y + 5, pageW - margin, y + 5);
    y += 18;
  }

  if (linkedSales.length === 0) {
    doc.setTextColor(120, 124, 114);
    doc.text('No database sales linked to this physical notebook yet.', margin + 8, y + 4);
  } else if (linkedSales.length > maxRows) {
    doc.setTextColor(110, 113, 102);
    doc.text(
      `+ ${linkedSales.length - maxRows} additional linked records stored in database (scan QR above for full ledger).`,
      margin + 8,
      y + 4
    );
  }

  const filename = `notebook-binder-${notebook.code.toLowerCase()}.pdf`;
  const blob = doc.output('blob');
  await saveNotebookArtifact(notebook, blob, filename);
  return filename;
}

export async function downloadAllNotebookStickersPdf(
  notebooks: NotebookArchive[],
  statsByCode: Map<string, NotebookStats>,
  storeName: string
): Promise<string> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const marginX = 32;
  const marginY = 34;
  const gapY = 18;
  const stickerW = pageW - marginX * 2;
  const stickerH = Math.min(242, (stickerW * 600) / 1040);
  const perPage = 3;

  for (let i = 0; i < notebooks.length; i += 1) {
    if (i > 0 && i % perPage === 0) {
      doc.addPage();
    }
    const nb = notebooks[i];
    const stats = statsByCode.get(nb.code) ?? {
      entryCount: 0,
      totalUnits: 0,
      totalRevenue: 0,
      pendingCount: 0,
      pendingBalance: 0,
      distinctPages: 0,
      highestPage: 0,
    };
    const canvas = await renderNotebookStickerCanvas(nb, stats, storeName);
    const dataUrl = canvas.toDataURL('image/png');
    const slot = i % perPage;
    const y = marginY + slot * (stickerH + gapY);
    doc.addImage(dataUrl, 'PNG', marginX, y, stickerW, stickerH, undefined, 'FAST');
  }

  const filename = `notebook-qr-labels-sheet.pdf`;
  doc.save(filename);
  return filename;
}
