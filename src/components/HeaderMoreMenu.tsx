import React, { useEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

export interface HeaderMoreMenuItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  dividerBefore?: boolean;
  tone?: 'default' | 'danger';
  fileInput?: {
    accept: string;
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  };
}

interface HeaderMoreMenuProps {
  ariaLabel?: string;
  label?: string;
  items: HeaderMoreMenuItem[];
}

export const HeaderMoreMenu: React.FC<HeaderMoreMenuProps> = ({
  ariaLabel = 'More actions',
  label = 'More',
  items,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <MoreHorizontal className="h-4 w-4 text-[#6E7166]" />
        <span>{label}</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1.5 w-52 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-1.5 shadow-lg"
        >
          {items.map((item) => (
            <React.Fragment key={item.id}>
              {item.dividerBefore && <div className="my-1 border-t border-[#EFEAE0]" />}
              {item.fileInput ? (
                <label
                  role="menuitem"
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12.5px] font-medium transition-colors ${
                    item.disabled
                      ? 'cursor-not-allowed opacity-60 text-[#7D8075]'
                      : 'cursor-pointer text-[#23281E] hover:bg-[#EFEAE0]'
                  }`}
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span>{item.label}</span>
                  <input
                    type="file"
                    accept={item.fileInput.accept}
                    disabled={item.disabled}
                    className="sr-only"
                    onChange={(event) => {
                      setOpen(false);
                      item.fileInput?.onChange(event);
                    }}
                  />
                </label>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false);
                    item.onClick?.();
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12.5px] font-medium disabled:cursor-not-allowed disabled:opacity-60 transition-colors cursor-pointer ${
                    item.tone === 'danger'
                      ? 'text-[#9B3B2B] hover:bg-[#F9EAE8]'
                      : 'text-[#23281E] hover:bg-[#EFEAE0]'
                  }`}
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              )}
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};
