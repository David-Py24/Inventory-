export type PageRoute =
  | 'dashboard'
  | 'inventory'
  | 'sales'
  | 'reports'
  | 'accounts'
  | 'settings'
  | 'profile'
  | 'pos'
  | 'landing';

export type LandingSection = 'overview' | 'features' | 'subscription' | 'download' | 'docs';

export type DownloadPlatformId = 'windows' | 'macos' | 'linux' | 'web';

export type PosMobileTab = 'kiosk' | 'products' | 'sales_log' | 'metrics';

export type ThemeMode = 'light' | 'dark';

export type TimeframeKey = 'this_month' | 'last_month' | 'quarter' | 'ytd';

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'PHP' | 'CAD' | 'AUD' | 'JPY';

export type RbacPermissionKey =
  | 'manageAccounts'
  | 'manageSettings'
  | 'viewReports'
  | 'manageInventory'
  | 'operatePos';

export type RbacRolePermissions = Record<UserRole, Record<RbacPermissionKey, boolean>>;

export type BackupDestination = 'cloud' | 'local';

export type BackupSchedule = 'daily' | 'weekly' | 'manual';

export interface BackupConfig {
  destination: BackupDestination;
  schedule: BackupSchedule;
  autoCloudSync: boolean;
  localRetentionCount: number;
  lastCloudBackupAt?: string;
  lastLocalBackupAt?: string;
}

export interface RecoverySnapshot {
  id: string;
  source: BackupDestination;
  accountEmail: string;
  createdAt: string;
  label: string;
  summary: {
    accounts: number;
    inventory: number;
    sales: number;
    notebooks: number;
  };
  payload: string;
}

export interface WorkspaceSettings {
  storeName: string;
  workspaceSubtitle: string;
  ownerEmail: string;
  currency: CurrencyCode;
  defaultTimeframe: TimeframeKey;
  budgetCycleDay: '1' | '15' | 'last';
  defaultReorderPoint: number;
  lowStockAlerts: boolean;
  includeBillsInSafeToSpend: boolean;
  rbacEnabled: boolean;
  rbacPermissions: RbacRolePermissions;
  backupConfig: BackupConfig;
}

export interface SpendingCategory {
  id: string;
  name: string;
  percentage: number;
  amount: number;
  color: string;
}

export interface MonthlyCashFlow {
  month: string;
  income: number;
  expenses: number;
}

export interface UpcomingBill {
  id: string;
  name: string;
  dueDate: string;
  amount: number;
  category: string;
  paid: boolean;
}

export interface SinkingFund {
  id: string;
  name: string;
  saved: number;
  target: number;
}

export interface GoalItem {
  id: string;
  name: string;
  saved: number;
  target: number;
}

export interface TransactionRecord {
  id: string;
  merchant: string;
  date: string;
  category: string;
  amount: number;
}

export type InventoryStatus = 'In Stock' | 'Low Stock' | 'Out of Stock';

export type InventoryCategory =
  | 'Beverages'
  | 'Snacks & Confectionery'
  | 'Canned & Pantry'
  | 'Dairy & Chilled'
  | 'Personal Care'
  | 'Household & Essentials';

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: InventoryCategory;
  location: string;
  supplier: string;
  quantity: number;
  reorderPoint: number;
  unitCost: number;
  lastUpdated: string;
}

export type AccountCategory = 'Checking' | 'Savings' | 'Investment' | 'Credit' | 'Loan';

export interface AccountRecord {
  id: string;
  name: string;
  institution: string;
  mask: string;
  category: AccountCategory;
  isLiability: boolean;
  balance: number;
  apyOrApr: string;
  lastSynced: string;
}

export type UserRole = 'Admin' | 'Manager' | 'Staff';

export type UserStatus = 'Active' | 'Suspended';

export type AccountSource = 'Local' | 'Cloud';

export type AccountSyncStatus = 'Synced' | 'Local Only' | 'Pending Sync';

export interface UserAccount {
  id: string;
  ownerGroupId?: string;
  accountLabel?: string;
  name: string;
  email: string;
  password: string;
  role: UserRole;
  department: string;
  accountSource?: AccountSource;
  providerLabel?: string;
  syncStatus?: AccountSyncStatus;
  jobTitle?: string;
  phone?: string;
  status: UserStatus;
  createdAt: string;
  lastActive: string;
}

export type PosPaymentMethod = 'Cash' | 'Card' | 'Transfer';

export type SalesChannel = 'POS Register' | 'Notebook Archive' | 'Direct Sale' | 'Online Order';

export type SalesStatus = 'Completed' | 'Pending';

export type NotebookArchiveStatus = 'Prep' | 'Encoding' | 'Validated' | 'Reconciled';

export interface NotebookArchive {
  id: string;
  code: string;
  title: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  totalPages: number;
  encodedPages: number;
  storageLocation: string;
  status: NotebookArchiveStatus;
  verifiedDate?: string;
  verifiedBy?: string;
  notes?: string;
  createdAt: string;
}

export interface PosOrderItem {
  inventoryId: string;
  sku: string;
  name: string;
  unitPrice: number;
  quantity: number;
}

export interface PosOrder {
  id: string;
  receiptNo: string;
  customerName: string;
  cashierName: string;
  paymentMethod: PosPaymentMethod;
  channel?: SalesChannel;
  saleDate?: string;
  status?: SalesStatus;
  pendingBalance?: number;
  notebookId?: string;
  pageNumber?: number;
  discountPercent: number;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  amountTendered?: number;
  changeDue?: number;
  items: PosOrderItem[];
  timestamp: string;
}
