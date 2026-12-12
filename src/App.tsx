import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import {
  AccountRecord,
  GoalItem,
  InventoryItem,
  LandingSection,
  MonthlyCashFlow,
  NotebookArchive,
  PageRoute,
  SaleRecord,
  SinkingFund,
  TransactionRecord,
  UpcomingBill,
  UserAccount,
  UserRole,
  WorkspaceSettings,
} from './types';
import { api, AuthMode, getAuthMode, getAuthToken, isWebRuntime, setAuthModeStorage, setAuthToken } from './api/client';
import { setActiveCurrency } from './utils/format';
import {
  isSupabaseClientConfigured,
  loadSupabaseSession,
  signInWithSupabasePassword,
  signOutSupabase,
  signUpWithSupabasePassword,
} from './lib/supabase';
import {
  loadBrowserWorkspace,
  resetBrowserWorkspaceVersion,
  saveBrowserWorkspace,
} from './lib/browserWorkspace';
import {
  buildLandingHash,
  isLandingWindowQuery,
  openLandingWindow,
  parseLandingHash,
} from './utils/landingWindow';
import { Sidebar } from './components/Sidebar';
import { ConnectivityToast } from './components/ConnectivityToast';
import { useOnlineStatus } from './hooks/useOnline';
import { PageTransition } from './components/PageTransition';
import { MobileHeader, MobileBottomNav } from './mobile';
import { DashboardPage } from './pages/DashboardPage';
import { InventoryPage } from './pages/InventoryPage';
import { SalesPage } from './pages/SalesPage';
import { ReportsPage } from './pages/ReportsPage';
import { AccountsPage } from './pages/AccountsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage, type SettingsSectionId } from './pages/SettingsPage';
import { AuthPage } from './pages/AuthPage';
import { LandingPage } from './pages/LandingPage';
import { WebAccountPage } from './pages/WebAccountPage';
import { OpeningLoadingScreen } from './components/OpeningLoadingScreen';
import { OnboardingWizard } from './components/OnboardingWizard';
import { UpdateNotificationToast } from './components/UpdateNotificationToast';
import { DesktopWelcomeScreen } from './components/DesktopWelcomeScreen';

const DEFAULT_SETTINGS: WorkspaceSettings = {
  storeName: 'ADB Hub',
  workspaceSubtitle: 'Dashboard for your Store needs',
  ownerEmail: '',
  currency: 'PHP',
  defaultTimeframe: 'this_month',
  budgetCycleDay: '1',
  defaultReorderPoint: 8,
  lowStockAlerts: true,
  includeBillsInSafeToSpend: false,
  inventoryColumnLabels: {},
  businessType: 'SARI_SARI',
  requireCustomerName: false,
  requireSaleStatus: false,
  enableUnitConversions: true,
  columnMapping: {},
  salesFieldVisibility: {
    customerName: true, channel: true, inventoryItem: true, sku: true, quantity: true,
    unitPrice: true, status: true, date: true, notes: true,
  },
  inventoryFieldVisibility: {
    sku: true, name: true, category: true, location: true, supplier: true,
    quantity: true, unitCost: true, unitPrice: true, baseUnit: true, aliases: true,
    parentProduct: true, reorderPoint: true,
  },
  keyboardShortcuts: {
    newSale: 'Alt+N', searchSales: '/', bulkEditSales: 'Alt+E',
    newInventoryItem: 'Alt+N', searchInventory: '/', bulkEditInventory: 'Alt+E',
  },
  reportsSettings: {
    defaultTimeline: 'this_month',
    statusScope: 'all',
    channelFilter: 'All',
    includeInventoryMovement: true,
  },
  notificationSettings: {
    pushEnabled: true,
    storeReportUpdates: true,
    appUpdateAlerts: true,
    reportDigestFrequency: 'daily',
    durationSeconds: 3,
  },
};

interface WorkspaceState {
  accounts: AccountRecord[];
  inventory: InventoryItem[];
  sales: SaleRecord[];
  notebookArchives: NotebookArchive[];
  bills: UpcomingBill[];
  sinkingFunds: SinkingFund[];
  goals: GoalItem[];
  transactions: TransactionRecord[];
  monthlyCashFlow: MonthlyCashFlow[];
  users: UserAccount[];
  currentUser: UserAccount | null;
  settings: WorkspaceSettings;
}

function getEmptyState(): WorkspaceState {
  return {
    accounts: [],
    inventory: [],
    sales: [],
    notebookArchives: [],
    bills: [],
    sinkingFunds: [],
    goals: [],
    transactions: [],
    monthlyCashFlow: [],
    users: [],
    currentUser: null,
    settings: DEFAULT_SETTINGS,
  };
}

const NOTEBOOK_ARCHIVES_STORAGE_KEY = 'tallyledger_notebook_archives_v1';
const NIGHT_MODE_STORAGE_KEY = 'tallyledger_night_mode_v1';

