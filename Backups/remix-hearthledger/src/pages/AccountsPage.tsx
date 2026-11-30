import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Cloud,
  Globe,
  HardDrive,
  Link2,
  Lock,
  LogOut,
  Minus,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AccountSource,
  AccountSyncStatus,
  RbacPermissionKey,
  RbacRolePermissions,
  UserAccount,
  UserRole,
  UserStatus,
} from '../types';
import { DEFAULT_RBAC_PERMISSIONS } from '../data/initialData';
import { ScrollReveal } from '../components/ScrollReveal';
import { PageGuideButton } from '../components/PageGuideButton';

interface AccountsPageProps {
  users: UserAccount[];
  currentUser: UserAccount;
  rbacEnabled?: boolean;
  rbacPermissions?: RbacRolePermissions;
  onToggleRbac?: (enabled: boolean) => void;
  onUpdateRbacPermissions?: (next: RbacRolePermissions) => void;
  onAddUser: (user: Omit<UserAccount, 'id' | 'createdAt' | 'lastActive'>) => void;
  onUpdateUser: (user: UserAccount) => void;
  onDeleteUser: (id: string) => void;
  onSwitchUser?: (userId: string) => void;
  onOpenSwitchModal?: () => void;
  onOpenProfile: () => void;
  onLogout: () => void;
}

type AccountsTab = 'my_accounts' | 'rbac';
type SourceFilter = 'All' | AccountSource;
type ModalScope = 'personal' | 'team';

const ROLES: UserRole[] = ['Admin', 'Manager', 'Staff'];

const PERMISSION_DEFINITIONS: {
  key: RbacPermissionKey;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    key: 'manageAccounts',
    label: 'Accounts & Team Permissions',
    shortLabel: 'Accounts',
    description: 'Manage team members, suspend accounts, and adjust access rules.',
  },
  {
    key: 'manageSettings',
    label: 'Workspace Settings & Ledger Reset',
    shortLabel: 'Settings',
    description: 'Update currency, store defaults, backups, and reset ledger records.',
  },
  {
    key: 'viewReports',
    label: 'Financial Reports & Exports',
    shortLabel: 'Reports',
    description: 'Access cash flow statements, net worth summaries, and spreadsheet exports.',
  },
  {
    key: 'manageInventory',
    label: 'Inventory & Stock Control',
    shortLabel: 'Inventory',
    description: 'Add products, adjust stock counts, and run inventory QR lookups.',
  },
  {
    key: 'operatePos',
    label: 'Sales & Checkout Register',
    shortLabel: 'Sales & Register',
    description: 'Ring up customer orders, inspect receipts, and scan checkout QR codes.',
  },
];

function normalizeOwnerGroupId(user: UserAccount): string {
  if (user.ownerGroupId && user.ownerGroupId.trim()) return user.ownerGroupId;
  const slug = user.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `owner-${slug || user.id}`;
}

function getAccountSource(user: UserAccount): AccountSource {
  if (user.accountSource === 'Local' || user.accountSource === 'Cloud') {
    return user.accountSource;
  }
  return user.email.endsWith('@local.device') ? 'Local' : 'Cloud';
}

function getProviderLabel(user: UserAccount): string {
  if (user.providerLabel && user.providerLabel.trim()) return user.providerLabel;
  return getAccountSource(user) === 'Local' ? 'This Device (Offline)' : 'HearthLedger Cloud';
}

function getSyncStatus(user: UserAccount): AccountSyncStatus {
  if (user.syncStatus) return user.syncStatus;
  return getAccountSource(user) === 'Local' ? 'Local Only' : 'Synced';
}

function getAccountLabel(user: UserAccount): string {
  if (user.accountLabel && user.accountLabel.trim()) return user.accountLabel;
  return getAccountSource(user) === 'Local'
    ? `${user.name} · Local`
    : `${user.name} · Cloud`;
}

function getEffectiveAccessSummary(
  role: UserRole,
  status: UserStatus,
  rbacEnabled: boolean,
  matrix: RbacRolePermissions
): { count: number; total: number; summaryText: string } {
  const total = PERMISSION_DEFINITIONS.length;
  if (status !== 'Active') {
    return { count: 0, total, summaryText: 'Suspended' };
  }
  if (!rbacEnabled) {
    return { count: total, total, summaryText: 'Full Access (Open)' };
  }
  const perms = matrix[role];
  const granted = PERMISSION_DEFINITIONS.filter((p) => perms[p.key]);
  if (granted.length === total) {
    return { count: total, total, summaryText: 'Full Workspace' };
  }
  if (granted.length === 0) {
    return { count: 0, total, summaryText: 'Dashboard & Profile Only' };
  }
  return {
    count: granted.length,
    total,
    summaryText: granted.map((g) => g.shortLabel).join(', '),
  };
}

