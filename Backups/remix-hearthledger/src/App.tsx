import { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import {
  AccountRecord,
  AccountSource,
  BackupConfig,
  DownloadPlatformId,
  GoalItem,
  InventoryCategory,
  InventoryItem,
  LandingSection,
  MonthlyCashFlow,
  NotebookArchive,
  PageRoute,
  PosMobileTab,
  PosOrder,
  RbacRolePermissions,
  RecoverySnapshot,
  SinkingFund,
  ThemeMode,
  TransactionRecord,
  UpcomingBill,
  UserAccount,
  UserRole,
  WorkspaceSettings,
} from './types';
import {
  DEFAULT_RBAC_PERMISSIONS,
  INITIAL_ACCOUNTS,
  INITIAL_GOALS,
  INITIAL_INVENTORY,
  INITIAL_MONTHLY_CASH_FLOW,
  INITIAL_NOTEBOOK_ARCHIVES,
  INITIAL_POS_ORDERS,
  INITIAL_SINKING_FUNDS,
  INITIAL_TRANSACTIONS,
  INITIAL_UPCOMING_BILLS,
  INITIAL_USERS,
} from './data/initialData';
import { setActiveCurrency } from './utils/format';
import { Sidebar } from './components/Sidebar';
import { MobileHeader } from './components/MobileHeader';
import { MobileBottomNav } from './components/MobileBottomNav';
import { DashboardPage } from './pages/DashboardPage';
import { InventoryPage } from './pages/InventoryPage';
import { SalesPage } from './pages/SalesPage';
import { ReportsPage } from './pages/ReportsPage';
import { AccountsPage } from './pages/AccountsPage';
import { ProfilePage } from './pages/ProfilePage';
import { PosPage } from './pages/PosPage';
import { SettingsPage } from './pages/SettingsPage';
import { AuthPage } from './pages/AuthPage';
import { OpeningLoadingScreen } from './components/OpeningLoadingScreen';
import { OnboardingWizard } from './components/OnboardingWizard';
import { SwitchUserModal } from './components/SwitchUserModal';
import { LandingPage } from './pages/LandingPage';

const STORAGE_KEY = 'hearthledger_state_v1';
const THEME_STORAGE_KEY = 'hearthledger_theme_v1';
const CLOUD_VAULT_STORAGE_KEY = 'hearthledger_cloud_vault_v1';
const LOCAL_SNAPSHOTS_KEY = 'hearthledger_local_snapshots_v1';

function loadSnapshotsFromStorage(key: string): RecoverySnapshot[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecoverySnapshot[]) : [];
  } catch {
    return [];
  }
}

function saveSnapshotsToStorage(key: string, snapshots: RecoverySnapshot[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(snapshots));
  } catch {
    // Ignore storage quota errors
  }
}