function loadNightMode(): boolean {
  try {
    return localStorage.getItem(NIGHT_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function loadNotebookArchives(): NotebookArchive[] {
  try {
    const raw = localStorage.getItem(NOTEBOOK_ARCHIVES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NotebookArchive[]) : [];
  } catch {
    return [];
  }
}

function parseNotebookDeepLink(): string | null {
  try {
    const hash = window.location.hash || '';
    const qIdx = hash.indexOf('?');
    if (qIdx !== -1) {
      const nb = new URLSearchParams(hash.slice(qIdx + 1)).get('nb');
      if (nb && nb.trim()) return nb.trim().toUpperCase();
    }
    const searchNb = new URLSearchParams(window.location.search).get('nb');
    if (searchNb && searchNb.trim()) return searchNb.trim().toUpperCase();
  } catch {
    // ignore malformed URL
  }
  return null;
}

function parseHashRoute(): PageRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  if (
    hash === 'inventory' ||
    hash === 'sales' ||
    hash === 'reports' ||
    hash === 'accounts' ||
    hash === 'profile' ||
    hash === 'settings'
  ) {
    return hash;
  }
  return 'dashboard';
}

export default function App() {
  const [state, setState] = useState<WorkspaceState>(() => getEmptyState());
  const [authMode, setAuthMode] = useState<AuthMode>(() => getAuthMode());
  const [booting, setBooting] = useState<boolean>(() =>
    isWebRuntime ? Boolean(loadSupabaseSession()) : Boolean(getAuthToken()) || !isWebRuntime
  );
  const [openingState, setOpeningState] = useState<{ active: boolean; isNewAccount: boolean }>({
    active: false,
    isNewAccount: false,
  });
  const [onboardingActive, setOnboardingActive] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<SettingsSectionId | undefined>(
    undefined
  );
  const [localAccountStatus, setLocalAccountStatus] = useState({ enabled: false, setupRequired: false, legacyDataAvailable: false, isLocalAdmin: false });
  const [pendingLocalSetupUser, setPendingLocalSetupUser] = useState<UserAccount | null>(null);
  const [route, setRoute] = useState<PageRoute>(() => parseHashRoute());
  const [deepLinkedNotebookCode, setDeepLinkedNotebookCode] = useState<string | null>(() =>
    parseNotebookDeepLink()
  );
  const [landingSection, setLandingSection] = useState<LandingSection | null>(() => {
    const fromHash = parseLandingHash(window.location.hash);
    if (fromHash) return fromHash;
    return isLandingWindowQuery() ? 'overview' : null;
  });
  const [desktopWelcomeDismissed, setDesktopWelcomeDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [nightMode, setNightMode] = useState(loadNightMode);
  const isOnline = useOnlineStatus();

  useEffect(() => {
    try {
      localStorage.setItem(NIGHT_MODE_STORAGE_KEY, String(nightMode));
    } catch {
      // Keep the current session usable when browser storage is unavailable.
    }
  }, [nightMode]);

  const handleToggleNightMode = () => {
    setNightMode((enabled) => !enabled);
  };

  // Ensure active currency is applied synchronously before child components render
  setActiveCurrency(state.settings.currency);

  useEffect(() => {
    // Browser runtime never uses desktop local accounts; skip the local-account probe entirely.
    if (isWebRuntime) {
      if (!getAuthToken()) setBooting(false);
      return;
    }
    api.getLocalAccountStatus()
      .then((status) => {
        setLocalAccountStatus({
          enabled: status.enabled, setupRequired: status.setupRequired,
          legacyDataAvailable: status.legacyDataAvailable, isLocalAdmin: Boolean(status.isLocalAdmin),
        });
        if (status.enabled || !isWebRuntime) {
          setAuthMode('offline');
          setAuthModeStorage('offline');
        }
      })
      .catch(() => {
        if (!isWebRuntime) {
          setLocalAccountStatus({ enabled: true, setupRequired: true, legacyDataAvailable: false, isLocalAdmin: false });
          setAuthMode('offline');
          setAuthModeStorage('offline');
        }
      })
      .finally(() => {
        if (!getAuthToken()) setBooting(false);
      });
  }, []);

  const currentUser = state.currentUser;
  const isAuthenticated = currentUser !== null;

  const loadWorkspaceFromBackend = useCallback(async (meUser?: UserAccount) => {
    const [me, workspace] = await Promise.all([
      meUser ? Promise.resolve(meUser) : api.me(),
      api.getWorkspace(),
    ]);
    const nextSettings = workspace.settings
      ? { ...DEFAULT_SETTINGS, ...workspace.settings }
      : DEFAULT_SETTINGS;
    setActiveCurrency(nextSettings.currency);
    let serverNotebooks = workspace.notebookArchives ?? [];
    const legacyLocal = loadNotebookArchives();
    if (legacyLocal.length > 0) {
      const existingCodes = new Set(serverNotebooks.map((n) => n.code.toUpperCase()));
      const migrated: NotebookArchive[] = [];
      for (const item of legacyLocal) {
        if (existingCodes.has(item.code.toUpperCase())) continue;
        try {
          const created = await api.createNotebook({
            code: item.code,
            title: item.title,
            periodLabel: item.periodLabel,
            startDate: item.startDate,
            endDate: item.endDate,
            totalPages: item.totalPages,
            encodedPages: item.encodedPages,
            storageLocation: item.storageLocation,
            status: item.status,
            verifiedDate: item.verifiedDate,
            verifiedBy: item.verifiedBy,
            notes: item.notes,
          });
          migrated.push(created);
          existingCodes.add(created.code.toUpperCase());
        } catch {
          // Skip duplicates or invalid legacy entries
        }
      }
      if (migrated.length > 0) {
        serverNotebooks = [...migrated, ...serverNotebooks];
      }
      try {
        localStorage.removeItem(NOTEBOOK_ARCHIVES_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    }
    setState({
      accounts: workspace.accounts,
      inventory: workspace.inventory,
      sales: workspace.sales,
      notebookArchives: serverNotebooks,
      bills: workspace.bills,
      sinkingFunds: workspace.sinkingFunds,
      goals: workspace.goals,
      transactions: workspace.transactions,
      monthlyCashFlow: workspace.monthlyCashFlow,
      users: workspace.users,
      currentUser: me,
      settings: nextSettings,
    });
  }, []);

  // Browser runtime: restore the Supabase session and load the RLS-protected cloud workspace.
  const loadBrowserCloudWorkspace = useCallback(async () => {
    const { user, workspace } = await loadBrowserWorkspace();
    const nextSettings = workspace.settings
      ? { ...DEFAULT_SETTINGS, ...workspace.settings }
      : DEFAULT_SETTINGS;
    setActiveCurrency(nextSettings.currency);
    setState({
      accounts: workspace.accounts,
      inventory: workspace.inventory,
      sales: workspace.sales,
      notebookArchives: workspace.notebookArchives ?? [],
      bills: workspace.bills,
      sinkingFunds: workspace.sinkingFunds,
      goals: workspace.goals,
      transactions: workspace.transactions,
      monthlyCashFlow: workspace.monthlyCashFlow,
      users: [user],
      currentUser: user,
      settings: nextSettings,
    });
  }, []);

  useEffect(() => {
    if (isWebRuntime) {
      if (!loadSupabaseSession()) {
        setBooting(false);
        return;
      }
      let cancelled = false;
      loadBrowserCloudWorkspace()
        .catch(() => {
          if (!cancelled) setState(getEmptyState());
        })
        .finally(() => {
          if (!cancelled) setBooting(false);
        });
      return () => {
        cancelled = true;
      };
    }

    const token = getAuthToken();
    if (!token) {
      setBooting(false);
      return;
    }

    let cancelled = false;
    loadWorkspaceFromBackend()
      .catch(() => {
        if (!cancelled) {
          setAuthToken(null);
          setState(getEmptyState());
        }
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });

    return () => {
      cancelled = true;
    };
  }, [loadWorkspaceFromBackend, loadBrowserCloudWorkspace]);

  useEffect(() => {
    const landingTitles: Record<LandingSection, string> = {
      overview: 'Overview',
      features: 'Features',
      download: 'Download',
      docs: 'Guides',
    };
    document.title = landingSection
      ? `${state.settings.storeName} — ${landingTitles[landingSection]}`
      : `${state.settings.storeName} — ${state.settings.workspaceSubtitle}`;
  }, [landingSection, state.settings.storeName, state.settings.workspaceSubtitle]);

  // Auth gate on hash routing: AuthPage (#/login) is strictly locked behind logging off,
  // while LandingPage (#/landing or ?window=landing) remains accessible in its own view/window.
  useEffect(() => {
    if (booting) return;
    const syncFromHash = () => {
      const nextLanding = parseLandingHash(window.location.hash);
      if (nextLanding) {
        setLandingSection(nextLanding);
        return;
      }
      if (isLandingWindowQuery() && window.location.hash === '') {
        setLandingSection('overview');
        window.location.hash = '#/landing';
        return;
      }
      setLandingSection(null);
      const rawHash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
      if (!isAuthenticated) {
        if (rawHash !== 'login') {
          window.location.hash = '#/login';
        }
        return;
      }
      // Browser: signed-in users only ever see the account screen, never the workspace.
      if (isWebRuntime) {
        if (rawHash !== 'account') window.location.hash = '#/account';
        return;
      }
      if (rawHash === 'login' || rawHash === 'auth' || rawHash === '') {
        window.location.hash = '#/dashboard';
        setRoute('dashboard');
        return;
      }
      setRoute(parseHashRoute());
      const nb = parseNotebookDeepLink();
      if (nb) {
        setDeepLinkedNotebookCode(nb);
        setRoute('sales');
      }
    };

    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [isAuthenticated, booting]);

  const navigate = (nextRoute: PageRoute) => {
    if (!isAuthenticated) return;
    setRoute(nextRoute);
    window.location.hash = `#/${nextRoute}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Auth handlers
  const handleLogin = async (
    identifier: string,
    password: string,
    mode: AuthMode,
    syncFromCloud: boolean
  ): Promise<{ ok: boolean; error?: string }> => {
    if (isWebRuntime) {
      try {
        if (!isSupabaseClientConfigured()) {
          return { ok: false, error: 'Cloud sign-in is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.' };
        }
        await signInWithSupabasePassword(identifier, password);
        await loadBrowserCloudWorkspace();
        window.location.hash = '#/account';
        return { ok: true };
      } catch (err) {
        await signOutSupabase().catch(() => undefined);
        resetBrowserWorkspaceVersion();
        return { ok: false, error: err instanceof Error ? err.message : 'Login failed.' };
      }
    }
    try {
      const { user, token, authMode: resolvedMode, isLocalAdmin } = await api.login(
        identifier,
        password,
        mode,
        syncFromCloud
      );
      setAuthToken(token);
      setAuthModeStorage(resolvedMode);
      setAuthMode(resolvedMode);
      if (resolvedMode === 'offline' && localAccountStatus.enabled) {
        setLocalAccountStatus((prev) => ({ ...prev, isLocalAdmin: Boolean(isLocalAdmin) }));
      }
      await loadWorkspaceFromBackend(user);
      setOpeningState({ active: true, isNewAccount: false });
      setRoute('dashboard');
      window.location.hash = '#/dashboard';
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Login failed.' };
    }
  };

  const handleSignUp = async (payload: {
    name: string;
    username?: string;
    email?: string;
    password: string;
    role: UserRole;
    department: string;
    mode: AuthMode;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (isWebRuntime) {
      try {
        if (!isSupabaseClientConfigured()) {
          return { ok: false, error: 'Cloud sign-up is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.' };
        }
        if (!payload.email) return { ok: false, error: 'Email address is required.' };
        const result = await signUpWithSupabasePassword(payload.email, payload.password);
        if (!result.session) {
          return { ok: false, error: 'Account created. Confirm your email address, then sign in.' };
        }
        await loadBrowserCloudWorkspace();
        window.location.hash = '#/account';
        return { ok: true };
      } catch (err) {
        await signOutSupabase().catch(() => undefined);
        resetBrowserWorkspaceVersion();
        return { ok: false, error: err instanceof Error ? err.message : 'Sign up failed.' };
      }
    }
    try {
      const { user, token, authMode: resolvedMode } = await api.signup(payload);
      setAuthToken(token);
      setAuthModeStorage(resolvedMode);
      setAuthMode(resolvedMode);
      await loadWorkspaceFromBackend(user);
      setOnboardingActive(true);
      setRoute('dashboard');
      window.location.hash = '#/dashboard';
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Sign up failed.' };
    }
  };

  const handleLocalSetup = async (payload: {
    name: string; username: string; email?: string; password: string; legacyChoice: 'assign' | 'fresh';
  }): Promise<{ ok: boolean; error?: string; recoveryKey?: string }> => {
    try {
      const result = await api.setupLocalAdmin(payload);
      setAuthToken(result.token);
      setAuthModeStorage('offline');
      setAuthMode('offline');
      setPendingLocalSetupUser(result.user);
      setLocalAccountStatus((prev) => ({ ...prev, setupRequired: false, isLocalAdmin: true }));
      return { ok: true, recoveryKey: result.recoveryKey };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Local setup failed.' };
    }
  };

  const handleCompleteLocalSetup = async () => {
    if (!pendingLocalSetupUser) return;
    try {
      await loadWorkspaceFromBackend(pendingLocalSetupUser);
      setPendingLocalSetupUser(null);
      setOnboardingActive(true);
      setRoute('dashboard');
      window.location.hash = '#/dashboard';
    } catch {
      setAuthToken(null);
      setLocalAccountStatus((prev) => ({ ...prev, setupRequired: true }));
      setPendingLocalSetupUser(null);
      window.location.hash = '#/login';
    }
  };

  const handleLocalRecovery = async (payload: { identifier: string; recoveryKey: string; newPassword: string }) => {
    try {
      const result = await api.recoverLocalAccount(payload);
      return { ok: true, recoveryKey: result.recoveryKey };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Password recovery failed.' };
    }
  };

  const handleOpeningComplete = useCallback(() => {
    setOpeningState({ active: false, isNewAccount: false });
  }, []);

  const handleCompleteOnboarding = async (payload: {
    settings: WorkspaceSettings;
    openingBalance?: number;
    startRoute: PageRoute;
  }) => {
    await handleSaveSettings(payload.settings);
    if (typeof payload.openingBalance === 'number') {
      const openingBalance = payload.openingBalance;
      setState((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          !a.isLiability && a.category === 'Checking'
            ? { ...a, balance: openingBalance }
            : a
        ),
      }));
    }
    setOnboardingActive(false);
    setRoute(payload.startRoute);
    window.location.hash = `#/${payload.startRoute}`;
    setOpeningState({ active: true, isNewAccount: true });
  };

  const handleSkipOnboarding = () => {
    setOnboardingActive(false);
    setOpeningState({ active: true, isNewAccount: true });
  };

  const handleLogout = () => {
    setMobileMenuOpen(false);
    setOnboardingActive(false);
    setOpeningState({ active: false, isNewAccount: false });
    setAuthToken(null);
    if (isWebRuntime) {
      resetBrowserWorkspaceVersion();
      void signOutSupabase().catch(() => undefined);
    }
    setState(getEmptyState());
    window.location.hash = '#/login';
  };

  // User/Admin CRUD handlers
  const handleAddUser = async (user: Omit<UserAccount, 'id' | 'createdAt' | 'lastActive'>) => {
    const created = await api.addUser(user);
    setState((prev) => ({
      ...prev,
      users: [created, ...prev.users],
    }));
  };

  const handleUpdateUser = async (updated: UserAccount) => {
    const saved = await api.updateUser(updated);
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === saved.id ? saved : u)),
      currentUser: prev.currentUser?.id === saved.id ? saved : prev.currentUser,
    }));
  };

  const handleDeleteUser = async (id: string) => {
    await api.deleteUser(id);
    setState((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== id),
    }));
  };

  // Dashboard handlers
  const handleToggleBillPaid = async (id: string) => {
    const updated = await api.toggleBillPaid(id);
    setState((prev) => ({
      ...prev,
      bills: prev.bills.map((b) => (b.id === id ? updated : b)),
    }));
  };

  const handleAddBill = async (bill: Omit<UpcomingBill, 'id' | 'paid'>) => {
    const created = await api.addBill(bill);
    setState((prev) => ({
      ...prev,
      bills: [...prev.bills, created],
    }));
  };

  const handleContributeFund = async (id: string, amount: number) => {
    const updated = await api.contributeFund(id, amount);
    setState((prev) => ({
      ...prev,
      sinkingFunds: prev.sinkingFunds.map((f) => (f.id === id ? updated : f)),
    }));
  };

  const handleContributeGoal = async (id: string, amount: number) => {
    const updated = await api.contributeGoal(id, amount);
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === id ? updated : g)),
    }));
  };

  // Inventory handlers
  const handleAddInventoryItem = async (item: Omit<InventoryItem, 'id' | 'lastUpdated'>) => {
    const created = await api.addInventoryItem(item);
    setState((prev) => ({
      ...prev,
      inventory: [created, ...prev.inventory],
    }));
  };

  const handleUpdateInventoryItem = async (updated: InventoryItem) => {
    const saved = await api.updateInventoryItem(updated);
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === saved.id ? saved : i)),
    }));
  };

  const handleDeleteInventoryItem = async (id: string) => {
    await api.deleteInventoryItem(id);
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.filter((i) => i.id !== id),
      sales: prev.sales.map((sale) => sale.inventoryItemId === id ? { ...sale, inventoryItemId: undefined } : sale),
    }));
  };

  const handleDeleteInventoryItems = async (ids: string[]) => {
    const result = await api.deleteInventoryItems(ids);
    const deleted = new Set(result.deletedItemIds);
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.filter((item) => !deleted.has(item.id)),
      sales: prev.sales.map((sale) => sale.inventoryItemId && deleted.has(sale.inventoryItemId) ? { ...sale, inventoryItemId: undefined } : sale),
    }));
  };

  const handleAdjustInventoryQuantity = async (id: string, delta: number) => {
    const updated = await api.adjustInventoryQuantity(id, delta);
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === id ? updated : i)),
    }));
  };

  const handleReceiveInventory = async (id: string, quantity: number, unitCost: number, supplier: string) => {
    const updated = await api.receiveInventory(id, { quantity, unitCost, supplier });
    setState((prev) => ({ ...prev, inventory: prev.inventory.map((item) => item.id === id ? updated : item) }));
  };

  const handleReceiveRestock = async (supplier: string, items: Array<{ inventoryItemId: string; quantity: number; unitCost: number }>) => {
    const result = await api.receiveRestock({ supplier, items });
    setState((prev) => ({ ...prev, inventory: prev.inventory.map((item) => result.updatedInventory.find((updated) => updated.id === item.id) ?? item) }));
    return result.receiptNumber;
  };

  const handleBreakPack = async (parentId: string, childId: string, parentQty: number) => {
    const result = await api.breakPack(parentId, childId, parentQty);
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((item) => item.id === result.parent.id ? result.parent : item.id === result.child.id ? result.child : item),
    }));
  };

  // Sales handlers
  const handleAddSale = async (sale: Omit<SaleRecord, 'id'>, deductInventory: boolean) => {
    const { sale: createdSale, updatedInventory } = await api.addSale(sale, deductInventory);
    setState((prev) => ({
      ...prev,
      sales: [createdSale, ...prev.sales],
      inventory: updatedInventory
        ? prev.inventory.map((item) =>
          item.id === updatedInventory.id ? updatedInventory : item
        )
        : prev.inventory,
    }));
  };

  const handleAddSales = async (order: Omit<SaleRecord, 'id' | 'inventoryItemId' | 'itemName' | 'sku' | 'quantity' | 'unitPrice' | 'unitSold'> & { items: Array<{ inventoryItemId?: string; itemName: string; sku?: string; quantity: number; unitPrice: number; unitSold?: SaleRecord['unitSold'] }> }, deductInventory: boolean) => {
    const result = await api.addSales(order, deductInventory);
    setState((prev) => ({ ...prev, sales: [...result.sales, ...prev.sales], inventory: prev.inventory.map((item) => result.updatedInventory.find((updated) => updated.id === item.id) ?? item) }));
  };

  const handleUpdateSale = async (updated: SaleRecord) => {
    const saved = await api.updateSale(updated);
    setState((prev) => ({
      ...prev,
      sales: prev.sales.map((s) => (s.id === saved.id ? saved : s)),
    }));
  };

  const handleDeleteSale = async (id: string) => {
    const result = await api.deleteSale(id);
    const voidedIds = new Set(result.voidedSaleIds);
    setState((prev) => ({
      ...prev,
      sales: prev.sales.map((sale) => voidedIds.has(sale.id) ? { ...sale, status: 'VOIDED', deductStock: false } : sale),
      inventory: prev.inventory.map((item) => result.updatedInventory.find((updated) => updated.id === item.id) ?? item),
    }));
  };

  const handleDeleteSales = async (saleIds: string[]) => {
    const result = await api.deleteSales(saleIds);
    const voidedIds = new Set(result.voidedSaleIds);
    setState((prev) => ({
      ...prev,
      sales: prev.sales.map((sale) => voidedIds.has(sale.id) ? { ...sale, status: 'VOIDED', deductStock: false } : sale),
      inventory: prev.inventory.map((item) => result.updatedInventory.find((updated) => updated.id === item.id) ?? item),
    }));
    return { voidedSaleIds: result.voidedSaleIds, blockedOrders: result.blockedOrders };
  };

  const handlePermanentlyDeleteSales = async (saleIds: string[]) => {
    const result = await api.permanentlyDeleteSales(saleIds);
    const deleted = new Set(result.deletedSaleIds);
    setState((prev) => ({
      ...prev,
      sales: prev.sales.filter((sale) => !deleted.has(sale.id)),
      inventory: prev.inventory.map((item) => result.updatedInventory.find((updated) => updated.id === item.id) ?? item),
    }));
    return result.deletedSaleIds;
  };

  const handleVoidNotebookSale = async (id: string, notebookCode: string) => {
    const result = await api.voidNotebookSale(id, notebookCode);
    const voidedIds = new Set(result.voidedSaleIds);
    setState((prev) => ({
      ...prev,
      sales: prev.sales.map((sale) => voidedIds.has(sale.id) ? { ...sale, status: 'VOIDED', deductStock: false } : sale),
      inventory: prev.inventory.map((item) => result.updatedInventory.find((updated) => updated.id === item.id) ?? item),
    }));
  };

  const handleArchiveSales = async (saleIds: string[], archived: boolean) => {
    const result = await api.archiveSales(saleIds, archived);
    const updatedById = new Map(result.sales.map((sale) => [sale.id, sale]));
    setState((prev) => ({ ...prev, sales: prev.sales.map((sale) => updatedById.get(sale.id) ?? sale) }));
  };

  const handleImportSalesToNotebooks = async (saleIds: string[], notebookIds: string[]) => {
    const result = await api.importSalesToNotebooks(saleIds, notebookIds);
    if (result.sales.length > 0) {
      setState((prev) => ({ ...prev, sales: [...result.sales, ...prev.sales] }));
    }
    return result;
  };

  const handleTransferSalesToNotebook = async (saleIds: string[], targetNotebookId: string) => {
    const result = await api.transferSalesToNotebook(saleIds, targetNotebookId);
    if (result.sales.length > 0) {
      const updatedById = new Map(result.sales.map((sale) => [sale.id, sale]));
      setState((prev) => ({ ...prev, sales: prev.sales.map((sale) => updatedById.get(sale.id) ?? sale) }));
    }
    return result;
  };

  // Settings handlers
  const handleAddNotebookArchive = useCallback(
    async (nb: Omit<NotebookArchive, 'id' | 'createdAt'>) => {
      await window.tallyLedger?.salesNotebook?.ensureFolder({ code: nb.code, title: nb.title });
      const created = await api.createNotebook(nb);
      setState((prev) => ({
        ...prev,
        notebookArchives: [created, ...prev.notebookArchives],
      }));
      return created;
    },
    []
  );

  const handleUpdateNotebookArchive = useCallback(async (updated: NotebookArchive) => {
    const saved = await api.updateNotebook(updated);
    setState((prev) => ({
      ...prev,
      notebookArchives: prev.notebookArchives.map((n) => (n.id === saved.id ? saved : n)),
    }));
  }, []);

  const handleDeleteNotebookArchive = useCallback(async (id: string) => {
    await api.deleteNotebook(id);
    setState((prev) => ({
      ...prev,
      notebookArchives: prev.notebookArchives.filter((n) => n.id !== id),
    }));
  }, []);

  const handleClearInitialNotebookCode = useCallback(() => {
    setDeepLinkedNotebookCode(null);
    if (window.location.hash.includes('?nb=')) {
      window.location.hash = '#/sales';
    }
  }, []);

  const handleSaveSettings = async (nextSettings: WorkspaceSettings) => {
    if (isWebRuntime) {
      await saveBrowserWorkspace({
        accounts: state.accounts,
        inventory: state.inventory,
        sales: state.sales,
        notebookArchives: state.notebookArchives,
        bills: state.bills,
        sinkingFunds: state.sinkingFunds,
        goals: state.goals,
        transactions: state.transactions,
        monthlyCashFlow: state.monthlyCashFlow,
        users: [],
        settings: nextSettings,
      });
      const merged = { ...DEFAULT_SETTINGS, ...nextSettings };
      setActiveCurrency(merged.currency);
      setState((prev) => ({ ...prev, settings: merged }));
      return;
    }
    const saved = await api.saveSettings(nextSettings);
    const merged = { ...DEFAULT_SETTINGS, ...saved };
    setActiveCurrency(merged.currency);
    setState((prev) => ({ ...prev, settings: merged }));
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${state.settings.storeName.toLowerCase().replace(/\s+/g, '-')}-backup.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<WorkspaceState>;
      if (!Array.isArray(parsed.accounts) || !Array.isArray(parsed.inventory)) {
        return false;
      }
      const nextSettings = parsed.settings
        ? { ...DEFAULT_SETTINGS, ...parsed.settings }
        : state.settings;
      setActiveCurrency(nextSettings.currency);
      setState((prev) => ({
        ...prev,
        accounts: parsed.accounts!,
        inventory: parsed.inventory!,
        sales: Array.isArray(parsed.sales) ? parsed.sales : prev.sales,
        bills: Array.isArray(parsed.bills) ? parsed.bills : prev.bills,
        sinkingFunds: Array.isArray(parsed.sinkingFunds)
          ? parsed.sinkingFunds
          : prev.sinkingFunds,
        goals: Array.isArray(parsed.goals) ? parsed.goals : prev.goals,
        transactions: Array.isArray(parsed.transactions)
          ? parsed.transactions
          : prev.transactions,
        monthlyCashFlow: Array.isArray(parsed.monthlyCashFlow)
          ? parsed.monthlyCashFlow
          : prev.monthlyCashFlow,
        settings: nextSettings,
      }));
      return true;
    } catch {
      return false;
    }
  };

  const handleRefreshFromBackend = () => {
    loadWorkspaceFromBackend().catch(() => {
      // ignore transient refresh failure
    });
  };

  const clearWindowQueryIfPresent = () => {
    if (window.location.search) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  };

  const handleEnterWorkspaceFromLanding = () => {
    clearWindowQueryIfPresent();
    setLandingSection(null);
    if (isWebRuntime) {
      window.location.hash = '#/account';
      return;
    }
    setRoute('dashboard');
    window.location.hash = '#/dashboard';
  };

  const handleOpenLoginFromLanding = () => {
    clearWindowQueryIfPresent();
    setLandingSection(null);
    window.location.hash = '#/login';
  };

  const handleDownloadStarterBundle = () => {
    const starterBundle = {
      exportedAt: new Date().toISOString(),
      accounts: state.accounts,
      inventory: state.inventory,
      sales: state.sales,
      bills: state.bills,
      sinkingFunds: state.sinkingFunds,
      goals: state.goals,
      transactions: state.transactions,
      monthlyCashFlow: state.monthlyCashFlow,
      settings: state.settings,
    };
    const blob = new Blob([JSON.stringify(starterBundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${state.settings.storeName.toLowerCase().replace(/\s+/g, '-')}-workspace-starter.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (booting) {
    return (
      <OpeningLoadingScreen
        storeName={state.settings.storeName}
        workspaceSubtitle={state.settings.workspaceSubtitle}
        accountCount={state.accounts.length}
        inventoryCount={state.inventory.length}
        isBooting
      />
    );
  }

  if (landingSection !== null) {
    return (
      <MotionConfig reducedMotion="user">
        <AnimatePresence mode="wait" initial>
          <PageTransition key="landing">
            <LandingPage
              storeName={state.settings.storeName}
              workspaceSubtitle={state.settings.workspaceSubtitle}
              isAuthenticated={isAuthenticated}
              initialSection={landingSection}
              onChangeSection={(nextSection) => {
                setLandingSection(nextSection);
                window.location.hash = buildLandingHash(nextSection);
              }}
              onEnterWorkspace={handleEnterWorkspaceFromLanding}
              onOpenLogin={handleOpenLoginFromLanding}
              onDownloadStarterBundle={handleDownloadStarterBundle}
            />
          </PageTransition>
        </AnimatePresence>
      </MotionConfig>
    );
  }

  if (!isWebRuntime && !desktopWelcomeDismissed) {
    return (
      <MotionConfig reducedMotion="user">
        <AnimatePresence mode="wait" initial>
          <PageTransition key="desktop-welcome">
            <DesktopWelcomeScreen
              storeName={state.settings.storeName}
              workspaceSubtitle={state.settings.workspaceSubtitle}
              isAuthenticated={isAuthenticated}
              currentUserName={currentUser?.name}
              onOpenApp={() => setDesktopWelcomeDismissed(true)}
            />
          </PageTransition>
        </AnimatePresence>
      </MotionConfig>
    );
  }

  // Render standalone Log In / Sign Up page ONLY when logged off
  if (!isAuthenticated || !currentUser) {
    return (
      <MotionConfig reducedMotion="user">
        <AnimatePresence mode="wait" initial>
          <PageTransition key="auth">
            <AuthPage
              storeName={state.settings.storeName}
              workspaceSubtitle={state.settings.workspaceSubtitle}
              initialAuthMode={authMode}
              isOnline={isOnline}
              localSetupRequired={localAccountStatus.enabled && localAccountStatus.setupRequired}
              localAccountsEnabled={localAccountStatus.enabled}
              legacyDataAvailable={localAccountStatus.legacyDataAvailable}
              onOpenLanding={() => openLandingWindow('overview')}
              onLogin={handleLogin}
              onSignUp={handleSignUp}
              onLocalSetup={handleLocalSetup}
              onCompleteLocalSetup={handleCompleteLocalSetup}
              onLocalRecover={handleLocalRecovery}
            />
          </PageTransition>
        </AnimatePresence>
        <ConnectivityToast
          isOnline={isOnline}
          authMode={authMode}
          durationSeconds={state.settings.notificationSettings?.durationSeconds}
        />
      </MotionConfig>
    );
  }

  // Browser build: landing + sign-in/out only. The workspace UI is desktop (and later mobile) only.
  if (isWebRuntime) {
    return (
      <MotionConfig reducedMotion="user">
        <WebAccountPage
          storeName={state.settings.storeName}
          userName={currentUser.name}
          userEmail={currentUser.email}
          onOpenLanding={() => {
            window.location.hash = '#/landing';
          }}
          onLogout={handleLogout}
        />
      </MotionConfig>
    );
  }

  if (onboardingActive) {
    const primaryChecking =
      state.accounts.find((a) => !a.isLiability && a.category === 'Checking')?.balance ?? 0;
    return (
      <OnboardingWizard
        currentUser={currentUser}
        settings={state.settings}
        nightMode={nightMode}
        primaryAccountBalance={primaryChecking}
        onChangeNightMode={setNightMode}
        onComplete={(payload) => void handleCompleteOnboarding(payload)}
        onSkip={handleSkipOnboarding}
      />
    );
  }

  if (openingState.active) {
    return (
      <OpeningLoadingScreen
        storeName={state.settings.storeName}
        workspaceSubtitle={state.settings.workspaceSubtitle}
        userName={currentUser.name}
        userRole={currentUser.role}
        accountCount={state.accounts.length}
        inventoryCount={state.inventory.length}
        isNewAccount={openingState.isNewAccount}
        onComplete={handleOpeningComplete}
      />
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div data-theme={nightMode ? 'dark' : 'light'} className="min-h-screen bg-[#F5F1E8] text-[#23281E] flex flex-col md:flex-row">
        <Sidebar
          activeRoute={route}
          onNavigate={navigate}
          onResetDemoData={handleRefreshFromBackend}
          onOpenLanding={() => openLandingWindow('overview')}
          storeName={state.settings.storeName}
          workspaceSubtitle={state.settings.workspaceSubtitle}
          authMode={authMode}
          isOnline={isOnline}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          nightMode={nightMode}
          onToggleNightMode={handleToggleNightMode}
        />

        <MobileHeader
          currentUser={currentUser}
          authMode={authMode}
          isOnline={isOnline}
          onOpenProfile={() => navigate('profile')}
          onOpenMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 min-w-0 px-4 py-5 pb-24 sm:px-6 sm:py-6 md:pb-6 lg:px-8 lg:py-7">
          <div className="mx-auto w-full max-w-[1280px]">
            <AnimatePresence mode="wait" initial>
              <PageTransition key={route}>
                {route === 'dashboard' && (
                  <DashboardPage
                    accounts={state.accounts}
                    inventory={state.inventory}
                    sales={state.sales}
                    monthlyCashFlow={state.monthlyCashFlow}
                    bills={state.bills}
                    sinkingFunds={state.sinkingFunds}
                    goals={state.goals}
                    transactions={state.transactions}
                    defaultTimeframe={state.settings.defaultTimeframe}
                    includeBillsInSafeToSpend={state.settings.includeBillsInSafeToSpend}
                    onToggleBillPaid={handleToggleBillPaid}
                    onAddBill={handleAddBill}
                    onContributeFund={handleContributeFund}
                    onContributeGoal={handleContributeGoal}
                    onNavigate={navigate}
                  />
                )}

                {route === 'inventory' && (
                  <InventoryPage
                    items={state.inventory}
                    enableUnitConversions={state.settings.enableUnitConversions}
                    fieldVisibility={state.settings.inventoryFieldVisibility}
                    keyboardShortcuts={state.settings.keyboardShortcuts}
                    onSaveSettings={handleSaveSettings}
                    settings={state.settings}
                    defaultReorderPoint={state.settings.defaultReorderPoint}
                    lowStockAlerts={state.settings.lowStockAlerts}
                    columnLabels={state.settings.inventoryColumnLabels}
                    onAddItem={handleAddInventoryItem}
                    onUpdateItem={handleUpdateInventoryItem}
                    onDeleteItem={handleDeleteInventoryItem}
                    onDeleteItems={handleDeleteInventoryItems}
                    onAdjustQuantity={handleAdjustInventoryQuantity}
                    onReceiveStock={handleReceiveInventory}
                    onReceiveRestock={handleReceiveRestock}
                    onBreakPack={handleBreakPack}
                  />
                )}

                {route === 'sales' && (
                  <SalesPage
                    sales={state.sales}
                    inventory={state.inventory}
                    requireCustomerName={state.settings.requireCustomerName}
                    requireSaleStatus={state.settings.requireSaleStatus}
                    fieldVisibility={state.settings.salesFieldVisibility}
                    keyboardShortcuts={state.settings.keyboardShortcuts}
                    onSaveSettings={handleSaveSettings}
                    settings={state.settings}
                    cashierName={currentUser?.name || 'Cashier'}
                    onAddSale={handleAddSale}
                    onAddSales={handleAddSales}
                    onUpdateSale={handleUpdateSale}
                    onDeleteSale={handleDeleteSale}
                    onDeleteSales={handleDeleteSales}
                    onPermanentlyDeleteSales={handlePermanentlyDeleteSales}
                    onVoidNotebookSale={handleVoidNotebookSale}
                    onArchiveSales={handleArchiveSales}
                    onImportSalesToNotebooks={handleImportSalesToNotebooks}
                    onTransferSalesToNotebook={handleTransferSalesToNotebook}
                    notebookArchives={state.notebookArchives}
                    initialNotebookCode={deepLinkedNotebookCode}
                    onClearInitialNotebookCode={handleClearInitialNotebookCode}
                    onAddNotebookArchive={handleAddNotebookArchive}
                    onUpdateNotebookArchive={handleUpdateNotebookArchive}
                    onDeleteNotebookArchive={handleDeleteNotebookArchive}
                  />
                )}

                {route === 'reports' && (
                  <ReportsPage
                    accounts={state.accounts}
                    inventory={state.inventory}
                    sales={state.sales}
                    onPermanentlyDeleteSales={handlePermanentlyDeleteSales}
                    monthlyCashFlow={state.monthlyCashFlow}
                    storeName={state.settings.storeName}
                    settings={state.settings}
                    onSaveSettings={handleSaveSettings}
                  />
                )}

                {route === 'accounts' && (
                  <AccountsPage
                    users={state.users}
                    currentUser={currentUser}
                    rbacEnabled={state.settings.rbacEnabled ?? true}
                    rbacPermissions={state.settings.rbacPermissions}
                    onToggleRbac={(enabled) =>
                      void handleSaveSettings({ ...state.settings, rbacEnabled: enabled })
                    }
                    onUpdateRbacPermissions={(next) =>
                      void handleSaveSettings({ ...state.settings, rbacPermissions: next })
                    }
                    onAddUser={handleAddUser}
                    onUpdateUser={handleUpdateUser}
                    onDeleteUser={handleDeleteUser}
                    onOpenProfile={() => navigate('profile')}
                    onLogout={handleLogout}
                  />
                )}

                {route === 'profile' && (
                  <ProfilePage
                    currentUser={currentUser}
                    users={state.users}
                    onUpdateUser={handleUpdateUser}
                    onBackToAccounts={() => navigate('accounts')}
                    onLogout={handleLogout}
                  />
                )}

                {route === 'settings' && (
                  <SettingsPage
                    settings={state.settings}
                    isOnline={isOnline}
                    localAccountsEnabled={localAccountStatus.enabled}
                    canManageLocalAccounts={localAccountStatus.isLocalAdmin}
                    initialSection={settingsInitialSection}
                    onSaveSettings={handleSaveSettings}
                    onExportBackup={handleExportBackup}
                    onImportBackup={handleImportBackup}
                    onResetAll={handleRefreshFromBackend}
                  />
                )}
              </PageTransition>
            </AnimatePresence>
          </div>
        </main>

        <MobileBottomNav activeRoute={route} onNavigate={navigate} />
        <UpdateNotificationToast
          sales={state.sales}
          inventory={state.inventory}
          settings={state.settings}
          onOpenReports={() => navigate('reports')}
          onOpenChangelog={() => {
            setSettingsInitialSection('documentation');
            navigate('settings');
          }}
          onSaveSettings={handleSaveSettings}
        />
        <ConnectivityToast
          isOnline={isOnline}
          authMode={authMode}
          durationSeconds={state.settings.notificationSettings?.durationSeconds}
        />
      </div>
    </MotionConfig>
  );
}
