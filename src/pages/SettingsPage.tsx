import React, { useEffect, useRef, useState } from 'react';
import { PageGuideButton } from '../components/PageGuideButton';
import { Check, ChevronDown, ChevronRight, Cloud, CloudUpload, Download, RotateCcw, Upload } from 'lucide-react';
import { BusinessType, CurrencyCode, InventoryFieldKey, NotificationSettings, ReportsSettings, ReportsStatusScope, ReportsTimelinePreset, SaleChannel, SalesFieldKey, ShortcutAction, TimeframeKey, WorkspaceSettings } from '../types';
import { REPORT_ACCENT_PRESETS } from '../utils/salesReportBuilder';
import { CHANGELOG_ENTRIES } from '../utils/documentationParser';
import { api, isWebRuntime, type HostedWorkspaceMergePreview, type WorkspaceSnapshot } from '../api/client';
import { CURRENCY_OPTIONS } from '../utils/format';
import {
  DEFAULT_INVENTORY_COLUMN_LABELS,
  INVENTORY_COLUMN_KEYS,
  MAX_COLUMN_LABEL_LENGTH,
  sanitizeInventoryColumnLabels,
} from '../utils/inventoryColumns';

export type SettingsSectionId = 'general' | 'sales' | 'inventory' | 'reports' | 'notifications' | 'accounts' | 'documentation' | 'data' | 'local-accounts';

interface SettingsPageProps {
  settings: WorkspaceSettings;
  isOnline?: boolean;
  localAccountsEnabled?: boolean;
  canManageLocalAccounts?: boolean;
  initialSection?: SettingsSectionId;
  onSaveSettings: (next: WorkspaceSettings) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => boolean;
  onResetAll: () => void;
}

