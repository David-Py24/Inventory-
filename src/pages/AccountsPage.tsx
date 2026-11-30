import React, { useMemo, useState } from 'react';
import {
  Check,
  Globe,
  Lock,
  LogOut,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import {
  RbacPermissionKey,
  RbacRolePermissions,
  UserAccount,
  UserRole,
  UserStatus,
} from '../types';
import { DEFAULT_RBAC_PERMISSIONS } from '../data/initialData';
import { PageGuideButton } from '../components/PageGuideButton';
import { HeaderMoreMenu } from '../components/HeaderMoreMenu';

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
  onOpenProfile: () => void;
  onLogout: () => void;
}

type AccountsTab = 'accounts' | 'rbac';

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

function getEffectiveAccessSummary(
  role: UserRole,
  status: UserStatus,
  rbacEnabled: boolean,
  permissions: RbacRolePermissions
): { count: number; total: number; summaryText: string } {
  const total = PERMISSION_DEFINITIONS.length;
  if (status === 'Suspended') {
    return { count: 0, total, summaryText: 'Suspended — sign-in disabled' };
  }
  if (!rbacEnabled) {
    return { count: total, total, summaryText: 'Full access (open workspace)' };
  }
  const enabled = PERMISSION_DEFINITIONS.filter((p) => permissions[role][p.key]);
  if (enabled.length === total) {
    return { count: total, total, summaryText: 'All workspace areas' };
  }
  if (enabled.length === 0) {
    return { count: 0, total, summaryText: 'Overview & Profile only' };
  }
  return {
    count: enabled.length,
    total,
    summaryText: enabled.map((p) => p.shortLabel).join(', '),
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
  onOpenProfile,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<AccountsTab>('accounts');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | UserRole>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Modal form fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('Staff');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState<UserStatus>('Active');
  const [password, setPassword] = useState('');

  const summary = useMemo(() => {
    const total = users.length;
    const admins = users.filter((u) => u.role === 'Admin').length;
    const active = users.filter((u) => u.status === 'Active').length;
    return { total, admins, active };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'All' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  const openAddModal = () => {
    setEditingUser(null);
    setName('');
    setEmail('');
    setRole('Staff');
    setDepartment('Operations');
    setStatus('Active');
    setPassword('');
    setModalOpen(true);
  };

  const openEditModal = (user: UserAccount) => {
    setEditingUser(user);
    setName(user.name);
    setEmail(user.email);
    setRole(user.role);
    setDepartment(user.department);
    setStatus(user.status);
    setPassword(user.password);
    setModalOpen(true);
  };

  const canManageTeamRbac =
    !rbacEnabled ||
    currentUser.role === 'Admin' ||
    Boolean(rbacPermissions[currentUser.role]?.manageAccounts);

  const isCustomMatrixDirty = useMemo(
    () => JSON.stringify(rbacPermissions) !== JSON.stringify(DEFAULT_RBAC_PERMISSIONS),
    [rbacPermissions]
  );

  const roleCounts = useMemo(() => {
    const map: Record<UserRole, { total: number; active: number }> = {
      Admin: { total: 0, active: 0 },
      Manager: { total: 0, active: 0 },
      Staff: { total: 0, active: 0 },
    };
    users.forEach((u) => {
      map[u.role].total += 1;
      if (u.status === 'Active') map[u.role].active += 1;
    });
    return map;
  }, [users]);

  const handleTogglePermission = (role: UserRole, key: RbacPermissionKey) => {
    if (!onUpdateRbacPermissions || !canManageTeamRbac) return;
    if (role === 'Admin' && key === 'manageAccounts') return;
    onUpdateRbacPermissions({
      ...rbacPermissions,
      [role]: {
        ...rbacPermissions[role],
        [key]: !rbacPermissions[role][key],
      },
    });
  };

  const handleResetMatrix = () => {
    if (!onUpdateRbacPermissions || !canManageTeamRbac) return;
    onUpdateRbacPermissions(DEFAULT_RBAC_PERMISSIONS);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;

    if (editingUser) {
      onUpdateUser({
        ...editingUser,
        name: name.trim(),
        email: email.trim(),
        role,
        department: department.trim() || 'General',
        status,
        password: password.trim() || editingUser.password,
      });
    } else {
      onAddUser({
        name: name.trim(),
        email: email.trim(),
        role,
        department: department.trim() || 'General',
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

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <h1 className="font-serif text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#23281E]">
            User & Admin Accounts
          </h1>
          <PageGuideButton pageId="accounts" />
        </div>

        <div className="flex items-center gap-2">
          <HeaderMoreMenu
            ariaLabel="Account session actions"
            items={[
              {
                id: 'edit-profile',
                label: 'Edit My Profile',
                icon: <UserCog className="h-3.5 w-3.5 text-[#9B7849]" />,
                onClick: onOpenProfile,
              },
              {
                id: 'logout',
                label: 'Log Out',
                icon: <LogOut className="h-3.5 w-3.5 text-[#9B3B2B]" />,
                onClick: onLogout,
                dividerBefore: true,
                tone: 'danger',
              },
            ]}
          />

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2C3327] px-3.5 sm:px-4 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Account</span>
          </button>
        </div>
      </div>

      {/* Sub-page Tabs */}
      <nav
        aria-label="Accounts sub-pages"
        className="inline-flex items-center gap-1 rounded-lg bg-[#EAE4D7] p-1"
      >
        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'accounts'
              ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs'
              : 'text-[#6E7166] hover:text-[#23281E]'
          }`}
        >
          <span>Accounts Directory</span>
          <span className="text-[11px] text-[#7D8075] tabular-nums">({summary.total})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('rbac')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'rbac'
              ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs'
              : 'text-[#6E7166] hover:text-[#23281E]'
          }`}
        >
          <span>Team Permissions</span>
          <span
            className={`text-[11px] font-semibold ${
              rbacEnabled ? 'text-[#2E5A36]' : 'text-[#8C6D43]'
            }`}
          >
            · {rbacEnabled ? 'On' : 'Off'}
          </span>
        </button>
      </nav>

      {activeTab === 'accounts' && (
        <>
          {/* KPI Row (2x2 on mobile, 4-up on desktop) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Total Users
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {summary.total}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">registered seats</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Administrators
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] tabular-nums leading-none">
            {summary.admins}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">full access</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Active Accounts
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#2E5A36] tabular-nums leading-none">
            {summary.active}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075]">enabled users</div>
        </div>

        <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
          <div className="text-[11px] sm:text-[11.5px] font-semibold tracking-wide text-[#6E7166]">
            Signed-In Role
          </div>
          <div className="mt-1.5 sm:mt-2 text-[20px] sm:text-[26px] font-semibold tracking-tight text-[#23281E] leading-none">
            {currentUser.role}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[#7D8075] truncate">{currentUser.department}</div>
        </div>
      </div>

      {/* Active Session Profile Card */}
      <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2C3327] font-serif text-[17px] font-semibold text-[#F5F2EB]">
              {currentUser.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[15px] font-semibold text-[#23281E]">
                  {currentUser.name}
                </span>
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#8C6D43]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{currentUser.role}</span>
                </span>
              </div>
              <div className="mt-0.5 text-[12.5px] text-[#6E7166] truncate">
                {currentUser.email} · {currentUser.department} · Joined {currentUser.createdAt}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenProfile}
              className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] transition-colors whitespace-nowrap"
            >
              Edit Profile
            </button>
          </div>
        </div>
      </div>

      {/* Team & Admin Accounts Directory */}
      <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8]">
        <div className="flex flex-col gap-3 border-b border-[#EFEAE0] p-3.5 sm:p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:w-[250px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#85877C]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, dept..."
              aria-label="Search user accounts"
              className="w-full rounded-lg border border-[#E3DDD0] bg-white py-2 pl-8 pr-3 text-[12.5px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by role"
            className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#EFEAE0] p-1 self-start sm:self-auto"
          >
            {(['All', 'Admin', 'Manager', 'Staff'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  roleFilter === r
                    ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs'
                    : 'text-[#6E7166] hover:text-[#23281E]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Card List (< md) */}
        <div className="divide-y divide-[#EFEAE0] md:hidden">
          {filteredUsers.length === 0 ? (
            <div className="py-10 px-4 text-center text-[13px] text-[#6E7166]">
              No user accounts match your filter.
            </div>
          ) : (
            filteredUsers.map((user) => {
              const isCurrent = user.id === currentUser.id;
              const isActive = user.status === 'Active';
              return (
                <div key={user.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-[#23281E] truncate">
                        {user.name} {isCurrent ? '(You)' : ''}
                      </div>
                      <div className="text-[12px] text-[#6E7166] truncate">{user.email}</div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[12px] font-medium shrink-0 ${
                        isActive ? 'text-[#2E5A36]' : 'text-[#B91C1C]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-[1px] ${
                          isActive ? 'bg-[#2E5A36]' : 'bg-[#DC2626]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{user.status}</span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[12px] text-[#6E7166]">
                    <span>
                      {user.role} · {user.department}
                    </span>
                    <span>{user.lastActive}</span>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#F4F0E6]">
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(user)}
                        className="rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#5C6055] hover:bg-[#EFEAE0]"
                      >
                        {isActive ? 'Suspend' : 'Activate'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(user)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#4B4E44] hover:bg-[#EFEAE0]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => onDeleteUser(user.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#B91C1C] hover:bg-[#FEE2E2]"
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
              <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] text-[11.5px] font-semibold text-[#5C6055]">
                <th className="py-3 pl-5 pr-3">User & Email</th>
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-3">Department</th>
                <th className="py-3 px-3">Last Active</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 pl-3 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0] text-[13px]">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-5 text-center text-[#6E7166]">
                    No user accounts match your filter.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const isCurrent = user.id === currentUser.id;
                  const isActive = user.status === 'Active';
                  return (
                    <tr key={user.id} className="hover:bg-[#F8F5EE]/70 transition-colors">
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="font-medium text-[#23281E]">
                          {user.name}{' '}
                          {isCurrent && (
                            <span className="text-[11.5px] font-normal text-[#8C6D43]">
                              (Current Session)
                            </span>
                          )}
                        </div>
                        <div className="text-[11.5px] text-[#7D8075]">{user.email}</div>
                      </td>
                      <td className="py-3.5 px-3 font-medium text-[#23281E] whitespace-nowrap">
                        {user.role}
                      </td>
                      <td className="py-3.5 px-3 text-[#4B4E44] whitespace-nowrap">
                        {user.department}
                      </td>
                      <td className="py-3.5 px-3 text-[12.5px] text-[#6E7166] whitespace-nowrap">
                        {user.lastActive}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isCurrent}
                          onClick={() => handleToggleStatus(user)}
                          title={isCurrent ? 'Current session active' : 'Toggle account status'}
                          className={`inline-flex items-center gap-2 text-[12.5px] font-medium ${
                            isActive ? 'text-[#2E5A36]' : 'text-[#B91C1C]'
                          } ${isCurrent ? 'cursor-default' : 'hover:underline underline-offset-4'}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-[1px] ${
                              isActive ? 'bg-[#2E5A36]' : 'bg-[#DC2626]'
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
                              className="rounded px-2 py-1 text-[11.5px] font-medium text-[#6E7166]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(user)}
                              aria-label={`Edit ${user.name}`}
                              className="rounded-md p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {!isCurrent && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(user.id)}
                                aria-label={`Remove ${user.name}`}
                                className="rounded-md p-1.5 text-[#6E7166] hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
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
        </>
      )}

      {activeTab === 'rbac' && (
        <div className="space-y-4 sm:space-y-5">
          {onToggleRbac && (
            <section
              aria-label="Team Access and Permissions Control"
              className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-4 border-b border-[#EFEAE0] pb-3.5">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] text-[#2C3327]">
                    {rbacEnabled ? (
                      <Lock className="h-4 w-4" />
                    ) : (
                      <Globe className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[14.5px] font-semibold text-[#23281E]">
                        Team Privacy &amp; Access Mode
                      </h2>
                      <span
                        className={`text-[12px] font-medium ${
                          rbacEnabled ? 'text-[#2E5A36]' : 'text-[#8C6D43]'
                        }`}
                      >
                        · {rbacEnabled ? 'On (Role Permissions Active)' : 'Off (Open Team Workspace)'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                      Choose whether each team role follows custom access rules below, or give every team member full access.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={rbacEnabled}
                  aria-label={
                    rbacEnabled ? 'Turn off team role permissions' : 'Enable team role permissions'
                  }
                  disabled={!canManageTeamRbac}
                  onClick={() => onToggleRbac(!rbacEnabled)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89260] disabled:cursor-not-allowed disabled:opacity-45 ${
                    rbacEnabled
                      ? 'border-[#2C3327] bg-[#2C3327]'
                      : 'border-[#D5CFC2] bg-[#E8E2D4]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                      rbacEnabled ? 'translate-x-5.5 bg-[#FCFBF8]' : 'translate-x-1 bg-[#6E7166]'
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <button
                  type="button"
                  disabled={!canManageTeamRbac}
                  onClick={() => onToggleRbac(true)}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed cursor-pointer ${
                    rbacEnabled
                      ? 'border-[#2C3327] bg-[#F8F5EE]'
                      : 'border-[#E6E0D3] bg-[#FCFBF8] hover:bg-[#F8F5EE] opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Lock
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        rbacEnabled ? 'text-[#2C3327]' : 'text-[#85877C]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#23281E]">
                        Enforce Role Permissions
                      </div>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6E7166]">
                        Apply the access rules below across navigation, Reports, Settings, Inventory, and Sales.
                      </p>
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      rbacEnabled ? 'border-[#2C3327]' : 'border-[#C8C2B4]'
                    }`}
                  >
                    {rbacEnabled && <span className="h-2 w-2 rounded-full bg-[#2C3327]" />}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!canManageTeamRbac}
                  onClick={() => onToggleRbac(false)}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed cursor-pointer ${
                    !rbacEnabled
                      ? 'border-[#2C3327] bg-[#F8F5EE]'
                      : 'border-[#E6E0D3] bg-[#FCFBF8] hover:bg-[#F8F5EE] opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Globe
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        !rbacEnabled ? 'text-[#2C3327]' : 'text-[#85877C]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#23281E]">
                        Open Team Workspace
                      </div>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6E7166]">
                        Allow every active team member full access across all areas of the store workspace.
                      </p>
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      !rbacEnabled ? 'border-[#2C3327]' : 'border-[#C8C2B4]'
                    }`}
                  >
                    {!rbacEnabled && <span className="h-2 w-2 rounded-full bg-[#2C3327]" />}
                  </span>
                </button>
              </div>
            </section>
          )}

          <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-[#EFEAE0] p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-[#23281E]">
                  Customize Role Permissions
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#6E7166]">
                  Choose which areas of the workspace each role can open and edit.
                </p>
              </div>

              {canManageTeamRbac && onUpdateRbacPermissions && (
                <button
                  type="button"
                  disabled={!isCustomMatrixDirty}
                  onClick={handleResetMatrix}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3 py-1.5 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Defaults</span>
                </button>
              )}
            </div>

            {!rbacEnabled && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#EFEAE0] bg-[#F8F5EE] px-4 sm:px-5 py-3 text-[12px] text-[#5C6055]">
                <span>
                  <strong className="text-[#23281E]">Permissions paused:</strong> Open Team
                  Workspace is turned on, so all active roles currently have full access. Your saved rules below are preserved.
                </span>
                {canManageTeamRbac && onToggleRbac && (
                  <button
                    type="button"
                    onClick={() => onToggleRbac(true)}
                    className="self-start sm:self-auto font-medium text-[#2E5A36] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
                  >
                    Turn Permissions Back On →
                  </button>
                )}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E6E0D3] bg-[#F8F5EE] text-[11.5px] font-semibold text-[#5C6055]">
                    <th className="py-3 pl-5 pr-4">Workspace Capability</th>
                    {ROLES.map((r) => {
                      const count = PERMISSION_DEFINITIONS.filter(
                        (p) => rbacPermissions[r][p.key]
                      ).length;
                      return (
                        <th key={r} className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="text-[#23281E]">{r}</div>
                          <div className="text-[10.5px] font-normal text-[#7D8075] tabular-nums">
                            {rbacEnabled ? `${count}/5 enabled` : '5/5 (Open)'}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0] text-[13px]">
                  {PERMISSION_DEFINITIONS.map((perm) => (
                    <tr key={perm.key} className="hover:bg-[#F8F5EE]/60 transition-colors">
                      <td className="py-3.5 pl-5 pr-4">
                        <div className="font-medium text-[#23281E]">{perm.label}</div>
                        <div className="mt-0.5 text-[11.5px] text-[#6E7166]">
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
                                  ? 'border-[#2C3327] bg-[#2C3327] text-[#FCFBF8]'
                                  : 'border-[#DDD6C7] bg-[#F8F5EE] text-[#85877C] hover:border-[#B89260]'
                              } ${disabled ? 'cursor-default opacity-75' : 'cursor-pointer'}`}
                            >
                              {granted ? (
                                <Check className="h-4 w-4" />
                              ) : (
                                <Minus className="h-4 w-4" />
                              )}
                            </button>
                            {isCoreLock && (
                              <div className="mt-1 text-[10px] text-[#7D8075]">Core</div>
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {ROLES.map((r) => {
              const info = roleCounts[r];
              const access = getEffectiveAccessSummary(r, 'Active', rbacEnabled, rbacPermissions);
              return (
                <div
                  key={r}
                  className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-[#23281E]">{r}</span>
                    <span className="text-[12px] font-medium text-[#8C6D43] tabular-nums">
                      {info.total} {info.total === 1 ? 'account' : 'accounts'}
                    </span>
                  </div>
                  <div className="mt-1 text-[12px] text-[#6E7166] tabular-nums">
                    {info.active} active
                  </div>
                  <div className="mt-2.5 border-t border-[#EFEAE0] pt-2.5 text-[11.5px] text-[#5C6055]">
                    Effective:{' '}
                    <strong className="text-[#23281E]">
                      {access.count}/{access.total}
                    </strong>{' '}
                    · {access.summaryText}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add / Edit User Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 sm:p-6 shadow-xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0]">
              <h2 className="font-serif text-[20px] font-semibold text-[#23281E]">
                {editingUser ? 'Edit Account' : 'Add User Account'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-2 text-[#6E7166] hover:bg-[#EFEAE0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="Alex Rivera"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  placeholder="alex@tallyledger.app"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    disabled={editingUser?.id === currentUser.id}
                    onChange={(e) => setStatus(e.target.value as UserStatus)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none disabled:opacity-60"
                  >
                    <option value="Active">Active</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5C6055] mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    required={!editingUser}
                    placeholder={editingUser ? 'Leave blank to keep' : 'Min 6 chars'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] focus:border-[#B89260] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#EFEAE0]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-4 py-2 text-[12.5px] font-medium text-[#2C3327]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333]"
                >
                  {editingUser ? 'Save Account' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