function loadInitialTheme(): ThemeMode {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

const DEFAULT_BACKUP_CONFIG: BackupConfig = {
  destination: 'cloud',
  schedule: 'daily',
  autoCloudSync: true,
  localRetentionCount: 5,
};

const INITIAL_SETTINGS: WorkspaceSettings = {
  storeName: 'HearthLedger',
  workspaceSubtitle: 'Financial Command Center',
  ownerEmail: 'arb32433@imcc.edu.ph',
  currency: 'USD',
  defaultTimeframe: 'this_month',
  budgetCycleDay: '1',
  defaultReorderPoint: 8,
  lowStockAlerts: true,
  includeBillsInSafeToSpend: false,
  rbacEnabled: true,
  rbacPermissions: DEFAULT_RBAC_PERMISSIONS,
  backupConfig: DEFAULT_BACKUP_CONFIG,
};

interface PersistedState {
  accounts: AccountRecord[];
  inventory: InventoryItem[];
  bills: UpcomingBill[];
  sinkingFunds: SinkingFund[];
  goals: GoalItem[];
  transactions: TransactionRecord[];
  monthlyCashFlow: MonthlyCashFlow[];
  users: UserAccount[];
  currentUserId: string | null;
  posOrders: PosOrder[];
  notebookArchives: NotebookArchive[];
  settings: WorkspaceSettings;
}

function getDefaultState(): PersistedState {
  return {
    accounts: INITIAL_ACCOUNTS,
    inventory: INITIAL_INVENTORY,
    bills: INITIAL_UPCOMING_BILLS,
    sinkingFunds: INITIAL_SINKING_FUNDS,
    goals: INITIAL_GOALS,
    transactions: INITIAL_TRANSACTIONS,
    monthlyCashFlow: INITIAL_MONTHLY_CASH_FLOW,
    users: INITIAL_USERS,
    currentUserId: INITIAL_USERS[0].id,
    posOrders: INITIAL_POS_ORDERS,
    notebookArchives: INITIAL_NOTEBOOK_ARCHIVES,
    settings: INITIAL_SETTINGS,
  };
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const rawUsers =
      Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : INITIAL_USERS;
    const users: UserAccount[] = rawUsers.map((u) => {
      const source: AccountSource =
        u.accountSource === 'Local' || u.accountSource === 'Cloud'
          ? u.accountSource
          : u.email.endsWith('@local.device')
            ? 'Local'
            : 'Cloud';
      const slug = u.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      return {
        ...u,
        ownerGroupId: u.ownerGroupId || `owner-${slug || u.id}`,
        accountLabel:
          u.accountLabel ||
          (source === 'Local' ? `${u.name} · Local` : `${u.name} · Cloud`),
        accountSource: source,
        providerLabel:
          u.providerLabel ||
          (source === 'Local' ? 'This Device (Offline)' : 'HearthLedger Cloud'),
        syncStatus: u.syncStatus || (source === 'Local' ? 'Local Only' : 'Synced'),
      };
    });
    const currentUserId =
      parsed.currentUserId === null
        ? null
        : typeof parsed.currentUserId === 'string' &&
            users.some((u) => u.id === parsed.currentUserId && u.status === 'Active')
          ? parsed.currentUserId
          : users.find((u) => u.status === 'Active')?.id ?? users[0].id;

    const mergedRbac: RbacRolePermissions = {
      Admin: {
        ...DEFAULT_RBAC_PERMISSIONS.Admin,
        ...(parsed.settings?.rbacPermissions?.Admin ?? {}),
        manageAccounts: true,
      },
      Manager: {
        ...DEFAULT_RBAC_PERMISSIONS.Manager,
        ...(parsed.settings?.rbacPermissions?.Manager ?? {}),
      },
      Staff: {
        ...DEFAULT_RBAC_PERMISSIONS.Staff,
        ...(parsed.settings?.rbacPermissions?.Staff ?? {}),
      },
    };

    const validCategories = new Set<string>([
      'Beverages',
      'Snacks & Confectionery',
      'Canned & Pantry',
      'Dairy & Chilled',
      'Personal Care',
      'Household & Essentials',
    ]);
    const legacyCategoryMap: Record<string, InventoryCategory> = {
      Equipment: 'Household & Essentials',
      Electronics: 'Household & Essentials',
      'Office & Studio': 'Personal Care',
      Packaging: 'Canned & Pantry',
      'Raw Materials': 'Snacks & Confectionery',
    };
    const rawInventory = Array.isArray(parsed.inventory) ? parsed.inventory : null;
    const hasLegacySeedInventory =
      rawInventory !== null &&
      rawInventory.length > 0 &&
      rawInventory.every((item) => item.sku?.startsWith('HL-'));
    const inventory: InventoryItem[] =
      !rawInventory || hasLegacySeedInventory
        ? INITIAL_INVENTORY
        : rawInventory.map((item) => ({
            ...item,
            category: validCategories.has(item.category)
              ? item.category
              : legacyCategoryMap[item.category] ?? 'Household & Essentials',
          }));

    const rawOrders = Array.isArray(parsed.posOrders) ? parsed.posOrders : null;
    const hasLegacySeedOrders =
      rawOrders !== null &&
      rawOrders.length > 0 &&
      rawOrders.every(
        (order) =>
          (order.id.startsWith('pos-seed-') ||
            order.id.startsWith('nb-seed-') ||
            order.id.startsWith('dir-seed-')) &&
          order.items.some((line) => line.sku?.startsWith('HL-'))
      );
    const rawPosOrders = !rawOrders || hasLegacySeedOrders ? INITIAL_POS_ORDERS : rawOrders;
    const notebookArchives: NotebookArchive[] = Array.isArray(parsed.notebookArchives)
      ? parsed.notebookArchives
      : INITIAL_NOTEBOOK_ARCHIVES;
    const defaultNbCode = notebookArchives[0]?.code ?? 'NB-01';
    const posOrders: PosOrder[] = rawPosOrders.map((order) => {
      if (
        (order.channel === 'Notebook Archive' || order.receiptNo.startsWith('NB-')) &&
        !order.notebookId
      ) {
        return {
          ...order,
          notebookId: defaultNbCode,
          pageNumber: order.pageNumber ?? 1,
        };
      }
      return order;
    });

    return {
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : INITIAL_ACCOUNTS,
      inventory,
      bills: Array.isArray(parsed.bills) ? parsed.bills : INITIAL_UPCOMING_BILLS,
      sinkingFunds: Array.isArray(parsed.sinkingFunds)
        ? parsed.sinkingFunds
        : INITIAL_SINKING_FUNDS,
      goals: Array.isArray(parsed.goals) ? parsed.goals : INITIAL_GOALS,
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions
        : INITIAL_TRANSACTIONS,
      monthlyCashFlow: Array.isArray(parsed.monthlyCashFlow)
        ? parsed.monthlyCashFlow
        : INITIAL_MONTHLY_CASH_FLOW,
      users,
      currentUserId,
      posOrders,
      notebookArchives,
      settings: parsed.settings
        ? {
            ...INITIAL_SETTINGS,
            ...parsed.settings,
            rbacPermissions: mergedRbac,
            backupConfig: {
              ...DEFAULT_BACKUP_CONFIG,
              ...(parsed.settings.backupConfig ?? {}),
            },
          }
        : INITIAL_SETTINGS,
    };
  } catch {
    return getDefaultState();
  }
}

