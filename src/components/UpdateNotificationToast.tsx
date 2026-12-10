import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BarChart3, Bell, Sparkles, X } from 'lucide-react';
import { InventoryItem, NotificationSettings, SaleRecord, WorkspaceSettings } from '../types';
import { formatCurrency, formatNumber } from '../utils/format';
import { getSaleIsoDate, resolveTimelineRange } from '../utils/salesReportBuilder';
import { LATEST_CHANGELOG_ENTRY } from '../utils/documentationParser';

interface UpdateNotificationToastProps {
  sales: SaleRecord[];
  inventory: InventoryItem[];
  settings: WorkspaceSettings;
  onOpenReports: () => void;
  onOpenChangelog: () => void;
  onSaveSettings: (next: WorkspaceSettings) => void;
}

const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  pushEnabled: true,
  storeReportUpdates: true,
  appUpdateAlerts: true,
  reportDigestFrequency: 'daily',
  durationSeconds: 3,
};

export const UpdateNotificationToast: React.FC<UpdateNotificationToastProps> = ({
  sales,
  inventory,
  settings,
  onOpenReports,
  onOpenChangelog,
  onSaveSettings,
}) => {
  const notifSettings: NotificationSettings = useMemo(
    () => ({
      ...DEFAULT_NOTIFICATION_SETTINGS,
      ...settings.notificationSettings,
    }),
    [settings.notificationSettings]
  );

  const [dismissedStoreUpdate, setDismissedStoreUpdate] = useState(false);
  const [dismissedAppUpdate, setDismissedAppUpdate] = useState(false);
  const [autoHidden, setAutoHidden] = useState(false);
  const pushedNativeRef = useRef(false);

  const storeSummary = useMemo(() => {
    const preset = settings.reportsSettings?.defaultTimeline ?? 'this_month';
    const range = resolveTimelineRange(
      preset,
      settings.reportsSettings?.customStart,
      settings.reportsSettings?.customEnd
    );
    let revenue = 0;
    let orders = 0;
    sales.forEach((s) => {
      if (s.status === 'VOIDED' || s.status === 'REFUNDED' || s.status === 'Refunded') return;
      const iso = getSaleIsoDate(s);
      if (range.startIso && iso < range.startIso) return;
      if (range.endIso && iso > range.endIso) return;
      orders += 1;
      revenue += Math.max(0, s.quantity * s.unitPrice - (s.discountAmount ?? 0));
    });
    const lowStockCount = inventory.filter((item) => item.quantity <= item.reorderPoint).length;
    return {
      rangeLabel: range.label,
      revenue,
      orders,
      lowStockCount,
    };
  }, [sales, inventory, settings.reportsSettings]);

  const showStoreCard =
    !autoHidden &&
    notifSettings.pushEnabled &&
    notifSettings.storeReportUpdates &&
    !dismissedStoreUpdate &&
    (storeSummary.orders > 0 || storeSummary.lowStockCount > 0);

  const hasUnseenAppUpdate =
    Boolean(LATEST_CHANGELOG_ENTRY) &&
    LATEST_CHANGELOG_ENTRY?.id !== notifSettings.lastSeenChangelogId;

  const showAppCard =
    !autoHidden &&
    notifSettings.pushEnabled &&
    notifSettings.appUpdateAlerts &&
    !dismissedAppUpdate &&
    hasUnseenAppUpdate;

  const rawDuration = Number(notifSettings.durationSeconds ?? 3);
  const durationMs = Math.min(30, Math.max(1, Number.isFinite(rawDuration) ? rawDuration : 3)) * 1000;

  useEffect(() => {
    if (autoHidden || (!showStoreCard && !showAppCard)) return;
    const timer = window.setTimeout(() => {
      setAutoHidden(true);
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [autoHidden, showStoreCard, showAppCard, durationMs]);

  useEffect(() => {
    if (pushedNativeRef.current) return;
    if (!notifSettings.pushEnabled) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    if (showAppCard && LATEST_CHANGELOG_ENTRY) {
      pushedNativeRef.current = true;
      new Notification(`${settings.storeName} · App Update`, {
        body: `${LATEST_CHANGELOG_ENTRY.date} — ${LATEST_CHANGELOG_ENTRY.title}`,
      });
    } else if (showStoreCard) {
      pushedNativeRef.current = true;
      new Notification(`${settings.storeName} · Store Report (${storeSummary.rangeLabel})`, {
        body: `${formatNumber(storeSummary.orders)} orders · ${formatCurrency(storeSummary.revenue)}`,
      });
    }
  }, [
    notifSettings.pushEnabled,
    showAppCard,
    showStoreCard,
    settings.storeName,
    storeSummary.orders,
    storeSummary.rangeLabel,
    storeSummary.revenue,
  ]);

  const handleDismissAppUpdate = () => {
    setDismissedAppUpdate(true);
    if (LATEST_CHANGELOG_ENTRY) {
      onSaveSettings({
        ...settings,
        notificationSettings: {
          ...notifSettings,
          lastSeenChangelogId: LATEST_CHANGELOG_ENTRY.id,
        },
      });
    }
  };

  if (!showStoreCard && !showAppCard) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-16 left-4 right-4 z-40 flex flex-col gap-2.5 md:top-5 md:left-auto md:right-5 md:w-[360px] pointer-events-none"
    >
      <AnimatePresence>
        {showAppCard && LATEST_CHANGELOG_ENTRY && (
          <motion.div
            key="app-update-toast"
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            role="status"
            className="pointer-events-auto rounded-xl border border-[#B89260]/45 bg-[#1F221B]/95 px-4 py-3 text-[#FAF8F3] shadow-lg backdrop-blur-sm"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#B89260]/20 text-[#D9B98C]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#D9B98C]">
                    New App Update · {LATEST_CHANGELOG_ENTRY.date}
                  </span>
                  <button
                    type="button"
                    onClick={handleDismissAppUpdate}
                    aria-label="Dismiss app update notification"
                    className="rounded-md p-1 text-[#A5A89C] hover:bg-white/10 hover:text-white transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[#F5F2EB]">
                  {LATEST_CHANGELOG_ENTRY.title}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleDismissAppUpdate();
                      onOpenChangelog();
                    }}
                    className="rounded-md bg-[#B89260] px-2.5 py-1 text-[11.5px] font-semibold text-[#161813] hover:bg-[#D4AE78] transition-colors"
                  >
                    View Changelog
                  </button>
                  <button
                    type="button"
                    onClick={handleDismissAppUpdate}
                    className="rounded-md px-2 py-1 text-[11.5px] text-[#C8C7BD] hover:text-white transition-colors"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {showStoreCard && (
          <motion.div
            key="store-report-toast"
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            role="status"
            className="pointer-events-auto rounded-xl border border-[#DDD6C7] bg-[#FCFBF8]/95 px-4 py-3 text-[#23281E] shadow-lg backdrop-blur-sm"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2E3628]/10 text-[#2E3628]">
                <BarChart3 className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#6E7166]">
                    <Bell className="h-3 w-3 text-[#9B7849]" />
                    Store Update · {storeSummary.rangeLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDismissedStoreUpdate(true)}
                    aria-label="Dismiss store update notification"
                    className="rounded-md p-1 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-0.5 text-[12.5px] text-[#23281E] tabular-nums">
                  <span className="font-semibold">{formatCurrency(storeSummary.revenue)}</span> across{' '}
                  <span className="font-medium">{formatNumber(storeSummary.orders)}</span> orders
                  {storeSummary.lowStockCount > 0
                    ? ` · ${storeSummary.lowStockCount} low-stock alert${storeSummary.lowStockCount === 1 ? '' : 's'}`
                    : ''}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedStoreUpdate(true);
                      onOpenReports();
                    }}
                    className="rounded-md bg-[#2C3327] px-2.5 py-1 text-[11.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] transition-colors"
                  >
                    Open Reports
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedStoreUpdate(true)}
                    className="rounded-md px-2 py-1 text-[11.5px] text-[#6E7166] hover:text-[#23281E] transition-colors"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
