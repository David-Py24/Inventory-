import React, { useEffect, useState } from 'react';
import { BrandLogo } from './BrandLogo';

interface OpeningLoadingScreenProps {
  storeName: string;
  workspaceSubtitle: string;
  userName?: string;
  userRole?: string;
  accountCount?: number;
  inventoryCount?: number;
  isNewAccount?: boolean;
  isBooting?: boolean;
  onComplete?: () => void;
}

const LOADING_STEPS = [
  { threshold: 0, label: 'Verifying workspace session' },
  { threshold: 35, label: 'Loading ledger accounts and cash flow' },
  { threshold: 70, label: 'Syncing inventory and POS catalog' },
  { threshold: 95, label: 'Opening command center' },
];

export const OpeningLoadingScreen: React.FC<OpeningLoadingScreenProps> = ({
  storeName,
  workspaceSubtitle,
  userName = 'Workspace',
  userRole,
  accountCount = 0,
  inventoryCount = 0,
  isNewAccount = false,
  isBooting = false,
  onComplete,
}) => {
  const [progress, setProgress] = useState(8);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (isBooting) {
      let current = 12;
      setProgress(current);
      const timer = window.setInterval(() => {
        current = Math.min(92, current + 8);
        setProgress(current);
      }, 180);
      return () => window.clearInterval(timer);
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setProgress(100);
      const doneTimer = window.setTimeout(() => {
        setExiting(true);
      }, 350);
      const finishTimer = window.setTimeout(() => {
        onComplete?.();
      }, 550);
      return () => {
        window.clearTimeout(doneTimer);
        window.clearTimeout(finishTimer);
      };
    }

    const totalDuration = 1200;
    const fadeDuration = 240;
    const startTime = performance.now();
    let frameId = 0;
    let fadeTimer = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const ratio = Math.min(1, elapsed / totalDuration);
      const eased = 1 - Math.pow(1 - ratio, 3);
      const nextProgress = Math.round(8 + eased * 92);
      setProgress(nextProgress);

      if (ratio < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        setExiting(true);
        fadeTimer = window.setTimeout(() => {
          onComplete?.();
        }, fadeDuration);
      }
    };

    frameId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(fadeTimer);
    };
  }, [isBooting, onComplete]);

  const currentStep =
    [...LOADING_STEPS].reverse().find((step) => progress >= step.threshold)?.label ??
    LOADING_STEPS[0].label;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Opening workspace"
      className={`fixed inset-0 z-50 flex flex-col justify-between bg-[#1F221B] text-[#F5F2EB] transition-opacity duration-300 ease-out select-none ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Top Minimal Brand Anchor */}
      <header className="flex items-center justify-between px-6 py-5 sm:px-10 sm:py-6">
        <div className="flex items-center gap-2.5 text-[#A5A89C]">
          <BrandLogo size="sm" surface="dark" />
          <span className="font-serif text-[16px] font-medium tracking-tight text-[#D7D4CA]">
            {storeName}
          </span>
        </div>

        <span className="text-[11px] font-medium text-[#7E8276]">{workspaceSubtitle}</span>
      </header>

      {/* Centered Focal Opening Card */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8">
        <div className="w-full max-w-[460px] border border-[#2D3227] bg-[#161813] px-7 py-9 sm:px-10 sm:py-11 shadow-[0_28px_72px_rgba(0,0,0,0.45)]">
          <div className="flex items-center gap-3.5">
            <BrandLogo size="lg" surface="dark" />

            <div className="min-w-0">
              <div className="text-[12px] text-[#9A9E92]">
                {isBooting
                  ? 'Initializing local ledger'
                  : isNewAccount
                    ? `Welcome, ${userName}`
                    : `Welcome back, ${userName}`}
              </div>
              <h1 className="font-serif text-[26px] sm:text-[28px] font-semibold tracking-tight text-[#F5F2EB] leading-tight truncate">
                {storeName}
              </h1>
            </div>
          </div>

          <div className="mt-7 border-t border-[#272B22] pt-6">
            <div className="flex items-center justify-between gap-4 text-[12.5px]">
              <span className="text-[#D7D4CA] truncate">{currentStep}</span>
              <span className="font-mono text-[12px] font-medium text-[#B89260] tabular-nums shrink-0">
                {progress}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="mt-3 h-1 w-full overflow-hidden bg-[#272C22]"
            >
              <div
                className="h-full w-full origin-left bg-[#B89260] transition-transform duration-100 ease-out"
                style={{ transform: `scaleX(${progress / 100})` }}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-[11.5px] text-[#7E8276] tabular-nums">
              {userRole ? (
                <>
                  <span>{userRole} Access</span>
                  <span aria-hidden="true">·</span>
                </>
              ) : null}
              <span>{accountCount} Accounts</span>
              <span aria-hidden="true">·</span>
              <span>{inventoryCount} Inventory Items</span>
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Bottom Footer */}
      <footer className="flex items-center justify-between px-6 py-5 sm:px-10 sm:py-6 text-[11.5px] text-[#6D7265]">
        <span>Preparing your workspace</span>
        <span className="font-serif text-[13px] text-[#7E8276]">{storeName}.</span>
      </footer>
    </div>
  );
};
