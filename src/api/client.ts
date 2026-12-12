import type {
  AccountRecord,
  GoalItem,
  InventoryItem,
  MonthlyCashFlow,
  NotebookArchive,
  SaleRecord,
  SinkingFund,
  TransactionRecord,
  UpcomingBill,
  UserAccount,
  UserRole,
  WorkspaceSettings,
  UtangCustomer,
  UtangTransaction,
} from '../types';

const TOKEN_STORAGE_KEY = 'tallyledger_auth_token';
const AUTH_MODE_STORAGE_KEY = 'tallyledger_auth_mode';

export type AuthMode = 'offline' | 'online';
export type WorkspaceSnapshot = Record<string, Record<string, unknown>[]>;
export interface HostedWorkspaceMergePreview {
  existingCounts: Record<string, number>;
  incomingCounts: Record<string, number>;
  addedCounts: Record<string, number>;
  identicalCounts: Record<string, number>;
  conflicts: Array<{ table: string; id: string; reason: string }>;
  conflictCount: number;
  canMerge: boolean;
}
export interface LocalAccountStatus {
  enabled: boolean;
  setupRequired: boolean;
  legacyDataAvailable: boolean;
  legacyBackupAvailable?: boolean;
  isLocalAdmin?: boolean;
}
export interface LocalAccountIdentity {
  accountId: string;
  workspaceId: string;
  name: string;
  username?: string;
  email?: string | null;
}
const isDesktopRuntime = typeof window !== 'undefined' && window.tallyLedger?.platform === 'desktop';
export const isWebRuntime = !isDesktopRuntime;