export const AccountsPage: React.FC<AccountsPageProps> = ({
  users,
  currentUser,
  rbacEnabled = true,
  rbacPermissions = DEFAULT_RBAC_PERMISSIONS,
  onToggleRbac,
  onUpdateRbacPermissions,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  onSwitchUser,
  onOpenSwitchModal,
  onOpenProfile,
  onLogout,
}) => {
  const canManageTeamRbac = !rbacEnabled || rbacPermissions[currentUser.role].manageAccounts;
  const currentOwnerGroupId = normalizeOwnerGroupId(currentUser);

  const [activeTab, setActiveTab] = useState<AccountsTab>('my_accounts');
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!headerMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
        setHeaderMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [headerMenuOpen]);

  // My Accounts filters
  const [mySearch, setMySearch] = useState('');
  const [mySourceFilter, setMySourceFilter] = useState<SourceFilter>('All');

  // Team RBAC directory filters
  const [teamSearch, setTeamSearch] = useState('');
  const [teamSourceFilter, setTeamSourceFilter] = useState<SourceFilter>('All');
  const [teamRoleFilter, setTeamRoleFilter] = useState<'All' | UserRole>('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalScope, setModalScope] = useState<ModalScope>('personal');
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [syncedNoticeId, setSyncedNoticeId] = useState<string | null>(null);

  // Modal form fields
  const [accountLabel, setAccountLabel] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('Staff');
  const [department, setDepartment] = useState('');
  const [accountSource, setAccountSource] = useState<AccountSource>('Cloud');
  const [providerLabel, setProviderLabel] = useState('HearthLedger Cloud');
  const [syncStatus, setSyncStatus] = useState<AccountSyncStatus>('Synced');
  const [status, setStatus] = useState<UserStatus>('Active');
  const [password, setPassword] = useState('');

  // Scoped personal multiple accounts for the currently signed-in user ONLY
  const myAccounts = useMemo(() => {
    return users.filter((u) => normalizeOwnerGroupId(u) === currentOwnerGroupId);
  }, [users, currentOwnerGroupId]);

  const mySummary = useMemo(() => {
    const total = myAccounts.length;
    const cloud = myAccounts.filter((u) => getAccountSource(u) === 'Cloud').length;
    const local = myAccounts.filter((u) => getAccountSource(u) === 'Local').length;
    const active = myAccounts.filter((u) => u.status === 'Active').length;
    return { total, cloud, local, active };
  }, [myAccounts]);

  const filteredMyAccounts = useMemo(() => {
    const q = mySearch.trim().toLowerCase();
    return myAccounts.filter((u) => {
      const src = getAccountSource(u);
      const provider = getProviderLabel(u);
      const label = getAccountLabel(u);
      if (mySourceFilter !== 'All' && src !== mySourceFilter) return false;
      if (!q) return true;
      return (
        label.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q) ||
        provider.toLowerCase().includes(q) ||
        src.toLowerCase().includes(q)
      );
    });
  }, [myAccounts, mySearch, mySourceFilter]);

  const roleCounts = useMemo(() => {
    return ROLES.reduce(
      (acc, r) => {
        const list = users.filter((u) => u.role === r);
        acc[r] = {
          total: list.length,
          cloud: list.filter((u) => getAccountSource(u) === 'Cloud').length,
          local: list.filter((u) => getAccountSource(u) === 'Local').length,
        };
        return acc;
      },
      {} as Record<UserRole, { total: number; cloud: number; local: number }>
    );
  }, [users]);

  const filteredTeamUsers = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return users.filter((u) => {
      const src = getAccountSource(u);
      const provider = getProviderLabel(u);
      if (teamSourceFilter !== 'All' && src !== teamSourceFilter) return false;
      if (teamRoleFilter !== 'All' && u.role !== teamRoleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q) ||
        provider.toLowerCase().includes(q) ||
        src.toLowerCase().includes(q)
      );
    });
  }, [users, teamSearch, teamSourceFilter, teamRoleFilter]);

  const isCustomMatrixDirty =
    JSON.stringify(rbacPermissions) !== JSON.stringify(DEFAULT_RBAC_PERMISSIONS);

  const openAddPersonalModal = () => {
    setModalScope('personal');
    setEditingUser(null);
    setAccountLabel('');
    setName(currentUser.name);
    setEmail('');
    setRole(currentUser.role);
    setDepartment(currentUser.department || 'Operations');
    setAccountSource('Local');
    setProviderLabel('This Device (Offline)');
    setSyncStatus('Local Only');
    setStatus('Active');
    setPassword('');
    setModalOpen(true);
  };

  const openAddTeamModal = () => {
    setModalScope('team');
    setEditingUser(null);
    setAccountLabel('');
    setName('');
    setEmail('');
    setRole('Staff');
    setDepartment('Operations');
    setAccountSource('Cloud');
    setProviderLabel('HearthLedger Cloud');
    setSyncStatus('Synced');
    setStatus('Active');
    setPassword('');
    setModalOpen(true);
  };

  const openEditModal = (user: UserAccount, scope: ModalScope) => {
    const src = getAccountSource(user);
    setModalScope(scope);
    setEditingUser(user);
    setAccountLabel(user.accountLabel ?? '');
    setName(user.name);
    setEmail(user.email);
    setRole(user.role);
    setDepartment(user.department);
    setAccountSource(src);
    setProviderLabel(getProviderLabel(user));
    setSyncStatus(getSyncStatus(user));
    setStatus(user.status);
    setPassword(user.password);
    setModalOpen(true);
  };

  const handleSelectModalSource = (nextSource: AccountSource) => {
    setAccountSource(nextSource);
    if (nextSource === 'Local') {
      if (
        !providerLabel ||
        providerLabel === 'HearthLedger Cloud' ||
        providerLabel === 'Google Workspace'
      ) {
        setProviderLabel('This Device (Offline)');
      }
      setSyncStatus('Local Only');
    } else {
      if (
        !providerLabel ||
        providerLabel.includes('Device') ||
        providerLabel.includes('Terminal')
      ) {
        setProviderLabel('HearthLedger Cloud');
      }
      setSyncStatus('Synced');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;

    const cleanProvider =
      providerLabel.trim() ||
      (accountSource === 'Local' ? 'This Device (Offline)' : 'HearthLedger Cloud');
    const cleanLabel =
      accountLabel.trim() ||
      (accountSource === 'Local' ? 'Local Device Profile' : 'Cloud Profile');

    if (editingUser) {
      onUpdateUser({
        ...editingUser,
        ownerGroupId: editingUser.ownerGroupId ?? normalizeOwnerGroupId(editingUser),
        accountLabel: cleanLabel,
        name: name.trim(),
        email: email.trim(),
        role: modalScope === 'personal' && !canManageTeamRbac ? editingUser.role : role,
        department: department.trim() || 'General',
        accountSource,
        providerLabel: cleanProvider,
        syncStatus,
        status,
        password: password.trim() || editingUser.password,
      });
    } else {
      onAddUser({
        ownerGroupId:
          modalScope === 'personal' ? currentOwnerGroupId : `owner-${Date.now()}`,
        accountLabel: cleanLabel,
        name: name.trim(),
        email: email.trim(),
        role: modalScope === 'personal' && !canManageTeamRbac ? currentUser.role : role,
        department: department.trim() || 'General',
        accountSource,
        providerLabel: cleanProvider,
        syncStatus,
        status,
        password: password.trim() || 'staff123',
      });
    }
    setModalOpen(false);
  };

  const handleToggleStatus = (user: UserAccount) => {
    if (user.id === currentUser.id) return;
    onUpdateUser({
      ...user,
      status: user.status === 'Active' ? 'Suspended' : 'Active',
    });
  };

  const handleSyncAccount = (user: UserAccount) => {
    onUpdateUser({
      ...user,
      accountSource: 'Cloud',
      syncStatus: 'Synced',
      providerLabel:
        getAccountSource(user) === 'Local'
          ? `${getProviderLabel(user)} · Cloud Linked`
          : getProviderLabel(user),
      lastActive: user.id === currentUser.id ? 'Active now' : 'Synced just now',
    });
    setSyncedNoticeId(user.id);
    window.setTimeout(() => {
      setSyncedNoticeId((prev) => (prev === user.id ? null : prev));
    }, 2000);
  };

  const handleTogglePermission = (targetRole: UserRole, permKey: RbacPermissionKey) => {
    if (!canManageTeamRbac || !onUpdateRbacPermissions) return;
    if (targetRole === 'Admin' && permKey === 'manageAccounts') return;
    onUpdateRbacPermissions({
      ...rbacPermissions,
      [targetRole]: {
        ...rbacPermissions[targetRole],
        [permKey]: !rbacPermissions[targetRole][permKey],
      },
    });
  };

  const handleResetMatrix = () => {
    if (!canManageTeamRbac || !onUpdateRbacPermissions) return;
    onUpdateRbacPermissions(DEFAULT_RBAC_PERMISSIONS);
  };

  const currentSource = getAccountSource(currentUser);
  const currentProvider = getProviderLabel(currentUser);
  const currentSync = getSyncStatus(currentUser);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Decluttered Single-Row Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2.5">
            <h1 className="font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
              Accounts
            </h1>
            <PageGuideButton pageId="accounts" />
          </div>

          <nav
            aria-label="Accounts sub-pages"
            className="inline-flex items-center gap-1 rounded-lg bg-[#EAE4D7] dark:bg-[#161813] dark:border dark:border-[#2D3227] p-1"
          >
            <button
              type="button"
              onClick={() => setActiveTab('my_accounts')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'my_accounts'
                  ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#22261D] dark:text-[#F5F2EB]'
                  : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
              }`}
            >
              <span>My Accounts</span>
              <span className="text-[11px] text-[#7D8075] dark:text-[#7E8276] tabular-nums">
                ({mySummary.total})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('rbac')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'rbac'
                  ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#22261D] dark:text-[#F5F2EB]'
                  : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
              }`}
            >
              <span>Team Permissions</span>
              <span
                className={`text-[11px] font-semibold ${
                  rbacEnabled
                    ? 'text-[#2E5A36] dark:text-[#7BC488]'
                    : 'text-[#8C6D43] dark:text-[#D4AE78]'
                }`}
              >
                · {rbacEnabled ? 'On' : 'Off'}
              </span>
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-2 self-start lg:self-auto">
          <div className="relative" ref={headerMenuRef}>
            <button
              type="button"
              onClick={() => setHeaderMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={headerMenuOpen}
              aria-label="Account session actions"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap shrink-0"
            >
              <MoreHorizontal className="h-4 w-4 text-[#6E7166] dark:text-[#9A9E92]" />
              <span>More</span>
            </button>

            {headerMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-1.5 shadow-lg dark:border-[#2D3227] dark:bg-[#161813]"
              >
                {onOpenSwitchModal && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      onOpenSwitchModal();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12.5px] font-medium text-[#23281E] hover:bg-[#EFEAE0] dark:text-[#F5F2EB] dark:hover:bg-[#22261D] transition-colors"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                    <span>Switch Session</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onLogout();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12.5px] font-medium text-[#9B3B2B] hover:bg-[#FDF7F6] dark:text-[#F1B8B3] dark:hover:bg-[#2D1A18] transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Log Out</span>
                </button>
              </div>
            )}
          </div>

          {activeTab === 'my_accounts' ? (
            <button
              type="button"
              onClick={openAddPersonalModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Account</span>
            </button>
          ) : (
            canManageTeamRbac && (
              <button
                type="button"
                onClick={openAddTeamModal}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Team Member</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* ==================== SUB-PAGE 1: USER'S OWN MULTIPLE ACCOUNTS ==================== */}
      {activeTab === 'my_accounts' && (
        <div className="space-y-4 sm:space-y-5">
          {/* Personal Multi-Account KPI Row */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
              <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
                My Linked Accounts
              </div>
              <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
                {mySummary.total}
              </div>
              <div className="mt-1.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276] tabular-nums">
                {mySummary.active} active · owned by {currentUser.name}
              </div>
            </div>

            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
              <div className="flex items-center justify-between text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
                <span>My Cloud Accounts</span>
                <Cloud className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
              </div>
              <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
                {mySummary.cloud}
              </div>
              <div className="mt-1.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
                synced cloud logins
              </div>
            </div>

            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
              <div className="flex items-center justify-between text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
                <span>My Local Accounts</span>
                <HardDrive className="h-3.5 w-3.5 text-[#6E7166] dark:text-[#9A9E92]" />
              </div>
              <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
                {mySummary.local}
              </div>
              <div className="mt-1.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
                saved on this device
              </div>
            </div>

            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
              <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166] dark:text-[#9A9E92]">
                Active Account
              </div>
              <div className="mt-1.5 sm:mt-2 text-[18px] sm:text-[22px] font-semibold tracking-tight text-[#2E5A36] dark:text-[#7BC488] leading-none truncate">
                {currentSource} · {currentUser.role}
              </div>
              <div className="mt-1.5 text-[11.5px] text-[#7D8075] dark:text-[#7E8276] truncate">
                {currentProvider}
              </div>
            </div>
          </div>

          {/* Active Session Profile Card */}
          <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2C3327] dark:bg-[#22261D] dark:border dark:border-[#34392E] font-serif text-[17px] font-semibold text-[#F5F2EB] dark:text-[#D4AE78]">
                  {currentUser.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                      {currentUser.name}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#8C6D43] dark:text-[#D4AE78]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>{currentUser.role}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#5C6055] dark:text-[#B5BAAC]">
                      {currentSource === 'Cloud' ? (
                        <Cloud className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                      ) : (
                        <HardDrive className="h-3.5 w-3.5 text-[#6E7166] dark:text-[#9A9E92]" />
                      )}
                      <span>
                        {currentSource} · {currentProvider} ({currentSync})
                      </span>
                    </span>
                  </div>
                  <div className="mt-0.5 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92] truncate">
                    {currentUser.email} · {currentUser.department} · Joined {currentUser.createdAt}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('rbac')}
                  className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap"
                >
                  Team Permissions
                </button>
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap"
                >
                  Edit Profile
                </button>
              </div>
            </div>
          </div>

          {/* User's Own Multiple Accounts Table (Local & Cloud) */}
          <ScrollReveal delayMs={40}>
            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813]">
              <div className="flex flex-col gap-3 border-b border-[#EFEAE0] dark:border-[#272B22] px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-baseline gap-2 min-w-0">
                  <h2 className="text-[14.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB] truncate">
                    Your Linked Local &amp; Cloud Accounts
                  </h2>
                  <span className="text-[12px] text-[#7D8075] dark:text-[#8E9285] tabular-nums shrink-0">
                    ({filteredMyAccounts.length})
                  </span>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center shrink-0">
                  <div className="relative w-full sm:w-[200px]">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#85877C] dark:text-[#7E8276]" />
                    <input
                      type="search"
                      value={mySearch}
                      onChange={(e) => setMySearch(e.target.value)}
                      placeholder="Search accounts..."
                      aria-label="Search your own accounts"
                      className="w-full rounded-lg border border-[#E3DDD0] bg-white py-1.5 pl-8 pr-3 text-[12.5px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
                    />
                  </div>

                  <div
                    role="group"
                    aria-label="Filter your accounts by Local or Cloud"
                    className="inline-flex items-center gap-0.5 rounded-lg bg-[#EFEAE0] dark:bg-[#1D2019] p-0.5 self-start sm:self-auto shrink-0"
                  >
                    {(['All', 'Cloud', 'Local'] as const).map((src) => (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setMySourceFilter(src)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                          mySourceFilter === src
                            ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#282D22] dark:text-[#F5F2EB]'
                            : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
                        }`}
                      >
                        {src === 'Cloud' && <Cloud className="h-3 w-3" />}
                        {src === 'Local' && <HardDrive className="h-3 w-3" />}
                        <span>{src}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Mobile Card List for My Accounts (< md) */}
              <div className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] md:hidden">
                {filteredMyAccounts.length === 0 ? (
                  <div className="py-10 px-4 text-center text-[13px] text-[#6E7166] dark:text-[#9A9E92]">
                    No linked Local or Cloud accounts match your filter.
                  </div>
                ) : (
                  filteredMyAccounts.map((acc) => {
                    const isCurrent = acc.id === currentUser.id;
                    const isActive = acc.status === 'Active';
                    const src = getAccountSource(acc);
                    const provider = getProviderLabel(acc);
                    const sync = getSyncStatus(acc);
                    const label = getAccountLabel(acc);
                    return (
                      <div key={acc.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB] truncate">
                              {label} {isCurrent ? '(Active)' : ''}
                            </div>
                            <div className="text-[12px] text-[#6E7166] dark:text-[#9A9E92] truncate">
                              {acc.email}
                            </div>
                          </div>
                          <span
                            className={`text-[12px] font-medium shrink-0 ${
                              isCurrent
                                ? 'text-[#2E5A36] dark:text-[#7BC488]'
                                : isActive
                                  ? 'text-[#8C6D43] dark:text-[#D4AE78]'
                                  : 'text-[#B91C1C] dark:text-[#F1B8B3]'
                            }`}
                          >
                            {isCurrent ? 'In Use' : isActive ? 'Ready' : 'Paused'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#5C6055] dark:text-[#B5BAAC]">
                          <span className="inline-flex items-center gap-1 font-medium text-[#23281E] dark:text-[#F5F2EB]">
                            {src === 'Cloud' ? (
                              <Cloud className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                            ) : (
                              <HardDrive className="h-3.5 w-3.5 text-[#6E7166] dark:text-[#9A9E92]" />
                            )}
                            <span>{src}</span>
                          </span>
                          <span>
                            {provider} · {sync}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[12px] text-[#6E7166] dark:text-[#9A9E92]">
                          <span>
                            {acc.department} · {acc.role}
                          </span>
                          <span>{acc.lastActive}</span>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1.5 border-t border-[#F4F0E6] dark:border-[#272B22]">
                          {!isCurrent && isActive && onSwitchUser && (
                            <button
                              type="button"
                              onClick={() => onSwitchUser(acc.id)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#8C6D43] hover:bg-[#EFEAE0] dark:text-[#D4AE78] dark:hover:bg-[#22261D]"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              <span>Use Account</span>
                            </button>
                          )}
                          {(src === 'Cloud' || sync === 'Pending Sync') && (
                            <button
                              type="button"
                              onClick={() => handleSyncAccount(acc)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#2E5A36] hover:bg-[#EFEAE0] dark:text-[#7BC488] dark:hover:bg-[#22261D]"
                            >
                              <RefreshCw className="h-3 w-3" />
                              <span>{syncedNoticeId === acc.id ? 'Synced' : 'Sync'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(acc, 'personal')}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#4B4E44] hover:bg-[#EFEAE0] dark:text-[#B5BAAC] dark:hover:bg-[#22261D]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                          {!isCurrent && (
                            <button
                              type="button"
                              onClick={() => onDeleteUser(acc.id)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#B91C1C] hover:bg-[#FEE2E2] dark:text-[#F1B8B3] dark:hover:bg-[#2D1A18]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Unlink</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop Table for My Accounts (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] text-[11.5px] font-semibold text-[#5C6055] dark:border-[#272B22] dark:bg-[#1D2019] dark:text-[#9A9E92]">
                      <th className="py-2.5 pl-5 pr-3">Account</th>
                      <th className="py-2.5 px-3">Storage</th>
                      <th className="py-2.5 px-3">Scope</th>
                      <th className="py-2.5 px-3">Sync</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 pl-3 pr-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] text-[13px]">
                    {filteredMyAccounts.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-10 px-5 text-center text-[#6E7166] dark:text-[#9A9E92]"
                        >
                          No linked Local or Cloud accounts match your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredMyAccounts.map((acc) => {
                        const isCurrent = acc.id === currentUser.id;
                        const isActive = acc.status === 'Active';
                        const src = getAccountSource(acc);
                        const provider = getProviderLabel(acc);
                        const sync = getSyncStatus(acc);
                        const label = getAccountLabel(acc);
                        return (
                          <tr
                            key={acc.id}
                            className="hover:bg-[#F8F5EE]/70 dark:hover:bg-[#1D2019]/70 transition-colors"
                          >
                            <td className="py-3.5 pl-5 pr-3">
                              <div className="font-medium text-[#23281E] dark:text-[#F5F2EB]">
                                {label}{' '}
                                {isCurrent && (
                                  <span className="text-[11.5px] font-normal text-[#2E5A36] dark:text-[#7BC488]">
                                    (Current)
                                  </span>
                                )}
                              </div>
                              <div className="text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
                                {acc.email}
                              </div>
                            </td>

                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">
                                {src === 'Cloud' ? (
                                  <Cloud className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                                ) : (
                                  <HardDrive className="h-3.5 w-3.5 text-[#6E7166] dark:text-[#9A9E92]" />
                                )}
                                <span>{src}</span>
                              </div>
                              <div className="text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
                                {provider}
                              </div>
                            </td>

                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div className="font-medium text-[#23281E] dark:text-[#F5F2EB]">
                                {acc.department}
                              </div>
                              <div className="text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
                                Role: {acc.role}
                              </div>
                            </td>

                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div
                                className={`text-[12.5px] font-medium ${
                                  sync === 'Synced'
                                    ? 'text-[#2E5A36] dark:text-[#7BC488]'
                                    : sync === 'Pending Sync'
                                      ? 'text-[#8C6D43] dark:text-[#D4AE78]'
                                      : 'text-[#5C6055] dark:text-[#B5BAAC]'
                                }`}
                              >
                                {sync}
                              </div>
                              <div className="text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
                                {acc.lastActive}
                              </div>
                            </td>

                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-2 text-[12.5px] font-medium ${
                                  isCurrent
                                    ? 'text-[#2E5A36] dark:text-[#7BC488]'
                                    : isActive
                                      ? 'text-[#8C6D43] dark:text-[#D4AE78]'
                                      : 'text-[#B91C1C] dark:text-[#F1B8B3]'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-[1px] ${
                                    isCurrent
                                      ? 'bg-[#2E5A36] dark:bg-[#7BC488]'
                                      : isActive
                                        ? 'bg-[#B89260] dark:bg-[#D4AE78]'
                                        : 'bg-[#DC2626] dark:bg-[#F1B8B3]'
                                  }`}
                                  aria-hidden="true"
                                />
                                <span>{isCurrent ? 'In Use' : isActive ? 'Ready' : 'Paused'}</span>
                              </span>
                            </td>

                            <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                              {confirmDeleteId === acc.id ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteUser(acc.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="rounded px-2 py-1 text-[11.5px] font-medium bg-[#B91C1C] text-white"
                                  >
                                    Unlink
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded px-2 py-1 text-[11.5px] font-medium text-[#6E7166] dark:text-[#9A9E92]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  {!isCurrent && isActive && onSwitchUser && (
                                    <button
                                      type="button"
                                      onClick={() => onSwitchUser(acc.id)}
                                      className="rounded-md px-2.5 py-1 text-[11.5px] font-medium text-[#8C6D43] hover:bg-[#EFEAE0] dark:text-[#D4AE78] dark:hover:bg-[#22261D]"
                                    >
                                      Use Account
                                    </button>
                                  )}
                                  {(src === 'Cloud' || sync === 'Pending Sync') && (
                                    <button
                                      type="button"
                                      onClick={() => handleSyncAccount(acc)}
                                      title="Sync Local or Cloud account"
                                      aria-label={`Sync ${label}`}
                                      className="rounded-md p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#2E5A36] dark:text-[#9A9E92] dark:hover:bg-[#22261D] dark:hover:text-[#7BC488]"
                                    >
                                      {syncedNoticeId === acc.id ? (
                                        <Check className="h-3.5 w-3.5 text-[#2E5A36] dark:text-[#7BC488]" />
                                      ) : (
                                        <RefreshCw className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(acc, 'personal')}
                                    aria-label={`Edit ${label}`}
                                    className="rounded-md p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:bg-[#22261D] dark:hover:text-[#F5F2EB]"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  {!isCurrent && (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(acc.id)}
                                      aria-label={`Unlink ${label}`}
                                      className="rounded-md p-1.5 text-[#6E7166] hover:bg-[#FEE2E2] hover:text-[#B91C1C] dark:text-[#9A9E92] dark:hover:bg-[#2D1A18] dark:hover:text-[#F1B8B3]"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </ScrollReveal>
        </div>
      )}

      {/* ==================== SUB-PAGE 2: TEAM RBAC & PERMISSIONS ==================== */}
      {activeTab === 'rbac' && (
        <div className="space-y-4 sm:space-y-5">
          {!canManageTeamRbac && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#1D2019] px-4 py-3 text-[12.5px] text-[#5C6055] dark:text-[#B5BAAC]">
              <span>
                Signed in as{' '}
                <strong className="text-[#23281E] dark:text-[#F5F2EB]">
                  {currentUser.role} ({currentSource})
                </strong>
                . Team permissions are active — changing role access or managing other team accounts requires Team Management permission.
              </span>
              {onOpenSwitchModal && (
                <button
                  type="button"
                  onClick={onOpenSwitchModal}
                  className="self-start sm:self-auto font-medium text-[#8C6D43] dark:text-[#D4AE78] hover:underline underline-offset-4 whitespace-nowrap"
                >
                  Switch Account →
                </button>
              )}
            </div>
          )}

          {/* Team Access & Permissions Control */}
          {onToggleRbac && (
            <section
              aria-label="Team Access and Permissions Control"
              className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-4 border-b border-[#EFEAE0] dark:border-[#272B22] pb-3.5">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D4AE78]">
                    {rbacEnabled ? (
                      <Lock className="h-4.5 w-4.5" />
                    ) : (
                      <Globe className="h-4.5 w-4.5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[14.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                        Team Privacy &amp; Access Mode
                      </h2>
                      <span
                        className={`text-[12px] font-medium ${
                          rbacEnabled
                            ? 'text-[#2E5A36] dark:text-[#7BC488]'
                            : 'text-[#8C6D43] dark:text-[#D4AE78]'
                        }`}
                      >
                        ·{' '}
                        {rbacEnabled
                          ? 'On (Role Permissions Active)'
                          : 'Off (Open Team Workspace)'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
                      Choose whether each team role follows custom access rules below, or give every team member full access.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={rbacEnabled}
                  aria-label={
                    rbacEnabled
                      ? 'Turn off team role permissions'
                      : 'Enable team role permissions'
                  }
                  disabled={!canManageTeamRbac}
                  onClick={() => onToggleRbac(!rbacEnabled)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89260] disabled:cursor-not-allowed disabled:opacity-45 ${
                    rbacEnabled
                      ? 'border-[#2C3327] bg-[#2C3327] dark:border-[#B89260] dark:bg-[#B89260]'
                      : 'border-[#D5CFC2] bg-[#E8E2D4] dark:border-[#34392E] dark:bg-[#262B20]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                      rbacEnabled
                        ? 'translate-x-5.5 bg-[#FCFBF8] dark:bg-[#161813]'
                        : 'translate-x-1 bg-[#6E7166] dark:bg-[#9A9E92]'
                    }`}
                  />
                </button>
              </div>

              {/* Two Radio-Style Audience / Access Cards */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <button
                  type="button"
                  disabled={!canManageTeamRbac}
                  onClick={() => onToggleRbac(true)}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed ${
                    rbacEnabled
                      ? 'border-[#2C3327] bg-[#F8F5EE] dark:border-[#B89260] dark:bg-[#1D2019]'
                      : 'border-[#E6E0D3] bg-[#FCFBF8] hover:bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#161813] dark:hover:bg-[#1D2019]/70 opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Lock
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        rbacEnabled
                          ? 'text-[#2C3327] dark:text-[#D4AE78]'
                          : 'text-[#85877C] dark:text-[#7E8276]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                        Enforce Role Permissions
                      </div>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6E7166] dark:text-[#9A9E92]">
                        Apply the access rules below across navigation, Reports, Settings, Inventory, and Sales.
                      </p>
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      rbacEnabled
                        ? 'border-[#2C3327] dark:border-[#B89260]'
                        : 'border-[#C8C2B4] dark:border-[#495040]'
                    }`}
                  >
                    {rbacEnabled && (
                      <span className="h-2 w-2 rounded-full bg-[#2C3327] dark:bg-[#B89260]" />
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!canManageTeamRbac}
                  onClick={() => onToggleRbac(false)}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed ${
                    !rbacEnabled
                      ? 'border-[#2C3327] bg-[#F8F5EE] dark:border-[#B89260] dark:bg-[#1D2019]'
                      : 'border-[#E6E0D3] bg-[#FCFBF8] hover:bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#161813] dark:hover:bg-[#1D2019]/70 opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Globe
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        !rbacEnabled
                          ? 'text-[#2C3327] dark:text-[#D4AE78]'
                          : 'text-[#85877C] dark:text-[#7E8276]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                        Open Team Workspace
                      </div>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6E7166] dark:text-[#9A9E92]">
                        Allow every active team member full access across all areas of the store workspace.
                      </p>
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      !rbacEnabled
                        ? 'border-[#2C3327] dark:border-[#B89260]'
                        : 'border-[#C8C2B4] dark:border-[#495040]'
                    }`}
                  >
                    {!rbacEnabled && (
                      <span className="h-2 w-2 rounded-full bg-[#2C3327] dark:bg-[#B89260]" />
                    )}
                  </span>
                </button>
              </div>
            </section>
          )}

          {/* Customizable Role Permissions Table */}
          <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-[#EFEAE0] dark:border-[#272B22] p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                  Customize Role Permissions
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#6E7166] dark:text-[#9A9E92]">
                  Choose which areas of the workspace each role can open and edit. Changes take effect immediately.
                </p>
              </div>

              {canManageTeamRbac && onUpdateRbacPermissions && (
                <button
                  type="button"
                  disabled={!isCustomMatrixDirty}
                  onClick={handleResetMatrix}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3 py-1.5 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] disabled:opacity-45 disabled:cursor-not-allowed dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Defaults</span>
                </button>
              )}
            </div>

            {!rbacEnabled && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#EFEAE0] bg-[#F8F5EE] px-4 sm:px-5 py-3 text-[12px] text-[#5C6055] dark:border-[#272B22] dark:bg-[#1D2019] dark:text-[#B5BAAC]">
                <span>
                  <strong className="text-[#23281E] dark:text-[#F5F2EB]">Permissions paused:</strong>{' '}
                  Open Team Workspace is turned on, so all active roles currently have full access. Your saved rules below are preserved.
                </span>
                {canManageTeamRbac && onToggleRbac && (
                  <button
                    type="button"
                    onClick={() => onToggleRbac(true)}
                    className="self-start sm:self-auto font-medium text-[#2E5A36] dark:text-[#7BC488] hover:underline underline-offset-4 whitespace-nowrap"
                  >
                    Turn Permissions Back On →
                  </button>
                )}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] text-[11.5px] font-semibold text-[#5C6055] dark:border-[#272B22] dark:bg-[#1D2019] dark:text-[#9A9E92]">
                    <th className="py-3 pl-5 pr-4">Workspace Capability</th>
                    {ROLES.map((r) => {
                      const count = PERMISSION_DEFINITIONS.filter(
                        (p) => rbacPermissions[r][p.key]
                      ).length;
                      return (
                        <th key={r} className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="text-[#23281E] dark:text-[#F5F2EB]">{r}</div>
                          <div className="text-[10.5px] font-normal text-[#7D8075] dark:text-[#7E8276] tabular-nums">
                            {rbacEnabled ? `${count}/5 enabled` : '5/5 (Open)'}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] text-[13px]">
                  {PERMISSION_DEFINITIONS.map((perm) => (
                    <tr
                      key={perm.key}
                      className="hover:bg-[#F8F5EE]/60 dark:hover:bg-[#1D2019]/60 transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-4">
                        <div className="font-medium text-[#23281E] dark:text-[#F5F2EB]">
                          {perm.label}
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-[#6E7166] dark:text-[#9A9E92]">
                          {perm.description}
                        </div>
                      </td>

                      {ROLES.map((r) => {
                        const granted = rbacPermissions[r][perm.key];
                        const isCoreLock = r === 'Admin' && perm.key === 'manageAccounts';
                        const disabled = !canManageTeamRbac || isCoreLock;
                        return (
                          <td key={r} className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              disabled={disabled}
                              onClick={() => handleTogglePermission(r, perm.key)}
                              aria-pressed={granted}
                              aria-label={`${r}: ${perm.label} ${granted ? 'enabled' : 'disabled'}`}
                              title={
                                isCoreLock
                                  ? 'Required so an Admin can always manage team permissions'
                                  : canManageTeamRbac
                                    ? `Toggle ${perm.shortLabel} for ${r}`
                                    : 'Requires Team Permissions access'
                              }
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                                !rbacEnabled ? 'opacity-55' : ''
                              } ${
                                granted
                                  ? 'border-[#2C3327] bg-[#2C3327] text-[#FCFBF8] dark:border-[#B89260] dark:bg-[#B89260] dark:text-[#161813]'
                                  : 'border-[#DDD6C7] bg-[#F8F5EE] text-[#85877C] hover:border-[#B89260] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#7E8276] dark:hover:border-[#B89260]'
                              } ${disabled ? 'cursor-default opacity-75' : 'cursor-pointer'}`}
                            >
                              {granted ? (
                                <Check className="h-4 w-4" />
                              ) : (
                                <Minus className="h-4 w-4" />
                              )}
                            </button>
                            {isCoreLock && (
                              <div className="mt-1 text-[10px] text-[#7D8075] dark:text-[#7E8276]">
                                Core
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Role Distribution across Team */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {ROLES.map((r) => {
              const info = roleCounts[r];
              const access = getEffectiveAccessSummary(r, 'Active', rbacEnabled, rbacPermissions);
              return (
                <div
                  key={r}
                  className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                      {r}
                    </span>
                    <span className="text-[12px] font-medium text-[#8C6D43] dark:text-[#D4AE78] tabular-nums">
                      {info.total} {info.total === 1 ? 'account' : 'accounts'}
                    </span>
                  </div>
                  <div className="mt-1 text-[12px] text-[#6E7166] dark:text-[#9A9E92] tabular-nums">
                    {info.cloud} Cloud · {info.local} Local
                  </div>
                  <div className="mt-2.5 border-t border-[#EFEAE0] dark:border-[#272B22] pt-2.5 text-[11.5px] text-[#5C6055] dark:text-[#B5BAAC]">
                    Effective:{' '}
                    <strong className="text-[#23281E] dark:text-[#F5F2EB]">
                      {access.count}/{access.total}
                    </strong>{' '}
                    · {access.summaryText}
                  </div>
                </div>
              );
            })}
          </div>

          {/* TRANSFERRED TEAM ACCOUNTS & EFFECTIVE RBAC DIRECTORY TABLE */}
          <ScrollReveal delayMs={40}>
            <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813]">
              <div className="flex flex-col gap-3 border-b border-[#EFEAE0] dark:border-[#272B22] p-4 sm:p-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                      Team Accounts &amp; Permissions
                    </h2>
                    <p className="mt-0.5 text-[12px] text-[#6E7166] dark:text-[#9A9E92]">
                      All team accounts and their active workspace access.
                    </p>
                  </div>

                  {canManageTeamRbac && (
                    <button
                      type="button"
                      onClick={openAddTeamModal}
                      className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3 py-1.5 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20] transition-colors whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Team Member</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="relative w-full lg:w-[270px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#85877C] dark:text-[#7E8276]" />
                    <input
                      type="search"
                      value={teamSearch}
                      onChange={(e) => setTeamSearch(e.target.value)}
                      placeholder="Search name, email, cloud or device..."
                      aria-label="Search team accounts"
                      className="w-full rounded-lg border border-[#E3DDD0] bg-white py-2 pl-8 pr-3 text-[12.5px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div
                      role="group"
                      aria-label="Filter team by account environment"
                      className="flex items-center gap-1 rounded-lg bg-[#EFEAE0] dark:bg-[#1D2019] p-1"
                    >
                      {(['All', 'Cloud', 'Local'] as const).map((src) => (
                        <button
                          key={src}
                          type="button"
                          onClick={() => setTeamSourceFilter(src)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                            teamSourceFilter === src
                              ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#282D22] dark:text-[#F5F2EB]'
                              : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
                          }`}
                        >
                          {src === 'Cloud' && <Cloud className="h-3 w-3" />}
                          {src === 'Local' && <HardDrive className="h-3 w-3" />}
                          <span>{src === 'All' ? 'All Sources' : src}</span>
                        </button>
                      ))}
                    </div>

                    <div
                      role="group"
                      aria-label="Filter team by role"
                      className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#EFEAE0] dark:bg-[#1D2019] p-1"
                    >
                      {(['All', 'Admin', 'Manager', 'Staff'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setTeamRoleFilter(r)}
                          className={`rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                            teamRoleFilter === r
                              ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#282D22] dark:text-[#F5F2EB]'
                              : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {!rbacEnabled && (
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between border-b border-[#EFEAE0] bg-[#F8F5EE] px-4 py-2.5 text-[12px] text-[#5C6055] dark:border-[#272B22] dark:bg-[#1D2019] dark:text-[#B5BAAC]">
                  <span className="inline-flex items-center gap-2">
                    <Globe className="h-3.5 w-3.5 shrink-0 text-[#8C6D43] dark:text-[#D4AE78]" />
                    <span>
                      <strong className="text-[#23281E] dark:text-[#F5F2EB]">
                        Open Team Mode active:
                      </strong>{' '}
                      Role limits are turned off — every active team member has{' '}
                      <strong className="text-[#2E5A36] dark:text-[#7BC488]">
                        5/5 Full Access
                      </strong>
                      .
                    </span>
                  </span>
                </div>
              )}

              {/* Mobile Card List (< md) */}
              <div className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] md:hidden">
                {filteredTeamUsers.length === 0 ? (
                  <div className="py-10 px-4 text-center text-[13px] text-[#6E7166] dark:text-[#9A9E92]">
                    No team accounts match your filter.
                  </div>
                ) : (
                  filteredTeamUsers.map((user) => {
                    const isCurrent = user.id === currentUser.id;
                    const isActive = user.status === 'Active';
                    const src = getAccountSource(user);
                    const provider = getProviderLabel(user);
                    const sync = getSyncStatus(user);
                    const access = getEffectiveAccessSummary(
                      user.role,
                      user.status,
                      rbacEnabled,
                      rbacPermissions
                    );
                    return (
                      <div key={user.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold text-[#23281E] dark:text-[#F5F2EB] truncate">
                              {user.name} {isCurrent ? '(You)' : ''}
                            </div>
                            <div className="text-[12px] text-[#6E7166] dark:text-[#9A9E92] truncate">
                              {user.email}
                            </div>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1.5 text-[12px] font-medium shrink-0 ${
                              isActive
                                ? 'text-[#2E5A36] dark:text-[#7BC488]'
                                : 'text-[#B91C1C] dark:text-[#F1B8B3]'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-[1px] ${
                                isActive
                                  ? 'bg-[#2E5A36] dark:bg-[#7BC488]'
                                  : 'bg-[#DC2626] dark:bg-[#F1B8B3]'
                              }`}
                              aria-hidden="true"
                            />
                            <span>{user.status}</span>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#5C6055] dark:text-[#B5BAAC]">
                          <span className="inline-flex items-center gap-1 font-medium text-[#23281E] dark:text-[#F5F2EB]">
                            {src === 'Cloud' ? (
                              <Cloud className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                            ) : (
                              <HardDrive className="h-3.5 w-3.5 text-[#6E7166] dark:text-[#9A9E92]" />
                            )}
                            <span>{src}</span>
                          </span>
                          <span className="text-[#6E7166] dark:text-[#9A9E92]">
                            {provider} · {sync}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[12px]">
                          <span
                            className={
                              !rbacEnabled && isActive
                                ? 'text-[#85877C] dark:text-[#7E8276]'
                                : 'text-[#4B4E44] dark:text-[#B5BAAC]'
                            }
                          >
                            Role: <strong>{user.role}</strong>
                            {!rbacEnabled && isActive ? ' (Open)' : ''}
                          </span>
                          <span
                            className={`font-medium tabular-nums ${
                              !isActive
                                ? 'text-[#B91C1C] dark:text-[#F1B8B3]'
                                : !rbacEnabled
                                  ? 'text-[#2E5A36] dark:text-[#7BC488]'
                                  : 'text-[#8C6D43] dark:text-[#D4AE78]'
                            }`}
                          >
                            {access.count}/{access.total} · {access.summaryText}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1.5 border-t border-[#F4F0E6] dark:border-[#272B22]">
                          {!isCurrent && isActive && onSwitchUser && (
                            <button
                              type="button"
                              onClick={() => onSwitchUser(user.id)}
                              className="rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#8C6D43] hover:bg-[#EFEAE0] dark:text-[#D4AE78] dark:hover:bg-[#22261D]"
                            >
                              Switch
                            </button>
                          )}
                          {canManageTeamRbac && (src === 'Cloud' || sync === 'Pending Sync') && (
                            <button
                              type="button"
                              onClick={() => handleSyncAccount(user)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#2E5A36] hover:bg-[#EFEAE0] dark:text-[#7BC488] dark:hover:bg-[#22261D]"
                            >
                              <RefreshCw className="h-3 w-3" />
                              <span>{syncedNoticeId === user.id ? 'Synced' : 'Sync'}</span>
                            </button>
                          )}
                          {canManageTeamRbac && !isCurrent && (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(user)}
                              className="rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#5C6055] hover:bg-[#EFEAE0] dark:text-[#B5BAAC] dark:hover:bg-[#22261D]"
                            >
                              {isActive ? 'Suspend' : 'Activate'}
                            </button>
                          )}
                          {(canManageTeamRbac || isCurrent) && (
                            <button
                              type="button"
                              onClick={() =>
                                isCurrent ? onOpenProfile() : openEditModal(user, 'team')
                              }
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#4B4E44] hover:bg-[#EFEAE0] dark:text-[#B5BAAC] dark:hover:bg-[#22261D]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>{isCurrent ? 'Profile' : 'Edit'}</span>
                            </button>
                          )}
                          {canManageTeamRbac && !isCurrent && (
                            <button
                              type="button"
                              onClick={() => onDeleteUser(user.id)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#B91C1C] hover:bg-[#FEE2E2] dark:text-[#F1B8B3] dark:hover:bg-[#2D1A18]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] text-[11.5px] font-semibold text-[#5C6055] dark:border-[#272B22] dark:bg-[#1D2019] dark:text-[#9A9E92]">
                      <th className="py-3 pl-5 pr-3">Account &amp; Email</th>
                      <th className="py-3 px-3">Environment</th>
                      <th className="py-3 px-3">Role</th>
                      <th className="py-3 px-3">Effective Access</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] text-[13px]">
                    {filteredTeamUsers.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-10 px-5 text-center text-[#6E7166] dark:text-[#9A9E92]"
                        >
                          No team accounts match your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredTeamUsers.map((user) => {
                        const isCurrent = user.id === currentUser.id;
                        const isActive = user.status === 'Active';
                        const src = getAccountSource(user);
                        const provider = getProviderLabel(user);
                        const sync = getSyncStatus(user);
                        const access = getEffectiveAccessSummary(
                          user.role,
                          user.status,
                          rbacEnabled,
                          rbacPermissions
                        );
                        return (
                          <tr
                            key={user.id}
                            className="hover:bg-[#F8F5EE]/70 dark:hover:bg-[#1D2019]/70 transition-colors"
                          >
                            <td className="py-3.5 pl-5 pr-3">
                              <div className="font-medium text-[#23281E] dark:text-[#F5F2EB]">
                                {user.name}{' '}
                                {isCurrent && (
                                  <span className="text-[11.5px] font-normal text-[#8C6D43] dark:text-[#D4AE78]">
                                    (Current Session)
                                  </span>
                                )}
                              </div>
                              <div className="text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
                                {user.email} · {user.department}
                              </div>
                            </td>

                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">
                                {src === 'Cloud' ? (
                                  <Cloud className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
                                ) : (
                                  <HardDrive className="h-3.5 w-3.5 text-[#6E7166] dark:text-[#9A9E92]" />
                                )}
                                <span>{src}</span>
                              </div>
                              <div className="text-[11.5px] text-[#7D8075] dark:text-[#7E8276]">
                                {provider} · {sync}
                              </div>
                            </td>

                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div
                                className={`font-medium ${
                                  !rbacEnabled && isActive
                                    ? 'text-[#7D8075] dark:text-[#7E8276] line-through decoration-[#A8A396]/70'
                                    : 'text-[#23281E] dark:text-[#F5F2EB]'
                                }`}
                              >
                                {user.role}
                              </div>
                              {!rbacEnabled && isActive && (
                                <div className="text-[11px] font-medium text-[#8C6D43] dark:text-[#D4AE78]">
                                  Open Access
                                </div>
                              )}
                            </td>

                            <td className="py-3.5 px-3">
                              <div
                                className={`inline-flex items-center gap-1.5 text-[12.5px] font-medium tabular-nums ${
                                  !isActive
                                    ? 'text-[#B91C1C] dark:text-[#F1B8B3]'
                                    : !rbacEnabled
                                      ? 'text-[#2E5A36] dark:text-[#7BC488]'
                                      : 'text-[#23281E] dark:text-[#F5F2EB]'
                                }`}
                              >
                                {!isActive ? (
                                  <Lock className="h-3.5 w-3.5 shrink-0" />
                                ) : !rbacEnabled ? (
                                  <Globe className="h-3.5 w-3.5 shrink-0" />
                                ) : (
                                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#9B7849] dark:text-[#D4AE78]" />
                                )}
                                <span>
                                  {access.count}/{access.total}
                                </span>
                              </div>
                              <div className="text-[11.5px] text-[#6E7166] dark:text-[#9A9E92] max-w-[210px] truncate">
                                {access.summaryText}
                              </div>
                            </td>

                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <button
                                type="button"
                                disabled={isCurrent || !canManageTeamRbac}
                                onClick={() => handleToggleStatus(user)}
                                title={
                                  isCurrent
                                    ? 'Current session active'
                                    : canManageTeamRbac
                                      ? 'Toggle account status'
                                      : 'Team Permissions access required'
                                }
                                className={`inline-flex items-center gap-2 text-[12.5px] font-medium ${
                                  isActive
                                    ? 'text-[#2E5A36] dark:text-[#7BC488]'
                                    : 'text-[#B91C1C] dark:text-[#F1B8B3]'
                                } ${
                                  isCurrent || !canManageTeamRbac
                                    ? 'cursor-default'
                                    : 'hover:underline underline-offset-4'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-[1px] ${
                                    isActive
                                      ? 'bg-[#2E5A36] dark:bg-[#7BC488]'
                                      : 'bg-[#DC2626] dark:bg-[#F1B8B3]'
                                  }`}
                                  aria-hidden="true"
                                />
                                <span>{user.status}</span>
                              </button>
                            </td>

                            <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                              {confirmDeleteId === user.id ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteUser(user.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="rounded px-2 py-1 text-[11.5px] font-medium bg-[#B91C1C] text-white"
                                  >
                                    Remove
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded px-2 py-1 text-[11.5px] font-medium text-[#6E7166] dark:text-[#9A9E92]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  {!isCurrent && isActive && onSwitchUser && (
                                    <button
                                      type="button"
                                      onClick={() => onSwitchUser(user.id)}
                                      className="rounded-md px-2 py-1 text-[11.5px] font-medium text-[#8C6D43] hover:bg-[#EFEAE0] dark:text-[#D4AE78] dark:hover:bg-[#22261D]"
                                    >
                                      Switch
                                    </button>
                                  )}
                                  {canManageTeamRbac &&
                                    (src === 'Cloud' || sync === 'Pending Sync') && (
                                      <button
                                        type="button"
                                        onClick={() => handleSyncAccount(user)}
                                        title="Sync cloud / device account"
                                        aria-label={`Sync ${user.name}`}
                                        className="rounded-md p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#2E5A36] dark:text-[#9A9E92] dark:hover:bg-[#22261D] dark:hover:text-[#7BC488]"
                                      >
                                        {syncedNoticeId === user.id ? (
                                          <Check className="h-3.5 w-3.5 text-[#2E5A36] dark:text-[#7BC488]" />
                                        ) : (
                                          <RefreshCw className="h-3.5 w-3.5" />
                                        )}
                                      </button>
                                    )}
                                  {(canManageTeamRbac || isCurrent) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        isCurrent ? onOpenProfile() : openEditModal(user, 'team')
                                      }
                                      aria-label={`Edit ${user.name}`}
                                      className="rounded-md p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:bg-[#22261D] dark:hover:text-[#F5F2EB]"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                  {canManageTeamRbac && !isCurrent && (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(user.id)}
                                      aria-label={`Remove ${user.name}`}
                                      className="rounded-md p-1.5 text-[#6E7166] hover:bg-[#FEE2E2] hover:text-[#B91C1C] dark:text-[#9A9E92] dark:hover:bg-[#2D1A18] dark:hover:text-[#F1B8B3]"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </ScrollReveal>
        </div>
      )}

      {/* Add / Edit Account Modal (Supports both Personal Multiple Accounts & Team Accounts) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 dark:bg-black/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 sm:p-6 shadow-xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0] dark:border-[#272B22]">
              <h2 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                {editingUser
                  ? modalScope === 'personal'
                    ? 'Edit Linked Account'
                    : 'Edit Team Account'
                  : modalScope === 'personal'
                    ? 'Link Local or Cloud Account'
                    : 'Add Team Member Account'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-2 text-[#6E7166] hover:bg-[#EFEAE0] dark:text-[#9A9E92] dark:hover:bg-[#22261D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {/* Local vs Cloud Environment Picker */}
              <div>
                <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1.5">
                  Account Environment
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectModalSource('Cloud')}
                    className={`flex items-center gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                      accountSource === 'Cloud'
                        ? 'border-[#2C3327] bg-[#F8F5EE] dark:border-[#B89260] dark:bg-[#1D2019]'
                        : 'border-[#DDD6C7] bg-white hover:bg-[#F8F5EE] dark:border-[#34392E] dark:bg-[#161813] dark:hover:bg-[#1D2019]'
                    }`}
                  >
                    <Cloud className="h-4 w-4 shrink-0 text-[#9B7849] dark:text-[#D4AE78]" />
                    <div>
                      <div className="text-[12.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                        Cloud Account
                      </div>
                      <div className="text-[11px] text-[#6E7166] dark:text-[#9A9E92]">
                        Synced profile
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectModalSource('Local')}
                    className={`flex items-center gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                      accountSource === 'Local'
                        ? 'border-[#2C3327] bg-[#F8F5EE] dark:border-[#B89260] dark:bg-[#1D2019]'
                        : 'border-[#DDD6C7] bg-white hover:bg-[#F8F5EE] dark:border-[#34392E] dark:bg-[#161813] dark:hover:bg-[#1D2019]'
                    }`}
                  >
                    <HardDrive className="h-4 w-4 shrink-0 text-[#6E7166] dark:text-[#9A9E92]" />
                    <div>
                      <div className="text-[12.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                        Local Account
                      </div>
                      <div className="text-[11px] text-[#6E7166] dark:text-[#9A9E92]">
                        On-device terminal
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {modalScope === 'personal' && (
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Account Label
                  </label>
                  <input
                    type="text"
                    placeholder={
                      accountSource === 'Local'
                        ? 'Offline Register Backup'
                        : 'Personal Google / Store Cloud'
                    }
                    value={accountLabel}
                    onChange={(e) => setAccountLabel(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Alex Rivera"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Email or Device ID
                  </label>
                  <input
                    type="email"
                    required
                    placeholder={
                      accountSource === 'Local'
                        ? 'backup@local.device'
                        : 'name@hearthledger.app'
                    }
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    {accountSource === 'Cloud' ? 'Cloud Service' : 'Device Name'}
                  </label>
                  <input
                    type="text"
                    value={providerLabel}
                    onChange={(e) => setProviderLabel(e.target.value)}
                    placeholder={
                      accountSource === 'Cloud'
                        ? 'HearthLedger Cloud'
                        : 'This Device (Offline)'
                    }
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Sync State
                  </label>
                  <select
                    value={syncStatus}
                    onChange={(e) => setSyncStatus(e.target.value as AccountSyncStatus)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  >
                    <option value="Synced">Synced</option>
                    <option value="Local Only">Local Only</option>
                    <option value="Pending Sync">Pending Sync</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Role
                  </label>
                  <select
                    value={role}
                    disabled={modalScope === 'personal' && !canManageTeamRbac}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none disabled:opacity-60 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    disabled={editingUser?.id === currentUser.id}
                    onChange={(e) => setStatus(e.target.value as UserStatus)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none disabled:opacity-60 dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  >
                    <option value="Active">Active</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] dark:text-[#9A9E92] mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    required={!editingUser}
                    placeholder={editingUser ? 'Leave blank to keep' : 'Min 6 chars'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#EFEAE0] dark:border-[#272B22]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA] dark:hover:bg-[#262B20]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78]"
                >
                  {editingUser
                    ? 'Save Account'
                    : modalScope === 'personal'
                      ? 'Link Account'
                      : 'Create Team Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
