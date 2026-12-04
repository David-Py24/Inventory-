import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  Download,
  Eraser,
  Globe,
  HardDrive,
  Lock,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserX,
} from 'lucide-react';
import {
  BackupDestination,
  BackupSchedule,
  CurrencyCode,
  LandingSection,
  RecoverySnapshot,
  ThemeMode,
  TimeframeKey,
  UserAccount,
  WorkspaceSettings,
} from '../types';
import { CURRENCY_OPTIONS } from '../utils/format';
import { ThemeToggle } from '../components/ThemeToggle';
import { PageGuideButton } from '../components/PageGuideButton';

export type SettingsTabKey = 'general' | 'system';

interface SettingsPageProps {
  settings: WorkspaceSettings;
  theme: ThemeMode;
  currentUser: UserAccount;
  activeTab: SettingsTabKey;
  onChangeTab: (tab: SettingsTabKey) => void;
  cloudSnapshots: RecoverySnapshot[];
  localSnapshots: RecoverySnapshot[];
  onChangeTheme: (next: ThemeMode) => void;
  onSaveSettings: (next: WorkspaceSettings) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => boolean;
  onCreateBackupSnapshot: (
    source: BackupDestination,
    label?: string
  ) => RecoverySnapshot | null;
  onRestoreBackupSnapshot: (snapshotId: string, source: BackupDestination) => boolean;
  onDeleteBackupSnapshot: (snapshotId: string, source: BackupDestination) => void;
  onCleanupLedgerData: () => { backedUpToCloud: boolean };
  onDeleteAccountAndCleanAll: () => void;
  onLaunchOnboarding?: () => void;
  onOpenLanding?: (section?: LandingSection) => void;
  rbacRestricted?: boolean;
  userRole?: string;
  onOpenSwitchUser?: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  theme,
  currentUser,
  activeTab,
  onChangeTab,
  cloudSnapshots,
  localSnapshots,
  onChangeTheme,
  onSaveSettings,
  onExportBackup,
  onImportBackup,
  onCreateBackupSnapshot,
  onRestoreBackupSnapshot,
  onDeleteBackupSnapshot,
  onCleanupLedgerData,
  onDeleteAccountAndCleanAll,
  onLaunchOnboarding,
  onOpenLanding,
  rbacRestricted = false,
  userRole = 'Staff',
  onOpenSwitchUser,
}) => {
  const [draft, setDraft] = useState<WorkspaceSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [systemStatus, setSystemStatus] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
    canQuickRestoreCloud?: boolean;
  } | null>(null);
  const [resetPanelOpen, setResetPanelOpen] = useState(false);
  const [selectedResetOption, setSelectedResetOption] = useState<'cleanup' | 'delete_account'>(
    'cleanup'
  );
  const [confirmStep, setConfirmStep] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const isCloudAccount =
    (currentUser.accountSource ??
      (currentUser.email.endsWith('@local.device') ? 'Local' : 'Cloud')) === 'Cloud';

  const isGeneralDirty =
    draft.storeName !== settings.storeName ||
    draft.workspaceSubtitle !== settings.workspaceSubtitle ||
    draft.ownerEmail !== settings.ownerEmail ||
    draft.currency !== settings.currency ||
    draft.defaultTimeframe !== settings.defaultTimeframe ||
    draft.budgetCycleDay !== settings.budgetCycleDay ||
    draft.defaultReorderPoint !== settings.defaultReorderPoint ||
    draft.lowStockAlerts !== settings.lowStockAlerts ||
    draft.includeBillsInSafeToSpend !== settings.includeBillsInSafeToSpend;

  const isBackupConfigDirty =
    JSON.stringify(draft.backupConfig) !== JSON.stringify(settings.backupConfig);

  const showSystemNotice = (
    type: 'success' | 'error' | 'info',
    message: string,
    canQuickRestoreCloud = false
  ) => {
    setSystemStatus({ type, message, canQuickRestoreCloud });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...draft,
      storeName: draft.storeName.trim() || 'HearthLedger',
      workspaceSubtitle: draft.workspaceSubtitle.trim() || 'Financial Command Center',
      ownerEmail: draft.ownerEmail.trim() || settings.ownerEmail,
      defaultReorderPoint: Math.max(0, Number(draft.defaultReorderPoint) || 0),
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2400);
  };

  const handleSaveBackupSetup = () => {
    onSaveSettings({
      ...settings,
      backupConfig: draft.backupConfig,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2400);
    showSystemNotice(
      'success',
      `Backup setup saved (${
        draft.backupConfig.destination === 'cloud' ? 'Cloud Backup' : 'Local Device Backup'
      }).`
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportBackup(String(reader.result ?? ''));
      showSystemNotice(
        ok ? 'success' : 'error',
        ok
          ? 'Workspace backup restored successfully from file.'
          : 'Invalid backup file. Please choose a HearthLedger backup export.'
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleRunCloudBackup = () => {
    const snap = onCreateBackupSnapshot('cloud', 'Manual Cloud Backup');
    if (snap) {
      showSystemNotice(
        'success',
        `Cloud backup saved for ${currentUser.email} at ${snap.createdAt}.`
      );
    } else {
      showSystemNotice(
        'error',
        'Sign in with a Cloud account to save backups to HearthLedger Cloud.'
      );
    }
  };

  const handleRunLocalSnapshot = () => {
    const snap = onCreateBackupSnapshot('local', 'Manual Device Backup');
    if (snap) {
      showSystemNotice('success', `Device backup saved at ${snap.createdAt}.`);
    }
  };

  const handleRestoreSnapshot = (snapshot: RecoverySnapshot) => {
    const ok = onRestoreBackupSnapshot(snapshot.id, snapshot.source);
    showSystemNotice(
      ok ? 'success' : 'error',
      ok
        ? `Restored "${snapshot.label}" from ${
            snapshot.source === 'cloud' ? 'Cloud Backup' : 'This Device'
          }.`
        : 'Unable to restore this backup.'
    );
  };

  const handleDownloadSnapshot = (snapshot: RecoverySnapshot) => {
    const blob = new Blob([snapshot.payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${settings.storeName.toLowerCase().replace(/\s+/g, '-')}-${snapshot.source}-backup.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleConfirmResetExecution = () => {
    if (selectedResetOption === 'cleanup') {
      const { backedUpToCloud } = onCleanupLedgerData();
      setConfirmStep(false);
      setResetPanelOpen(false);
      if (isCloudAccount && backedUpToCloud) {
        showSystemNotice(
          'info',
          `Device ledger data cleared. Your previous records were backed up to Cloud (${currentUser.email}) and can be restored anytime.`,
          true
        );
      } else if (isCloudAccount) {
        showSystemNotice(
          'info',
          `Device ledger data cleared. Existing Cloud Backup copies for ${currentUser.email} remain available for recovery.`,
          cloudSnapshots.length > 0
        );
      } else {
        showSystemNotice(
          'info',
          'Device ledger data cleared while keeping your local account signed in.'
        );
      }
      return;
    }

    setConfirmStep(false);
    setResetPanelOpen(false);
    onDeleteAccountAndCleanAll();
  };

  const combinedSnapshots = [...cloudSnapshots, ...localSnapshots].sort((a, b) =>
    b.id.localeCompare(a.id)
  );
  const latestCloudSnapshot = cloudSnapshots[0] ?? null;

  const inputCls =
    'w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]';

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
              Settings
            </h1>
            <PageGuideButton pageId="settings" />
          </div>
          <p className="mt-0.5 text-[13px] text-[#6E7166] dark:text-[#9A9E92]">
            Workspace preferences, backup storage setup, and ledger recovery controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {savedNotice && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6DEC8] bg-[#EEF6EF] px-3 py-1.5 text-[12.5px] font-medium text-[#2E5A36] dark:border-[#2D4A32] dark:bg-[#1A2B1D] dark:text-[#7BC488]">
              <Check className="h-3.5 w-3.5" />
              <span>Changes saved</span>
            </div>
          )}

          {onOpenLanding && (
            <button
              type="button"
              onClick={() => onOpenLanding('overview')}
              title="Open Landing & Docs"
              className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#161813] dark:text-[#F5F2EB] dark:hover:bg-[#22261D] transition-colors whitespace-nowrap shrink-0"
            >
              <Globe className="h-4 w-4 text-[#9B7849] dark:text-[#D4AE78]" />
              <span>Landing &amp; Docs</span>
            </button>
          )}
        </div>
      </div>

      {/* Settings Section Tabs: General | System & Recovery */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="inline-flex items-center gap-1 rounded-xl border border-[#E6E0D3] bg-[#EFEAE0]/70 p-1 dark:border-[#2D3227] dark:bg-[#161813]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'general'}
          onClick={() => onChangeTab('general')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'general'
              ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#24291F] dark:text-[#F5F2EB]'
              : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>General</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'system'}
          onClick={() => onChangeTab('system')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'system'
              ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#24291F] dark:text-[#F5F2EB]'
              : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>System &amp; Recovery</span>
        </button>
      </div>

      {/* ================= TAB 1: GENERAL SETTINGS ================= */}
      {activeTab === 'general' && (
        <>
          {/* Appearance Card */}
          <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Interface Appearance
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
                  Switch between warm Parchment Light mode and Olive-Charcoal Dark mode.
                </p>
              </div>

              <ThemeToggle
                theme={theme}
                onToggle={() => onChangeTheme(theme === 'dark' ? 'light' : 'dark')}
                variant="pill"
                className="self-start sm:self-auto"
              />
            </div>
          </section>

          {rbacRestricted ? (
            <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6 sm:p-8 text-center space-y-3">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D4AE78]">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                Workspace Settings Restricted by Team Permissions
              </h2>
              <p className="mx-auto max-w-md text-[13px] leading-relaxed text-[#6E7166] dark:text-[#9A9E92]">
                You are signed in as{' '}
                <strong className="text-[#23281E] dark:text-[#F5F2EB]">{userRole}</strong>. Store
                branding, currency, and ledger defaults are limited to Admin while Team Permissions
                are turned on.
              </p>
              {onOpenSwitchUser && (
                <button
                  type="button"
                  onClick={onOpenSwitchUser}
                  className="mt-1 inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors"
                >
                  Switch to Admin Account
                </button>
              )}
            </section>
          ) : (
            <form onSubmit={handleSave} className="space-y-5">
              {/* Store & Currency Card */}
              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#EFEAE0] dark:border-[#272B22] pb-3.5">
                  <div>
                    <h2 className="text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                      Store &amp; Currency
                    </h2>
                    <p className="mt-0.5 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
                      Updates your store name, page title, and currency formatting across all
                      pages.
                    </p>
                  </div>

                  {onLaunchOnboarding && (
                    <button
                      type="button"
                      onClick={onLaunchOnboarding}
                      className="self-start sm:self-auto rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap"
                    >
                      Run Setup Wizard
                    </button>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="settings-store-name"
                      className="mb-1.5 block text-[12px] font-medium text-[#5C6055] dark:text-[#B5BAAC]"
                    >
                      Store Name
                    </label>
                    <input
                      id="settings-store-name"
                      type="text"
                      required
                      value={draft.storeName}
                      onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
                      placeholder="HearthLedger"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="settings-currency"
                      className="mb-1.5 block text-[12px] font-medium text-[#5C6055] dark:text-[#B5BAAC]"
                    >
                      Display Currency
                    </label>
                    <select
                      id="settings-currency"
                      value={draft.currency}
                      onChange={(e) =>
                        setDraft({ ...draft, currency: e.target.value as CurrencyCode })
                      }
                      className={inputCls}
                    >
                      {CURRENCY_OPTIONS.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.code} — {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="settings-subtitle"
                      className="mb-1.5 block text-[12px] font-medium text-[#5C6055] dark:text-[#B5BAAC]"
                    >
                      Workspace Tagline
                    </label>
                    <input
                      id="settings-subtitle"
                      type="text"
                      value={draft.workspaceSubtitle}
                      onChange={(e) => setDraft({ ...draft, workspaceSubtitle: e.target.value })}
                      placeholder="Financial Command Center"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="settings-owner-email"
                      className="mb-1.5 block text-[12px] font-medium text-[#5C6055] dark:text-[#B5BAAC]"
                    >
                      Primary Contact Email
                    </label>
                    <input
                      id="settings-owner-email"
                      type="email"
                      value={draft.ownerEmail}
                      onChange={(e) => setDraft({ ...draft, ownerEmail: e.target.value })}
                      placeholder="owner@hearthledger.app"
                      className={inputCls}
                    />
                  </div>
                </div>
              </section>

              {/* Ledger & Inventory Preferences */}
              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6">
                <div className="border-b border-[#EFEAE0] dark:border-[#272B22] pb-3.5">
                  <h2 className="text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                    Ledger &amp; Inventory Defaults
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
                    Configure default reporting periods, reorder thresholds, and spending rules.
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="settings-timeframe"
                      className="mb-1.5 block text-[12px] font-medium text-[#5C6055] dark:text-[#B5BAAC]"
                    >
                      Default Overview Period
                    </label>
                    <select
                      id="settings-timeframe"
                      value={draft.defaultTimeframe}
                      onChange={(e) =>
                        setDraft({ ...draft, defaultTimeframe: e.target.value as TimeframeKey })
                      }
                      className={inputCls}
                    >
                      <option value="this_month">This Month</option>
                      <option value="last_month">Last Month</option>
                      <option value="quarter">This Quarter</option>
                      <option value="ytd">Year to Date</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="settings-cycle-day"
                      className="mb-1.5 block text-[12px] font-medium text-[#5C6055] dark:text-[#B5BAAC]"
                    >
                      Budget Cycle Day
                    </label>
                    <select
                      id="settings-cycle-day"
                      value={draft.budgetCycleDay}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          budgetCycleDay: e.target.value as WorkspaceSettings['budgetCycleDay'],
                        })
                      }
                      className={inputCls}
                    >
                      <option value="1">1st of Month</option>
                      <option value="15">15th of Month</option>
                      <option value="last">Last Day of Month</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="settings-reorder"
                      className="mb-1.5 block text-[12px] font-medium text-[#5C6055] dark:text-[#B5BAAC]"
                    >
                      Default Reorder Point
                    </label>
                    <input
                      id="settings-reorder"
                      type="number"
                      min="0"
                      step="1"
                      value={draft.defaultReorderPoint}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          defaultReorderPoint: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                </div>

                <div className="mt-5 divide-y divide-[#EFEAE0] dark:divide-[#272B22] border-t border-[#EFEAE0] dark:border-[#272B22]">
                  <label className="flex items-center justify-between gap-4 py-3.5 cursor-pointer">
                    <div>
                      <div className="text-[13px] font-medium text-[#23281E] dark:text-[#F5F2EB]">
                        Low-stock status warnings
                      </div>
                      <div className="text-[12px] text-[#6E7166] dark:text-[#9A9E92]">
                        Flag inventory items when quantity drops to or below their reorder point.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.lowStockAlerts}
                      onChange={(e) => setDraft({ ...draft, lowStockAlerts: e.target.checked })}
                      className="h-4 w-4 accent-[#2C3327] dark:accent-[#B89260] rounded cursor-pointer shrink-0"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-4 pt-3.5 cursor-pointer">
                    <div>
                      <div className="text-[13px] font-medium text-[#23281E] dark:text-[#F5F2EB]">
                        Deduct unpaid upcoming bills from Safe-to-Spend
                      </div>
                      <div className="text-[12px] text-[#6E7166] dark:text-[#9A9E92]">
                        Automatically reserve unpaid scheduled bills inside your dashboard
                        available balance.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.includeBillsInSafeToSpend}
                      onChange={(e) =>
                        setDraft({ ...draft, includeBillsInSafeToSpend: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#2C3327] dark:accent-[#B89260] rounded cursor-pointer shrink-0"
                    />
                  </label>
                </div>

                <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-[#EFEAE0] dark:border-[#272B22] pt-4">
                  {isGeneralDirty && (
                    <button
                      type="button"
                      onClick={() => setDraft(settings)}
                      className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#272C22] transition-colors"
                    >
                      Discard
                    </button>
                  )}
                  <button
                    type="submit"
                    className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors"
                  >
                    Save Settings
                  </button>
                </div>
              </section>
            </form>
          )}
        </>
      )}

      {/* ================= TAB 2: SYSTEM & RECOVERY ================= */}
      {activeTab === 'system' &&
        (rbacRestricted ? (
          <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6 sm:p-8 text-center space-y-3">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D4AE78]">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
              System &amp; Recovery Restricted by Team Permissions
            </h2>
            <p className="mx-auto max-w-md text-[13px] leading-relaxed text-[#6E7166] dark:text-[#9A9E92]">
              You are signed in as{' '}
              <strong className="text-[#23281E] dark:text-[#F5F2EB]">{userRole}</strong>. Backup
              settings, cloud recovery, and ledger resets are restricted to Admin while Team
              Permissions are enabled.
            </p>
            {onOpenSwitchUser && (
              <button
                type="button"
                onClick={onOpenSwitchUser}
                className="mt-1 inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors"
              >
                Switch to Admin Account
              </button>
            )}
          </section>
        ) : (
          <div className="space-y-5">
            {/* Feedback Banner */}
            {systemStatus && (
              <div
                className={`flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border px-4 py-3 text-[12.5px] ${
                  systemStatus.type === 'success'
                    ? 'border-[#C6DEC8] bg-[#EEF6EF] text-[#2E5A36] dark:border-[#2D4A32] dark:bg-[#1A2B1D] dark:text-[#7BC488]'
                    : systemStatus.type === 'error'
                      ? 'border-[#E5C9C5] bg-[#FDF7F6] text-[#9B3B2B] dark:border-[#7A3832] dark:bg-[#2D1A18] dark:text-[#F1B8B3]'
                      : 'border-[#DFCFAF] bg-[#FAF4E8] text-[#6B5028] dark:border-[#4B3D24] dark:bg-[#231E14] dark:text-[#E2C28D]'
                }`}
              >
                <span>{systemStatus.message}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {systemStatus.canQuickRestoreCloud && latestCloudSnapshot && (
                    <button
                      type="button"
                      onClick={() => handleRestoreSnapshot(latestCloudSnapshot)}
                      className="rounded-lg bg-[#2C3327] px-3 py-1 text-[11.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] whitespace-nowrap"
                    >
                      Restore from Cloud
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSystemStatus(null)}
                    className="text-[11.5px] font-medium underline underline-offset-2 opacity-80 hover:opacity-100"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* SECTION 1: SEPARATE BACKUP STORAGE SETUP (CLOUD OR LOCAL) */}
            <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6 space-y-5">
              <div className="border-b border-[#EFEAE0] dark:border-[#272B22] pb-3.5">
                <h2 className="text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Backup Storage Setup
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
                  Choose whether workspace backups are synced to your signed-in Cloud account or
                  stored locally on this device.
                </p>
              </div>

              {/* Destination Selector: Cloud vs Local */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      backupConfig: { ...draft.backupConfig, destination: 'cloud' },
                    })
                  }
                  className={`flex items-start gap-3.5 rounded-xl border p-4 text-left transition-colors ${
                    draft.backupConfig.destination === 'cloud'
                      ? 'border-[#2C3327] bg-[#F4EFE4] dark:border-[#B89260] dark:bg-[#1F231B]'
                      : 'border-[#E6E0D3] bg-white/50 hover:bg-[#F7F3EA] dark:border-[#2D3227] dark:bg-[#1B1E17] dark:hover:bg-[#22261D]'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      draft.backupConfig.destination === 'cloud'
                        ? 'bg-[#2C3327] text-[#E0B75E] dark:bg-[#B89260] dark:text-[#161813]'
                        : 'bg-[#EFEAE0] text-[#5C6055] dark:bg-[#262B20] dark:text-[#9A9E92]'
                    }`}
                  >
                    <Cloud className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                      Cloud Backup
                    </div>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[#6E7166] dark:text-[#9A9E92]">
                      Save backups to HearthLedger Cloud so your records stay recoverable even after
                      clearing data on this device.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      backupConfig: { ...draft.backupConfig, destination: 'local' },
                    })
                  }
                  className={`flex items-start gap-3.5 rounded-xl border p-4 text-left transition-colors ${
                    draft.backupConfig.destination === 'local'
                      ? 'border-[#2C3327] bg-[#F4EFE4] dark:border-[#B89260] dark:bg-[#1F231B]'
                      : 'border-[#E6E0D3] bg-white/50 hover:bg-[#F7F3EA] dark:border-[#2D3227] dark:bg-[#1B1E17] dark:hover:bg-[#22261D]'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      draft.backupConfig.destination === 'local'
                        ? 'bg-[#2C3327] text-[#E0B75E] dark:bg-[#B89260] dark:text-[#161813]'
                        : 'bg-[#EFEAE0] text-[#5C6055] dark:bg-[#262B20] dark:text-[#9A9E92]'
                    }`}
                  >
                    <HardDrive className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                      Local Device Backup
                    </div>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[#6E7166] dark:text-[#9A9E92]">
                      Keep backup copies on this device and export portable backup files for
                      offline safekeeping.
                    </p>
                  </div>
                </button>
              </div>

              {/* Active Mode Configuration Details */}
              {draft.backupConfig.destination === 'cloud' ? (
                <div className="space-y-4 border-t border-[#EFEAE0] dark:border-[#272B22] pt-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-[12.5px] text-[#5C6055] dark:text-[#B5BAAC]">
                      {isCloudAccount ? (
                        <>
                          Connected account:{' '}
                          <strong className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                            {currentUser.name}
                          </strong>{' '}
                          <span className="text-[#7D8075] dark:text-[#8E9285]">
                            · {currentUser.email} ·{' '}
                            {settings.backupConfig.lastCloudBackupAt
                              ? `Last backup ${settings.backupConfig.lastCloudBackupAt}`
                              : 'No cloud backup yet'}
                          </span>
                        </>
                      ) : (
                        <>
                          Signed in with a{' '}
                          <strong className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                            Local-only account
                          </strong>{' '}
                          ({currentUser.name}). Switch to a Cloud account to enable cloud backups.
                        </>
                      )}
                    </div>

                    {isCloudAccount ? (
                      <button
                        type="button"
                        onClick={handleRunCloudBackup}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                      >
                        <Cloud className="h-3.5 w-3.5" />
                        <span>Back Up to Cloud Now</span>
                      </button>
                    ) : (
                      onOpenSwitchUser && (
                        <button
                          type="button"
                          onClick={onOpenSwitchUser}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                        >
                          Switch to Cloud Account
                        </button>
                      )
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="backup-cloud-schedule"
                        className="mb-1.5 block text-[12px] font-medium text-[#5C6055] dark:text-[#B5BAAC]"
                      >
                        Cloud Backup Schedule
                      </label>
                      <select
                        id="backup-cloud-schedule"
                        value={draft.backupConfig.schedule}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            backupConfig: {
                              ...draft.backupConfig,
                              schedule: e.target.value as BackupSchedule,
                            },
                          })
                        }
                        className={inputCls}
                      >
                        <option value="daily">Daily Automatic Backup</option>
                        <option value="weekly">Weekly Automatic Backup</option>
                        <option value="manual">Manual Backup Only</option>
                      </select>
                    </div>

                    <label className="flex items-center justify-between gap-4 rounded-lg border border-[#EFEAE0] dark:border-[#272B22] px-3.5 py-2.5 cursor-pointer self-end">
                      <div>
                        <div className="text-[12.5px] font-medium text-[#23281E] dark:text-[#F5F2EB]">
                          Auto-sync before data cleanup
                        </div>
                        <div className="text-[11.5px] text-[#6E7166] dark:text-[#9A9E92]">
                          Save a cloud recovery point whenever local data is cleaned.
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={draft.backupConfig.autoCloudSync}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            backupConfig: {
                              ...draft.backupConfig,
                              autoCloudSync: e.target.checked,
                            },
                          })
                        }
                        className="h-4 w-4 accent-[#2C3327] dark:accent-[#B89260] rounded cursor-pointer shrink-0"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 border-t border-[#EFEAE0] dark:border-[#272B22] pt-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-[12.5px] text-[#5C6055] dark:text-[#B5BAAC]">
                      Storage target:{' '}
                      <strong className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                        This Device (Offline)
                      </strong>{' '}
                      <span className="text-[#7D8075] dark:text-[#8E9285]">
                        ·{' '}
                        {settings.backupConfig.lastLocalBackupAt
                          ? `Last backup ${settings.backupConfig.lastLocalBackupAt}`
                          : 'No device backup saved yet'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleRunLocalSnapshot}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                    >
                      <HardDrive className="h-3.5 w-3.5" />
                      <span>Save Device Backup Now</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="backup-local-schedule"
                        className="mb-1.5 block text-[12px] font-medium text-[#5C6055] dark:text-[#B5BAAC]"
                      >
                        Device Backup Frequency
                      </label>
                      <select
                        id="backup-local-schedule"
                        value={draft.backupConfig.schedule}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            backupConfig: {
                              ...draft.backupConfig,
                              schedule: e.target.value as BackupSchedule,
                            },
                          })
                        }
                        className={inputCls}
                      >
                        <option value="daily">Daily Device Backup</option>
                        <option value="weekly">Weekly Device Backup</option>
                        <option value="manual">Manual Backup Only</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="backup-local-retention"
                        className="mb-1.5 block text-[12px] font-medium text-[#5C6055] dark:text-[#B5BAAC]"
                      >
                        Backups Kept on Device
                      </label>
                      <select
                        id="backup-local-retention"
                        value={draft.backupConfig.localRetentionCount}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            backupConfig: {
                              ...draft.backupConfig,
                              localRetentionCount: Number(e.target.value),
                            },
                          })
                        }
                        className={inputCls}
                      >
                        <option value={3}>Keep last 3 backups</option>
                        <option value={5}>Keep last 5 backups</option>
                        <option value={10}>Keep last 10 backups</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {isBackupConfigDirty && (
                <div className="flex items-center justify-end gap-2.5 border-t border-[#EFEAE0] dark:border-[#272B22] pt-4">
                  <button
                    type="button"
                    onClick={() => setDraft(settings)}
                    className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] transition-colors"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveBackupSetup}
                    className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors"
                  >
                    Save Backup Setup
                  </button>
                </div>
              )}
            </section>

            {/* SECTION 2: BACKUP & RECOVERY OPTIONS */}
            <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6 space-y-5">
              <div className="border-b border-[#EFEAE0] dark:border-[#272B22] pb-3.5">
                <h2 className="text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Backup &amp; Recovery Options
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
                  Export portable backup files, restore from disk, or recover a saved Cloud or Local
                  backup.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#272C22] transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export Backup File</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#F3EFE6] dark:border-[#34392E] dark:bg-[#161813] dark:text-[#F5F2EB] dark:hover:bg-[#22261D] transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Restore from File</span>
                </button>

                {isCloudAccount && latestCloudSnapshot && (
                  <button
                    type="button"
                    onClick={() => handleRestoreSnapshot(latestCloudSnapshot)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#C6DEC8] bg-[#EEF6EF] px-3.5 py-2 text-[12.5px] font-medium text-[#2E5A36] hover:bg-[#E1EFE3] dark:border-[#2D4A32] dark:bg-[#1A2B1D] dark:text-[#7BC488] dark:hover:bg-[#213825] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Cloud className="h-3.5 w-3.5" />
                    <span>Retrieve Latest from Cloud</span>
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              {/* Saved Recovery Points List */}
              <div className="border-t border-[#EFEAE0] dark:border-[#272B22] pt-4 space-y-2.5">
                <div className="flex items-center justify-between text-[12px] text-[#6E7166] dark:text-[#9A9E92]">
                  <span className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                    Saved Recovery Points
                  </span>
                  <span className="tabular-nums">
                    {cloudSnapshots.length} Cloud · {localSnapshots.length} Local
                  </span>
                </div>

                {combinedSnapshots.length === 0 ? (
                  <p className="text-[12.5px] text-[#7D8075] dark:text-[#8E9285] py-2">
                    No saved backups yet. Create a Cloud or Device backup above to enable one-click
                    recovery.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] rounded-lg border border-[#EFEAE0] dark:border-[#272B22]">
                    {combinedSnapshots.map((snap) => (
                      <div
                        key={snap.id}
                        className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between px-3.5 py-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFEAE0] text-[#2C3327] dark:bg-[#24291F] dark:text-[#D4AE78]">
                            {snap.source === 'cloud' ? (
                              <Cloud className="h-4 w-4" />
                            ) : (
                              <HardDrive className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-medium text-[#23281E] dark:text-[#F5F2EB]">
                              {snap.label}
                            </div>
                            <div className="mt-0.5 text-[11.5px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums">
                              {snap.source === 'cloud' ? 'Cloud Backup' : 'Local Device'} ·{' '}
                              {snap.createdAt} · {snap.summary.inventory} items ·{' '}
                              {snap.summary.sales} sales
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                          <button
                            type="button"
                            onClick={() => handleRestoreSnapshot(snap)}
                            className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-2.5 py-1.5 text-[11.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#272C22] transition-colors whitespace-nowrap"
                          >
                            Restore
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadSnapshot(snap)}
                            title="Download backup file"
                            aria-label={`Download ${snap.label}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E0D3] text-[#5C6055] hover:bg-[#EFEAE0] dark:border-[#2D3227] dark:text-[#9A9E92] dark:hover:bg-[#22261D] transition-colors"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteBackupSnapshot(snap.id, snap.source)}
                            title="Remove recovery point"
                            aria-label={`Delete ${snap.label}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E0D3] text-[#9B3B2B] hover:bg-[#FDF7F6] dark:border-[#2D3227] dark:text-[#F1B8B3] dark:hover:bg-[#2D1A18] transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* SECTION 3: RESET LEDGER DATA (2 OPTIONS: CLEAN UP DATA vs DELETE ACCOUNT) */}
            <section className="rounded-xl border border-[#E5C9C5] bg-[#FCFBF8] dark:border-[#532B27] dark:bg-[#161813] p-5 sm:p-6 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#9B3B2B] dark:text-[#F1B8B3]">
                    Reset Ledger Data
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
                    Clean up local ledger records (recoverable from Cloud) or permanently delete
                    your account and all associated data.
                  </p>
                </div>

                {!resetPanelOpen && (
                  <button
                    type="button"
                    onClick={() => {
                      setResetPanelOpen(true);
                      setConfirmStep(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5C9C5] bg-[#FDF7F6] px-3.5 py-2 text-[12.5px] font-medium text-[#9B3B2B] hover:bg-[#F9EAE8] dark:border-[#7A3832] dark:bg-[#2D1A18] dark:text-[#F1B8B3] dark:hover:bg-[#3A221F] transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset Ledger Data</span>
                  </button>
                )}
              </div>

              {resetPanelOpen && (
                <div className="space-y-4 border-t border-[#EFEAE0] dark:border-[#272B22] pt-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Option 1: Clean up data (Keep account — Cloud recoverable) */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedResetOption('cleanup');
                        setConfirmStep(false);
                      }}
                      className={`flex items-start gap-3.5 rounded-xl border p-4 text-left transition-colors ${
                        selectedResetOption === 'cleanup'
                          ? 'border-[#B89260] bg-[#FAF4E8] dark:border-[#B89260] dark:bg-[#231E14]'
                          : 'border-[#E6E0D3] bg-white/60 hover:bg-[#F7F3EA] dark:border-[#2D3227] dark:bg-[#1B1E17] dark:hover:bg-[#22261D]'
                      }`}
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          selectedResetOption === 'cleanup'
                            ? 'bg-[#B89260] text-[#FCFBF8] dark:text-[#161813]'
                            : 'bg-[#EFEAE0] text-[#5C6055] dark:bg-[#262B20] dark:text-[#9A9E92]'
                        }`}
                      >
                        <Eraser className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                          Clean Up Data
                        </div>
                        <p className="mt-1 text-[12px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                          Clears ledger records on this device while keeping your account signed
                          in.{' '}
                          {isCloudAccount
                            ? 'Data can be retrieved later from Cloud Backup.'
                            : 'Sign in with a Cloud account to retrieve data later from the cloud.'}
                        </p>
                      </div>
                    </button>

                    {/* Option 2: Delete Account (Clean all account data) */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedResetOption('delete_account');
                        setConfirmStep(false);
                      }}
                      className={`flex items-start gap-3.5 rounded-xl border p-4 text-left transition-colors ${
                        selectedResetOption === 'delete_account'
                          ? 'border-[#C85A4B] bg-[#FDF2F0] dark:border-[#9E443B] dark:bg-[#2A1816]'
                          : 'border-[#E6E0D3] bg-white/60 hover:bg-[#F7F3EA] dark:border-[#2D3227] dark:bg-[#1B1E17] dark:hover:bg-[#22261D]'
                      }`}
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          selectedResetOption === 'delete_account'
                            ? 'bg-[#B91C1C] text-white'
                            : 'bg-[#EFEAE0] text-[#9B3B2B] dark:bg-[#262B20] dark:text-[#F1B8B3]'
                        }`}
                      >
                        <UserX className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#9B3B2B] dark:text-[#F1B8B3]">
                          Delete Account (Clean All Data)
                        </div>
                        <p className="mt-1 text-[12px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                          Permanently removes your account ({currentUser.email}), clears all device
                          ledger records, and erases all Cloud Backup copies.
                        </p>
                      </div>
                    </button>
                  </div>

                  {/* Contextual Summary + Confirmation Controls */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-[#EFEAE0] dark:border-[#272B22] pt-3.5">
                    <div className="flex items-start gap-2 text-[12px] text-[#5C6055] dark:text-[#B5BAAC]">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#9B7849] dark:text-[#E0B75E]" />
                      <span>
                        {selectedResetOption === 'cleanup'
                          ? isCloudAccount
                            ? `Cloud account active (${currentUser.email}): a backup copy will be saved to Cloud Backup before clearing data on this device.`
                            : 'Local account active: export a backup file first if you need to recover these records later.'
                          : 'This action cannot be undone. Your account login, ledger entries, and cloud backups will be permanently removed.'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                      <button
                        type="button"
                        onClick={() => {
                          setResetPanelOpen(false);
                          setConfirmStep(false);
                        }}
                        className="rounded-lg px-3 py-1.5 text-[12px] font-medium text-[#6E7166] hover:bg-[#EFEAE0] dark:text-[#9A9E92] dark:hover:bg-[#22261D]"
                      >
                        Cancel
                      </button>

                      {!confirmStep ? (
                        <button
                          type="button"
                          onClick={() => setConfirmStep(true)}
                          className={`rounded-lg px-3.5 py-1.5 text-[12px] font-semibold transition-colors whitespace-nowrap ${
                            selectedResetOption === 'delete_account'
                              ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                              : 'bg-[#2C3327] text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78]'
                          }`}
                        >
                          {selectedResetOption === 'cleanup'
                            ? 'Continue Clean Up'
                            : 'Continue Delete Account'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleConfirmResetExecution}
                          className="rounded-lg bg-[#B91C1C] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#991B1B] transition-colors whitespace-nowrap"
                        >
                          {selectedResetOption === 'cleanup'
                            ? 'Confirm Clean Up Data'
                            : 'Confirm Delete Account'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        ))}
    </div>
  );
};
