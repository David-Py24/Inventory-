import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Info, Loader2, X } from 'lucide-react';
import { formatCurrency, formatNumber } from '../utils/format';

export interface NotebookImportRow {
  rowNumber: number;
  date: string;
  quantity: number;
  product: string;
  sales: number;
}

export interface NotebookImportPreview {
  importId: string;
  fileName: string;
  rows: NotebookImportRow[];
}

export interface NotebookImportResult {
  imported: number;
  skipped: Array<{ row: number; reason: string }>;
}

interface NotebookImportModalProps {
  preview: NotebookImportPreview | null;
  result: NotebookImportResult | null;
  importing: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
  onDone: () => void;
}

export const NotebookImportModal: React.FC<NotebookImportModalProps> = ({
  preview,
  result,
  importing,
  error,
  onCancel,
  onConfirm,
  onDone,
}) => {
  const isOpen = Boolean(preview || result);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !importing) {
        event.preventDefault();
        if (result) onDone();
        else onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, importing, result, onCancel, onDone]);

  const totalSales = preview
    ? preview.rows.reduce((sum, row) => sum + (Number.isFinite(row.sales) ? row.sales : 0), 0)
    : 0;
  const dates = preview
    ? preview.rows.map((r) => r.date.trim()).filter(Boolean)
    : [];
  const dateSummary =
    dates.length === 0
      ? '—'
      : dates[0] === dates[dates.length - 1]
      ? dates[0]
      : `${dates[0]} → ${dates[dates.length - 1]}`;
  const sampleRows = preview ? preview.rows.slice(0, 3) : [];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="notebook-import-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !importing) {
              if (result) onDone();
              else onCancel();
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            key="notebook-import-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="notebook-import-title"
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="w-full max-w-lg rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 shadow-2xl"
          >
            {result ? (
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                        result.imported > 0
                          ? 'border-[#D8E0D0] bg-[#EEF2EA] text-[#495B41]'
                          : 'border-[#EAD8B8] bg-[#FBF3E4] text-[#8E6733]'
                      }`}
                    >
                      {result.imported > 0 ? (
                        <CheckCircle2 className="h-4.5 w-4.5" />
                      ) : (
                        <AlertTriangle className="h-4.5 w-4.5" />
                      )}
                    </div>
                    <div>
                      <h3 id="notebook-import-title" className="font-serif text-[18px] font-semibold text-[#23281E]">
                        Notebook Import Complete
                      </h3>
                      <p className="mt-1 text-[13px] text-[#55584F]">
                        {result.imported > 0
                          ? `${formatNumber(result.imported)} notebook ${result.imported === 1 ? 'row was' : 'rows were'} archived to Sales.`
                          : 'No rows were imported from this file.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onDone}
                    aria-label="Close dialog"
                    className="rounded-lg p-1 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#D8E0D0] bg-[#EEF2EA]/60 px-3.5 py-2.5">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-[#495B41]">Imported</p>
                    <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-[#23281E]">
                      {formatNumber(result.imported)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E6E0D3] bg-[#F5F1E8]/70 px-3.5 py-2.5">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-[#6E7166]">Skipped</p>
                    <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-[#23281E]">
                      {formatNumber(result.skipped.length)}
                    </p>
                  </div>
                </div>

                {result.skipped.length > 0 && (
                  <div className="mt-4">
                    <p className="mb-1.5 text-[11.5px] font-semibold text-[#55584F]">Skipped rows</p>
                    <ul className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-[#E6E0D3] bg-white px-3.5 py-2.5 text-[12px] text-[#55584F]">
                      {result.skipped.map((entry, idx) => (
                        <li key={idx} className="flex items-baseline gap-2">
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-[#8E6733]">
                            Row {entry.row}
                          </span>
                          <span className="min-w-0 truncate">{entry.reason}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="mt-5 flex justify-end">
                  <button
                    type="button"
                    onClick={onDone}
                    className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] transition-colors"
                  >
                    {result.imported > 0 ? 'Done & Refresh' : 'Close'}
                  </button>
                </div>
              </div>
            ) : preview ? (
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DDD6C7] bg-[#EFEAE0] text-[#2C3327]">
                      <FileSpreadsheet className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <h3 id="notebook-import-title" className="font-serif text-[18px] font-semibold text-[#23281E]">
                        Import Notebook CSV
                      </h3>
                      <p className="mt-0.5 truncate text-[12.5px] text-[#6E7166]" title={preview.fileName}>
                        {preview.fileName}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={importing}
                    onClick={onCancel}
                    aria-label="Close dialog"
                    className="rounded-lg p-1 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] disabled:opacity-40 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-[#E6E0D3] bg-white px-3 py-2.5">
                    <p className="text-[11px] font-medium text-[#6E7166]">Rows</p>
                    <p className="mt-0.5 text-[16px] font-semibold tabular-nums text-[#23281E]">
                      {formatNumber(preview.rows.length)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E6E0D3] bg-white px-3 py-2.5">
                    <p className="text-[11px] font-medium text-[#6E7166]">Total Sales</p>
                    <p className="mt-0.5 text-[16px] font-semibold tabular-nums text-[#23281E]">
                      {formatCurrency(totalSales)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E6E0D3] bg-white px-3 py-2.5">
                    <p className="text-[11px] font-medium text-[#6E7166]">Dates</p>
                    <p className="mt-0.5 truncate text-[12px] font-medium text-[#23281E]" title={dateSummary}>
                      {dateSummary}
                    </p>
                  </div>
                </div>

                {sampleRows.length > 0 && (
                  <div className="mt-4">
                    <p className="mb-1.5 text-[11.5px] font-semibold text-[#55584F]">
                      Preview (first {sampleRows.length} {sampleRows.length === 1 ? 'row' : 'rows'})
                    </p>
                    <div className="overflow-hidden rounded-xl border border-[#E6E0D3] bg-white">
                      <table className="w-full text-left text-[12px]">
                        <thead className="border-b border-[#EFEAE0] bg-[#F8F5EE] text-[11px] font-semibold text-[#6E7166]">
                          <tr>
                            <th className="px-3 py-1.5">Date</th>
                            <th className="px-3 py-1.5">Product</th>
                            <th className="px-3 py-1.5 text-right">Qty</th>
                            <th className="px-3 py-1.5 text-right">Sales</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFEAE0] text-[#23281E]">
                          {sampleRows.map((row) => (
                            <tr key={row.rowNumber}>
                              <td className="whitespace-nowrap px-3 py-1.5 text-[#6E7166]">{row.date || '—'}</td>
                              <td className="max-w-[180px] truncate px-3 py-1.5 font-medium">{row.product || '—'}</td>
                              <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">
                                {Number.isFinite(row.quantity) ? formatNumber(row.quantity) : '—'}
                              </td>
                              <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">
                                {Number.isFinite(row.sales) ? formatCurrency(row.sales) : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#E6E0D3] bg-[#F5F1E8]/80 px-3.5 py-2.5 text-[12px] text-[#55584F]">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8E6733]" />
                  <span>
                    Imported rows will be saved to the <strong>Notebook Archive</strong> and will not deduct current inventory stock.
                  </span>
                </div>

                {error && (
                  <p role="alert" className="mt-3 rounded-lg border border-[#E8C9C3] bg-[#F9ECE9] px-3 py-2 text-[12px] text-[#8C3A2B]">
                    {error}
                  </p>
                )}

                <div className="mt-5 flex justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={importing}
                    onClick={onCancel}
                    className="rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] disabled:opacity-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={importing}
                    onClick={onConfirm}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] disabled:opacity-70 transition-colors"
                  >
                    {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{importing ? 'Importing…' : `Import ${formatNumber(preview.rows.length)} rows`}</span>
                  </button>
                </div>
              </div>
            ) : null}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
