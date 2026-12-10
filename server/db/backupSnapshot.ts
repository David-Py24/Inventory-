import { sqlite, withSqliteTransaction } from './sqlite.js';
import { BACKUP_TABLES, type WorkspaceSnapshot } from './backupTables.js';

export function readWorkspaceSnapshot(): { snapshot: WorkspaceSnapshot; counts: Record<string, number> } {
  const snapshot = {} as WorkspaceSnapshot;
  const counts: Record<string, number> = {};
  for (const [key, table] of Object.entries(BACKUP_TABLES) as [keyof typeof BACKUP_TABLES, string][]) {
    const rows = sqlite.prepare(`SELECT * FROM ${table}`).all() as Record<string, unknown>[];
    snapshot[key] = rows;
    counts[key] = rows.length;
  }
  return { snapshot, counts };
}

export function readPersistentWorkspacePayload(): Record<string, unknown> {
  return {
    ...readWorkspaceSnapshot().snapshot,
    inventoryMovements: sqlite.prepare('SELECT * FROM inventory_movements').all(),
    purchaseReceipts: sqlite.prepare('SELECT * FROM purchase_receipts').all(),
  };
}

const DELETE_ORDER: (keyof typeof BACKUP_TABLES)[] = [
  'sales',
  'notebookArchives',
  'utangTransactions',
  'utangCustomers',
  'inventory',
  'accounts',
  'bills',
  'sinkingFunds',
  'goals',
  'transactions',
  'monthlyCashFlow',
  'settings',
  'users',
];

const INSERT_ORDER: (keyof typeof BACKUP_TABLES)[] = [
  'users',
  'accounts',
  'inventory',
  'utangCustomers',
  'utangTransactions',
  'sales',
  'notebookArchives',
  'bills',
  'sinkingFunds',
  'goals',
  'transactions',
  'monthlyCashFlow',
  'settings',
];

/** Replace the request-local SQLite projection with a persisted workspace snapshot. */
export function restoreWorkspaceSnapshot(value: unknown): void {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Persisted workspace state is invalid.');
  }
  const payload = value as Record<string, unknown>;
  const snapshot = value as Partial<WorkspaceSnapshot>;
  for (const key of Object.keys(BACKUP_TABLES) as (keyof typeof BACKUP_TABLES)[]) {
    if (key === 'notebookArchives' && snapshot[key] === undefined) {
      snapshot[key] = [];
      continue;
    }
    if (!Array.isArray(snapshot[key])) {
      throw new Error(`Persisted workspace state is missing table ${key}.`);
    }
  }
  for (const key of ['inventoryMovements', 'purchaseReceipts'] as const) {
    if (payload[key] !== undefined && (!Array.isArray(payload[key]) || (payload[key] as unknown[]).some((row) => !row || typeof row !== 'object' || Array.isArray(row)))) {
      throw new Error(`Persisted workspace state contains invalid rows in ${key}.`);
    }
  }

  withSqliteTransaction(() => {
    for (const key of DELETE_ORDER) {
      sqlite.exec(`DELETE FROM ${BACKUP_TABLES[key]}`);
    }

    for (const key of INSERT_ORDER) {
      const table = BACKUP_TABLES[key];
      const availableColumns = new Set(
        (sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((column) => column.name)
      );
      const rows = snapshot[key] as Record<string, unknown>[];
      for (const row of rows) {
        if (!row || typeof row !== 'object' || Array.isArray(row)) {
          throw new Error(`Persisted workspace state contains an invalid row in ${key}.`);
        }
        const columns = Object.keys(row).filter((column) => availableColumns.has(column));
        if (columns.length === 0) continue;
        const placeholders = columns.map(() => '?').join(', ');
        const values = columns.map((column) => row[column] ?? null);
        sqlite
          .prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`)
          .run(...values);
      }
    }
    for (const [key, table] of [['inventoryMovements', 'inventory_movements'], ['purchaseReceipts', 'purchase_receipts']] as const) {
      if (!Array.isArray(payload[key])) continue;
      sqlite.exec(`DELETE FROM ${table}`);
      const rows = payload[key] as Array<Record<string, unknown>>;
      const columnsAvailable = new Set((sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((column) => column.name));
      for (const row of rows) {
        const columns = Object.keys(row).filter((column) => columnsAvailable.has(column));
        if (!columns.length) continue;
        sqlite.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`).run(...columns.map((column) => row[column] ?? null));
      }
    }
  });
}
