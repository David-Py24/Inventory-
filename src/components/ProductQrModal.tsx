import React, { useEffect, useState } from 'react';
import { Check, Download, Printer, QrCode, Share2, X } from 'lucide-react';
import QRCode from 'qrcode';
import { InventoryItem } from '../types';
import { formatCurrency } from '../utils/format';
import { createInventoryItemQrPayload, getItemRetailPrice } from '../utils/qrCode';

interface ProductQrModalProps {
  item: Pick<InventoryItem, 'id' | 'sku' | 'name' | 'unitCost' | 'unitPrice'> | null;
  storeName?: string;
  onClose: () => void;
}

async function buildLabelPngBlob(
  qrDataUrl: string,
  sku: string,
  name: string,
  priceText: string,
  storeName?: string
): Promise<Blob | null> {
  const img = new Image();
  img.src = qrDataUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load QR image'));
  });

  const width = 440;
  const height = 520;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Background
  ctx.fillStyle = '#FCFBF8';
  ctx.fillRect(0, 0, width, height);

  // Border
  ctx.strokeStyle = '#DDD6C7';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  // Store header
  if (storeName) {
    ctx.fillStyle = '#7D8075';
    ctx.font = '600 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(storeName.toUpperCase(), width / 2, 46);
  }

  // Product name
  ctx.fillStyle = '#23281E';
  ctx.font = '700 20px Georgia, serif';
  ctx.textAlign = 'center';
  const displayName = name.length > 34 ? `${name.slice(0, 31)}…` : name;
  ctx.fillText(displayName, width / 2, storeName ? 78 : 60);

  // QR image
  const qrSize = 300;
  ctx.drawImage(img, (width - qrSize) / 2, 102, qrSize, qrSize);

  // SKU
  ctx.fillStyle = '#2C3327';
  ctx.font = '600 16px monospace';
  ctx.fillText(sku, width / 2, 440);

  // Price
  ctx.fillStyle = '#9B7849';
  ctx.font = '700 18px sans-serif';
  ctx.fillText(priceText, width / 2, 474);

  return await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((blob) => resolve(blob), 'image/png')
  );
}

