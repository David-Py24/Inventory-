import React from 'react';
import {
  BarChart3,
  History,
  Home,
  Package,
  Receipt,
  Settings,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import { PageRoute, PosMobileTab } from '../types';

interface MobileBottomNavProps {
  activeRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
  posMobileTab?: PosMobileTab;
  onSelectPosMobileTab?: (tab: PosMobileTab) => void;
  posCartCount?: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeRoute,
  onNavigate,
  posMobileTab = 'kiosk',
  onSelectPosMobileTab,
  posCartCount = 0,
}) => {
  // When in POS on mobile, show dedicated POS bottom option-buttons:
  // Order Kiosk | Products | Sales Log | Metrics
  if (activeRoute === 'pos' && onSelectPosMobileTab) {
    const posItems: {
      id: PosMobileTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
    }[] = [
      { id: 'kiosk', label: 'Order', icon: ShoppingBag, badge: posCartCount },
      { id: 'products', label: 'Products', icon: Package },
      { id: 'sales_log', label: 'Sales Log', icon: History },
      { id: 'metrics', label: 'Metrics', icon: TrendingUp },
    ];

    return (
      <nav
        aria-label="POS Mobile Bottom Navigation"
        className="fixed bottom-0 inset-x-0 z-40 border-t border-[#E6E0D3] bg-[#FCFBF8]/95 dark:border-[#2D3227] dark:bg-[#161813]/95 backdrop-blur-md md:hidden pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 items-center px-2 py-2">
          {posItems.map((item) => {
            const Icon = item.icon;
            const isActive = posMobileTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectPosMobileTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[#2C3327] text-[#FCFBF8] dark:bg-[#B89260] dark:text-[#161813]'
                    : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#8E9285] dark:hover:text-[#F5F2EB]'
                }`}
              >
                <div className="relative">
                  <Icon
                    className={`h-[18px] w-[18px] ${
                      isActive ? 'text-[#E0B75E] dark:text-[#161813]' : 'text-[#85877C] dark:text-[#7E8276]'
                    }`}
                  />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E0B75E] px-1 text-[9.5px] font-semibold text-[#1F221B] tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    );
  }

  const isAccountsActive = activeRoute === 'accounts' || activeRoute === 'profile';

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-[#E6E0D3] bg-[#FCFBF8]/95 dark:border-[#2D3227] dark:bg-[#161813]/95 backdrop-blur-md md:hidden pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2 pt-1.5 pb-2">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className={`flex flex-col items-center justify-center gap-1 py-1 text-[10.5px] font-medium transition-colors ${
            activeRoute === 'dashboard'
              ? 'text-[#23281E] dark:text-[#F5F2EB]'
              : 'text-[#85877C] dark:text-[#7E8276]'
          }`}
        >
          <Home
            className={`h-[19px] w-[19px] ${
              activeRoute === 'dashboard'
                ? 'text-[#2C3327] dark:text-[#D4AE78]'
                : 'text-[#85877C] dark:text-[#7E8276]'
            }`}
          />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className={`flex flex-col items-center justify-center gap-1 py-1 text-[10.5px] font-medium transition-colors ${
            activeRoute === 'inventory'
              ? 'text-[#23281E] dark:text-[#F5F2EB]'
              : 'text-[#85877C] dark:text-[#7E8276]'
          }`}
        >
          <Package
            className={`h-[19px] w-[19px] ${
              activeRoute === 'inventory'
                ? 'text-[#2C3327] dark:text-[#D4AE78]'
                : 'text-[#85877C] dark:text-[#7E8276]'
            }`}
          />
          <span>Stock</span>
        </button>

        <div className="flex flex-col items-center justify-center">
          <button
            type="button"
            onClick={() => onNavigate('sales')}
            aria-label="Sales"
            className={`flex h-11 w-11 -mt-3 items-center justify-center rounded-2xl transition-all shadow-[0_6px_16px_rgba(184,146,96,0.35)] ${
              activeRoute === 'sales' || activeRoute === 'pos'
                ? 'bg-[#2C3327] text-[#E0B75E] ring-2 ring-[#E0B75E] dark:bg-[#1D2019] dark:text-[#D4AE78] dark:ring-[#D4AE78]'
                : 'bg-[#E0B75E] text-[#1F221B] hover:bg-[#D5AA4E]'
            }`}
          >
            <Receipt className="h-5 w-5" />
          </button>
          <span
            className={`mt-1 text-[10.5px] font-medium ${
              activeRoute === 'sales' || activeRoute === 'pos'
                ? 'text-[#23281E] dark:text-[#F5F2EB]'
                : 'text-[#85877C] dark:text-[#7E8276]'
            }`}
          >
            Sales
          </span>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className={`flex flex-col items-center justify-center gap-1 py-1 text-[10.5px] font-medium transition-colors ${
            activeRoute === 'reports'
              ? 'text-[#23281E] dark:text-[#F5F2EB]'
              : 'text-[#85877C] dark:text-[#7E8276]'
          }`}
        >
          <BarChart3
            className={`h-[19px] w-[19px] ${
              activeRoute === 'reports'
                ? 'text-[#2C3327] dark:text-[#D4AE78]'
                : 'text-[#85877C] dark:text-[#7E8276]'
            }`}
          />
          <span>Reports</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className={`flex flex-col items-center justify-center gap-1 py-1 text-[10.5px] font-medium transition-colors ${
            activeRoute === 'settings'
              ? 'text-[#23281E] dark:text-[#F5F2EB]'
              : 'text-[#85877C] dark:text-[#7E8276]'
          }`}
        >
          <Settings
            className={`h-[19px] w-[19px] ${
              activeRoute === 'settings'
                ? 'text-[#2C3327] dark:text-[#D4AE78]'
                : 'text-[#85877C] dark:text-[#7E8276]'
            }`}
          />
          <span>Settings</span>
        </button>
      </div>
    </nav>
  );
};