const SETTINGS_NAV_ITEMS: { id: SettingsSectionId; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'sales', label: 'Sales' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'reports', label: 'Reports' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'accounts', label: 'Accounts' },
  { id: 'documentation', label: 'Documentation' },
  { id: 'data', label: 'Backups & reset' },
  { id: 'local-accounts', label: 'Local accounts' },
];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  isOnline = true,
  localAccountsEnabled = false,
  canManageLocalAccounts = false,
  initialSection,
  onSaveSettings,
  onExportBackup,
  onImportBackup,
  onResetAll,
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(initialSection ?? 'general');
  const [changelogSearch, setChangelogSearch] = useState('');
  const [browserPushPermission, setBrowserPushPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [draft, setDraft] = useState<WorkspaceSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [importStatus, setImportStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [cloudBusy, setCloudBusy] = useState<'push' | 'merge' | null>(null);
  const [backupPreview, setBackupPreview] = useState<{
    snapshot: WorkspaceSnapshot;
    localCounts: Record<string, number>;
    cloudCounts: Record<string, number>;
    cloudHasData: boolean;
    backedUpAt: string | null;
  } | null>(null);
  const [mergePreview, setMergePreview] = useState<{
    snapshot: WorkspaceSnapshot;
    result: HostedWorkspaceMergePreview;
    direction: 'to-hosted' | 'to-desktop';
  } | null>(null);
  const [cloudApiUrl, setCloudApiUrl] = useState(() => {
    try {
      return localStorage.getItem('tallyledger_cloud_backup_api_url') || import.meta.env.VITE_CLOUD_BACKUP_API_URL || '';
    } catch {
      return import.meta.env.VITE_CLOUD_BACKUP_API_URL || '';
    }
  });
  const [cloudAccessToken, setCloudAccessToken] = useState('');
  const [lastCloudBackupAt, setLastCloudBackupAt] = useState<string | null>(null);
  const [cloudNotice, setCloudNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [localAccounts, setLocalAccounts] = useState<Array<{ id: string; name: string; username: string; email: string | null; status: string; is_admin: number; created_at: string }>>([]);
  const [newLocalName, setNewLocalName] = useState('');
  const [newLocalUsername, setNewLocalUsername] = useState('');
  const [newLocalEmail, setNewLocalEmail] = useState('');
  const [newLocalPassword, setNewLocalPassword] = useState('');
  const [localRecoveryKey, setLocalRecoveryKey] = useState<string | null>(null);
  const [localCredentialBundle, setLocalCredentialBundle] = useState<{ username: string; temporaryPassword: string; recoveryKey: string } | null>(null);
  const [localAccountNotice, setLocalAccountNotice] = useState<string | null>(null);
  const [archiveConfirmation, setArchiveConfirmation] = useState<{ id: string; username: string } | null>(null);
  const [sqliteBackupBusy, setSqliteBackupBusy] = useState<'export' | 'restore' | null>(null);
  const [sqliteBackupNotice, setSqliteBackupNotice] = useState<string | null>(null);
  const [driveIdentity, setDriveIdentity] = useState<{ accountId: string; workspaceId: string; name: string } | null>(null);
  const [driveStatus, setDriveStatus] = useState<{ configured: boolean; connected: boolean; email: string } | null>(null);
  const [driveBusy, setDriveBusy] = useState<'connect' | 'backup' | 'restore' | 'list' | 'disconnect' | null>(null);
  const [driveNotice, setDriveNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [driveBackupPreview, setDriveBackupPreview] = useState<{ workspaceId: string; accountName: string; schemaVersion: number; exportedAt: string; bytes: Uint8Array; fileName: string } | null>(null);
  const [driveBackups, setDriveBackups] = useState<Array<{ id: string; name: string; size: string; modifiedTime: string; appProperties?: Record<string, string> }>>([]);
  const [selectedDriveBackup, setSelectedDriveBackup] = useState<{ id: string; name: string; modifiedTime: string; sourceWorkspaceId: string; schemaVersion: number } | null>(null);
  const [showAdvancedSync, setShowAdvancedSync] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sqliteRestoreInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isWebRuntime || !localAccountsEnabled) return;
    api.getLocalAccountIdentity().then(async (identity) => {
      setDriveIdentity(identity);
      const status = await window.tallyLedger?.drive.status(identity.workspaceId);
      if (status) setDriveStatus(status);
    }).catch((err) => {
      setDriveNotice({ type: 'error', message: err instanceof Error ? err.message : 'Could not check Google Drive.' });
    });
  }, [localAccountsEnabled]);

  const handleConnectDrive = async () => {
    if (!driveIdentity || !window.tallyLedger?.drive) return;
    setDriveBusy('connect');
    setDriveNotice(null);
    try {
      const result = await window.tallyLedger.drive.connect(driveIdentity.workspaceId);
      setDriveStatus({ configured: true, connected: true, email: result.email });
      setDriveNotice({ type: 'success', message: `Google Drive connected for ${result.email}.` });
    } catch (err) {
      setDriveNotice({ type: 'error', message: err instanceof Error ? err.message : 'Could not connect Google Drive.' });
    } finally {
      setDriveBusy(null);
    }
  };

  const handleDisconnectDrive = async () => {
    if (!driveIdentity || !window.tallyLedger?.drive) return;
    if (!window.confirm(`Disconnect Google Drive for ${driveIdentity.name}? Your existing backups in Google Drive will not be deleted.`)) return;
    setDriveBusy('disconnect');
    setDriveNotice(null);
    try {
      await window.tallyLedger.drive.disconnect(driveIdentity.workspaceId);
      setDriveStatus((status) => status ? { ...status, connected: false, email: '' } : status);
      setDriveBackups([]);
      setDriveNotice({ type: 'success', message: 'Google Drive disconnected on this computer. Your existing backups in Google Drive were not changed.' });
    } catch (err) {
      setDriveNotice({ type: 'error', message: err instanceof Error ? err.message : 'Could not disconnect Google Drive.' });
    } finally {
      setDriveBusy(null);
    }
  };

  const handleReviewDriveBackup = async () => {
    if (!driveIdentity || !window.tallyLedger?.drive) return;
    setDriveBusy('backup');
    setDriveNotice(null);
    setDriveBackupPreview(null);
    try {
      if (!driveStatus?.connected) throw new Error('Connect Google Drive before creating a backup.');
      const exportResult = await api.exportLocalWorkspaceSqlite();
      const bytes = new Uint8Array(await exportResult.file.arrayBuffer());
      const safeAccountName = driveIdentity.name.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'workspace';
      setDriveBackupPreview({
        workspaceId: exportResult.manifest.workspaceId,
        accountName: driveIdentity.name,
        schemaVersion: exportResult.manifest.schemaVersion,
        exportedAt: exportResult.manifest.exportedAt,
        bytes,
        fileName: `Inventory-${safeAccountName}-${new Date(exportResult.manifest.exportedAt).toISOString().replace(/[:.]/g, '-')}.sqlite`,
      });
    } catch (err) {
      setDriveNotice({ type: 'error', message: err instanceof Error ? err.message : 'Could not prepare the Google Drive backup.' });
    } finally {
      setDriveBusy(null);
    }
  };

  const confirmDriveBackup = async () => {
    if (!driveBackupPreview || !window.tallyLedger?.drive) return;
    setDriveBusy('backup');
    setDriveNotice(null);
    try {
      await window.tallyLedger.drive.upload(driveBackupPreview);
      setDriveNotice({ type: 'success', message: 'Backup saved to Google Drive.' });
      setDriveBackupPreview(null);
    } catch (err) {
      setDriveNotice({ type: 'error', message: err instanceof Error ? err.message : 'Google Drive backup failed.' });
    } finally {
      setDriveBusy(null);
    }
  };

  const handleListDriveBackups = async () => {
    if (!driveIdentity || !window.tallyLedger?.drive) return;
    setDriveBusy('list');
    setDriveNotice(null);
    setSelectedDriveBackup(null);
    try {
      const files = await window.tallyLedger.drive.list(driveIdentity.workspaceId);
      setDriveBackups(files);
      if (!files.length) setDriveNotice({ type: 'success', message: 'No backups were found in your connected Google Drive folder.' });
    } catch (err) {
      setDriveNotice({ type: 'error', message: err instanceof Error ? err.message : 'Could not load Google Drive backups.' });
    } finally {
      setDriveBusy(null);
    }
  };

  const confirmDriveRestore = async () => {
    if (!selectedDriveBackup || !driveIdentity || !window.tallyLedger?.drive) return;
    const isTransfer = selectedDriveBackup.sourceWorkspaceId !== driveIdentity.workspaceId;
    const confirmation = isTransfer
      ? `This backup is from another computer or account. Restore it into ${driveIdentity.name}'s account and replace its current store data? We'll save an automatic backup of your current data first.`
      : `Restore the backup from ${new Date(selectedDriveBackup.modifiedTime).toLocaleString()} into ${driveIdentity.name}'s store? We'll save an automatic backup of your current data first.`;
    if (!window.confirm(confirmation)) return;
    setDriveBusy('restore');
    setDriveNotice(null);
    try {
      const current = await api.exportLocalWorkspaceSqlite();
      const metadata = driveBackups.find((file) => file.id === selectedDriveBackup.id)?.appProperties;
      if (typeof metadata?.workspaceId !== 'string') throw new Error('This backup is missing required store information and cannot be restored.');
      if (Number(metadata?.schemaVersion) !== current.manifest.schemaVersion) throw new Error('This backup was created by a different version of the app. Please update the app to restore it.');
      const downloaded = await window.tallyLedger.drive.download({ workspaceId: driveIdentity.workspaceId, fileId: selectedDriveBackup.id });
      if (downloaded.sourceWorkspaceId !== metadata.workspaceId || downloaded.schemaVersion !== Number(metadata.schemaVersion)) throw new Error('This backup changed after you selected it. Please refresh the backup list and try again.');
      const restored = await api.restoreLocalWorkspaceSqlite(
        new Blob([new Uint8Array(downloaded.bytes).buffer], { type: 'application/vnd.sqlite3' }), isTransfer
      );
      setDriveNotice({ type: 'success', message: `${isTransfer ? 'Backup restored to this account.' : 'Store data restored.'} A backup of your previous data was saved (${restored.safetyExportFileName}).` });
      setSelectedDriveBackup(null);
      onResetAll();
    } catch (err) {
      setDriveNotice({ type: 'error', message: err instanceof Error ? err.message : 'Could not restore the selected Google Drive backup.' });
    } finally {
      setDriveBusy(null);
    }
  };

  const visibleNavItems = SETTINGS_NAV_ITEMS.filter((item) =>
    item.id !== 'local-accounts' || (localAccountsEnabled && canManageLocalAccounts)
  );

  useEffect(() => {
    if (!localAccountsEnabled || !canManageLocalAccounts) return;
    api.getLocalAccounts().then(setLocalAccounts).catch((err) => {
      setLocalAccountNotice(err instanceof Error ? err.message : 'Could not load local accounts.');
    });
  }, [localAccountsEnabled, canManageLocalAccounts]);

  const handleCreateLocalAccount = async () => {
    setLocalAccountNotice(null);
    setLocalRecoveryKey(null);
    try {
      const result = await api.createLocalAccount({
        name: newLocalName.trim(), username: newLocalUsername.trim(),
        email: newLocalEmail.trim() || undefined, password: newLocalPassword,
      });
      setLocalAccounts((current) => [...current, {
        id: result.account.id, name: result.account.name, username: result.account.username,
        email: result.account.email, status: result.account.status,
        is_admin: result.account.isAdmin ? 1 : 0, created_at: result.account.createdAt,
      }]);
      setLocalRecoveryKey(result.recoveryKey);
      setNewLocalName('');
      setNewLocalUsername('');
      setNewLocalEmail('');
      setNewLocalPassword('');
    } catch (err) {
      setLocalAccountNotice(err instanceof Error ? err.message : 'Could not create local account.');
    }
  };

  const handleResetLocalAccount = async (account: { id: string; username: string }) => {
    setLocalAccountNotice(null);
    try {
      const credentials = await api.resetLocalAccount(account.id);
      setLocalCredentialBundle({ username: account.username, ...credentials });
    } catch (err) {
      setLocalAccountNotice(err instanceof Error ? err.message : 'Could not reset this local account.');
    }
  };

  const handleArchiveLocalAccount = async () => {
    if (!archiveConfirmation) return;
    setLocalAccountNotice(null);
    try {
      const result = await api.archiveLocalAccount(archiveConfirmation.id);
      setLocalAccounts((accounts) => accounts.filter((account) => account.id !== archiveConfirmation.id));
      setLocalAccountNotice(`Account archived. Verified export saved as ${result.exportFileName} in the local backups folder.`);
      setArchiveConfirmation(null);
    } catch (err) {
      setLocalAccountNotice(err instanceof Error ? err.message : 'Could not archive this local account.');
    }
  };

  const handleExportLocalSqlite = async () => {
    setSqliteBackupBusy('export');
    setSqliteBackupNotice(null);
    try {
      const result = await api.exportLocalWorkspaceSqlite();
      const baseName = `tallyledger-workspace-${result.manifest.workspaceId}`;
      const download = (blob: Blob, filename: string) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      };
      download(result.file, `${baseName}.sqlite`);
      download(new Blob([JSON.stringify(result.manifest, null, 2)], { type: 'application/json' }), `${baseName}.manifest.json`);
      setSqliteBackupNotice('Backup files downloaded. Keep both files together in a safe folder.');
    } catch (err) {
      setSqliteBackupNotice(err instanceof Error ? err.message : 'Could not download the backup files.');
    } finally {
      setSqliteBackupBusy(null);
    }
  };

  const handleRestoreLocalSqlite = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!window.confirm(`Restore ${file.name} into this account? We'll save an automatic backup of your current data first.`)) return;
    setSqliteBackupBusy('restore');
    setSqliteBackupNotice(null);
    try {
      const result = await api.restoreLocalWorkspaceSqlite(file);
      setSqliteBackupNotice(`Store data restored. A backup of your previous data was saved (${result.safetyExportFileName}).`);
      onResetAll();
    } catch (err) {
      setSqliteBackupNotice(err instanceof Error ? err.message : 'Could not restore the backup file.');
    } finally {
      setSqliteBackupBusy(null);
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem('tallyledger_cloud_backup_api_url', cloudApiUrl.trim());
    } catch {
      // URL is non-secret; keeping it is optional.
    }
  }, [cloudApiUrl]);

  const handleCloudBackup = async () => {
    setCloudBusy('push');
    setCloudNotice(null);
    try {
      if (!/^https:\/\//i.test(cloudApiUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cloudApiUrl)) {
        throw new Error('Enter a valid online store address starting with https://.');
      }
      if (!cloudAccessToken.trim()) throw new Error('Enter your sync key.');
      const local = await api.getLocalBackupSnapshot();
      const cloud = await api.previewHostedCloudBackup(cloudApiUrl, cloudAccessToken.trim());
      setBackupPreview({ snapshot: local.snapshot, localCounts: local.counts, ...cloud });
      setLastCloudBackupAt(cloud.backedUpAt);
    } catch (err) {
      setCloudNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not check your online backup.',
      });
    } finally {
      setCloudBusy(null);
    }
  };

  const confirmCloudBackup = async () => {
    setCloudBusy('push');
    setCloudNotice(null);
    try {
      if (!backupPreview) throw new Error('Review your backup summary before saving.');
      const res = await api.uploadHostedCloudBackup(cloudApiUrl, cloudAccessToken.trim(), backupPreview.snapshot);
      setLastCloudBackupAt(res.backedUpAt);
      setCloudNotice({
        type: 'success',
        message: 'Online backup saved. Your data also remains saved on this computer.',
      });
    } catch (err) {
      setCloudNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Online backup failed.',
      });
    } finally {
      setCloudBusy(null);
      setBackupPreview(null);
    }
  };

  const handleHostedMergePreview = async () => {
    setCloudBusy('merge');
    setCloudNotice(null);
    try {
      if (!/^https:\/\//i.test(cloudApiUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cloudApiUrl)) {
        throw new Error('Enter a valid online store address starting with https://.');
      }
      if (!cloudAccessToken.trim()) throw new Error('Enter your sync key.');
      const local = await api.getLocalBackupSnapshot();
      const result = await api.previewHostedWorkspaceMerge(
        cloudApiUrl,
        cloudAccessToken.trim(),
        local.snapshot
      );
      setMergePreview({ snapshot: local.snapshot, result, direction: 'to-hosted' });
    } catch (err) {
      setCloudNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not review the transfer to web.',
      });
    } finally {
      setCloudBusy(null);
    }
  };

  const handleDesktopMergePreview = async () => {
    setCloudBusy('merge');
    setCloudNotice(null);
    try {
      if (!/^https:\/\//i.test(cloudApiUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cloudApiUrl)) {
        throw new Error('Enter a valid online store address starting with https://.');
      }
      if (!cloudAccessToken.trim()) throw new Error('Enter your sync key.');
      const hosted = await api.getHostedWorkspaceSnapshot(cloudApiUrl, cloudAccessToken.trim());
      const result = await api.previewLocalWorkspaceMerge(hosted.snapshot);
      setMergePreview({ snapshot: hosted.snapshot, result, direction: 'to-desktop' });
    } catch (err) {
      setCloudNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not review the transfer from web.',
      });
    } finally {
      setCloudBusy(null);
    }
  };

  const confirmHostedMerge = async () => {
    setCloudBusy('merge');
    setCloudNotice(null);
    try {
      if (!mergePreview) throw new Error('Review the summary before syncing.');
      const result = mergePreview.direction === 'to-hosted'
        ? await api.mergeHostedWorkspace(cloudApiUrl, cloudAccessToken.trim(), mergePreview.snapshot)
        : await api.mergeIntoLocalWorkspace(mergePreview.snapshot);
      const totalAdded = Object.values(result.addedCounts).reduce((sum, count) => sum + count, 0);
      setCloudNotice({
        type: 'success',
        message: `${mergePreview.direction === 'to-hosted' ? 'Web' : 'Desktop'} sync completed. Added ${totalAdded} new records while keeping all existing records.`,
      });
      if (mergePreview.direction === 'to-desktop') {
        window.setTimeout(() => window.location.reload(), 1200);
      }
    } catch (err) {
      setCloudNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Sync failed.',
      });
    } finally {
      setCloudBusy(null);
      setMergePreview(null);
    }
  };

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    if (!initialSection) return;
    setActiveSection(initialSection);
    const timer = window.setTimeout(() => {
      document.getElementById(`settings-sec-${initialSection}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [initialSection]);

  useEffect(() => {
    const handleScrollSpy = () => {
      let current: SettingsSectionId = 'general';
      for (const item of visibleNavItems) {
        const el = document.getElementById(`settings-sec-${item.id}`);
        if (el && el.getBoundingClientRect().top < 160) {
          current = item.id;
        }
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8) {
        current = visibleNavItems[visibleNavItems.length - 1]?.id ?? 'data';
      }
      setActiveSection(current);
    };

    handleScrollSpy();
    window.addEventListener('scroll', handleScrollSpy, { passive: true });
    return () => window.removeEventListener('scroll', handleScrollSpy);
  }, []);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(settings);

  const scrollToSection = (id: SettingsSectionId) => {
    setActiveSection(id);
    const el = document.getElementById(`settings-sec-${id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    onSaveSettings({
      ...draft,
      storeName: draft.storeName.trim() || 'TallyLedger',
      workspaceSubtitle: draft.workspaceSubtitle.trim() || 'Financial Command Center',
      ownerEmail: draft.ownerEmail.trim() || settings.ownerEmail,
      defaultReorderPoint: Math.max(0, Number(draft.defaultReorderPoint) || 0),
      inventoryColumnLabels: sanitizeInventoryColumnLabels(draft.inventoryColumnLabels),
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2400);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportBackup(String(reader.result ?? ''));
      setImportStatus(
        ok
          ? { type: 'success', message: 'Backup restored successfully.' }
          : {
            type: 'error',
            message: 'Invalid backup file. Please choose a valid TallyLedger backup file.',
          }
      );
      window.setTimeout(() => setImportStatus(null), 3500);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="w-full pb-20">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Fixed/Sticky Settings Left Sidebar */}
        <aside className="w-full shrink-0 lg:sticky lg:top-7 lg:w-[200px]">
          <div className="mb-4">
            <div className="flex items-center gap-2.5">
              <h1 className="font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E]">
                Settings
              </h1>
              <PageGuideButton pageId="settings" />
            </div>
            <p className="mt-0.5 text-[12.5px] text-[#6E7166]">Workspace preferences</p>
          </div>

          <nav
            aria-label="Settings sections"
            className="flex flex-row gap-1 overflow-x-auto border-b border-[#E6E0D3] pb-1 lg:flex-col lg:gap-0.5 lg:border-b-0 lg:border-l lg:border-[#E6E0D3] lg:pb-0"
          >
            {visibleNavItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  aria-current={isActive ? 'location' : undefined}
                  className={`whitespace-nowrap shrink-0 border-b-2 px-3.5 py-2 text-left text-[13px] transition-colors lg:border-b-0 lg:border-l-2 lg:-ml-[1px] lg:px-4 ${isActive
                      ? 'border-[#2C3327] font-semibold text-[#23281E]'
                      : 'border-transparent font-medium text-[#6E7166] hover:text-[#23281E]'
                    }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Scrollable Settings Sections */}
        <div className="min-w-0 flex-1">
          <form onSubmit={handleSave} className="mx-auto w-full max-w-[760px] space-y-8">
            {/* General Section */}
            <div id="settings-sec-general" className="scroll-mt-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D3] pb-3.5">
                <div>
                  <h2 className="font-serif text-[20px] sm:text-[22px] font-semibold tracking-tight text-[#23281E]">
                    General
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                    How the workspace looks and formats numbers.
                  </p>
                </div>

                {savedNotice && (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6DEC8] bg-[#EEF6EF] px-3 py-1.5 text-[12.5px] font-medium text-[#2E5A36]">
                    <Check className="h-3.5 w-3.5" />
                    <span>Changes saved</span>
                  </div>
                )}
              </div>

              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6">
                <div className="border-b border-[#EFEAE0] pb-3.5 mb-4">
                  <h3 className="text-[14px] font-semibold text-[#23281E]">Store identity</h3>
                  <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                    Updates the sidebar branding and browser title.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="settings-store-name"
                      className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                    >
                      Store Name
                    </label>
                    <input
                      id="settings-store-name"
                      type="text"
                      required
                      value={draft.storeName}
                      onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
                      placeholder="TallyLedger"
                      className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="settings-subtitle"
                      className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                    >
                      Workspace Tagline
                    </label>
                    <input
                      id="settings-subtitle"
                      type="text"
                      value={draft.workspaceSubtitle}
                      onChange={(e) => setDraft({ ...draft, workspaceSubtitle: e.target.value })}
                      placeholder="Financial Command Center"
                      className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-business-type" className="mb-1.5 block text-[12px] font-medium text-[#5C6055]">Retail business type</label>
                    <select id="settings-business-type" value={draft.businessType ?? 'SARI_SARI'} onChange={(e) => setDraft({ ...draft, businessType: e.target.value as BusinessType })} className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E]">
                      <option value="SARI_SARI">Sari-sari store</option>
                      <option value="HARDWARE">Hardware</option>
                      <option value="AGRIVET">Agrivet</option>
                      <option value="BAKERY">Bakery</option>
                      <option value="SCHOOL_SUPPLY">School and office supplies</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-[12.5px] text-[#4B4E44]">
                    <input type="checkbox" checked={draft.requireCustomerName ?? false} onChange={(e) => setDraft({ ...draft, requireCustomerName: e.target.checked })} className="rounded border-[#CFC7B5] text-[#2C3327] focus:ring-[#B89260]" />
                    Require a customer name on sales
                  </label>
                  <label className="flex items-center gap-2 text-[12.5px] text-[#4B4E44]">
                    <input type="checkbox" checked={draft.requireSaleStatus ?? false} onChange={(e) => setDraft({ ...draft, requireSaleStatus: e.target.checked })} className="rounded border-[#CFC7B5] text-[#2C3327] focus:ring-[#B89260]" />
                    Show sale status at checkout
                  </label>
                  <label className="flex items-center gap-2 text-[12.5px] text-[#4B4E44]">
                    <input type="checkbox" checked={draft.enableUnitConversions ?? true} onChange={(e) => setDraft({ ...draft, enableUnitConversions: e.target.checked })} className="rounded border-[#CFC7B5] text-[#2C3327] focus:ring-[#B89260]" />
                    Enable bulk-to-tingi conversions
                  </label>
                </div>
              </section>

              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6">
                <div className="border-b border-[#EFEAE0] pb-3.5 mb-4">
                  <h3 className="text-[14px] font-semibold text-[#23281E]">
                    Currency &amp; defaults
                  </h3>
                  <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                    Applied to formatting and the overview page across the app.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="settings-currency"
                      className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                    >
                      Display Currency
                    </label>
                    <select
                      id="settings-currency"
                      value={draft.currency}
                      onChange={(e) =>
                        setDraft({ ...draft, currency: e.target.value as CurrencyCode })
                      }
                      className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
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
                      htmlFor="settings-timeframe"
                      className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                    >
                      Default Overview Period
                    </label>
                    <select
                      id="settings-timeframe"
                      value={draft.defaultTimeframe}
                      onChange={(e) =>
                        setDraft({ ...draft, defaultTimeframe: e.target.value as TimeframeKey })
                      }
                      className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
                    >
                      <option value="this_month">This Month</option>
                      <option value="last_month">Last Month</option>
                      <option value="quarter">This Quarter</option>
                      <option value="ytd">Year to Date</option>
                    </select>
                  </div>
                </div>
              </section>
            </div>

            {/* Sales Section */}
            <div id="settings-sec-sales" className="scroll-mt-6 space-y-4">
              <div className="border-b border-[#E6E0D3] pb-3.5"><h2 className="font-serif text-[20px] font-semibold tracking-tight text-[#23281E]">Sales</h2><p className="mt-0.5 text-[12.5px] text-[#6E7166]">Choose visible sales fields and customize sales-page shortcuts.</p></div>
              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6"><div className="border-b border-[#EFEAE0] pb-3.5 mb-4"><h3 className="text-[14px] font-semibold text-[#23281E]">Visible fields</h3><p className="mt-0.5 text-[12.5px] text-[#6E7166]">Uncheck a field to hide it in the sales table and mobile cards.</p></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{(['customerName', 'channel', 'inventoryItem', 'sku', 'quantity', 'unitPrice', 'status', 'date', 'notes'] as SalesFieldKey[]).map((key) => <label key={key} className="flex cursor-pointer items-center gap-2 text-[12px] capitalize"><input type="checkbox" checked={draft.salesFieldVisibility?.[key] !== false} onChange={(e) => setDraft((current) => ({ ...current, salesFieldVisibility: { ...current.salesFieldVisibility, [key]: e.target.checked } }))} />{key === 'inventoryItem' ? 'Item' : key.replace(/[A-Z]/g, (m) => ` ${m.toLowerCase()}`)}</label>)}</div></section>
              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6"><div className="border-b border-[#EFEAE0] pb-3.5 mb-4"><h3 className="text-[14px] font-semibold text-[#23281E]">Sales shortcuts</h3><p className="mt-0.5 text-[12.5px] text-[#6E7166]">Use combinations such as Alt+N, /, or Alt+E. Clear a field to disable its shortcut.</p></div><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{([['newSale', 'New sale'], ['searchSales', 'Search sales'], ['bulkEditSales', 'Select sales']] as [ShortcutAction, string][]).map(([key, label]) => <label key={key} className="text-[12px] font-medium text-[#5C6055]">{label}<input value={draft.keyboardShortcuts?.[key] ?? ''} placeholder="Disabled" onChange={(e) => setDraft((current) => ({ ...current, keyboardShortcuts: { ...current.keyboardShortcuts, [key]: e.target.value.trim() } }))} className="mt-1 w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] font-normal" /></label>)}</div></section>
            </div>

            {/* Inventory Section */}
            <div id="settings-sec-inventory" className="scroll-mt-6 space-y-4">
              <div className="border-b border-[#E6E0D3] pb-3.5">
                <h2 className="font-serif text-[20px] font-semibold tracking-tight text-[#23281E]">
                  Inventory
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                  Reorder thresholds, stock alerts, and column names.
                </p>
              </div>

              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6"><div className="border-b border-[#EFEAE0] pb-3.5 mb-4"><h3 className="text-[14px] font-semibold text-[#23281E]">Visible inventory fields</h3><p className="mt-0.5 text-[12.5px] text-[#6E7166]">Uncheck a field to hide it from the inventory list and cards.</p></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{(['sku', 'name', 'category', 'location', 'supplier', 'quantity', 'unitCost'] as InventoryFieldKey[]).map((key) => <label key={key} className="flex cursor-pointer items-center gap-2 text-[12px] capitalize"><input type="checkbox" checked={draft.inventoryFieldVisibility?.[key] !== false} onChange={(e) => setDraft((current) => ({ ...current, inventoryFieldVisibility: { ...current.inventoryFieldVisibility, [key]: e.target.checked } }))} />{key.replace(/[A-Z]/g, (m) => ` ${m.toLowerCase()}`)}</label>)}</div></section>
              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6"><div className="border-b border-[#EFEAE0] pb-3.5 mb-4"><h3 className="text-[14px] font-semibold text-[#23281E]">Inventory shortcuts</h3><p className="mt-0.5 text-[12.5px] text-[#6E7166]">Customize keyboard and selection actions for the inventory page.</p></div><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{([['newInventoryItem', 'New inventory item'], ['searchInventory', 'Search inventory'], ['bulkEditInventory', 'Select inventory']] as [ShortcutAction, string][]).map(([key, label]) => <label key={key} className="text-[12px] font-medium text-[#5C6055]">{label}<input value={draft.keyboardShortcuts?.[key] ?? ''} placeholder="Disabled" onChange={(e) => setDraft((current) => ({ ...current, keyboardShortcuts: { ...current.keyboardShortcuts, [key]: e.target.value.trim() } }))} className="mt-1 w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] font-normal" /></label>)}</div></section>

              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6">
                <div className="border-b border-[#EFEAE0] pb-3.5 mb-4">
                  <h3 className="text-[14px] font-semibold text-[#23281E]">
                    Stock &amp; reorder rules
                  </h3>
                  <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                    Default thresholds and low-stock alert behavior.
                  </p>
                </div>

                <div className="max-w-[280px]">
                  <label
                    htmlFor="settings-reorder"
                    className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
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
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] tabular-nums focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
                  />
                </div>

                <label className="mt-5 flex items-center justify-between gap-4 border-t border-[#EFEAE0] pt-3.5 cursor-pointer">
                  <div>
                    <div className="text-[13px] font-medium text-[#23281E]">
                      Low-stock status warnings
                    </div>
                    <div className="text-[12px] text-[#6E7166]">
                      Flag items when quantity drops to or below their reorder point.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.lowStockAlerts}
                    onChange={(e) => setDraft({ ...draft, lowStockAlerts: e.target.checked })}
                    className="h-4 w-4 accent-[#2C3327] rounded cursor-pointer shrink-0"
                  />
                </label>
              </section>

              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFEAE0] pb-3.5 mb-4">
                  <div>
                    <h3 className="text-[14px] font-semibold text-[#23281E]">
                      Inventory column names
                    </h3>
                    <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                      Display only. Underlying data and database columns are never renamed.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, inventoryColumnLabels: {} })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3 py-1.5 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] transition-colors shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset names</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {INVENTORY_COLUMN_KEYS.map((key) => (
                    <div key={key}>
                      <label
                        htmlFor={`settings-col-${key}`}
                        className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                      >
                        {DEFAULT_INVENTORY_COLUMN_LABELS[key]}
                      </label>
                      <input
                        id={`settings-col-${key}`}
                        type="text"
                        maxLength={MAX_COLUMN_LABEL_LENGTH}
                        value={draft.inventoryColumnLabels?.[key] ?? ''}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            inventoryColumnLabels: {
                              ...draft.inventoryColumnLabels,
                              [key]: e.target.value,
                            },
                          })
                        }
                        placeholder={DEFAULT_INVENTORY_COLUMN_LABELS[key]}
                        className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
                      />
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-[11.5px] text-[#6E7166]">
                  Leave empty to use the default name.
                </p>
              </section>
            </div>

            {/* Reports Section */}
            <div id="settings-sec-reports" className="scroll-mt-6 space-y-4">
              <div className="border-b border-[#E6E0D3] pb-3.5">
                <h2 className="font-serif text-[20px] font-semibold tracking-tight text-[#23281E]">
                  Reports
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                  Default timeline ranges, sales/inventory scope, and export branding.
                </p>
              </div>

              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6">
                <div className="border-b border-[#EFEAE0] pb-3.5 mb-4">
                  <h3 className="text-[14px] font-semibold text-[#23281E]">
                    Timeline &amp; data scope
                  </h3>
                  <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                    Choose the default date window and filters applied when opening Reports.
                  </p>
                </div>

                {(() => {
                  const currentReports: ReportsSettings = {
                    defaultTimeline: 'this_month',
                    statusScope: 'all',
                    channelFilter: 'All',
                    includeInventoryMovement: true,
                    ...draft.reportsSettings,
                  };
                  const updateReports = (patch: Partial<ReportsSettings>) =>
                    setDraft((prev) => ({
                      ...prev,
                      reportsSettings: {
                        defaultTimeline: 'this_month',
                        statusScope: 'all',
                        channelFilter: 'All',
                        includeInventoryMovement: true,
                        ...prev.reportsSettings,
                        ...patch,
                      },
                    }));

                  return (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                          <label
                            htmlFor="settings-reports-timeline"
                            className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                          >
                            Default Timeline Range
                          </label>
                          <select
                            id="settings-reports-timeline"
                            value={currentReports.defaultTimeline}
                            onChange={(e) =>
                              updateReports({
                                defaultTimeline: e.target.value as ReportsTimelinePreset,
                              })
                            }
                            className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
                          >
                            <option value="weekly">This Week</option>
                            <option value="this_month">This Month</option>
                            <option value="last_month">Last Month</option>
                            <option value="quarter">This Quarter</option>
                            <option value="ytd">Year to Date</option>
                            <option value="all_time">All Time</option>
                            <option value="custom">Custom Range</option>
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="settings-reports-status"
                            className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                          >
                            Sales Status Scope
                          </label>
                          <select
                            id="settings-reports-status"
                            value={currentReports.statusScope}
                            onChange={(e) =>
                              updateReports({
                                statusScope: e.target.value as ReportsStatusScope,
                              })
                            }
                            className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
                          >
                            <option value="all">All active (incl. Utang &amp; Partial)</option>
                            <option value="completed">Completed orders only</option>
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="settings-reports-channel"
                            className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                          >
                            Default Channel Filter
                          </label>
                          <select
                            id="settings-reports-channel"
                            value={currentReports.channelFilter}
                            onChange={(e) =>
                              updateReports({
                                channelFilter: e.target.value as 'All' | SaleChannel,
                              })
                            }
                            className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
                          >
                            <option value="All">All Channels</option>
                            <option value="In-Store">In-Store</option>
                            <option value="POS">POS</option>
                            <option value="Online">Online</option>
                            <option value="Wholesale">Wholesale</option>
                          </select>
                        </div>
                      </div>

                      {currentReports.defaultTimeline === 'custom' && (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 rounded-lg border border-[#EFEAE0] bg-[#F8F5EE]/60 p-3.5">
                          <div>
                            <label
                              htmlFor="settings-reports-custom-start"
                              className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                            >
                              Default Custom Start
                            </label>
                            <input
                              id="settings-reports-custom-start"
                              type="date"
                              value={currentReports.customStart ?? ''}
                              onChange={(e) => updateReports({ customStart: e.target.value })}
                              className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E]"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="settings-reports-custom-end"
                              className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                            >
                              Default Custom End
                            </label>
                            <input
                              id="settings-reports-custom-end"
                              type="date"
                              value={currentReports.customEnd ?? ''}
                              onChange={(e) => updateReports({ customEnd: e.target.value })}
                              className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E]"
                            />
                          </div>
                        </div>
                      )}

                      <label className="flex items-center justify-between gap-4 border-t border-[#EFEAE0] pt-3.5 cursor-pointer">
                        <div>
                          <div className="text-[13px] font-medium text-[#23281E]">
                            Include inventory movement &amp; COGS in timeline
                          </div>
                          <div className="text-[12px] text-[#6E7166]">
                            Show units sold, COGS, and stock velocity for the selected timeline in Inventory &amp; Sales reports.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={currentReports.includeInventoryMovement !== false}
                          onChange={(e) =>
                            updateReports({ includeInventoryMovement: e.target.checked })
                          }
                          className="h-4 w-4 accent-[#2C3327] rounded cursor-pointer shrink-0"
                        />
                      </label>
                    </div>
                  );
                })()}
              </section>

              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6">
                <div className="border-b border-[#EFEAE0] pb-3.5 mb-4">
                  <h3 className="text-[14px] font-semibold text-[#23281E]">
                    PDF &amp; export defaults
                  </h3>
                  <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                    Pre-fill branding and accent styling for generated Sales Report PDFs.
                  </p>
                </div>

                {(() => {
                  const currentReports: ReportsSettings = {
                    defaultTimeline: 'this_month',
                    statusScope: 'all',
                    channelFilter: 'All',
                    includeInventoryMovement: true,
                    ...draft.reportsSettings,
                  };
                  const updateReports = (patch: Partial<ReportsSettings>) =>
                    setDraft((prev) => ({
                      ...prev,
                      reportsSettings: {
                        defaultTimeline: 'this_month',
                        statusScope: 'all',
                        channelFilter: 'All',
                        includeInventoryMovement: true,
                        ...prev.reportsSettings,
                        ...patch,
                      },
                    }));

                  return (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="settings-reports-prefix"
                            className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                          >
                            Default Title Prefix
                          </label>
                          <input
                            id="settings-reports-prefix"
                            type="text"
                            placeholder="MONTHLY"
                            value={currentReports.titlePrefix ?? ''}
                            onChange={(e) => updateReports({ titlePrefix: e.target.value })}
                            className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="settings-reports-website"
                            className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                          >
                            Footer Website / Label
                          </label>
                          <input
                            id="settings-reports-website"
                            type="text"
                            placeholder="www.tallyledger.app"
                            value={currentReports.websiteLabel ?? ''}
                            onChange={(e) => updateReports({ websiteLabel: e.target.value })}
                            className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E]"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="mb-2 text-[12px] font-medium text-[#5C6055]">
                          Accent Color
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {REPORT_ACCENT_PRESETS.map((preset) => {
                            const selected =
                              (currentReports.accentColor ?? REPORT_ACCENT_PRESETS[0].hex) ===
                              preset.hex;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => updateReports({ accentColor: preset.hex })}
                                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors ${selected
                                    ? 'border-[#2C3327] bg-[#F8F5EE] text-[#23281E]'
                                    : 'border-[#DDD6C7] bg-white text-[#5C6055] hover:bg-[#F8F5EE]'
                                  }`}
                              >
                                <span
                                  className="h-3 w-3 rounded-full border border-black/10"
                                  style={{ backgroundColor: preset.hex }}
                                />
                                <span>{preset.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </section>
            </div>

            {/* Notifications Section */}
            <div id="settings-sec-notifications" className="scroll-mt-6 space-y-4">
              <div className="border-b border-[#E6E0D3] pb-3.5">
                <h2 className="font-serif text-[20px] font-semibold tracking-tight text-[#23281E]">
                  Notifications
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                  Configure push alerts for store report updates and new app releases.
                </p>
              </div>

              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6">
                {(() => {
                  const currentNotif: NotificationSettings = {
                    pushEnabled: true,
                    storeReportUpdates: true,
                    appUpdateAlerts: true,
                    reportDigestFrequency: 'daily',
                    durationSeconds: 3,
                    ...draft.notificationSettings,
                  };
                  const updateNotif = (patch: Partial<NotificationSettings>) =>
                    setDraft((prev) => ({
                      ...prev,
                      notificationSettings: {
                        pushEnabled: true,
                        storeReportUpdates: true,
                        appUpdateAlerts: true,
                        reportDigestFrequency: 'daily',
                        durationSeconds: 3,
                        ...prev.notificationSettings,
                        ...patch,
                      },
                    }));

                  return (
                    <div className="space-y-4">
                      <label className="flex items-center justify-between gap-4 cursor-pointer">
                        <div>
                          <div className="text-[13px] font-medium text-[#23281E]">
                            Enable update notifications
                          </div>
                          <div className="text-[12px] text-[#6E7166]">
                            Show the floating notification card for store report summaries and app updates.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={currentNotif.pushEnabled}
                          onChange={(e) => updateNotif({ pushEnabled: e.target.checked })}
                          className="h-4 w-4 accent-[#2C3327] rounded cursor-pointer shrink-0"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-4 border-t border-[#EFEAE0] pt-3.5 cursor-pointer">
                        <div>
                          <div className="text-[13px] font-medium text-[#23281E]">
                            Store update (Reports) alerts
                          </div>
                          <div className="text-[12px] text-[#6E7166]">
                            Notify with order totals, revenue, and low-stock alerts for your default timeline.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={currentNotif.storeReportUpdates}
                          disabled={!currentNotif.pushEnabled}
                          onChange={(e) => updateNotif({ storeReportUpdates: e.target.checked })}
                          className="h-4 w-4 accent-[#2C3327] rounded cursor-pointer shrink-0 disabled:opacity-50"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-4 border-t border-[#EFEAE0] pt-3.5 cursor-pointer">
                        <div>
                          <div className="text-[13px] font-medium text-[#23281E]">
                            New app update alerts
                          </div>
                          <div className="text-[12px] text-[#6E7166]">
                            Notify when a new changelog entry is available in Documentation.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={currentNotif.appUpdateAlerts}
                          disabled={!currentNotif.pushEnabled}
                          onChange={(e) => updateNotif({ appUpdateAlerts: e.target.checked })}
                          className="h-4 w-4 accent-[#2C3327] rounded cursor-pointer shrink-0 disabled:opacity-50"
                        />
                      </label>

                      <div className="grid grid-cols-1 gap-4 border-t border-[#EFEAE0] pt-4 sm:grid-cols-2 sm:items-end">
                        <div>
                          <label
                            htmlFor="settings-notif-frequency"
                            className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                          >
                            Store Report Digest Cadence
                          </label>
                          <select
                            id="settings-notif-frequency"
                            value={currentNotif.reportDigestFrequency}
                            disabled={!currentNotif.pushEnabled}
                            onChange={(e) =>
                              updateNotif({
                                reportDigestFrequency: e.target.value as NotificationSettings['reportDigestFrequency'],
                              })
                            }
                            className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] disabled:opacity-60"
                          >
                            <option value="realtime">Real-time (every session)</option>
                            <option value="daily">Daily summary</option>
                            <option value="weekly">Weekly digest</option>
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="settings-notif-duration"
                            className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                          >
                            Notification Display Duration (seconds)
                          </label>
                          <input
                            id="settings-notif-duration"
                            type="number"
                            min={1}
                            max={30}
                            step={1}
                            disabled={!currentNotif.pushEnabled}
                            value={currentNotif.durationSeconds ?? 3}
                            onChange={(e) =>
                              updateNotif({
                                durationSeconds: Math.min(30, Math.max(1, Number(e.target.value) || 3)),
                              })
                            }
                            className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] tabular-nums disabled:opacity-60"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {browserPushPermission !== 'unsupported' && (
                          <button
                            type="button"
                            onClick={() => {
                              if ('Notification' in window) {
                                void Notification.requestPermission().then((perm) =>
                                  setBrowserPushPermission(perm)
                                );
                              }
                            }}
                            className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3 py-2 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] transition-colors"
                          >
                            {browserPushPermission === 'granted'
                              ? 'Browser push enabled'
                              : browserPushPermission === 'denied'
                                ? 'Browser push blocked'
                                : 'Enable browser push'}
                          </button>
                        )}
                        {currentNotif.lastSeenChangelogId && (
                          <button
                            type="button"
                            onClick={() => updateNotif({ lastSeenChangelogId: undefined })}
                            className="rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12px] font-medium text-[#5C6055] hover:bg-[#F8F5EE] transition-colors"
                          >
                            Reset unseen update badge
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </section>
            </div>

            {/* Accounts Section */}
            <div id="settings-sec-accounts" className="scroll-mt-6 space-y-4">
              <div className="border-b border-[#E6E0D3] pb-3.5">
                <h2 className="font-serif text-[20px] font-semibold tracking-tight text-[#23281E]">
                  Accounts
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                  Owner contact, budget cycle, and spending rules.
                </p>
              </div>

              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6">
                <div className="border-b border-[#EFEAE0] pb-3.5 mb-4">
                  <h3 className="text-[14px] font-semibold text-[#23281E]">
                    Owner &amp; ledger defaults
                  </h3>
                  <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                    Workspace ownership, billing cycle day, and safe-to-spend rules.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="settings-owner-email"
                      className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
                    >
                      Primary Contact Email
                    </label>
                    <input
                      id="settings-owner-email"
                      type="email"
                      value={draft.ownerEmail}
                      onChange={(e) => setDraft({ ...draft, ownerEmail: e.target.value })}
                      placeholder="owner@tallyledger.app"
                      className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="settings-cycle-day"
                      className="mb-1.5 block text-[12px] font-medium text-[#5C6055]"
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
                      className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
                    >
                      <option value="1">1st of Month</option>
                      <option value="15">15th of Month</option>
                      <option value="last">Last Day of Month</option>
                    </select>
                  </div>
                </div>

                <label className="mt-5 flex items-center justify-between gap-4 border-t border-[#EFEAE0] pt-3.5 cursor-pointer">
                  <div>
                    <div className="text-[13px] font-medium text-[#23281E]">
                      Deduct unpaid upcoming bills from Safe-to-Spend
                    </div>
                    <div className="text-[12px] text-[#6E7166]">
                      Reserve unpaid scheduled bills inside the dashboard available balance.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.includeBillsInSafeToSpend}
                    onChange={(e) =>
                      setDraft({ ...draft, includeBillsInSafeToSpend: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#2C3327] rounded cursor-pointer shrink-0"
                  />
                </label>
              </section>
            </div>

            {/* Documentation & Changelogs Section */}
            <div id="settings-sec-documentation" className="scroll-mt-6 space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E6E0D3] pb-3.5">
                <div>
                  <h2 className="font-serif text-[20px] font-semibold tracking-tight text-[#23281E]">
                    Documentation &amp; Changelogs
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                    Release notes and progress history loaded directly from Documentation.md.
                  </p>
                </div>
                <input
                  type="search"
                  aria-label="Filter changelogs"
                  value={changelogSearch}
                  onChange={(e) => setChangelogSearch(e.target.value)}
                  placeholder="Search changelogs…"
                  className="w-full sm:w-56 rounded-lg border border-[#DDD6C7] bg-white px-3 py-1.5 text-[12.5px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                />
              </div>

              <div className="space-y-3">
                {(() => {
                  const q = changelogSearch.trim().toLowerCase();
                  const filtered = q
                    ? CHANGELOG_ENTRIES.filter(
                      (entry) =>
                        entry.title.toLowerCase().includes(q) ||
                        entry.date.includes(q) ||
                        entry.bullets.some((b) => b.toLowerCase().includes(q))
                    )
                    : CHANGELOG_ENTRIES;

                  if (filtered.length === 0) {
                    return (
                      <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 text-center text-[12.5px] text-[#6E7166]">
                        No changelog entries match "{changelogSearch}".
                      </div>
                    );
                  }

                  return filtered.map((entry, idx) => (
                    <section
                      key={entry.id}
                      className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] pb-2.5">
                        <h3 className="text-[14px] font-semibold text-[#23281E]">
                          {entry.title}
                        </h3>
                        <div className="flex items-center gap-2 shrink-0">
                          {idx === 0 && !q && (
                            <span className="rounded-md bg-[#B89260]/15 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#9B7849]">
                              Latest
                            </span>
                          )}
                          <span className="rounded-md bg-[#EFEAE0] px-2 py-0.5 text-[11px] font-medium text-[#5C6055] tabular-nums">
                            {entry.date}
                          </span>
                        </div>
                      </div>
                      {entry.bullets.length > 0 && (
                        <ul className="mt-3 space-y-1.5 pl-4 text-[12.5px] leading-relaxed text-[#4E5247] list-disc">
                          {entry.bullets.map((bullet, bIdx) => (
                            <li key={bIdx}>{bullet}</li>
                          ))}
                        </ul>
                      )}
                    </section>
                  ));
                })()}
              </div>
            </div>

            {/* Backups & Reset Section */}
            <div id="settings-sec-data" className="scroll-mt-6 space-y-4">
              <div className="border-b border-[#E6E0D3] pb-3.5">
                <h2 className="font-serif text-[20px] font-semibold tracking-tight text-[#23281E]">
                  Backups &amp; reset
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                  Save a copy of your store data to Google Drive or your computer, or restore a previous backup.
                </p>
              </div>

              {localAccountsEnabled && !isWebRuntime && (
                <section className="rounded-xl border border-[#D8C8A9] bg-[#FCFBF8] p-5 sm:p-6">
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[#EFEAE0] pb-3.5">
                    <div>
                      <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[#23281E]">
                        <Cloud className="h-4 w-4 text-[#6E7166]" /> Back up to Google Drive
                      </h3>
                      <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                        Save a copy of your store data to Google Drive whenever you want, or restore it on another computer. Backups are saved only when you click Back up now.
                      </p>
                      <p className="mt-1 text-[11px] text-[#6E7166]">Anyone with access to this Google Drive folder can view these backups.</p>
                      {driveStatus?.connected && <p className="mt-1 text-[11.5px] text-[#6E7166]">Connected as <span className="font-medium text-[#23281E]">{driveStatus.email}</span></p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {driveStatus?.connected ? (
                        <button type="button" disabled={driveBusy !== null} onClick={() => void handleDisconnectDrive()} className="rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[12px] font-medium text-[#2C3327] disabled:opacity-50">Disconnect</button>
                      ) : (
                        <button type="button" disabled={driveBusy !== null || !driveIdentity || driveStatus?.configured === false} onClick={() => void handleConnectDrive()} className="rounded-lg bg-[#2C3327] px-3 py-2 text-[12px] font-medium text-white disabled:opacity-50">{driveBusy === 'connect' ? 'Connecting…' : 'Connect Google Drive'}</button>
                      )}
                    </div>
                  </div>
                  {driveStatus?.configured === false && <p className="mb-3 text-[11.5px] text-[#9B3B2B]">Google Drive backup is not set up for this app yet.</p>}
                  <div className="flex flex-wrap gap-2.5">
                    <button type="button" disabled={driveBusy !== null || !driveStatus?.connected} onClick={() => void handleReviewDriveBackup()} className="rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] disabled:opacity-50 transition-colors">{driveBusy === 'backup' ? 'Preparing…' : 'Back up now'}</button>
                    <button type="button" disabled={driveBusy !== null || !driveStatus?.connected} onClick={() => void handleListDriveBackups()} className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] disabled:opacity-50 transition-colors">{driveBusy === 'list' ? 'Loading…' : 'Restore from Drive'}</button>
                  </div>
                  {driveBackupPreview && (
                    <div className="mt-4 rounded-lg border border-[#D8C8A9] bg-[#F8F5EE] p-4">
                      <h4 className="text-[13px] font-semibold text-[#23281E]">Confirm Google Drive backup</h4>
                      <p className="mt-1 text-[12px] leading-5 text-[#6E7166]">Save a backup of {driveBackupPreview.accountName} ({(driveBackupPreview.bytes.byteLength / (1024 * 1024)).toFixed(1)} MB) to the Inventory Backups folder in your Google Drive. Earlier backups will be kept.</p>
                      <div className="mt-3 flex justify-end gap-2">
                        <button type="button" onClick={() => setDriveBackupPreview(null)} className="rounded-lg border border-[#DDD6C7] px-3 py-2 text-[12px] text-[#2C3327]">Cancel</button>
                        <button type="button" disabled={driveBusy !== null} onClick={() => void confirmDriveBackup()} className="rounded-lg bg-[#2C3327] px-3 py-2 text-[12px] font-medium text-white disabled:opacity-50">{driveBusy === 'backup' ? 'Saving…' : 'Save backup'}</button>
                      </div>
                    </div>
                  )}
                  {driveBackups.length > 0 && (
                    <div className="mt-4 rounded-lg border border-[#E6E0D3] bg-white p-3">
                      <p className="mb-2 text-[12px] font-semibold text-[#23281E]">Available backups in Google Drive</p>
                      <div className="max-h-48 space-y-1 overflow-y-auto">
                        {driveBackups.map((file) => (
                          <button key={file.id} type="button" onClick={() => setSelectedDriveBackup({ id: file.id, name: file.name, modifiedTime: file.modifiedTime, sourceWorkspaceId: file.appProperties?.workspaceId || '', schemaVersion: Number(file.appProperties?.schemaVersion || 0) })} className={`block w-full rounded px-2.5 py-2 text-left text-[12px] ${selectedDriveBackup?.id === file.id ? 'bg-[#EFE9DC]' : 'hover:bg-[#F8F5EE]'}`}>
                            <span className="block font-medium text-[#23281E]">{new Date(file.modifiedTime).toLocaleString()}</span>
                            <span className="text-[11px] text-[#6E7166]">{(Number(file.size || 0) / (1024 * 1024)).toFixed(1)} MB{file.appProperties?.workspaceId !== driveIdentity?.workspaceId ? ' · From another computer or account' : ' · From this computer'}</span>
                          </button>
                        ))}
                      </div>
                      {selectedDriveBackup && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEAE0] pt-3"><span className="text-[11.5px] text-[#6E7166]">We&apos;ll save an automatic backup of your current data first.</span><button type="button" disabled={driveBusy !== null} onClick={() => void confirmDriveRestore()} className="rounded-lg bg-[#2C3327] px-3 py-2 text-[12px] font-medium text-white disabled:opacity-50">{driveBusy === 'restore' ? 'Restoring…' : 'Restore selected backup'}</button></div>}
                    </div>
                  )}
                  {driveNotice && <div role="status" className={`mt-3 rounded-lg border px-3 py-2 text-[12px] ${driveNotice.type === 'success' ? 'border-[#C6DEC8] bg-[#EEF6EF] text-[#2E5A36]' : 'border-[#E5C9C5] bg-[#FDF7F6] text-[#9B3B2B]'}`}>{driveNotice.message}</div>}
                </section>
              )}

              <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6">
                <div className="border-b border-[#EFEAE0] pb-3.5 mb-4">
                  <h3 className="text-[14px] font-semibold text-[#23281E]">
                    Save backup to this computer
                  </h3>
                  <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                    Download a backup file of your sales, inventory, accounts, and settings, or restore from a saved file.
                  </p>
                </div>

                {localAccountsEnabled && (
                  <div className="mb-4 border-b border-[#EFEAE0] pb-4">
                    <p className="mb-2.5 text-[12px] font-medium text-[#5C6055]">
                      Full computer backup (recommended for moving to another computer)
                    </p>
                    <div className="flex flex-wrap gap-2.5">
                      <button type="button" disabled={sqliteBackupBusy !== null} onClick={() => void handleExportLocalSqlite()} className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] disabled:opacity-50 transition-colors">
                        <Download className="h-3.5 w-3.5" />
                        <span>{sqliteBackupBusy === 'export' ? 'Downloading…' : 'Download full backup'}</span>
                      </button>
                      <button type="button" disabled={sqliteBackupBusy !== null} onClick={() => sqliteRestoreInputRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] disabled:opacity-50 transition-colors">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{sqliteBackupBusy === 'restore' ? 'Restoring…' : 'Restore full backup'}</span>
                      </button>
                      <input ref={sqliteRestoreInputRef} type="file" accept=".sqlite,application/vnd.sqlite3" onChange={(event) => void handleRestoreLocalSqlite(event)} className="hidden" />
                    </div>
                    {sqliteBackupNotice && <p role="status" className="mt-3 text-[12px] text-[#6E7166]">{sqliteBackupNotice}</p>}
                  </div>
                )}

                <div>
                  {localAccountsEnabled && (
                    <p className="mb-2.5 text-[12px] font-medium text-[#5C6055]">
                      Portable backup file (works across web and desktop)
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onExportBackup}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] transition-colors"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download portable backup</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] transition-colors"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Restore from file</span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </div>
                </div>

                {importStatus && (
                  <div
                    className={`mt-3 rounded-lg border px-3 py-2 text-[12.5px] ${importStatus.type === 'success'
                        ? 'border-[#C6DEC8] bg-[#EEF6EF] text-[#2E5A36]'
                        : 'border-[#E5C9C5] bg-[#FDF7F6] text-[#9B3B2B]'
                      }`}
                  >
                    {importStatus.message}
                  </div>
                )}
              </section>

              {!isWebRuntime && (
                <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedSync((prev) => !prev)}
                    className="flex w-full items-center justify-between gap-2 text-left"
                    aria-expanded={showAdvancedSync}
                  >
                    <div>
                      <h3 className="text-[14px] font-semibold text-[#23281E] flex items-center gap-2">
                        <Cloud className="h-4 w-4 text-[#6E7166]" />
                        <span>Advanced: Web &amp; desktop sync</span>
                      </h3>
                      <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                        Optional tools for syncing data between this desktop app and your online web store.
                      </p>
                    </div>
                    {showAdvancedSync ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#6E7166]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#6E7166]" />
                    )}
                  </button>

                  {showAdvancedSync && (
                    <div className="mt-4 border-t border-[#EFEAE0] pt-4">
                      <div className="mb-4 grid gap-3 sm:grid-cols-2">
                        <label className="text-[12px] font-medium text-[#6E7166]">
                          Online store address
                          <input value={cloudApiUrl} onChange={(event) => { setCloudApiUrl(event.target.value); setBackupPreview(null); setMergePreview(null); }} placeholder="https://your-store.example.com" spellCheck={false} autoComplete="url" className="mt-1 w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] outline-none focus:border-[#9E825E]" />
                        </label>
                        <label className="text-[12px] font-medium text-[#6E7166]">
                          Sync key
                          <input type="password" value={cloudAccessToken} onChange={(event) => { setCloudAccessToken(event.target.value); setBackupPreview(null); setMergePreview(null); }} placeholder="Provided by your account owner" autoComplete="new-password" className="mt-1 w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] outline-none focus:border-[#9E825E]" />
                          <span className="mt-1 block text-[10.5px] font-normal">For your security, you&apos;ll be asked to re-enter this key next time.</span>
                        </label>
                      </div>
                      <p className="mb-3 text-[12px] text-[#6E7166]">
                        Last online backup: <span className="font-medium text-[#23281E]">{lastCloudBackupAt ? new Date(lastCloudBackupAt).toLocaleString() : 'Not checked yet'}</span>
                      </p>

                      {!isOnline && (
                        <p className="mb-3 text-[11.5px] text-[#9B3B2B]">
                          You are offline. Online sync is unavailable until you reconnect.
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled={cloudBusy !== null || !isOnline}
                          onClick={handleCloudBackup}
                          title={!isOnline ? 'No internet connection. Online backup disabled.' : undefined}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] disabled:opacity-50 transition-colors"
                        >
                          <CloudUpload className="h-3.5 w-3.5" />
                          <span>{cloudBusy === 'push' ? 'Checking…' : 'Save copy online'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={cloudBusy !== null || !isOnline}
                          onClick={handleHostedMergePreview}
                          title={!isOnline ? 'No internet connection. Sync disabled.' : undefined}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#9E825E] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#F8F5EE] disabled:opacity-50 transition-colors"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>{cloudBusy === 'merge' ? 'Checking…' : 'Send desktop data to web'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={cloudBusy !== null || !isOnline}
                          onClick={handleDesktopMergePreview}
                          title={!isOnline ? 'No internet connection. Sync disabled.' : undefined}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#9E825E] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#F8F5EE] disabled:opacity-50 transition-colors"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{cloudBusy === 'merge' ? 'Checking…' : 'Bring web data to this computer'}</span>
                        </button>
                      </div>

                      {backupPreview && (
                        <div className="mt-4 rounded-lg border border-[#D8C8A9] bg-[#F8F5EE] p-4">
                          <h4 className="text-[13px] font-semibold text-[#23281E]">Confirm online backup</h4>
                          <p className="mt-1 text-[12px] leading-5 text-[#6E7166]">
                            Saves a new online backup of your sales, inventory, and team accounts while keeping earlier backups. Data on this computer will not be changed.
                          </p>
                          {backupPreview.cloudHasData && (
                            <p className="mt-2 text-[12px] font-medium text-[#9B3B2B]">
                              Earlier online backups exist and will be kept.
                            </p>
                          )}
                          <div className="mt-3 grid grid-cols-2 gap-2 text-[11.5px] text-[#6E7166] sm:grid-cols-3">
                            {Object.entries(backupPreview.localCounts).map(([key, count]) => (
                              <div key={key} className="rounded border border-[#E6E0D3] bg-white px-2.5 py-2">
                                <span className="block capitalize">{key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}</span>
                                <span className="font-semibold text-[#23281E]">This PC {count} · Online {backupPreview.cloudCounts[key] ?? 0}</span>
                              </div>
                            ))}
                          </div>
                          <div className="mt-3 flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setBackupPreview(null)}
                              className="rounded-lg border border-[#DDD6C7] px-3 py-2 text-[12px] text-[#2C3327] hover:bg-white"
                            >Cancel</button>
                            <button
                              type="button"
                              disabled={cloudBusy !== null || !isOnline}
                              onClick={confirmCloudBackup}
                              className="rounded-lg bg-[#2C3327] px-3 py-2 text-[12px] font-medium text-white hover:bg-[#3A4333] disabled:opacity-50"
                            >{cloudBusy === 'push' ? 'Saving…' : 'Confirm and save'}</button>
                          </div>
                        </div>
                      )}

                      {mergePreview && (
                        <div className="mt-4 rounded-lg border border-[#D8C8A9] bg-[#F8F5EE] p-4">
                          <h4 className="text-[13px] font-semibold text-[#23281E]">
                            Review transfer to {mergePreview.direction === 'to-hosted' ? 'web' : 'this computer'}
                          </h4>
                          <p className="mt-1 text-[12px] leading-5 text-[#6E7166]">
                            Adds new records only without overwriting existing data. If the same record was edited differently in both places, we&apos;ll pause and show you before changing anything. A backup is saved automatically before updating the web store.
                          </p>
                          {mergePreview.result.conflictCount > 0 && (
                            <div className="mt-3 rounded border border-[#E5C9C5] bg-[#FDF7F6] px-3 py-2 text-[12px] text-[#9B3B2B]">
                              Transfer paused: {mergePreview.result.conflictCount} conflict{mergePreview.result.conflictCount === 1 ? '' : 's'} found. No {mergePreview.direction === 'to-hosted' ? 'web' : 'computer'} data was changed.
                              <ul className="mt-1 list-disc pl-5">
                                {mergePreview.result.conflicts.slice(0, 5).map((conflict, index) => (
                                  <li key={`${conflict.table}-${conflict.id}-${index}`}>
                                    {conflict.table} · {conflict.reason.replaceAll('-', ' ')}
                                  </li>
                                ))}
                              </ul>
                              {mergePreview.result.conflictCount > mergePreview.result.conflicts.length && (
                                <span className="mt-1 block">More conflicts were omitted from this preview.</span>
                              )}
                            </div>
                          )}
                          <div className="mt-3 grid grid-cols-2 gap-2 text-[11.5px] text-[#6E7166] sm:grid-cols-3">
                            {Object.entries(mergePreview.result.incomingCounts).map(([key, count]) => (
                              <div key={key} className="rounded border border-[#E6E0D3] bg-white px-2.5 py-2">
                                <span className="block capitalize">{key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}</span>
                                <span className="font-semibold text-[#23281E]">
                                  Add {mergePreview.result.addedCounts[key] ?? 0} · Keep {mergePreview.result.existingCounts[key] ?? 0} · Same {mergePreview.result.identicalCounts[key] ?? 0}
                                </span>
                              </div>
                            ))}
                          </div>
                          <div className="mt-3 flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setMergePreview(null)}
                              className="rounded-lg border border-[#DDD6C7] px-3 py-2 text-[12px] text-[#2C3327] hover:bg-white"
                            >Cancel</button>
                            <button
                              type="button"
                              disabled={cloudBusy !== null || !isOnline || !mergePreview.result.canMerge}
                              onClick={confirmHostedMerge}
                              className="rounded-lg bg-[#2C3327] px-3 py-2 text-[12px] font-medium text-white hover:bg-[#3A4333] disabled:opacity-50"
                            >{cloudBusy === 'merge' ? 'Syncing…' : `Sync to ${mergePreview.direction === 'to-hosted' ? 'web' : 'this computer'}`}</button>
                          </div>
                        </div>
                      )}

                      {cloudNotice && (
                        <div
                          className={`mt-3 rounded-lg border px-3 py-2 text-[12.5px] ${cloudNotice.type === 'success'
                              ? 'border-[#C6DEC8] bg-[#EEF6EF] text-[#2E5A36]'
                              : 'border-[#E5C9C5] bg-[#FDF7F6] text-[#9B3B2B]'
                            }`}
                        >
                          {cloudNotice.message}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}

              <section className="rounded-xl border border-[#E5C9C5] bg-[#FCFBF8] p-5 sm:p-6">
                <div className="border-b border-[#EFEAE0] pb-3.5 mb-4">
                  <h3 className="text-[14px] font-semibold text-[#23281E]">Danger zone</h3>
                  <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                    Permanently erases all ledger, inventory, and account data. Export a backup
                    first.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {confirmReset ? (
                    <>
                      <span className="text-[12.5px] font-medium text-[#9B3B2B]">
                        Reset all data?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onResetAll();
                          setConfirmReset(false);
                        }}
                        className="rounded-lg border border-[#E5C9C5] bg-[#FDF7F6] px-3.5 py-2 text-[12.5px] font-medium text-[#9B3B2B] hover:bg-[#F9EAE8]"
                      >
                        Confirm reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12.5px] font-medium text-[#23281E] hover:bg-[#EFEAE0]"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5C9C5] bg-[#FDF7F6] px-3.5 py-2 text-[12.5px] font-medium text-[#9B3B2B] hover:bg-[#F9EAE8] transition-colors"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset ledger data</span>
                    </button>
                  )}
                </div>
              </section>
            </div>

            {localAccountsEnabled && canManageLocalAccounts && (
              <div id="settings-sec-local-accounts" className="scroll-mt-6 space-y-4">
                <div className="border-b border-[#E6E0D3] pb-3.5">
                  <h2 className="font-serif text-[20px] font-semibold tracking-tight text-[#23281E]">Local accounts</h2>
                  <p className="mt-0.5 text-[12.5px] text-[#6E7166]">Create separate desktop logins for independent workspaces on this device.</p>
                </div>
                <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6">
                  <div className="space-y-3">
                    {localAccounts.map((account) => (
                      <div key={account.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] pb-2 text-[12.5px]">
                        <span className="font-medium text-[#23281E]">{account.name} <span className="font-normal text-[#6E7166]">(@{account.username})</span></span>
                        <span className="inline-flex items-center gap-2 text-[#6E7166]">{account.is_admin ? 'Local admin' : 'Local account'} · {account.status.toLowerCase()}{!account.is_admin && <><button type="button" onClick={() => void handleResetLocalAccount(account)} className="text-[#6F5530] underline">Issue reset</button><button type="button" onClick={() => setArchiveConfirmation({ id: account.id, username: account.username })} className="text-[#9B3B2B] underline">Archive</button></>}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    <input value={newLocalName} onChange={(event) => setNewLocalName(event.target.value)} placeholder="Account holder name" className="rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px]" />
                    <input value={newLocalUsername} onChange={(event) => setNewLocalUsername(event.target.value)} placeholder="Username" autoComplete="off" className="rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px]" />
                    <input type="email" value={newLocalEmail} onChange={(event) => setNewLocalEmail(event.target.value)} placeholder="Email (optional)" className="rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px]" />
                    <input type="password" minLength={8} value={newLocalPassword} onChange={(event) => setNewLocalPassword(event.target.value)} placeholder="Initial password (8+ characters)" autoComplete="new-password" className="rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px]" />
                  </div>
                  <button type="button" disabled={!newLocalName.trim() || !newLocalUsername.trim() || newLocalPassword.length < 8} onClick={() => void handleCreateLocalAccount()} className="mt-3 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-medium text-white hover:bg-[#3A4333] disabled:opacity-40">Create local account</button>
                  {localAccountNotice && <p role="alert" className="mt-3 text-[12px] text-[#9B3B2B]">{localAccountNotice}</p>}
                  {archiveConfirmation && (
                    <div className="mt-4 border border-[#E5C9C5] bg-[#FDF7F6] p-3">
                      <p className="text-[12px] font-medium text-[#772D24]">Archive @{archiveConfirmation.username}?</p>
                      <p className="mt-1 text-[11.5px] text-[#6E7166]">A backup of this account&apos;s data will be saved first, then the account will be disabled and archived.</p>
                      <div className="mt-3 flex gap-2">
                        <button type="button" onClick={() => void handleArchiveLocalAccount()} className="rounded-lg bg-[#8F332A] px-3 py-1.5 text-[11.5px] font-medium text-white">Export and archive</button>
                        <button type="button" onClick={() => setArchiveConfirmation(null)} className="rounded-lg border border-[#DDD6C7] px-3 py-1.5 text-[11.5px]">Cancel</button>
                      </div>
                    </div>
                  )}
                  {localRecoveryKey && (
                    <div className="mt-4 rounded-lg border border-[#D8C8A9] bg-[#F8F5EE] p-3">
                      <p className="text-[12px] font-semibold text-[#23281E]">Show this account recovery key once</p>
                      <p className="mt-1 text-[11.5px] text-[#6E7166]">Give it to the account holder and ask them to store it securely.</p>
                      <code className="mt-2 block select-all break-all text-center text-[14px] tracking-wider">{localRecoveryKey}</code>
                      <button type="button" onClick={() => setLocalRecoveryKey(null)} className="mt-2 text-[11px] text-[#6E7166] underline">Dismiss</button>
                    </div>
                  )}
                  {localCredentialBundle && (
                    <div className="mt-4 rounded-lg border border-[#D8C8A9] bg-[#F8F5EE] p-3">
                      <p className="text-[12px] font-semibold text-[#23281E]">One-time reset details for @{localCredentialBundle.username}</p>
                      <p className="mt-1 text-[11.5px] text-[#6E7166]">Share privately. The temporary password and replacement recovery key will not be shown again.</p>
                      <p className="mt-2 text-[12px]">Temporary password: <code className="select-all">{localCredentialBundle.temporaryPassword}</code></p>
                      <p className="mt-1 text-[12px]">Recovery key: <code className="select-all break-all">{localCredentialBundle.recoveryKey}</code></p>
                      <button type="button" onClick={() => setLocalCredentialBundle(null)} className="mt-2 text-[11px] text-[#6E7166] underline">Dismiss</button>
                    </div>
                  )}
                </section>
              </div>
            )}
          </form>
        </div>
      </div>

      {/* Floating Unsaved-Changes Bar */}
      <div
        className={`fixed left-1/2 bottom-20 md:bottom-5 z-30 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] px-4 py-2.5 shadow-[0_8px_28px_rgba(35,40,30,0.14)] transition-transform duration-200 ${isDirty ? 'translate-y-0' : 'translate-y-[160%] pointer-events-none'
          }`}
        aria-hidden={!isDirty}
      >
        <span className="text-[13px] font-medium text-[#23281E] whitespace-nowrap">
          Unsaved changes
        </span>
        <button
          type="button"
          onClick={() => setDraft(settings)}
          className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-1.5 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] transition-colors whitespace-nowrap"
        >
          Discard
        </button>
        <button
          type="button"
          onClick={() => handleSave()}
          className="rounded-lg bg-[#2C3327] px-3.5 py-1.5 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] transition-colors whitespace-nowrap"
        >
          Save settings
        </button>
      </div>
    </div>
  );
};
