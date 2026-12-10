import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Check } from 'lucide-react';

export interface SortOption<T extends string> {
  value: T;
  label: string;
}

interface SortControlProps<T extends string, G extends string = string> {
  options: SortOption<T>[];
  sortField: T;
  sortDir: 'asc' | 'desc';
  onChangeField: (field: T) => void;
  onChangeDir?: (dir: 'asc' | 'desc') => void;
  onToggleDir: () => void;
  groupOptions?: SortOption<G>[];
  groupBy?: G;
  onChangeGroupBy?: (group: G) => void;
  ariaLabel?: string;
}

export function SortControl<T extends string, G extends string = string>({
  options,
  sortField,
  sortDir,
  onChangeField,
  onChangeDir,
  onToggleDir,
  groupOptions,
  groupBy,
  onChangeGroupBy,
  ariaLabel = 'Sort items',
}: SortControlProps<T, G>) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const activeLabel =
    options.find((opt) => opt.value === sortField)?.label ?? options[0]?.label ?? 'Sort';
  const activeGroupLabel =
    groupOptions && groupBy && groupBy !== 'none'
      ? groupOptions.find((opt) => opt.value === groupBy)?.label
      : undefined;

  const setDirection = (nextDir: 'asc' | 'desc') => {
    if (onChangeDir) {
      onChangeDir(nextDir);
    } else if (sortDir !== nextDir) {
      onToggleDir();
    }
  };

  const tooltip = `Sort: ${activeLabel} (${sortDir === 'asc' ? 'Ascending' : 'Descending'})${
    activeGroupLabel ? ` · Grouped by ${activeGroupLabel}` : ''
  }`;

  return (
    <div ref={containerRef} className="relative inline-flex items-center shrink-0">
      <div className="inline-flex items-center rounded-lg border border-[#DDD6C7] bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={ariaLabel}
          title={tooltip}
          className="relative inline-flex items-center justify-center p-2 text-[#2C3327] hover:bg-[#F8F5EE] transition-colors"
        >
          <ArrowUpDown className="h-3.5 w-3.5 text-[#6E7166]" />
          {activeGroupLabel && (
            <span
              aria-hidden="true"
              className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#B89260]"
            />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleDir}
          aria-label={`Sort direction: ${sortDir === 'asc' ? 'ascending' : 'descending'}`}
          title={sortDir === 'asc' ? 'Ascending (click to reverse)' : 'Descending (click to reverse)'}
          className="border-l border-[#E6E0D3] p-2 text-[#2C3327] hover:bg-[#F8F5EE] transition-colors"
        >
          {sortDir === 'asc' ? (
            <ArrowUp className="h-3.5 w-3.5 text-[#9B7849]" />
          ) : (
            <ArrowDown className="h-3.5 w-3.5 text-[#9B7849]" />
          )}
        </button>
      </div>

      {open && (
        <div
          role="menu"
          aria-label={ariaLabel}
          className="absolute right-0 top-full z-30 mt-1.5 w-56 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] py-1.5 shadow-lg"
        >
          <div className="px-3 pb-1 pt-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#85877C]">
            Order
          </div>
          <div className="grid grid-cols-2 gap-1 px-2 pb-1.5">
            <button
              type="button"
              role="menuitemradio"
              aria-checked={sortDir === 'asc'}
              onClick={() => {
                setDirection('asc');
                setOpen(false);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[12px] font-medium transition-colors ${
                sortDir === 'asc'
                  ? 'bg-[#2C3327] text-[#FCFBF8]'
                  : 'bg-[#F8F5EE] text-[#5C6055] hover:text-[#23281E]'
              }`}
            >
              <ArrowUp className="h-3 w-3" />
              <span>Ascending</span>
            </button>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={sortDir === 'desc'}
              onClick={() => {
                setDirection('desc');
                setOpen(false);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[12px] font-medium transition-colors ${
                sortDir === 'desc'
                  ? 'bg-[#2C3327] text-[#FCFBF8]'
                  : 'bg-[#F8F5EE] text-[#5C6055] hover:text-[#23281E]'
              }`}
            >
              <ArrowDown className="h-3 w-3" />
              <span>Descending</span>
            </button>
          </div>

          <div className="my-1 border-t border-[#EFEAE0]" />

          <div className="px-3 pb-1 pt-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#85877C]">
            Sort by
          </div>
          {options.map((opt) => {
            const selected = opt.value === sortField;
            return (
              <button
                key={opt.value}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => {
                  if (selected) {
                    onToggleDir();
                  } else {
                    onChangeField(opt.value);
                  }
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-[12.5px] transition-colors ${
                  selected
                    ? 'bg-[#F8F5EE] font-semibold text-[#23281E]'
                    : 'text-[#5C6055] hover:bg-[#F8F5EE] hover:text-[#23281E]'
                }`}
              >
                <span>{opt.label}</span>
                {selected && <Check className="h-3.5 w-3.5 text-[#9B7849]" />}
              </button>
            );
          })}

          {groupOptions && groupOptions.length > 0 && onChangeGroupBy && (
            <>
              <div className="my-1 border-t border-[#EFEAE0]" />
              <div className="px-3 pb-1 pt-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#85877C]">
                Grouped by
              </div>
              {groupOptions.map((opt) => {
                const selected = (groupBy ?? 'none') === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      onChangeGroupBy(opt.value);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-[12.5px] transition-colors ${
                      selected
                        ? 'bg-[#F8F5EE] font-semibold text-[#23281E]'
                        : 'text-[#5C6055] hover:bg-[#F8F5EE] hover:text-[#23281E]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {selected && <Check className="h-3.5 w-3.5 text-[#9B7849]" />}
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