function parseLandingSectionFromHash(hashRaw: string): LandingSection {
  const clean = hashRaw.replace(/^#\/?/, '').toLowerCase();
  if (clean === 'landing/features') return 'features';
  if (clean === 'landing/subscription') return 'subscription';
  if (clean === 'landing/download' || clean.startsWith('landing/download/')) return 'download';
  if (clean === 'landing/docs') return 'docs';
  return 'overview';
}

function parseDownloadPlatformFromHash(hashRaw: string): DownloadPlatformId | null {
  const clean = hashRaw.replace(/^#\/?/, '').toLowerCase();
  if (clean === 'landing/download/windows') return 'windows';
  if (clean === 'landing/download/macos') return 'macos';
  if (clean === 'landing/download/linux') return 'linux';
  if (clean === 'landing/download/web') return 'web';
  return null;
}

function parseNotebookCodeFromHash(hashRaw: string): string | null {
  const match = hashRaw.match(/[?&]nb=([^&#\s]+)/i);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]).trim().toUpperCase();
  } catch {
    return match[1].trim().toUpperCase();
  }
}

function parseHashRoute(): PageRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  if (hash === 'landing' || hash.startsWith('landing/')) {
    return 'landing';
  }
  if (
    hash === 'inventory' ||
    hash === 'sales' ||
    hash === 'reports' ||
    hash === 'accounts' ||
    hash === 'profile' ||
    hash === 'pos' ||
    hash === 'settings'
  ) {
    return hash;
  }
  return 'dashboard';
}

export default function App() {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [route, setRoute] = useState<PageRoute>(() => parseHashRoute());
  const [activeNotebookQrCode, setActiveNotebookQrCode] = useState<string | null>(() =>
    parseNotebookCodeFromHash(window.location.hash)
  );
  const [landingSection, setLandingSection] = useState<LandingSection>(() =>
    parseLandingSectionFromHash(window.location.hash)
  );
  const [downloadPlatform, setDownloadPlatform] = useState<DownloadPlatformId | null>(() =>
    parseDownloadPlatformFromHash(window.location.hash)
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [posMobileTab, setPosMobileTab] = useState<PosMobileTab>('kiosk');
  const [posCartCount, setPosCartCount] = useState(0);
  const [openingState, setOpeningState] = useState<{
    active: boolean;
    isNewAccount: boolean;
  }>({ active: false, isNewAccount: false });
  const [onboardingActive, setOnboardingActive] = useState(false);
  const [switchUserOpen, setSwitchUserOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => loadInitialTheme());
  const [settingsTab, setSettingsTab] = useState<'general' | 'system'>('general');
  const [cloudSnapshots, setCloudSnapshots] = useState<RecoverySnapshot[]>(() =>
    loadSnapshotsFromStorage(CLOUD_VAULT_STORAGE_KEY)
  );
  const [localSnapshots, setLocalSnapshots] = useState<RecoverySnapshot[]>(() =>
    loadSnapshotsFromStorage(LOCAL_SNAPSHOTS_KEY)
  );

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const handleSetTheme = useCallback((nextTheme: ThemeMode) => {
    setTheme(nextTheme);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const handleOpeningComplete = useCallback(() => {
    setOpeningState({ active: false, isNewAccount: false });
  }, []);

  // Ensure active currency is applied synchronously before child components render
  setActiveCurrency(state.settings.currency);

  const currentUser = useMemo(() => {
    if (!state.currentUserId) return null;
    return (
      state.users.find((u) => u.id === state.currentUserId && u.status === 'Active') ?? null
    );
  }, [state.users, state.currentUserId]);

  const isAuthenticated = currentUser !== null;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    document.title = `${state.settings.storeName} — ${state.settings.workspaceSubtitle}`;
  }, [state.settings.storeName, state.settings.workspaceSubtitle]);

  // Auth gate on hash routing: AuthPage (#/login) is strictly locked behind logging off,
  // while LandingPage (#/landing/*) is accessible as a separate public/product page.
  useEffect(() => {
    const syncFromHash = () => {
      const fullHash = window.location.hash;
      const rawHash = fullHash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
      const nbCode = parseNotebookCodeFromHash(fullHash);
      if (nbCode) {
        setActiveNotebookQrCode(nbCode);
      }
      if (rawHash === 'landing' || rawHash.startsWith('landing/')) {
        setRoute('landing');
        setLandingSection(parseLandingSectionFromHash(rawHash));
        setDownloadPlatform(parseDownloadPlatformFromHash(rawHash));
        return;
      }
      if (!isAuthenticated) {
        if (rawHash !== 'login') {
          window.location.hash = '#/login';
        }
        setRoute('dashboard');
        return;
      }
      if (rawHash === 'login' || rawHash === 'auth' || rawHash === '') {
        window.location.hash = '#/dashboard';
        setRoute('dashboard');
        return;
      }
      setRoute(parseHashRoute());
    };

    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [isAuthenticated]);

  const openLanding = (
    sec: LandingSection = 'overview',
    platformId: DownloadPlatformId | null = null
  ) => {
    setMobileMenuOpen(false);
    setLandingSection(sec);
    setDownloadPlatform(sec === 'download' ? platformId : null);
    setRoute('landing');
    if (sec === 'download' && platformId) {
      window.location.hash = `#/landing/download/${platformId}`;
    } else {
      window.location.hash = sec === 'overview' ? '#/landing' : `#/landing/${sec}`;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (nextRoute: PageRoute) => {
    if (nextRoute === 'landing') {
      openLanding('overview');
      return;
    }
    if (!isAuthenticated) return;
    if (nextRoute === 'pos' && route !== 'pos') {
      setPosMobileTab('kiosk');
    }
    setRoute(nextRoute);
    window.location.hash = `#/${nextRoute}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Auth handlers
  const handleLogin = (email: string, password: string): { ok: boolean; error?: string } => {
    const found = state.users.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase()
    );
    if (!found || found.password !== password) {
      return { ok: false, error: 'Incorrect email address or password.' };
    }
    if (found.status !== 'Active') {
      return {
        ok: false,
        error: 'This account is currently suspended. Contact an administrator.',
      };
    }

    setState((prev) => ({
      ...prev,
      currentUserId: found.id,
      users: prev.users.map((u) =>
        u.id === found.id ? { ...u, lastActive: 'Active now' } : u
      ),
    }));
    setOpeningState({ active: true, isNewAccount: false });
    setRoute('dashboard');
    window.location.hash = '#/dashboard';
    return { ok: true };
  };

  const handleSignUp = (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    department: string;
    accountSource?: AccountSource;
  }): { ok: boolean; error?: string } => {
    const exists = state.users.some(
      (u) => u.email.toLowerCase() === payload.email.trim().toLowerCase()
    );
    if (exists) {
      return { ok: false, error: 'An account with that email address already exists.' };
    }

    const nowDate = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });

    const source: AccountSource = payload.accountSource ?? 'Cloud';
    const ownerSlug = payload.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const newUser: UserAccount = {
      id: `usr-${Date.now()}`,
      ownerGroupId: `owner-${ownerSlug || Date.now()}`,
      accountLabel: source === 'Local' ? 'Local Device Profile' : 'Cloud Profile',
      name: payload.name,
      email: payload.email,
      password: payload.password,
      role: payload.role,
      department: payload.department,
      accountSource: source,
      providerLabel: source === 'Local' ? 'This Device (Offline)' : 'HearthLedger Cloud',
      syncStatus: source === 'Local' ? 'Local Only' : 'Synced',
      status: 'Active',
      createdAt: nowDate,
      lastActive: 'Active now',
    };

    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      currentUserId: newUser.id,
    }));
    setOnboardingActive(true);
    setRoute('dashboard');
    window.location.hash = '#/dashboard';
    return { ok: true };
  };

  const handleResetPassword = (
    email: string,
    nextPassword: string
  ): { ok: boolean; error?: string } => {
    const target = state.users.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase()
    );
    if (!target) {
      return { ok: false, error: 'No registered account found for that email address.' };
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === target.id ? { ...u, password: nextPassword } : u
      ),
    }));
    return { ok: true };
  };

  const handleCompleteOnboarding = (payload: {
    settings: WorkspaceSettings;
    openingBalance?: number;
    startRoute: PageRoute;
  }) => {
    setActiveCurrency(payload.settings.currency);
    setState((prev) => {
      let updatedPrimary = false;
      const accounts =
        payload.openingBalance !== undefined
          ? prev.accounts.map((acc) => {
              if (!updatedPrimary && !acc.isLiability && acc.category === 'Checking') {
                updatedPrimary = true;
                return { ...acc, balance: payload.openingBalance! };
              }
              return acc;
            })
          : prev.accounts;
      return {
        ...prev,
        settings: payload.settings,
        accounts,
      };
    });
    setOnboardingActive(false);
    setOpeningState({ active: true, isNewAccount: true });
    setRoute(payload.startRoute);
    window.location.hash = `#/${payload.startRoute}`;
  };

  const handleSkipOnboarding = () => {
    setOnboardingActive(false);
    setOpeningState({ active: true, isNewAccount: true });
  };

  const handleSwitchUser = (userId: string) => {
    const target = state.users.find((u) => u.id === userId && u.status === 'Active');
    if (!target) return;
    setMobileMenuOpen(false);
    setState((prev) => ({
      ...prev,
      currentUserId: target.id,
      users: prev.users.map((u) =>
        u.id === target.id ? { ...u, lastActive: 'Active now' } : u
      ),
    }));
  };

  const handleLogout = () => {
    setMobileMenuOpen(false);
    setOnboardingActive(false);
    setSwitchUserOpen(false);
    setOpeningState({ active: false, isNewAccount: false });
    setState((prev) => ({
      ...prev,
      currentUserId: null,
    }));
    window.location.hash = '#/login';
  };

  // User/Admin CRUD handlers
  const handleAddUser = (user: Omit<UserAccount, 'id' | 'createdAt' | 'lastActive'>) => {
    const nowDate = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
    const nextUser: UserAccount = {
      ...user,
      id: `usr-${Date.now()}`,
      createdAt: nowDate,
      lastActive: 'Just added',
    };
    setState((prev) => ({
      ...prev,
      users: [nextUser, ...prev.users],
    }));
  };

  const handleUpdateUser = (updated: UserAccount) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === updated.id ? updated : u)),
    }));
  };

  const handleDeleteUser = (id: string) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== id),
    }));
  };

  // Dashboard handlers
  const handleToggleBillPaid = (id: string) => {
    setState((prev) => ({
      ...prev,
      bills: prev.bills.map((b) => (b.id === id ? { ...b, paid: !b.paid } : b)),
    }));
  };

  const handleAddBill = (bill: Omit<UpcomingBill, 'id' | 'paid'>) => {
    setState((prev) => ({
      ...prev,
      bills: [...prev.bills, { ...bill, id: `bill-${Date.now()}`, paid: false }],
    }));
  };

  const handleContributeFund = (id: string, amount: number) => {
    setState((prev) => ({
      ...prev,
      sinkingFunds: prev.sinkingFunds.map((f) =>
        f.id === id ? { ...f, saved: Math.min(f.target, Math.max(0, f.saved + amount)) } : f
      ),
    }));
  };

  const handleContributeGoal = (id: string, amount: number) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id === id ? { ...g, saved: Math.min(g.target, Math.max(0, g.saved + amount)) } : g
      ),
    }));
  };

  // Inventory handlers
  const handleAddInventoryItem = (item: Omit<InventoryItem, 'id' | 'lastUpdated'>) => {
    const today = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
    setState((prev) => ({
      ...prev,
      inventory: [{ ...item, id: `inv-${Date.now()}`, lastUpdated: today }, ...prev.inventory],
    }));
  };

  const handleUpdateInventoryItem = (updated: InventoryItem) => {
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === updated.id ? updated : i)),
    }));
  };

  const handleDeleteInventoryItem = (id: string) => {
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.filter((i) => i.id !== id),
    }));
  };

  const handleAdjustInventoryQuantity = (id: string, delta: number) => {
    const today = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) =>
        i.id === id
          ? { ...i, quantity: Math.max(0, i.quantity + delta), lastUpdated: today }
          : i
      ),
    }));
  };

  // POS Checkout handler: creates receipt, deducts stock, and records transaction
  const handleCompletePosSale = (
    payload: Omit<PosOrder, 'id' | 'receiptNo' | 'timestamp'>
  ): PosOrder => {
    const now = new Date();
    const todayFormatted = now.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
    const shortDate = now.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    const timeFormatted = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const receiptNo = `POS-${String(1001 + state.posOrders.length).padStart(4, '0')}`;
    const saleDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;

    const created: PosOrder = {
      ...payload,
      id: `pos-${Date.now()}`,
      receiptNo,
      channel: payload.channel ?? 'POS Register',
      saleDate: payload.saleDate ?? saleDate,
      status: payload.status ?? 'Completed',
      pendingBalance: payload.pendingBalance ?? 0,
      timestamp: `${todayFormatted} · ${timeFormatted}`,
    };

    const qtyByItemId = new Map<string, number>();
    payload.items.forEach((line) => {
      qtyByItemId.set(line.inventoryId, (qtyByItemId.get(line.inventoryId) ?? 0) + line.quantity);
    });

    setState((prev) => ({
      ...prev,
      posOrders: [created, ...prev.posOrders],
      inventory: prev.inventory.map((item) => {
        const sold = qtyByItemId.get(item.id) ?? 0;
        if (sold <= 0) return item;
        return {
          ...item,
          quantity: Math.max(0, item.quantity - sold),
          lastUpdated: todayFormatted,
        };
      }),
      transactions: [
        {
          id: `tx-pos-${Date.now()}`,
          merchant: `${payload.customerName} (${receiptNo})`,
          date: shortDate,
          category: `POS · ${payload.paymentMethod}`,
          amount: payload.total,
        },
        ...prev.transactions,
      ],
    }));

    return created;
  };

  const handleAddDirectSale = (
    payload: Omit<PosOrder, 'id' | 'receiptNo'> & { receiptNo?: string }
  ) => {
    const now = new Date();
    const todayFormatted = now.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
    const shortDate = now.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    const receiptNo =
      payload.receiptNo ?? `SALE-${String(1001 + state.posOrders.length).padStart(4, '0')}`;
    const created: PosOrder = {
      ...payload,
      id: `sale-${Date.now()}`,
      receiptNo,
    };

    const qtyByItemId = new Map<string, number>();
    payload.items.forEach((line) => {
      if (line.inventoryId && line.inventoryId !== 'custom') {
        qtyByItemId.set(
          line.inventoryId,
          (qtyByItemId.get(line.inventoryId) ?? 0) + line.quantity
        );
      }
    });

    setState((prev) => ({
      ...prev,
      posOrders: [created, ...prev.posOrders],
      inventory:
        qtyByItemId.size > 0
          ? prev.inventory.map((item) => {
              const sold = qtyByItemId.get(item.id) ?? 0;
              if (sold <= 0) return item;
              return {
                ...item,
                quantity: Math.max(0, item.quantity - sold),
                lastUpdated: todayFormatted,
              };
            })
          : prev.inventory,
      transactions:
        (payload.status ?? 'Completed') === 'Completed'
          ? [
              {
                id: `tx-sale-${Date.now()}`,
                merchant: `${payload.customerName} (${receiptNo})`,
                date: shortDate,
                category: `${payload.channel ?? 'Direct Sale'} · ${payload.paymentMethod}`,
                amount: payload.total,
              },
              ...prev.transactions,
            ]
          : prev.transactions,
    }));
  };

  const handleUpdateSale = (updated: PosOrder) => {
    setState((prev) => ({
      ...prev,
      posOrders: prev.posOrders.map((order) => (order.id === updated.id ? updated : order)),
    }));
  };

  const handleDeleteSale = (id: string) => {
    setState((prev) => ({
      ...prev,
      posOrders: prev.posOrders.filter((order) => order.id !== id),
    }));
  };

  const handleImportSales = (imported: Array<Omit<PosOrder, 'id'>>) => {
    const baseTs = Date.now();
    const mapped: PosOrder[] = imported.map((entry, idx) => ({
      ...entry,
      id: `nb-${baseTs}-${idx}`,
    }));
    setState((prev) => ({
      ...prev,
      posOrders: [...mapped, ...prev.posOrders],
    }));
  };

  // Physical Notebook Archive CRUD handlers
  const handleAddNotebookArchive = (nb: Omit<NotebookArchive, 'id' | 'createdAt'>) => {
    const today = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
    const created: NotebookArchive = {
      ...nb,
      id: `nb-arch-${Date.now()}`,
      createdAt: today,
    };
    setState((prev) => ({
      ...prev,
      notebookArchives: [created, ...prev.notebookArchives],
    }));
  };

  const handleUpdateNotebookArchive = (updated: NotebookArchive) => {
    setState((prev) => ({
      ...prev,
      notebookArchives: prev.notebookArchives.map((n) => (n.id === updated.id ? updated : n)),
    }));
  };

  const handleDeleteNotebookArchive = (id: string) => {
    setState((prev) => ({
      ...prev,
      notebookArchives: prev.notebookArchives.filter((n) => n.id !== id),
    }));
  };

  // Settings handlers
  const handleSaveSettings = (nextSettings: WorkspaceSettings) => {
    setActiveCurrency(nextSettings.currency);
    setState((prev) => ({ ...prev, settings: nextSettings }));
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
      const parsed = JSON.parse(jsonText) as Partial<PersistedState>;
      if (!Array.isArray(parsed.accounts) || !Array.isArray(parsed.inventory)) {
        return false;
      }
      const nextSettings = parsed.settings
        ? {
            ...INITIAL_SETTINGS,
            ...parsed.settings,
            backupConfig: {
              ...DEFAULT_BACKUP_CONFIG,
              ...(parsed.settings.backupConfig ?? {}),
            },
          }
        : state.settings;
      setActiveCurrency(nextSettings.currency);
      setState({
        accounts: parsed.accounts,
        inventory: parsed.inventory,
        bills: Array.isArray(parsed.bills) ? parsed.bills : state.bills,
        sinkingFunds: Array.isArray(parsed.sinkingFunds)
          ? parsed.sinkingFunds
          : state.sinkingFunds,
        goals: Array.isArray(parsed.goals) ? parsed.goals : state.goals,
        transactions: Array.isArray(parsed.transactions)
          ? parsed.transactions
          : state.transactions,
        monthlyCashFlow: Array.isArray(parsed.monthlyCashFlow)
          ? parsed.monthlyCashFlow
          : state.monthlyCashFlow,
        users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : state.users,
        currentUserId:
          typeof parsed.currentUserId === 'string' ? parsed.currentUserId : state.currentUserId,
        posOrders: Array.isArray(parsed.posOrders) ? parsed.posOrders : state.posOrders,
        notebookArchives: Array.isArray(parsed.notebookArchives)
          ? parsed.notebookArchives
          : state.notebookArchives,
        settings: nextSettings,
      });
      return true;
    } catch {
      return false;
    }
  };

  const formatSnapshotTimestamp = () =>
    new Date().toLocaleString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const handleCreateBackupSnapshot = (
    source: 'cloud' | 'local',
    label?: string
  ): RecoverySnapshot | null => {
    if (!currentUser) return null;
    const isCloudAccount =
      (currentUser.accountSource ??
        (currentUser.email.endsWith('@local.device') ? 'Local' : 'Cloud')) === 'Cloud';
    if (source === 'cloud' && !isCloudAccount) {
      return null;
    }
    const createdAt = formatSnapshotTimestamp();
    const snapshot: RecoverySnapshot = {
      id: `snap-${source}-${Date.now()}`,
      source,
      accountEmail: currentUser.email.toLowerCase(),
      createdAt,
      label: label || (source === 'cloud' ? 'Cloud Backup' : 'Device Backup'),
      summary: {
        accounts: state.accounts.length,
        inventory: state.inventory.length,
        sales: state.posOrders.length,
        notebooks: state.notebookArchives.length,
      },
      payload: JSON.stringify(state),
    };

    if (source === 'cloud') {
      setCloudSnapshots((prev) => {
        const next = [snapshot, ...prev].slice(0, 10);
        saveSnapshotsToStorage(CLOUD_VAULT_STORAGE_KEY, next);
        return next;
      });
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          backupConfig: {
            ...prev.settings.backupConfig,
            lastCloudBackupAt: createdAt,
          },
        },
      }));
    } else {
      const maxKeep = Math.max(1, state.settings.backupConfig?.localRetentionCount ?? 5);
      setLocalSnapshots((prev) => {
        const next = [snapshot, ...prev].slice(0, maxKeep);
        saveSnapshotsToStorage(LOCAL_SNAPSHOTS_KEY, next);
        return next;
      });
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          backupConfig: {
            ...prev.settings.backupConfig,
            lastLocalBackupAt: createdAt,
          },
        },
      }));
    }
    return snapshot;
  };

  const handleRestoreBackupSnapshot = (snapshotId: string, source: 'cloud' | 'local'): boolean => {
    const list = source === 'cloud' ? cloudSnapshots : localSnapshots;
    const target = list.find((s) => s.id === snapshotId);
    if (!target) return false;
    return handleImportBackup(target.payload);
  };

  const handleDeleteBackupSnapshot = (snapshotId: string, source: 'cloud' | 'local') => {
    if (source === 'cloud') {
      setCloudSnapshots((prev) => {
        const next = prev.filter((s) => s.id !== snapshotId);
        saveSnapshotsToStorage(CLOUD_VAULT_STORAGE_KEY, next);
        return next;
      });
    } else {
      setLocalSnapshots((prev) => {
        const next = prev.filter((s) => s.id !== snapshotId);
        saveSnapshotsToStorage(LOCAL_SNAPSHOTS_KEY, next);
        return next;
      });
    }
  };

  // Option 1: Clean up local ledger data while keeping signed-in account (cloud-recoverable if cloud account)
  const handleCleanupLedgerData = (): { backedUpToCloud: boolean } => {
    let backedUpToCloud = false;
    if (currentUser) {
      const isCloudAccount =
        (currentUser.accountSource ??
          (currentUser.email.endsWith('@local.device') ? 'Local' : 'Cloud')) === 'Cloud';
      const hasDataToSave =
        state.accounts.length > 0 ||
        state.inventory.length > 0 ||
        state.posOrders.length > 0 ||
        state.transactions.length > 0;
      if (isCloudAccount && hasDataToSave) {
        const snap = handleCreateBackupSnapshot('cloud', 'Pre-Cleanup Cloud Recovery Point');
        backedUpToCloud = snap !== null;
      }
    }

    setState((prev) => ({
      ...prev,
      accounts: [],
      inventory: [],
      bills: [],
      sinkingFunds: [],
      goals: [],
      transactions: [],
      monthlyCashFlow: prev.monthlyCashFlow.map((m) => ({ ...m, income: 0, expenses: 0 })),
      posOrders: [],
      notebookArchives: [],
    }));
    return { backedUpToCloud };
  };

  // Option 2: Delete account & permanently clean all associated local + cloud data
  const handleDeleteAccountAndCleanAll = () => {
    const emailToPurge = currentUser?.email.toLowerCase();
    const idToRemove = currentUser?.id;

    if (emailToPurge) {
      setCloudSnapshots((prev) => {
        const next = prev.filter((s) => s.accountEmail !== emailToPurge);
        saveSnapshotsToStorage(CLOUD_VAULT_STORAGE_KEY, next);
        return next;
      });
      setLocalSnapshots((prev) => {
        const next = prev.filter((s) => s.accountEmail !== emailToPurge);
        saveSnapshotsToStorage(LOCAL_SNAPSHOTS_KEY, next);
        return next;
      });
    }

    const fresh = getDefaultState();
    const remainingUsers = idToRemove
      ? state.users.filter((u) => u.id !== idToRemove)
      : fresh.users;
    const nextUsers = remainingUsers.length > 0 ? remainingUsers : fresh.users;

    const wipedState: PersistedState = {
      ...fresh,
      accounts: [],
      inventory: [],
      bills: [],
      sinkingFunds: [],
      goals: [],
      transactions: [],
      monthlyCashFlow: fresh.monthlyCashFlow.map((m) => ({ ...m, income: 0, expenses: 0 })),
      posOrders: [],
      notebookArchives: [],
      users: nextUsers,
      currentUserId: null,
      settings: {
        ...INITIAL_SETTINGS,
        backupConfig: DEFAULT_BACKUP_CONFIG,
      },
    };

    setActiveCurrency(wipedState.settings.currency);
    setState(wipedState);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(wipedState));
    } catch {
      // Ignore storage quota errors
    }
    setSettingsTab('general');
    window.location.hash = '#/login';
  };

  const handleResetDemoData = () => {
    setSettingsTab('system');
    navigate('settings');
  };

  // Separate standalone Landing Page (Overview, Features, Subscription, Download, Documentation)
  if (route === 'landing') {
    return (
      <div key="route-landing" className="animate-page-enter">
        <LandingPage
          storeName={state.settings.storeName}
          workspaceSubtitle={state.settings.workspaceSubtitle}
          isAuthenticated={isAuthenticated}
          initialSection={landingSection}
          initialDownloadPlatform={downloadPlatform}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onChangeSection={(sec) => {
            setLandingSection(sec);
            setDownloadPlatform(null);
            window.location.hash = sec === 'overview' ? '#/landing' : `#/landing/${sec}`;
          }}
          onChangeDownloadPlatform={(platId) => {
            setLandingSection('download');
            setDownloadPlatform(platId);
            window.location.hash = platId
              ? `#/landing/download/${platId}`
              : '#/landing/download';
          }}
          onEnterWorkspace={() => navigate('dashboard')}
          onOpenLogin={() => {
            setRoute('dashboard');
            window.location.hash = '#/login';
          }}
          onDownloadStarterBundle={handleExportBackup}
        />
      </div>
    );
  }

  // Render standalone Log In / Sign Up page ONLY when logged off
  if (!isAuthenticated || !currentUser) {
    return (
      <div key="route-auth" className="animate-page-enter">
        <AuthPage
          storeName={state.settings.storeName}
          workspaceSubtitle={state.settings.workspaceSubtitle}
          onLogin={handleLogin}
          onSignUp={handleSignUp}
          onResetPassword={handleResetPassword}
          onOpenLanding={openLanding}
        />
      </div>
    );
  }

  // Account Setup & Onboarding Flow shown after sign-up (or when launched from Settings)
  if (onboardingActive) {
    const primaryChecking =
      state.accounts.find((a) => !a.isLiability && a.category === 'Checking')?.balance ?? 0;
    return (
      <OnboardingWizard
        currentUser={currentUser}
        settings={state.settings}
        theme={theme}
        primaryAccountBalance={primaryChecking}
        onChangeTheme={handleSetTheme}
        onComplete={handleCompleteOnboarding}
        onSkip={handleSkipOnboarding}
      />
    );
  }

  // Opening loading screen shown in between logging in / onboarding and main interface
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

  const isDesktopPos = route === 'pos';
  const rolePerms = state.settings.rbacPermissions[currentUser.role];
  const canManageWorkspace = !state.settings.rbacEnabled || rolePerms.manageSettings;
  const canViewReports = !state.settings.rbacEnabled || rolePerms.viewReports;
  const canManageInventory = !state.settings.rbacEnabled || rolePerms.manageInventory;
  const canOperatePos = !state.settings.rbacEnabled || rolePerms.operatePos;

  return (
    <div
      className={`min-h-screen bg-[#F5F1E8] text-[#23281E] dark:bg-[#1F221B] dark:text-[#F5F2EB] transition-colors duration-200 flex flex-col md:flex-row ${
        isDesktopPos ? 'md:h-screen md:overflow-hidden' : ''
      }`}
    >
      <Sidebar
        activeRoute={route}
        onNavigate={navigate}
        onResetDemoData={handleResetDemoData}
        currentUser={currentUser}
        rbacEnabled={state.settings.rbacEnabled}
        rbacPermissions={state.settings.rbacPermissions}
        onOpenSwitchUser={() => setSwitchUserOpen(true)}
        posMobileTab={posMobileTab}
        onSelectPosMobileTab={setPosMobileTab}
        storeName={state.settings.storeName}
        workspaceSubtitle={state.settings.workspaceSubtitle}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Mobile Top Bar (< md) */}
      <MobileHeader
        currentUser={currentUser}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenProfile={() => navigate('profile')}
        onOpenMenu={() => setMobileMenuOpen(true)}
      />

      <main
        className={`flex-1 min-w-0 px-4 pt-4 pb-24 sm:px-6 sm:py-6 md:pb-7 lg:px-8 lg:py-7 ${
          isDesktopPos ? 'md:h-full md:overflow-hidden' : ''
        }`}
      >
        <div
          key={route}
          className={`mx-auto w-full max-w-[1280px] animate-page-enter ${
            isDesktopPos ? 'md:h-full' : ''
          }`}
        >
          {route === 'dashboard' && (
            <DashboardPage
              accounts={state.accounts}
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

          {route === 'inventory' &&
            (canManageInventory ? (
              <InventoryPage
                items={state.inventory}
                defaultReorderPoint={state.settings.defaultReorderPoint}
                lowStockAlerts={state.settings.lowStockAlerts}
                onAddItem={handleAddInventoryItem}
                onUpdateItem={handleUpdateInventoryItem}
                onDeleteItem={handleDeleteInventoryItem}
                onAdjustQuantity={handleAdjustInventoryQuantity}
              />
            ) : (
              <div className="mx-auto max-w-xl py-8">
                <section className="rounded-xl border border-[#DFD8CA] bg-[#FCFBF8] p-6 sm:p-8 shadow-[0_2px_10px_rgba(35,40,30,0.03)] dark:border-[#32362B] dark:bg-[#161813] dark:shadow-[0_4px_20px_rgba(0,0,0,0.22)]">
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#D4B483]/45 bg-[#D4B483]/15 text-[#7A5D30] dark:border-[#B89260]/40 dark:bg-[#B89260]/15 dark:text-[#B89260]">
                      <Lock className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A5D30] dark:text-[#B89260]">
                        Team Access Control
                      </p>
                      <h1 className="mt-1 text-xl font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
                        Inventory Restricted by Team Permissions
                      </h1>
                      <p className="mt-2 text-sm leading-relaxed text-[#6E7466] dark:text-[#9CA093]">
                        Your active role is{' '}
                        <span className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                          {currentUser.role}
                        </span>
                        . Inventory &amp; Stock Control is currently turned off for this role in your Team Permissions settings.
                      </p>
                      <div className="mt-5 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => navigate('dashboard')}
                          className="rounded-lg bg-[#2C3327] px-4 py-2 text-xs font-semibold text-[#FAF7F2] hover:bg-[#1E231A] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#CCA675] transition-colors cursor-pointer"
                        >
                          Go to Dashboard
                        </button>
                        <button
                          type="button"
                          onClick={() => setSwitchUserOpen(true)}
                          className="rounded-lg border border-[#DCD4C6] bg-[#FAF7F2] px-4 py-2 text-xs font-semibold text-[#23281E] hover:bg-[#EFECE4] dark:border-[#3A3E32] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#2A2E23] transition-colors cursor-pointer"
                        >
                          Switch Account
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            ))}

          {route === 'sales' &&
            (canOperatePos ? (
              <SalesPage
                storeName={state.settings.storeName}
                cashierName={currentUser.name}
                orders={state.posOrders}
                inventory={state.inventory}
                notebookArchives={state.notebookArchives}
                initialNotebookCode={activeNotebookQrCode}
                onClearInitialNotebookCode={() => setActiveNotebookQrCode(null)}
                onOpenPos={() => navigate('pos')}
                onAddSale={handleAddDirectSale}
                onUpdateSale={handleUpdateSale}
                onDeleteSale={handleDeleteSale}
                onImportSales={handleImportSales}
                onAddNotebookArchive={handleAddNotebookArchive}
                onUpdateNotebookArchive={handleUpdateNotebookArchive}
                onDeleteNotebookArchive={handleDeleteNotebookArchive}
              />
            ) : (
              <div className="mx-auto max-w-xl py-8">
                <section className="rounded-xl border border-[#DFD8CA] bg-[#FCFBF8] p-6 sm:p-8 shadow-[0_2px_10px_rgba(35,40,30,0.03)] dark:border-[#32362B] dark:bg-[#161813] dark:shadow-[0_4px_20px_rgba(0,0,0,0.22)]">
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#D4B483]/45 bg-[#D4B483]/15 text-[#7A5D30] dark:border-[#B89260]/40 dark:bg-[#B89260]/15 dark:text-[#B89260]">
                      <Lock className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A5D30] dark:text-[#B89260]">
                        Team Access Control
                      </p>
                      <h1 className="mt-1 text-xl font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
                        Sales &amp; Register Restricted by Team Permissions
                      </h1>
                      <p className="mt-2 text-sm leading-relaxed text-[#6E7466] dark:text-[#9CA093]">
                        Your active role is{' '}
                        <span className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                          {currentUser.role}
                        </span>
                        . Sales &amp; Register access is currently turned off for this role in your Team Permissions settings.
                      </p>
                      <div className="mt-5 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => navigate('dashboard')}
                          className="rounded-lg bg-[#2C3327] px-4 py-2 text-xs font-semibold text-[#FAF7F2] hover:bg-[#1E231A] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#CCA675] transition-colors cursor-pointer"
                        >
                          Go to Dashboard
                        </button>
                        <button
                          type="button"
                          onClick={() => setSwitchUserOpen(true)}
                          className="rounded-lg border border-[#DCD4C6] bg-[#FAF7F2] px-4 py-2 text-xs font-semibold text-[#23281E] hover:bg-[#EFECE4] dark:border-[#3A3E32] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#2A2E23] transition-colors cursor-pointer"
                        >
                          Switch Account
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            ))}

          {route === 'reports' &&
            (canViewReports ? (
              <ReportsPage
                accounts={state.accounts}
                inventory={state.inventory}
                monthlyCashFlow={state.monthlyCashFlow}
                orders={state.posOrders}
                storeName={state.settings.storeName}
              />
            ) : (
              <div className="mx-auto max-w-xl py-8">
                <section className="rounded-xl border border-[#DFD8CA] bg-[#FCFBF8] p-6 sm:p-8 shadow-[0_2px_10px_rgba(35,40,30,0.03)] dark:border-[#32362B] dark:bg-[#161813] dark:shadow-[0_4px_20px_rgba(0,0,0,0.22)]">
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#D4B483]/45 bg-[#D4B483]/15 text-[#7A5D30] dark:border-[#B89260]/40 dark:bg-[#B89260]/15 dark:text-[#B89260]">
                      <Lock className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A5D30] dark:text-[#B89260]">
                        Team Access Control
                      </p>
                      <h1 className="mt-1 text-xl font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
                        Reports Restricted by Team Permissions
                      </h1>
                      <p className="mt-2 text-sm leading-relaxed text-[#6E7466] dark:text-[#9CA093]">
                        Your active role is{' '}
                        <span className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                          {currentUser.role}
                        </span>
                        . With Team Permissions turned on, financial reports and export statements are managed in Accounts.
                      </p>
                      <div className="mt-5 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => navigate('dashboard')}
                          className="rounded-lg bg-[#2C3327] px-4 py-2 text-xs font-semibold text-[#FAF7F2] hover:bg-[#1E231A] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#CCA675] transition-colors cursor-pointer"
                        >
                          Go to Dashboard
                        </button>
                        <button
                          type="button"
                          onClick={() => setSwitchUserOpen(true)}
                          className="rounded-lg border border-[#DCD4C6] bg-[#FAF7F2] px-4 py-2 text-xs font-semibold text-[#23281E] hover:bg-[#EFECE4] dark:border-[#3A3E32] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#2A2E23] transition-colors cursor-pointer"
                        >
                          Switch Account
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            ))}

          {route === 'accounts' && (
            <AccountsPage
              users={state.users}
              currentUser={currentUser}
              rbacEnabled={state.settings.rbacEnabled}
              rbacPermissions={state.settings.rbacPermissions}
              onToggleRbac={(enabled) =>
                setState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, rbacEnabled: enabled },
                }))
              }
              onUpdateRbacPermissions={(nextMatrix) =>
                setState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, rbacPermissions: nextMatrix },
                }))
              }
              onAddUser={handleAddUser}
              onUpdateUser={handleUpdateUser}
              onDeleteUser={handleDeleteUser}
              onSwitchUser={handleSwitchUser}
              onOpenSwitchModal={() => setSwitchUserOpen(true)}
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

          {route === 'pos' &&
            (canOperatePos ? (
              <PosPage
                storeName={state.settings.storeName}
                cashierName={currentUser.name}
                inventory={state.inventory}
                orders={state.posOrders}
                mobileTab={posMobileTab}
                onChangeMobileTab={setPosMobileTab}
                onCartCountChange={setPosCartCount}
                onCompleteSale={handleCompletePosSale}
                onBackToSales={() => navigate('sales')}
              />
            ) : (
              <div className="mx-auto max-w-xl py-8">
                <section className="rounded-xl border border-[#DFD8CA] bg-[#FCFBF8] p-6 sm:p-8 shadow-[0_2px_10px_rgba(35,40,30,0.03)] dark:border-[#32362B] dark:bg-[#161813] dark:shadow-[0_4px_20px_rgba(0,0,0,0.22)]">
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#D4B483]/45 bg-[#D4B483]/15 text-[#7A5D30] dark:border-[#B89260]/40 dark:bg-[#B89260]/15 dark:text-[#B89260]">
                      <Lock className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A5D30] dark:text-[#B89260]">
                        Team Access Control
                      </p>
                      <h1 className="mt-1 text-xl font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB]">
                        Register Restricted by Team Permissions
                      </h1>
                      <p className="mt-2 text-sm leading-relaxed text-[#6E7466] dark:text-[#9CA093]">
                        Your active role is{' '}
                        <span className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                          {currentUser.role}
                        </span>
                        . Register checkout is currently turned off for this role in your Team Permissions settings.
                      </p>
                      <div className="mt-5 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => navigate('dashboard')}
                          className="rounded-lg bg-[#2C3327] px-4 py-2 text-xs font-semibold text-[#FAF7F2] hover:bg-[#1E231A] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#CCA675] transition-colors cursor-pointer"
                        >
                          Go to Dashboard
                        </button>
                        <button
                          type="button"
                          onClick={() => setSwitchUserOpen(true)}
                          className="rounded-lg border border-[#DCD4C6] bg-[#FAF7F2] px-4 py-2 text-xs font-semibold text-[#23281E] hover:bg-[#EFECE4] dark:border-[#3A3E32] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#2A2E23] transition-colors cursor-pointer"
                        >
                          Switch Account
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            ))}

          {route === 'settings' && (
            <SettingsPage
              settings={state.settings}
              theme={theme}
              currentUser={currentUser}
              activeTab={settingsTab}
              onChangeTab={setSettingsTab}
              cloudSnapshots={cloudSnapshots.filter(
                (s) => s.accountEmail === currentUser.email.toLowerCase()
              )}
              localSnapshots={localSnapshots}
              rbacRestricted={!canManageWorkspace}
              userRole={currentUser.role}
              onOpenSwitchUser={() => setSwitchUserOpen(true)}
              onChangeTheme={handleSetTheme}
              onSaveSettings={handleSaveSettings}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onCreateBackupSnapshot={handleCreateBackupSnapshot}
              onRestoreBackupSnapshot={handleRestoreBackupSnapshot}
              onDeleteBackupSnapshot={handleDeleteBackupSnapshot}
              onCleanupLedgerData={handleCleanupLedgerData}
              onDeleteAccountAndCleanAll={handleDeleteAccountAndCleanAll}
              onLaunchOnboarding={() => setOnboardingActive(true)}
              onOpenLanding={(sec) => openLanding(sec ?? 'overview')}
            />
          )}
        </div>
      </main>

      <MobileBottomNav
        activeRoute={route}
        onNavigate={navigate}
        posMobileTab={posMobileTab}
        onSelectPosMobileTab={setPosMobileTab}
        posCartCount={posCartCount}
      />

      <SwitchUserModal
        open={switchUserOpen}
        users={state.users}
        currentUser={currentUser}
        onClose={() => setSwitchUserOpen(false)}
        onSelectUser={handleSwitchUser}
        onOpenProfile={() => navigate('profile')}
        onLogout={handleLogout}
      />
    </div>
  );
}
