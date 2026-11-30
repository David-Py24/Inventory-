import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  History,
  Home,
  Landmark,
  Lock,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  RotateCcw,
  Settings,
  ShoppingBag,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  PageRoute,
  PosMobileTab,
  RbacRolePermissions,
  ThemeMode,
  UserAccount,
} from '../types';
import { DEFAULT_RBAC_PERMISSIONS } from '../data/initialData';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';

interface SidebarProps {
  activeRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
  onResetDemoData: () => void;
  currentUser?: UserAccount;
  rbacEnabled?: boolean;
  rbacPermissions?: RbacRolePermissions;
  onOpenSwitchUser?: () => void;
  posMobileTab?: PosMobileTab;
  onSelectPosMobileTab?: (tab: PosMobileTab) => void;
  storeName?: string;
  workspaceSubtitle?: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: PageRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'sales', label: 'Sales', icon: Receipt },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'accounts', label: 'Accounts', icon: Landmark },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeRoute,
  onNavigate,
  onResetDemoData,
  currentUser,
  rbacEnabled = true,
  rbacPermissions = DEFAULT_RBAC_PERMISSIONS,
  onOpenSwitchUser,
  posMobileTab = 'kiosk',
  onSelectPosMobileTab,
  storeName = 'HearthLedger',
  workspaceSubtitle = 'Financial Command Center',
  theme,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const rolePerms = currentUser
    ? rbacPermissions[currentUser.role]
    : DEFAULT_RBAC_PERMISSIONS.Staff;
  const canManageWorkspace = !rbacEnabled || rolePerms.manageSettings;
  const canViewReports = !rbacEnabled || rolePerms.viewReports;
  const canManageInventory = !rbacEnabled || rolePerms.manageInventory;
  const canOperatePos = !rbacEnabled || rolePerms.operatePos;
  const currentSource =
    currentUser?.accountSource ??
    (currentUser?.email.endsWith('@local.device') ? 'Local' : 'Cloud');

  const userInitials = currentUser
    ? currentUser.name
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'HL';

  const handleSelect = (route: PageRoute) => {
    onNavigate(route);
    onCloseMobile();
  };

  const handleSelectPosTab = (tab: PosMobileTab) => {
    onSelectPosMobileTab?.(tab);
    if (activeRoute !== 'pos') {
      onNavigate('pos');
    }
    onCloseMobile();
  };

  const renderNavContent = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col justify-between bg-[#2C3327] dark:bg-[#161813] text-[#F5F2EB] transition-colors duration-200 select-none">
      <div>
        <div
          className={`flex items-center pt-6 pb-5 ${
            isCollapsed ? 'flex-col justify-center gap-3 px-2.5' : 'justify-between gap-2 px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            title={isCollapsed ? storeName : undefined}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89260] rounded-lg p-1 -m-1 min-w-0"
          >
            <BrandLogo size="md" surface="sidebar" />
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="font-serif text-[18px] font-semibold tracking-tight text-[#F6F3EC] leading-tight truncate">
                  {storeName}
                </div>
                <div className="mt-0.5 text-[8.5px] font-medium tracking-[0.1em] text-[#A8AA9D] uppercase whitespace-nowrap truncate">
                  {workspaceSubtitle}
                </div>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={isCollapsed ? 'Expand navigation sidebar' : 'Collapse navigation sidebar'}
            aria-expanded={!isCollapsed}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden md:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#353D2F]/60 dark:border-[#2D3227] dark:bg-[#1D2019] text-[#C5C6BC] hover:bg-white/10 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89260]"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="md:hidden rounded-lg p-1.5 text-[#C5C6BC] hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className={`${isCollapsed ? 'mx-3' : 'mx-5'} mb-4 border-t border-white/10`} />

        <nav aria-label="Primary Sidebar" className={`${isCollapsed ? 'px-2.5' : 'px-3.5'} space-y-1`}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeRoute === item.id ||
              (item.id === 'accounts' && activeRoute === 'profile') ||
              (item.id === 'sales' && activeRoute === 'pos');
            const isLocked =
              (item.id === 'settings' && !canManageWorkspace) ||
              (item.id === 'reports' && !canViewReports) ||
              (item.id === 'inventory' && !canManageInventory) ||
              (item.id === 'sales' && !canOperatePos);
            return (
              <a
                key={item.id}
                href={`#/${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelect(item.id);
                }}
                title={isCollapsed ? item.label : undefined}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`group flex items-center rounded-lg py-2.5 text-[13.5px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89260] ${
                  isCollapsed ? 'justify-center px-2.5' : 'justify-between gap-3 px-3.5'
                } ${
                  isActive
                    ? 'bg-[#B89260] text-[#FCFBF8] dark:text-[#161813] shadow-sm'
                    : 'text-[#C8C7BD] dark:text-[#9A9E92] hover:bg-white/[0.06] hover:text-[#FAF8F3]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-[17px] w-[17px] shrink-0 transition-colors ${
                      isActive
                        ? 'text-[#FCFBF8] dark:text-[#161813]'
                        : 'text-[#A2A499] dark:text-[#7E8276] group-hover:text-[#FAF8F3]'
                    }`}
                  />
                  {!isCollapsed && <span>{item.label}</span>}
                </span>
                {!isCollapsed && isLocked && (
                  <Lock
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isActive ? 'text-[#FCFBF8]/80 dark:text-[#161813]/80' : 'text-[#7E8276]'
                    }`}
                    aria-label="Restricted by team permissions"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Mobile-only POS Views section inside collapsible drawer when in POS */}
        {activeRoute === 'pos' && onSelectPosMobileTab && !isCollapsed && (
          <div className="md:hidden mt-5 px-3.5">
            <div className="mb-2 px-3.5 text-[10px] font-semibold tracking-[0.14em] uppercase text-[#97998E]">
              POS Register Views
            </div>
            <div className="space-y-1">
              {(
                [
                  { id: 'kiosk', label: 'Order Kiosk', icon: ShoppingBag },
                  { id: 'products', label: 'Products', icon: Package },
                  { id: 'sales_log', label: 'Sales Log', icon: History },
                  { id: 'metrics', label: 'Metrics', icon: TrendingUp },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const isTabActive = activeRoute === 'pos' && posMobileTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectPosTab(id)}
                    className={`group flex w-full items-center gap-3 rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isTabActive
                        ? 'bg-[#B89260]/25 text-[#E0B75E] border border-[#B89260]/40'
                        : 'text-[#C8C7BD] hover:bg-white/[0.06] hover:text-[#FAF8F3]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isTabActive ? 'text-[#E0B75E]' : 'text-[#A2A499] group-hover:text-[#FAF8F3]'
                      }`}
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className={`${isCollapsed ? 'px-2.5' : 'px-3.5'} pb-5 pt-3.5 border-t border-white/10 dark:border-[#2D3227] space-y-1.5`}>
        {currentUser && (
          <div
            className={`flex items-center rounded-lg border border-white/10 bg-white/[0.04] dark:border-[#2D3227] dark:bg-[#1D2019] ${
              isCollapsed ? 'justify-center p-1.5' : 'justify-between gap-2 px-2.5 py-2'
            }`}
          >
            <button
              type="button"
              onClick={() => handleSelect('profile')}
              title={`${currentUser.name} (${currentUser.role}) — Open profile`}
              className="flex items-center gap-2.5 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89260] rounded"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#B89260] text-[11px] font-semibold text-[#161813]">
                {userInitials}
              </div>
              {!isCollapsed && (
                <div className="min-w-0">
                  <div className="truncate text-[12px] font-medium text-[#F5F2EB] leading-tight">
                    {currentUser.name}
                  </div>
                  <div className="truncate text-[10.5px] text-[#9A9E92]">
                    {currentUser.role} · {currentSource}
                  </div>
                </div>
              )}
            </button>

            {!isCollapsed && onOpenSwitchUser && (
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onOpenSwitchUser();
                }}
                aria-label="Switch user account"
                title="Switch user account"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#A2A499] hover:bg-white/10 hover:text-[#FAF8F3] transition-colors"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        <ThemeToggle
          theme={theme}
          onToggle={onToggleTheme}
          variant="sidebar"
          collapsed={isCollapsed}
        />

        {canManageWorkspace && (
          <button
            type="button"
            onClick={onResetDemoData}
            title={isCollapsed ? 'Reset Ledger Data' : undefined}
            aria-label="Reset Ledger Data"
            className={`flex w-full items-center rounded-lg py-2.5 text-[13px] font-medium text-[#B9B9AE] dark:text-[#8E9285] hover:bg-white/[0.06] hover:text-[#FAF8F3] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89260] ${
              isCollapsed ? 'justify-center px-2.5' : 'gap-3 px-3.5'
            }`}
          >
            <RotateCcw className="h-4 w-4 shrink-0 text-[#97998E] dark:text-[#7E8276]" />
            {!isCollapsed && <span>Reset Ledger Data</span>}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden md:block shrink-0 border-r border-[#21271D] dark:border-[#2D3227] transition-[width] duration-200 ease-in-out ${
          collapsed ? 'w-[72px]' : 'w-[236px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(collapsed)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-[#1B1F17]/55 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[260px] max-w-[82vw] h-full shadow-xl">
            {renderNavContent(false)}
          </aside>
        </div>
      )}
    </>
  );
};