async function hostedBackupRequest<T>(
  apiUrl: string,
  accessToken: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  const baseUrl = apiUrl.trim().replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/api/backup/cloud${path}`, { ...init, headers });
  if (!response.ok) {
    let message = `Cloud backup request failed (${response.status})`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Keep the HTTP status message when the service returns a non-JSON response.
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export function getAuthMode(): AuthMode {
  if (isWebRuntime) return 'online';
  try {
    return localStorage.getItem(AUTH_MODE_STORAGE_KEY) === 'online' ? 'online' : 'offline';
  } catch {
    return 'offline';
  }
}

export function setAuthModeStorage(mode: AuthMode): void {
  if (isWebRuntime && mode !== 'online') return;
  try {
    localStorage.setItem(AUTH_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export interface WorkspacePayload {
  accounts: AccountRecord[];
  inventory: InventoryItem[];
  sales: SaleRecord[];
  notebookArchives?: NotebookArchive[];
  bills: UpcomingBill[];
  sinkingFunds: SinkingFund[];
  goals: GoalItem[];
  transactions: TransactionRecord[];
  monthlyCashFlow: MonthlyCashFlow[];
  users: UserAccount[];
  settings: WorkspaceSettings | null;
}

export const api = {
  getLocalAccountStatus: () => request<LocalAccountStatus>('/api/auth/local/status'),
  getLocalAccountIdentity: () => request<LocalAccountIdentity>('/api/auth/local/identity'),

  setupLocalAdmin: (payload: {
    name: string; username: string; email?: string; password: string; legacyChoice: 'assign' | 'fresh';
  }) => request<{ user: UserAccount; token: string; authMode: AuthMode; recoveryKey: string }>(
    '/api/auth/local/setup', { method: 'POST', body: JSON.stringify(payload) }
  ),

  recoverLocalAccount: (payload: { identifier: string; recoveryKey: string; newPassword: string }) =>
    request<{ ok: boolean; recoveryKey: string }>('/api/auth/local/recover', {
      method: 'POST', body: JSON.stringify(payload),
    }),

  createLocalAccount: (payload: { name: string; username: string; email?: string; password: string }) =>
    request<{ account: { id: string; workspaceId: string; name: string; username: string; email: string | null; status: string; isAdmin: boolean; createdAt: string }; recoveryKey: string }>(
      '/api/auth/local/accounts', { method: 'POST', body: JSON.stringify(payload) }
    ),

  resetLocalAccount: (id: string) => request<{ temporaryPassword: string; recoveryKey: string }>(
    `/api/auth/local/accounts/${id}/reset`, { method: 'POST' }
  ),

  archiveLocalAccount: (id: string) => request<{ ok: boolean; exportFileName: string }>(
    `/api/auth/local/accounts/${id}`, { method: 'DELETE', body: JSON.stringify({ confirmArchive: true }) }
  ),

  exportLocalWorkspaceSqlite: async () => {
    const token = getAuthToken();
    const response = await fetch('/api/auth/local/export', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      let message = `SQLite export failed (${response.status})`;
      try { message = ((await response.json()) as { error?: string }).error ?? message; } catch { /* keep status */ }
      throw new Error(message);
    }
    return {
      file: await response.blob(),
      manifest: {
        schemaVersion: Number(response.headers.get('X-Schema-Version') ?? 0),
        workspaceId: response.headers.get('X-Workspace-Id') ?? '',
        exportedAt: response.headers.get('X-Exported-At') ?? new Date().toISOString(),
      },
    };
  },

  restoreLocalWorkspaceSqlite: async (file: Blob, transferToCurrentAccount = false) => {
    const token = getAuthToken();
    const response = await fetch(`/api/auth/local/restore${transferToCurrentAccount ? '?transferToCurrentAccount=1' : ''}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/vnd.tallyledger.sqlite',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: file,
    });
    if (!response.ok) {
      let message = `SQLite restore failed (${response.status})`;
      try { message = ((await response.json()) as { error?: string }).error ?? message; } catch { /* keep status */ }
      throw new Error(message);
    }
    return (await response.json()) as { ok: boolean; safetyExportFileName: string };
  },

  getLocalAccounts: () => request<Array<{ id: string; workspace_id: string; name: string; username: string; email: string | null; status: string; is_admin: number; created_at: string; last_active: string | null }>>('/api/auth/local/accounts'),

  login: (
    identifier: string,
    password: string,
    mode: AuthMode = isWebRuntime ? 'online' : 'offline',
    syncFromCloud = false
  ) =>
    request<{
      user: UserAccount;
      token: string;
      authMode: AuthMode;
      syncedFromCloud?: boolean;
      isLocalAdmin?: boolean;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, mode, syncFromCloud }),
    }),

  signup: (payload: {
    name: string;
    username?: string;
    email?: string;
    password: string;
    role: UserRole;
    department: string;
    mode?: AuthMode;
  }) =>
    request<{ user: UserAccount; token: string; authMode: AuthMode }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => request<UserAccount>('/api/auth/me'),

  getWorkspace: () => request<WorkspacePayload>('/api/workspace'),

  // Inventory
  addInventoryItem: (item: Omit<InventoryItem, 'id' | 'lastUpdated'>) =>
    request<InventoryItem>('/api/workspace/inventory', {
      method: 'POST',
      body: JSON.stringify(item),
    }),

  updateInventoryItem: (item: InventoryItem) =>
    request<InventoryItem>(`/api/workspace/inventory/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify(item),
    }),

  adjustInventoryQuantity: (id: string, delta: number) =>
    request<InventoryItem>(`/api/workspace/inventory/${id}/adjust`, {
      method: 'POST',
      body: JSON.stringify({ delta }),
    }),

  receiveInventory: (id: string, data: { quantity: number; unitCost: number; supplier: string; notes?: string }) =>
    request<InventoryItem>(`/api/workspace/inventory/${id}/receive`, { method: 'POST', body: JSON.stringify(data) }),
  receiveRestock: (data: { supplier: string; items: Array<{ inventoryItemId: string; quantity: number; unitCost: number }> }) =>
    request<{ receiptNumber: string; supplier: string; updatedInventory: InventoryItem[] }>('/api/workspace/inventory/receive-batch', { method: 'POST', body: JSON.stringify(data) }),
  getInventoryMovements: (id: string) =>
    request<Array<{ id: string; type: string; quantityDelta: number; unitCost: number; reference?: string; reason: string; createdAt: string }>>(`/api/workspace/inventory/${id}/movements`),

  breakPack: (parentProductId: string, childProductId: string, parentQty: number) =>
    request<{ parent: InventoryItem; child: InventoryItem }>(`/api/workspace/inventory/${parentProductId}/break-pack`, {
      method: 'POST', body: JSON.stringify({ childProductId, parentQty }),
    }),

  deleteInventoryItem: (id: string) =>
    request<void>(`/api/workspace/inventory/${id}`, {
      method: 'DELETE',
    }),
  deleteInventoryItems: (itemIds: string[]) =>
    request<{ deletedItemIds: string[] }>('/api/workspace/inventory/batch-delete', {
      method: 'POST', body: JSON.stringify({ itemIds }),
    }),

  // Sales
  addSale: (sale: Omit<SaleRecord, 'id'>, deductInventory: boolean) =>
    request<{ sale: SaleRecord; updatedInventory: InventoryItem | null }>('/api/workspace/sales', {
      method: 'POST',
      body: JSON.stringify({ ...sale, deductInventory }),
    }),

  addSales: (order: Omit<SaleRecord, 'id' | 'inventoryItemId' | 'itemName' | 'sku' | 'quantity' | 'unitPrice' | 'unitSold'> & { items: Array<{ inventoryItemId?: string; itemName: string; sku?: string; quantity: number; unitPrice: number; unitSold?: SaleRecord['unitSold'] }> }, deductInventory: boolean) =>
    request<{ sales: SaleRecord[]; updatedInventory: InventoryItem[] }>('/api/workspace/sales/batch', { method: 'POST', body: JSON.stringify({ ...order, deductInventory }) }),

  updateSale: (sale: SaleRecord) =>
    request<SaleRecord>(`/api/workspace/sales/${sale.id}`, {
      method: 'PATCH',
      body: JSON.stringify(sale),
    }),

  deleteSale: (id: string) =>
    request<{ updatedInventory: InventoryItem[]; voidedSaleIds: string[] }>(`/api/workspace/sales/${id}`, {
      method: 'DELETE',
    }),
  deleteSales: (saleIds: string[]) =>
    request<{ updatedInventory: InventoryItem[]; voidedSaleIds: string[]; blockedOrders: Array<{ orderNumber: string; reason: string }> }>('/api/workspace/sales/batch-void', {
      method: 'POST',
      body: JSON.stringify({ saleIds }),
    }),
  permanentlyDeleteSales: (saleIds: string[]) =>
    request<{ deletedSaleIds: string[]; updatedInventory: InventoryItem[] }>('/api/workspace/sales/permanent-delete', {
      method: 'POST', body: JSON.stringify({ saleIds }),
    }),
  voidNotebookSale: (id: string, notebookCode: string) =>
    request<{ updatedInventory: InventoryItem[]; voidedSaleIds: string[] }>(`/api/workspace/sales/${id}/notebook/${encodeURIComponent(notebookCode)}`, {
      method: 'DELETE',
    }),
  archiveSales: (saleIds: string[], archived: boolean) =>
    request<{ sales: SaleRecord[] }>('/api/workspace/sales/archive-batch', {
      method: 'POST',
      body: JSON.stringify({ saleIds, archived }),
    }),
  importNotebookSales: (importId: string, notebookId: string, rows: Array<{ rowNumber: number; date: string; quantity: number; product: string; sales: number }>) =>
    request<{ importId: string; imported: number; skipped: Array<{ row: number; reason: string }>; saleIds: string[] }>('/api/workspace/sales/notebook-import', {
      method: 'POST', body: JSON.stringify({ importId, notebookId, rows }),
    }),
  importSalesToNotebooks: (saleIds: string[], notebookIds: string[]) =>
    request<{ sales: SaleRecord[]; importedCount: number; skipped: Array<{ orderNumber: string; notebookCode: string; reason: string }> }>('/api/workspace/sales/import-to-notebooks', {
      method: 'POST',
      body: JSON.stringify({ saleIds, notebookIds }),
    }),
  transferSalesToNotebook: (saleIds: string[], targetNotebookId: string) =>
    request<{ sales: SaleRecord[]; transferredCount: number; skipped: Array<{ orderNumber: string; reason: string }> }>('/api/workspace/sales/transfer-notebook', {
      method: 'POST',
      body: JSON.stringify({ saleIds, targetNotebookId }),
    }),

  // Sales Notebooks and their QR archive records
  createNotebook: (nb: Omit<NotebookArchive, 'id' | 'createdAt'>) =>
    request<NotebookArchive>('/api/workspace/notebooks', {
      method: 'POST',
      body: JSON.stringify(nb),
    }),

  updateNotebook: (nb: NotebookArchive) =>
    request<NotebookArchive>(`/api/workspace/notebooks/${nb.id}`, {
      method: 'PUT',
      body: JSON.stringify(nb),
    }),

  deleteNotebook: (id: string) =>
    request<void>(`/api/workspace/notebooks/${id}`, {
      method: 'DELETE',
    }),

  // Bills, Funds, Goals
  addBill: (bill: Omit<UpcomingBill, 'id' | 'paid'>) =>
    request<UpcomingBill>('/api/workspace/bills', {
      method: 'POST',
      body: JSON.stringify(bill),
    }),

  toggleBillPaid: (id: string) =>
    request<UpcomingBill>(`/api/workspace/bills/${id}/toggle`, {
      method: 'PATCH',
    }),

  contributeFund: (id: string, amount: number) =>
    request<SinkingFund>(`/api/workspace/sinking-funds/${id}/contribute`, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    }),

  contributeGoal: (id: string, amount: number) =>
    request<GoalItem>(`/api/workspace/goals/${id}/contribute`, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    }),

  // Settings
  saveSettings: (settings: WorkspaceSettings) =>
    request<WorkspaceSettings>('/api/workspace/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  getUtangCustomers: () => request<UtangCustomer[]>('/api/utang/customers'),
  createUtangCustomer: (customer: Pick<UtangCustomer, 'fullName'> & Partial<UtangCustomer>) =>
    request<UtangCustomer>('/api/utang/customers', { method: 'POST', body: JSON.stringify(customer) }),
  postUtangTransaction: (customerId: string, type: 'CREDIT' | 'PAYMENT', amount: number, notes?: string) =>
    request<{ customer: UtangCustomer; transaction: UtangTransaction }>(`/api/utang/customers/${customerId}/transactions`, {
      method: 'POST', body: JSON.stringify({ type, amount, notes }),
    }),

  // Users
  addUser: (user: Omit<UserAccount, 'id' | 'createdAt' | 'lastActive'>) =>
    request<UserAccount>('/api/users', {
      method: 'POST',
      body: JSON.stringify(user),
    }),

  updateUser: (user: UserAccount) =>
    request<UserAccount>(`/api/users/${user.id}`, {
      method: 'PATCH',
      body: JSON.stringify(user),
    }),

  deleteUser: (id: string) =>
    request<void>(`/api/users/${id}`, {
      method: 'DELETE',
    }),

  updateLocalAccountEmail: (email: string) =>
    request<{ email: string }>('/api/users/local/email', {
      method: 'PATCH',
      body: JSON.stringify({ email }),
    }),

  // Manual desktop SQLite snapshot transfer to the hosted backup service.
  getLocalBackupSnapshot: () =>
    request<{ snapshot: WorkspaceSnapshot; counts: Record<string, number> }>('/api/backup/snapshot'),

  previewHostedCloudBackup: (apiUrl: string, accessToken: string) =>
    hostedBackupRequest<{
      cloudCounts: Record<string, number>;
      backedUpAt: string | null;
      cloudHasData: boolean;
    }>(apiUrl, accessToken, '/preview'),

  uploadHostedCloudBackup: (apiUrl: string, accessToken: string, snapshot: WorkspaceSnapshot) =>
    hostedBackupRequest<{
      ok: boolean;
      backedUpAt: string;
      counts: Record<string, number>;
    }>(apiUrl, accessToken, '/snapshot', {
      method: 'POST',
      body: JSON.stringify({ confirmLocalToCloud: true, snapshot }),
    }),

  previewHostedWorkspaceMerge: (apiUrl: string, accessToken: string, snapshot: WorkspaceSnapshot) =>
    hostedBackupRequest<HostedWorkspaceMergePreview>(apiUrl, accessToken, '/merge-preview', {
      method: 'POST',
      body: JSON.stringify({ snapshot }),
    }),

  mergeHostedWorkspace: (apiUrl: string, accessToken: string, snapshot: WorkspaceSnapshot) =>
    hostedBackupRequest<HostedWorkspaceMergePreview & { ok: boolean; backedUpAt: string }>(
      apiUrl,
      accessToken,
      '/merge',
      { method: 'POST', body: JSON.stringify({ confirmMerge: true, snapshot }) }
    ),

  getHostedWorkspaceSnapshot: (apiUrl: string, accessToken: string) =>
    hostedBackupRequest<{ snapshot: WorkspaceSnapshot; updatedAt: string }>(
      apiUrl,
      accessToken,
      '/workspace'
    ),

  previewLocalWorkspaceMerge: (snapshot: WorkspaceSnapshot) =>
    request<HostedWorkspaceMergePreview>('/api/backup/merge-preview', {
      method: 'POST',
      body: JSON.stringify({ snapshot }),
    }),

  mergeIntoLocalWorkspace: (snapshot: WorkspaceSnapshot) =>
    request<HostedWorkspaceMergePreview & { ok: boolean }>(`/api/backup/merge`, {
      method: 'POST',
      body: JSON.stringify({ confirmMerge: true, snapshot }),
    }),

};
