import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { ThemeMode } from '../types';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
  variant?: 'pill' | 'compact' | 'sidebar';
  collapsed?: boolean;
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  theme,
  onToggle,
  variant = 'pill',
  collapsed = false,
  className = '',
}) => {
  const isDark = theme === 'dark';
  const nextLabel = isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode';

  if (variant === 'compact') {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label={nextLabel}
        aria-pressed={isDark}
        title={nextLabel}
        className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E6E0D3] bg-[#FCFBF8] text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#2D3227] dark:bg-[#161813] dark:text-[#D4AE78] dark:hover:bg-[#22261D] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89260] ${className}`}
      >
        <Sun
          className={`h-[17px] w-[17px] transition-all duration-200 ${
            isDark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-0 opacity-0 absolute'
          }`}
          aria-hidden="true"
        />
        <Moon
          className={`h-[17px] w-[17px] transition-all duration-200 ${
            isDark ? 'rotate-90 scale-0 opacity-0 absolute' : 'rotate-0 scale-100 opacity-100'
          }`}
          aria-hidden="true"
        />
      </button>
    );
  }

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label={nextLabel}
        aria-pressed={isDark}
        title={collapsed ? (isDark ? 'Light Mode' : 'Dark Mode') : nextLabel}
        className={`group flex w-full items-center rounded-lg py-2.5 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89260] ${
          collapsed
            ? 'justify-center px-2.5 text-[#D4AE78] hover:bg-white/[0.06]'
            : 'justify-between gap-2.5 px-3.5 text-[#C8C7BD] hover:bg-white/[0.06] hover:text-[#FAF8F3]'
        } ${className}`}
      >
        <span className="flex items-center gap-3 min-w-0">
          <span className="relative flex h-[17px] w-[17px] shrink-0 items-center justify-center">
            <Sun
              className={`h-[17px] w-[17px] text-[#D4AE78] transition-all duration-200 ${
                isDark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-0 opacity-0 absolute'
              }`}
              aria-hidden="true"
            />
            <Moon
              className={`h-[17px] w-[17px] text-[#A2A499] group-hover:text-[#FAF8F3] transition-all duration-200 ${
                isDark ? 'rotate-90 scale-0 opacity-0 absolute' : 'rotate-0 scale-100 opacity-100'
              }`}
              aria-hidden="true"
            />
          </span>
          {!collapsed && <span>{isDark ? 'Dark Mode' : 'Light Mode'}</span>}
        </span>

        {!collapsed && (
          <span
            aria-hidden="true"
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-200 ${
              isDark
                ? 'border-[#B89260]/60 bg-[#B89260]/25'
                : 'border-white/15 bg-white/10'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full transition-transform duration-200 ${
                isDark ? 'translate-x-[18px] bg-[#D4AE78]' : 'translate-x-[3px] bg-[#E6E2D8]'
              }`}
            />
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={nextLabel}
      aria-pressed={isDark}
      title={nextLabel}
      className={`inline-flex items-center gap-1 rounded-full border border-[#DDD6C7] bg-[#EFEAE0] p-1 text-[11.5px] font-medium transition-colors hover:border-[#B89260]/60 dark:border-[#32372C] dark:bg-[#161813] dark:hover:border-[#B89260]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89260] ${className}`}
    >
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-all duration-200 ${
          !isDark
            ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs'
            : 'text-[#8E9285] hover:text-[#D7D4CA]'
        }`}
      >
        <Sun className={`h-3.5 w-3.5 ${!isDark ? 'text-[#9B7849]' : ''}`} aria-hidden="true" />
        <span>Light</span>
      </span>

      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-all duration-200 ${
          isDark
            ? 'bg-[#22261D] text-[#F5F2EB] border border-[#B89260]/50 shadow-xs'
            : 'text-[#6E7166] hover:text-[#23281E]'
        }`}
      >
        <Moon className={`h-3.5 w-3.5 ${isDark ? 'text-[#D4AE78]' : ''}`} aria-hidden="true" />
        <span>Dark</span>
      </span>
    </button>
  );
};
