import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, BookOpen, Lock, X } from 'lucide-react';
import { NotebookArchive } from '../types';

interface SalesNotebookActionModalProps {
  open: boolean;
  mode: 'import' | 'transfer';
  notebooks: NotebookArchive[];
  selectedCount: number;
  currentNotebookId?: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: (targetNotebookIds: string[]) => void | Promise<void>;
}

export const SalesNotebookActionModal: React.FC<SalesNotebookActionModalProps> = ({
  open,
  mode,
  notebooks,
  selectedCount,
  currentNotebookId,
  busy,
  error,
  onClose,
  onConfirm,
}) => {
  const [selectedNotebookIds, setSelectedNotebookIds] = useState<string[]>([]);

  const eligibleNotebooks = useMemo(
    () =>
      notebooks.filter(
        (nb) =>
          nb.status !== 'Reconciled' &&
          !(mode === 'transfer' && currentNotebookId && nb.id === currentNotebookId)
      ),
    [notebooks, mode, currentNotebookId]
  );

  useEffect(() => {
    if (!open) return;
    if (mode === 'transfer') {
      setSelectedNotebookIds(eligibleNotebooks[0] ? [eligibleNotebooks[0].id] : []);
    } else {
      setSelectedNotebookIds([]);
    }
  }, [open, mode, eligibleNotebooks]);

  if (!open) return null;

  const toggleNotebook = (id: string) => {
    if (mode === 'transfer') {
      setSelectedNotebookIds([id]);
      return;
    }
    setSelectedNotebookIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allEligibleSelected =
    mode === 'import' &&
    eligibleNotebooks.length > 0 &&
    eligibleNotebooks.every((nb) => selectedNotebookIds.includes(nb.id));

  const targetTransferNotebook =
    mode === 'transfer'
      ? notebooks.find((nb) => nb.id === selectedNotebookIds[0])
      : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4 backdrop-blur-[1px]">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="sales-notebook-action-title"
        className="w-full max-w-lg rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DDD6C7] bg-[#F4EFE4] text-[#2C3327]">
              {mode === 'import' ? (
                <BookOpen className="h-4 w-4" />
              ) : (
                <ArrowRightLeft className="h-4 w-4" />
              )}
            </div>
            <div>
              <h3
                id="sales-notebook-action-title"
                className="font-serif text-[18px] font-semibold text-[#23281E]"
              >
                {mode === 'import'
                  ? 'Import Sales to Notebook(s)'
                  : 'Transfer Sales Across Notebooks'}
              </h3>
              <p className="text-[12px] text-[#6E7166]">
                {mode === 'import'
                  ? `Copy ${selectedCount} selected ${selectedCount === 1 ? 'order' : 'orders'} into one or multiple notebooks without deducting inventory.`
                  : `Move ${selectedCount} selected ${selectedCount === 1 ? 'order' : 'orders'} to a destination notebook.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between text-[11.5px] text-[#6E7166]">
            <span>
              {mode === 'import'
                ? 'Select one or more target notebooks'
                : 'Select destination notebook'}
            </span>
            {mode === 'import' && eligibleNotebooks.length > 1 && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  setSelectedNotebookIds(
                    allEligibleSelected ? [] : eligibleNotebooks.map((nb) => nb.id)
                  )
                }
                className="font-medium text-[#2C3327] underline-offset-2 hover:underline disabled:opacity-50"
              >
                {allEligibleSelected ? 'Clear all' : 'Select all unlocked'}
              </button>
            )}
          </div>

          {notebooks.length === 0 ? (
            <div className="rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] p-4 text-center text-[12.5px] text-[#6E7166]">
              No Sales Notebooks exist yet. Create a notebook in Sales Notebooks first.
            </div>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {notebooks.map((nb) => {
                const isLocked = nb.status === 'Reconciled';
                const isCurrent = mode === 'transfer' && currentNotebookId === nb.id;
                const disabled = isLocked || isCurrent || busy;
                const checked = selectedNotebookIds.includes(nb.id);
                return (
                  <label
                    key={nb.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-[12.5px] transition-colors ${
                      disabled
                        ? 'cursor-not-allowed border-[#EAE4D8] bg-[#F6F3EC] opacity-60'
                        : checked
                          ? 'border-[#2C3327] bg-[#EEF2EA]'
                          : 'border-[#E6E0D3] bg-white hover:bg-[#F8F5EE]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <input
                        type={mode === 'import' ? 'checkbox' : 'radio'}
                        name="target-notebook"
                        checked={checked}
                        disabled={disabled}
                        onChange={() => toggleNotebook(nb.id)}
                        className="h-4 w-4 accent-[#2C3327]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-semibold text-[#23281E]">
                          <span className="font-mono">{nb.code}</span>
                          {nb.title && (
                            <span className="truncate font-normal text-[#5C6055]">
                              · {nb.title}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#6E7166]">{nb.periodLabel}</div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 text-[11px]">
                      {isCurrent && (
                        <span className="rounded-md bg-[#EAE4D8] px-2 py-0.5 font-medium text-[#5C6055]">
                          Current
                        </span>
                      )}
                      {isLocked && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#F9ECE9] px-2 py-0.5 font-medium text-[#8C3A2B]">
                          <Lock className="h-3 w-3" />
                          Locked
                        </span>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-[#E8C9C3] bg-[#F9ECE9] px-3 py-2 text-[12px] text-[#8C3A2B]"
          >
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg border border-[#DDD6C7] bg-white px-4 py-2 text-[12.5px] font-medium text-[#2C3327] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || selectedNotebookIds.length === 0}
            onClick={() => void onConfirm(selectedNotebookIds)}
            className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-semibold text-[#FAF8F3] hover:bg-[#3A4333] disabled:opacity-50"
          >
            {busy
              ? mode === 'import'
                ? 'Importing…'
                : 'Transferring…'
              : mode === 'import'
                ? `Import to ${selectedNotebookIds.length || ''} ${selectedNotebookIds.length === 1 ? 'notebook' : 'notebooks'}`.trim()
                : `Transfer to ${targetTransferNotebook?.code ?? 'notebook'}`}
          </button>
        </div>
      </section>
    </div>
  );
};