export const ProductQrModal: React.FC<ProductQrModalProps> = ({
  item,
  storeName,
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [shareStatus, setShareStatus] = useState<string | null>(null);

  useEffect(() => {
    setShareStatus(null);
    if (!item) {
      setQrDataUrl('');
      return;
    }

    let cancelled = false;
    const payload = item.id && item.id !== 'preview'
      ? createInventoryItemQrPayload(item.id)
      : item.sku.trim();
    if (!payload) {
      setQrDataUrl('');
      return;
    }
    void QRCode.toDataURL(payload, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#23281E', light: '#FCFBF8' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [item]);

  if (!item) return null;

  const retailPrice = getItemRetailPrice(item as InventoryItem);
  const priceText = formatCurrency(retailPrice);
  const safeFilename = `${item.name.trim().replace(/[^a-zA-Z0-9_-]/g, '_') || 'item'}-qr-label.png`;

  const handleDownload = async () => {
    if (!qrDataUrl) return;
    try {
      const blob = await buildLabelPngBlob(qrDataUrl, item.sku.trim(), item.name, priceText, storeName);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = safeFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setShareStatus('Downloaded printable QR label.');
    } catch {
      setShareStatus('Could not generate PNG label.');
    }
  };

  const handleShare = async () => {
    if (!qrDataUrl) return;
    try {
      const blob = await buildLabelPngBlob(qrDataUrl, item.sku.trim(), item.name, priceText, storeName);
      if (blob && navigator.share) {
        const file = new File([blob], safeFilename, { type: 'image/png' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `${item.name} (${item.sku})`,
            text: `Product QR Label · ${item.name} · SKU: ${item.sku} · ${priceText}`,
            files: [file],
          });
          setShareStatus('Shared QR label.');
          return;
        }
      }

      if (blob && navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setShareStatus('Copied QR label image to clipboard.');
        return;
      }

      await navigator.clipboard.writeText(item.sku.trim());
      setShareStatus('Copied SKU to clipboard.');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(item.sku.trim());
        setShareStatus('Copied SKU to clipboard.');
      } catch {
        setShareStatus('Unable to share on this device. Use Download PNG instead.');
      }
    }
  };

  const handlePrint = () => {
    if (!qrDataUrl) return;
    const printWin = window.open('', '_blank', 'width=460,height=600');
    if (!printWin) {
      setShareStatus('Popup blocked. Please allow popups or use Download PNG to print.');
      return;
    }

    const escapedName = item.name.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const escapedSku = item.sku.trim().replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const escapedStore = (storeName ?? '').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    printWin.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>QR Label - ${escapedSku}</title>
    <style>
      body {
        margin: 0;
        padding: 24px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #ffffff;
        color: #23281E;
        display: flex;
        justify-content: center;
      }
      .label {
        width: 300px;
        border: 2px solid #DDD6C7;
        border-radius: 14px;
        padding: 20px;
        text-align: center;
      }
      .store {
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.08em;
        color: #7D8075;
        text-transform: uppercase;
        margin-bottom: 6px;
      }
      .name {
        font-family: Georgia, serif;
        font-size: 18px;
        font-weight: 700;
        margin-bottom: 12px;
      }
      .qr {
        width: 220px;
        height: 220px;
        display: block;
        margin: 0 auto 12px;
      }
      .sku {
        font-family: monospace;
        font-size: 14px;
        font-weight: 600;
        color: #2C3327;
      }
      .price {
        margin-top: 6px;
        font-size: 16px;
        font-weight: 700;
        color: #9B7849;
      }
      @media print {
        body { padding: 0; }
        .label { border-color: #23281E; }
      }
    </style>
  </head>
  <body>
    <div class="label">
      ${escapedStore ? `<div class="store">${escapedStore}</div>` : ''}
      <div class="name">${escapedName}</div>
      <img class="qr" src="${qrDataUrl}" alt="QR code for ${escapedSku}" />
      <div class="sku">${escapedSku}</div>
      <div class="price">${priceText}</div>
    </div>
    <script>
      window.onload = function() {
        setTimeout(function() { window.print(); }, 150);
      };
    </script>
  </body>
</html>`);
    printWin.document.close();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-qr-modal-title"
    >
      <div className="w-full max-w-sm rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#EFEAE0] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] text-[#9B7849]">
              <QrCode className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="product-qr-modal-title"
                className="font-serif text-[18px] font-semibold text-[#23281E]"
              >
                Product QR Label
              </h2>
              <p className="truncate text-[12px] text-[#6E7166]">
                Print, download, or share to scan via webcam
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR label"
            className="rounded-lg p-1.5 text-[#7D8075] hover:bg-[#EFEAE0] hover:text-[#23281E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Printable Label Preview */}
        <div className="mt-4 rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] p-4 text-center">
          {storeName && (
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7D8075]">
              {storeName}
            </div>
          )}
          <div className="mt-0.5 font-serif text-[16px] font-semibold text-[#23281E]">
            {item.name}
          </div>

          <div className="mt-3 flex justify-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code for ${item.sku}`}
                className="h-48 w-48 rounded-xl border border-[#DDD6C7] bg-[#FCFBF8] p-2"
              />
            ) : (
              <div className="flex h-48 w-48 items-center justify-center rounded-xl border border-[#DDD6C7] bg-[#FCFBF8] text-[12px] text-[#7D8075]">
                Generating QR…
              </div>
            )}
          </div>

          <div className="mt-3 font-mono text-[13px] font-semibold text-[#2C3327]">
            {item.sku}
          </div>
          <div className="mt-0.5 text-[14px] font-semibold text-[#9B7849] tabular-nums">
            {priceText}
          </div>
        </div>

        {shareStatus && (
          <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-[#C8DAC0] bg-[#EEF2EA] px-3 py-2 text-[12px] font-medium text-[#2E5A36]">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{shareStatus}</span>
          </div>
        )}

        <div className="mt-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={!qrDataUrl}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5 text-[#9B7849]" />
            <span>Download</span>
          </button>

          <button
            type="button"
            onClick={() => void handleShare()}
            disabled={!qrDataUrl}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] disabled:opacity-45"
          >
            <Share2 className="h-3.5 w-3.5 text-[#9B7849]" />
            <span>Share</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            disabled={!qrDataUrl}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2C3327] px-3 py-2 text-[12px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] disabled:opacity-45"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>
    </div>
  );
};
