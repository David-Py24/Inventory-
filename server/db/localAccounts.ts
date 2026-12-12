import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { getBaseSqliteDatabase, newId } from './sqlite.js';

export interface LocalAccount {
  id: string;
  workspace_id: string;
  name: string;
  username: string;
  email: string | null;
  password_hash: string;
  recovery_key_hash: string;
  status: 'ACTIVE' | 'DISABLED' | 'PASSWORD_RESET_REQUIRED';
  is_admin: number;
  session_version: number;
  created_at: string;
  last_active: string | null;
}

const registryPath = process.env.LOCAL_ACCOUNT_REGISTRY_PATH;
const baseSqlite = getBaseSqliteDatabase();
const workspaceDirectory = registryPath
  ? path.join(path.dirname(registryPath), 'workspaces')
  : undefined;
let registry: DatabaseSync | undefined;
const openWorkspaces = new Map<string, DatabaseSync>();

export const localAccountsEnabled = Boolean(registryPath);

function getRegistry(): DatabaseSync {
  if (!registryPath) throw new Error('Local account registry is not enabled for this runtime.');
  if (registry) return registry;
  fs.mkdirSync(path.dirname(registryPath), { recursive: true });
  registry = new DatabaseSync(registryPath);
  registry.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  registry.exec(`
    CREATE TABLE IF NOT EXISTS local_accounts (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      email TEXT COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      recovery_key_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      is_admin INTEGER NOT NULL DEFAULT 0,
      session_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      last_active TEXT
    );
    CREATE TABLE IF NOT EXISTS local_registry_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS local_login_identifiers (
      identifier TEXT COLLATE NOCASE PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES local_accounts(id) ON DELETE CASCADE,
      kind TEXT NOT NULL
    );
    INSERT OR IGNORE INTO local_login_identifiers (identifier, account_id, kind)
      SELECT username, id, 'username' FROM local_accounts;
    INSERT OR IGNORE INTO local_login_identifiers (identifier, account_id, kind)
      SELECT email, id, 'email' FROM local_accounts
      WHERE email IS NOT NULL AND lower(email) <> lower(username);
  `);
  const accountColumns = new Set((registry.prepare('PRAGMA table_info(local_accounts)').all() as Array<{ name: string }>).map((column) => column.name));
  if (!accountColumns.has('session_version')) registry.exec('ALTER TABLE local_accounts ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1;');
  const version = Number((registry.prepare('PRAGMA user_version').get() as { user_version?: number }).user_version ?? 0);
  if (version < 1) registry.exec('PRAGMA user_version = 1;');
  return registry;
}

function workspacePath(workspaceId: string): string {
  if (!workspaceDirectory || !/^[0-9a-f-]{36}$/i.test(workspaceId)) {
    throw new Error('Invalid workspace mapping.');
  }
  return path.join(workspaceDirectory, `${workspaceId}.sqlite`);
}

function clearWorkspaceData(database: DatabaseSync): void {
  database.exec('PRAGMA foreign_keys = OFF;');
  try {
    const tables = database.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
    ).all() as Array<{ name: string }>;
    database.exec('BEGIN IMMEDIATE;');
    try {
      for (const { name } of tables) {
        const safeName = name.replace(/"/g, '""');
        database.exec(`DELETE FROM "${safeName}"`);
      }
      database.exec('COMMIT;');
    } catch (error) {
      database.exec('ROLLBACK;');
      throw error;
    }
  } finally {
    database.exec('PRAGMA foreign_keys = ON;');
  }
}

function createWorkspaceFile(workspaceId: string, fresh: boolean, source = baseSqlite): DatabaseSync {
  if (!workspaceDirectory) throw new Error('Workspace directory is not configured.');
  fs.mkdirSync(workspaceDirectory, { recursive: true });
  const targetPath = workspacePath(workspaceId);
  if (fs.existsSync(targetPath)) throw new Error('Workspace file already exists.');
  const escapedPath = targetPath.replace(/'/g, "''");
  source.exec('PRAGMA wal_checkpoint(FULL);');
  source.exec(`VACUUM INTO '${escapedPath}';`);
  const database = new DatabaseSync(targetPath);
  database.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  if (fresh) clearWorkspaceData(database);
  return database;
}

function saveAccount(
  database: DatabaseSync,
  values: Omit<LocalAccount, 'last_active'>,
  lastActive: string | null = null
): void {
  database.prepare(`
    INSERT INTO local_accounts
      (id, workspace_id, name, username, email, password_hash, recovery_key_hash, status, is_admin, session_version, created_at, last_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    values.id, values.workspace_id, values.name, values.username, values.email,
    values.password_hash, values.recovery_key_hash, values.status, values.is_admin, values.session_version,
    values.created_at, lastActive
  );
  const identifiers = [
    { value: values.username.trim(), kind: 'username' },
    ...(values.email?.trim() ? [{ value: values.email.trim(), kind: 'email' }] : []),
  ];
  const inserted = new Set<string>();
  for (const identifier of identifiers) {
    const key = identifier.value.toLowerCase();
    if (inserted.has(key)) continue;
    inserted.add(key);
    database.prepare('INSERT INTO local_login_identifiers (identifier, account_id, kind) VALUES (?, ?, ?)')
      .run(identifier.value, values.id, identifier.kind);
  }
}

function createAccountUser(workspace: DatabaseSync, account: LocalAccount, role = 'Admin'): void {
  workspace.exec(`
    CREATE TABLE IF NOT EXISTS local_workspace_metadata (
      workspace_id TEXT PRIMARY KEY,
      schema_version INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  const schemaVersion = Number((workspace.prepare('PRAGMA user_version').get() as { user_version?: number }).user_version ?? 0);
  workspace.prepare(`
    INSERT INTO local_workspace_metadata (workspace_id, schema_version, created_at)
    VALUES (?, ?, ?)
    ON CONFLICT(workspace_id) DO UPDATE SET schema_version = excluded.schema_version
  `).run(account.workspace_id, schemaVersion, account.created_at);
  workspace.prepare('DELETE FROM users').run();
  workspace.prepare(`
    INSERT INTO users (id, name, username, email, password_hash, role, department, status, created_at, last_active)
    VALUES (?, ?, ?, ?, ?, ?, 'Operations', 'Active', ?, ?)
  `).run(account.id, account.name, account.username, account.email, `!local-auth-registry!${crypto.randomBytes(24).toString('hex')}`, role, account.created_at, account.created_at);
  const hasSettings = workspace.prepare('SELECT id FROM workspace_settings LIMIT 1').get();
  if (hasSettings) {
    workspace.prepare('UPDATE workspace_settings SET owner_email = ?').run(account.email ?? '');
  } else {
    workspace.prepare(`
      INSERT INTO workspace_settings (
        id, store_name, workspace_subtitle, owner_email, currency, default_timeframe,
        budget_cycle_day, default_reorder_point, low_stock_alerts,
        include_bills_in_safe_to_spend, inventory_column_labels
      ) VALUES (?, 'ADB Hub', 'Dashboard for your Store needs', ?, 'PHP', 'this_month', '1', 8, 1, 0, '{}')
    `).run(newId(), account.email ?? '');
  }
}

export function getLocalAccountStatus(): { setupRequired: boolean; legacyDataAvailable: boolean; legacyBackupAvailable: boolean } {
  const db = getRegistry();
  const count = Number((db.prepare('SELECT COUNT(*) AS count FROM local_accounts').get() as { count: number }).count);
  const dataTables = ['accounts', 'inventory_items', 'inventory_movements', 'purchase_receipts', 'sales', 'upcoming_bills', 'sinking_funds', 'goals', 'transactions', 'monthly_cash_flow', 'utang_customers', 'utang_transactions'];
  const legacyDataAvailable = process.env.LEGACY_WORKSPACE_EXISTED === '1' || dataTables.some((table) => {
    try {
      return Number((baseSqlite.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count) > 0;
    } catch {
      return false;
    }
  });
  return { setupRequired: count === 0, legacyDataAvailable, legacyBackupAvailable: fs.existsSync(path.join(path.dirname(registryPath!), 'backups')) };
}

export async function createLocalAdmin(input: {
  name: string; username: string; email?: string; password: string; legacyChoice: 'assign' | 'fresh';
}): Promise<{ account: LocalAccount; recoveryKey: string }> {
  const db = getRegistry();
  if (Number((db.prepare('SELECT COUNT(*) AS count FROM local_accounts').get() as { count: number }).count) > 0) {
    throw new Error('First-run setup has already been completed.');
  }
  const id = newId();
  const workspaceId = newId();
  const now = new Date().toISOString();
  const recoveryKey = crypto.randomBytes(18).toString('base64url');
  const passwordHash = await bcrypt.hash(input.password, 12);
  const recoveryHash = await bcrypt.hash(recoveryKey, 12);
  const account: LocalAccount = {
    id, workspace_id: workspaceId, name: input.name.trim(), username: input.username.trim(),
    email: input.email?.trim() || null, password_hash: passwordHash, recovery_key_hash: recoveryHash,
    status: 'ACTIVE', is_admin: 1, session_version: 1, created_at: now, last_active: now,
  };
  const legacyUsers = input.legacyChoice === 'assign'
    ? baseSqlite.prepare('SELECT id, name, username, email, role, created_at FROM users').all() as Array<{
        id: string; name: string; username: string | null; email: string | null; role: string; created_at: string;
      }>
    : [];

  const backupDirectory = path.join(path.dirname(registryPath!), 'backups');
  const existingSnapshot = process.env.LEGACY_WORKSPACE_SNAPSHOT_PATH;
  let snapshotPath = existingSnapshot && fs.existsSync(existingSnapshot) ? existingSnapshot : undefined;
  if (!snapshotPath && input.legacyChoice === 'assign') {
    fs.mkdirSync(backupDirectory, { recursive: true });
    snapshotPath = path.join(backupDirectory, `legacy-pre-isolation-${now.replace(/[-:.]/g, '')}.sqlite`);
    baseSqlite.exec('PRAGMA wal_checkpoint(FULL);');
    baseSqlite.exec(`VACUUM INTO '${snapshotPath.replace(/'/g, "''")}'`);
  }
  if (snapshotPath) {
    const snapshot = new DatabaseSync(snapshotPath);
    try {
      const result = snapshot.prepare('PRAGMA integrity_check').get() as { integrity_check?: string };
      if (result.integrity_check !== 'ok') throw new Error('The legacy workspace snapshot failed its integrity check.');
      const currentTables = new Set((baseSqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>).map((table) => table.name));
      const tables = snapshot.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as Array<{ name: string }>;
      for (const { name: tableName } of tables) {
        if (tableName === 'users' || tableName === 'workspace_settings') continue;
        if (!currentTables.has(tableName)) continue;
        const safeName = tableName.replace(/"/g, '""');
        const sourceCount = Number((snapshot.prepare(`SELECT COUNT(*) AS count FROM "${safeName}"`).get() as { count: number }).count);
        const currentCount = Number((baseSqlite.prepare(`SELECT COUNT(*) AS count FROM "${safeName}"`).get() as { count: number }).count);
        if (sourceCount !== currentCount) throw new Error(`Legacy snapshot row count did not match for ${tableName}.`);
      }
    } finally {
      snapshot.close();
    }
  }

  // Clone the migrated source so assigned legacy records use the current workspace schema.
  const workspace = createWorkspaceFile(workspaceId, input.legacyChoice === 'fresh', baseSqlite);
  const importedWorkspaces: Array<{ account: LocalAccount; database: DatabaseSync }> = [];
  try {
    createAccountUser(workspace, account);
    const seenIdentity = new Set([account.username.toLowerCase(), account.email?.toLowerCase()].filter(Boolean) as string[]);
    for (const legacyUser of legacyUsers) {
      if (legacyUser.username?.toLowerCase() === 'admin' && legacyUser.email?.toLowerCase() === 'admin@tallyledger.local') continue;
      const username = legacyUser.username?.trim() || legacyUser.email?.trim();
      const email = legacyUser.email?.trim() || null;
      if (!username || seenIdentity.has(username.toLowerCase()) || (email && seenIdentity.has(email.toLowerCase()))) continue;
      seenIdentity.add(username.toLowerCase());
      if (email) seenIdentity.add(email.toLowerCase());
      const imported: LocalAccount = {
        id: newId(), workspace_id: newId(), name: legacyUser.name || username,
        username, email,
        password_hash: await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 12),
        recovery_key_hash: await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 12),
        status: 'PASSWORD_RESET_REQUIRED', is_admin: 0, session_version: 1,
        created_at: legacyUser.created_at || now, last_active: null,
      };
      const importedWorkspace = createWorkspaceFile(imported.workspace_id, true);
      try {
        createAccountUser(importedWorkspace, imported, legacyUser.role || 'Staff');
        importedWorkspaces.push({ account: imported, database: importedWorkspace });
      } catch (error) {
        importedWorkspace.close();
        fs.rmSync(workspacePath(imported.workspace_id), { force: true });
        throw error;
      }
    }
    db.exec('BEGIN IMMEDIATE;');
    try {
      saveAccount(db, account, now);
      for (const imported of importedWorkspaces) saveAccount(db, imported.account);
      db.prepare("INSERT INTO local_registry_meta (key, value) VALUES ('setup_complete', '1')").run();
      db.exec('COMMIT;');
    } catch (error) {
      db.exec('ROLLBACK;');
      throw error;
    }
    openWorkspaces.set(workspaceId, workspace);
    for (const imported of importedWorkspaces) openWorkspaces.set(imported.account.workspace_id, imported.database);
    return { account, recoveryKey };
  } catch (error) {
    for (const imported of importedWorkspaces) {
      imported.database.close();
      fs.rmSync(workspacePath(imported.account.workspace_id), { force: true });
    }
    workspace.close();
    fs.rmSync(workspacePath(workspaceId), { force: true });
    throw error;
  }
}

export async function createLocalAccount(input: {
  name: string; username: string; email?: string; password: string;
}): Promise<{ account: LocalAccount; recoveryKey: string }> {
  const db = getRegistry();
  const id = newId();
  const workspaceId = newId();
  const now = new Date().toISOString();
  const recoveryKey = crypto.randomBytes(18).toString('base64url');
  const passwordHash = await bcrypt.hash(input.password, 12);
  const recoveryHash = await bcrypt.hash(recoveryKey, 12);
  const account: LocalAccount = {
    id, workspace_id: workspaceId, name: input.name.trim(), username: input.username.trim(),
    email: input.email?.trim() || null, password_hash: passwordHash, recovery_key_hash: recoveryHash,
    status: 'ACTIVE', is_admin: 0, session_version: 1, created_at: now, last_active: null,
  };
  const workspace = createWorkspaceFile(workspaceId, true);
  try {
    createAccountUser(workspace, account);
    db.exec('BEGIN IMMEDIATE;');
    try {
      saveAccount(db, account);
      db.exec('COMMIT;');
    } catch (error) {
      db.exec('ROLLBACK;');
      throw error;
    }
    openWorkspaces.set(workspaceId, workspace);
    return { account, recoveryKey };
  } catch (error) {
    workspace.close();
    fs.rmSync(workspacePath(workspaceId), { force: true });
    throw error;
  }
}

export function findLocalAccount(identifier: string): LocalAccount | undefined {
  return getRegistry().prepare(`
    SELECT account.* FROM local_accounts AS account
    INNER JOIN local_login_identifiers AS login ON login.account_id = account.id
    WHERE login.identifier = ? COLLATE NOCASE
    LIMIT 1
  `).get(identifier.trim()) as LocalAccount | undefined;
}

export function getLocalAccountById(id: string): LocalAccount | undefined {
  return getRegistry().prepare('SELECT * FROM local_accounts WHERE id = ?').get(id) as LocalAccount | undefined;
}

export function listLocalAccounts(): Array<Omit<LocalAccount, 'password_hash' | 'recovery_key_hash' | 'session_version'>> {
  return getRegistry().prepare(`
    SELECT id, workspace_id, name, username, email, status, is_admin, created_at, last_active
    FROM local_accounts ORDER BY created_at ASC
  `).all() as Array<Omit<LocalAccount, 'password_hash' | 'recovery_key_hash' | 'session_version'>>;
}

export function updateLocalAccountEmail(accountId: string, rawEmail: string | null): LocalAccount {
  const db = getRegistry();
  const existing = getLocalAccountById(accountId);
  if (!existing) throw new Error('Local account is unavailable.');
  const normalized = rawEmail ? rawEmail.trim() : '';
  const nextEmail = normalized.length > 0 ? normalized : null;

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare('UPDATE local_accounts SET email = ? WHERE id = ?').run(nextEmail, accountId);
    db.prepare("DELETE FROM local_login_identifiers WHERE account_id = ? AND kind = 'email'").run(accountId);
    if (nextEmail && nextEmail.toLowerCase() !== existing.username.toLowerCase()) {
      db.prepare('INSERT INTO local_login_identifiers (identifier, account_id, kind) VALUES (?, ?, ?)').run(
        nextEmail,
        accountId,
        'email'
      );
    }
    db.exec('COMMIT;');
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }

  const updated = getLocalAccountById(accountId);
  if (!updated) throw new Error('Local account is unavailable.');
  return updated;
}

export function resolveLocalWorkspace(account: LocalAccount): DatabaseSync {
  if (account.status !== 'ACTIVE') throw new Error('Local account is not active.');
  const mappedPath = workspacePath(account.workspace_id);
  let database = openWorkspaces.get(account.workspace_id);
  if (!database) {
    if (!fs.existsSync(mappedPath)) throw new Error('Local account workspace is missing.');
    database = new DatabaseSync(mappedPath);
    database.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    openWorkspaces.set(account.workspace_id, database);
  }
  const expectedVersion = Number((baseSqlite.prepare('PRAGMA user_version').get() as { user_version?: number }).user_version ?? 0);
  let actualVersion = Number((database.prepare('PRAGMA user_version').get() as { user_version?: number }).user_version ?? 0);

  // Version 4 adds notebook archives to existing isolated workspaces. Older
  // workspaces can share the current base schema version because this table
  // was added after version 3 had already shipped, so repair it additively.
  if (actualVersion === 3 && expectedVersion >= 4) {
    database.exec('BEGIN IMMEDIATE;');
    try {
      database.exec(`
        CREATE TABLE IF NOT EXISTS notebook_archives (
          id TEXT PRIMARY KEY,
          code TEXT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          period_label TEXT NOT NULL DEFAULT '',
          start_date TEXT NOT NULL,
          end_date TEXT NOT NULL,
          total_pages INTEGER NOT NULL DEFAULT 160,
          encoded_pages INTEGER NOT NULL DEFAULT 0,
          storage_location TEXT NOT NULL DEFAULT 'Active Counter Desk',
          status TEXT NOT NULL DEFAULT 'Prep',
          verified_date TEXT,
          verified_by TEXT,
          notes TEXT,
          created_at TEXT NOT NULL
        );
      `);
      database.exec('PRAGMA user_version = 4;');
      database.exec('COMMIT;');
      actualVersion = 4;
    } catch (error) {
      database.exec('ROLLBACK;');
      throw error;
    }
  }

  if (actualVersion !== expectedVersion) {
    throw new Error(`Local workspace schema ${actualVersion} requires migration to ${expectedVersion}.`);
  }
  return database;
}

export async function verifyLocalCredentials(identifier: string, password: string): Promise<LocalAccount | undefined> {
  const account = findLocalAccount(identifier);
  if (!account || account.status !== 'ACTIVE') return undefined;
  if (!(await bcrypt.compare(password, account.password_hash))) return undefined;
  getRegistry().prepare('UPDATE local_accounts SET last_active = ? WHERE id = ?').run(new Date().toISOString(), account.id);
  return account;
}

export async function resetLocalPasswordWithRecoveryKey(
  identifier: string,
  recoveryKey: string,
  newPassword: string
): Promise<{ recoveryKey: string } | undefined> {
  const account = findLocalAccount(identifier);
  if (!account || account.status !== 'ACTIVE' || !(await bcrypt.compare(recoveryKey, account.recovery_key_hash))) return undefined;
  const nextRecoveryKey = crypto.randomBytes(18).toString('base64url');
  const passwordHash = await bcrypt.hash(newPassword, 12);
  const recoveryHash = await bcrypt.hash(nextRecoveryKey, 12);
  getRegistry().prepare('UPDATE local_accounts SET password_hash = ?, recovery_key_hash = ?, session_version = session_version + 1 WHERE id = ?')
    .run(passwordHash, recoveryHash, account.id);
  return { recoveryKey: nextRecoveryKey };
}

export async function adminResetLocalPassword(accountId: string): Promise<{ temporaryPassword: string; recoveryKey: string }> {
  const account = getLocalAccountById(accountId);
  if (!account || account.status === 'DISABLED') throw new Error('Local account is unavailable.');
  const temporaryPassword = crypto.randomBytes(18).toString('base64url');
  const recoveryKey = crypto.randomBytes(18).toString('base64url');
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);
  const recoveryHash = await bcrypt.hash(recoveryKey, 12);
  getRegistry().prepare("UPDATE local_accounts SET password_hash = ?, recovery_key_hash = ?, status = 'ACTIVE', session_version = session_version + 1 WHERE id = ?")
    .run(passwordHash, recoveryHash, account.id);
  return { temporaryPassword, recoveryKey };
}

export function archiveLocalAccount(accountId: string): { exportFile: string } {
  const db = getRegistry();
  const account = getLocalAccountById(accountId);
  if (!account || account.status === 'DISABLED' || account.is_admin === 1) throw new Error('Local account cannot be archived.');
  const sourcePath = workspacePath(account.workspace_id);
  const workspace = openWorkspaces.get(account.workspace_id) ?? new DatabaseSync(sourcePath);
  workspace.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  const backupDirectory = path.join(path.dirname(registryPath!), 'backups');
  const archiveDirectory = path.join(path.dirname(registryPath!), 'archived-workspaces');
  fs.mkdirSync(backupDirectory, { recursive: true });
  fs.mkdirSync(archiveDirectory, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:.]/g, '');
  const exportFile = path.join(backupDirectory, `local-account-${account.id}-${stamp}.sqlite`);
  workspace.exec(`VACUUM INTO '${exportFile.replace(/'/g, "''")}'`);
  const verification = new DatabaseSync(exportFile);
  try {
    const integrity = verification.prepare('PRAGMA integrity_check').get() as { integrity_check?: string };
    if (integrity.integrity_check !== 'ok') throw new Error('Account export failed integrity verification.');
    const schemaVersion = Number((verification.prepare('PRAGMA user_version').get() as { user_version?: number }).user_version ?? 0);
    fs.writeFileSync(`${exportFile}.manifest.json`, JSON.stringify({
      schemaVersion,
      workspaceId: account.workspace_id,
      exportedAt: new Date().toISOString(),
    }, null, 2), { flag: 'wx' });
  } finally {
    verification.close();
  }

  workspace.close();
  openWorkspaces.delete(account.workspace_id);
  const moved: Array<{ from: string; to: string }> = [];
  const archiveBase = path.join(archiveDirectory, `${account.workspace_id}.sqlite`);
  try {
    for (const suffix of ['', '-wal', '-shm']) {
      const from = `${sourcePath}${suffix}`;
      if (!fs.existsSync(from)) continue;
      const to = `${archiveBase}${suffix}`;
      fs.renameSync(from, to);
      moved.push({ from, to });
    }
    db.prepare("UPDATE local_accounts SET status = 'DISABLED' WHERE id = ?").run(accountId);
    return { exportFile };
  } catch (error) {
    for (const entry of moved.reverse()) {
      if (fs.existsSync(entry.to)) fs.renameSync(entry.to, entry.from);
    }
    throw error;
  }
}

function writeVerifiedWorkspaceExport(account: LocalAccount, prefix: string): { exportFile: string; schemaVersion: number; exportedAt: string } {
  const workspace = resolveLocalWorkspace(account);
  const backupDirectory = path.join(path.dirname(registryPath!), 'backups');
  fs.mkdirSync(backupDirectory, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:.]/g, '');
  const exportFile = path.join(backupDirectory, `${prefix}-${account.id}-${stamp}.sqlite`);
  const exportedAt = new Date().toISOString();
  workspace.exec('PRAGMA wal_checkpoint(FULL);');
  workspace.exec(`VACUUM INTO '${exportFile.replace(/'/g, "''")}'`);
  const verification = new DatabaseSync(exportFile);
  let schemaVersion = 0;
  try {
    const integrity = verification.prepare('PRAGMA integrity_check').get() as { integrity_check?: string };
    if (integrity.integrity_check !== 'ok') throw new Error('Workspace export failed integrity verification.');
    schemaVersion = Number((verification.prepare('PRAGMA user_version').get() as { user_version?: number }).user_version ?? 0);
    fs.writeFileSync(`${exportFile}.manifest.json`, JSON.stringify({
      schemaVersion, workspaceId: account.workspace_id, exportedAt,
    }, null, 2), { flag: 'wx' });
  } finally {
    verification.close();
  }
  return { exportFile, schemaVersion, exportedAt };
}

export function createLocalWorkspaceExport(accountId: string): { exportFile: string; workspaceId: string; schemaVersion: number; exportedAt: string } {
  const account = getLocalAccountById(accountId);
  if (!account || account.status !== 'ACTIVE') throw new Error('Local account is unavailable.');
  const result = writeVerifiedWorkspaceExport(account, 'local-workspace');
  return { ...result, workspaceId: account.workspace_id };
}

export function restoreLocalWorkspace(accountId: string, databaseBytes: Uint8Array, transferToCurrentAccount = false): { safetyExportFile: string } {
  const account = getLocalAccountById(accountId);
  if (!account || account.status !== 'ACTIVE' || !workspaceDirectory) throw new Error('Local account is unavailable.');
  const temporaryPath = path.join(workspaceDirectory, `${account.workspace_id}.restore-${crypto.randomUUID()}.sqlite`);
  fs.writeFileSync(temporaryPath, databaseBytes, { flag: 'wx' });
  let incoming: DatabaseSync | undefined;
  try {
    incoming = new DatabaseSync(temporaryPath);
    const integrity = incoming.prepare('PRAGMA integrity_check').get() as { integrity_check?: string };
    if (integrity.integrity_check !== 'ok') throw new Error('The selected SQLite file failed integrity verification.');
    const schemaVersion = Number((incoming.prepare('PRAGMA user_version').get() as { user_version?: number }).user_version ?? 0);
    const currentSchemaVersion = Number((baseSqlite.prepare('PRAGMA user_version').get() as { user_version?: number }).user_version ?? 0);
    if (schemaVersion !== currentSchemaVersion) throw new Error('The selected SQLite file uses an incompatible workspace schema version.');
    const metadataTable = incoming.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'local_workspace_metadata'").get();
    if (!metadataTable) throw new Error('The selected SQLite file is missing local workspace identity metadata.');
    const metadata = incoming.prepare('SELECT workspace_id, schema_version FROM local_workspace_metadata LIMIT 1').get() as { workspace_id: string; schema_version: number } | undefined;
    if (!metadata || metadata.schema_version !== schemaVersion) {
      throw new Error('The selected SQLite file has invalid workspace identity or version metadata.');
    }
    if (metadata.workspace_id !== account.workspace_id) {
      if (!transferToCurrentAccount) throw new Error('The selected SQLite file does not belong to this local account.');
      const usersTable = incoming.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
      if (!usersTable) throw new Error('This backup is missing its local account identity table.');
      const userRows = incoming.prepare('SELECT id FROM users').all() as Array<{ id: string }>;
      if (userRows.length !== 1) throw new Error('This backup cannot be transferred because its local account identity is ambiguous.');
      incoming.prepare('UPDATE local_workspace_metadata SET workspace_id = ?').run(account.workspace_id);
      const mappedUser = incoming.prepare(`
        UPDATE users SET id = ?, name = ?, username = ?, email = ?, password_hash = ?, role = ?
        WHERE id = ?
      `).run(account.id, account.name, account.username, account.email, `!local-auth-registry!${crypto.randomUUID()}`, account.is_admin ? 'Admin' : 'Staff', userRows[0].id);
      if (Number(mappedUser.changes) !== 1) throw new Error('The backup account could not be safely mapped to this local login.');
      const settingsColumns = new Set((incoming.prepare('PRAGMA table_info(workspace_settings)').all() as Array<{ name: string }>).map((column) => column.name));
      if (settingsColumns.has('owner_email')) incoming.prepare('UPDATE workspace_settings SET owner_email = ?').run(account.email ?? '');
    }
    const violations = incoming.prepare('PRAGMA foreign_key_check').all();
    if (violations.length > 0) throw new Error('The selected SQLite file contains invalid linked records.');
    incoming.close();
    incoming = undefined;

    const safetyExportFile = writeVerifiedWorkspaceExport(account, 'pre-restore').exportFile;
    const targetPath = workspacePath(account.workspace_id);
    const liveDatabase = openWorkspaces.get(account.workspace_id);
    liveDatabase?.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    liveDatabase?.close();
    openWorkspaces.delete(account.workspace_id);
    const archivePath = path.join(path.dirname(registryPath!), 'archived-workspaces', `${account.workspace_id}-pre-restore-${crypto.randomUUID()}.sqlite`);
    fs.mkdirSync(path.dirname(archivePath), { recursive: true });
    const movedSidecars: Array<{ original: string; saved: string }> = [];
    let originalMoved = false;
    try {
      fs.renameSync(targetPath, archivePath);
      originalMoved = true;
      for (const suffix of ['-wal', '-shm']) {
        const original = `${targetPath}${suffix}`;
        if (!fs.existsSync(original)) continue;
        const saved = `${archivePath}${suffix}`;
        fs.renameSync(original, saved);
        movedSidecars.push({ original, saved });
      }
      fs.renameSync(temporaryPath, targetPath);
      const restored = new DatabaseSync(targetPath);
      restored.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      openWorkspaces.set(account.workspace_id, restored);
    } catch (error) {
      if (fs.existsSync(targetPath)) fs.rmSync(targetPath, { force: true });
      if (originalMoved && fs.existsSync(archivePath)) fs.renameSync(archivePath, targetPath);
      for (const sidecar of movedSidecars) if (fs.existsSync(sidecar.saved)) fs.renameSync(sidecar.saved, sidecar.original);
      throw error;
    }
    return { safetyExportFile };
  } finally {
    incoming?.close();
    if (fs.existsSync(temporaryPath)) fs.rmSync(temporaryPath, { force: true });
  }
}

export function localAccountIsAdmin(accountId: string): boolean {
  const row = getRegistry().prepare('SELECT is_admin FROM local_accounts WHERE id = ? AND status = \'ACTIVE\'').get(accountId) as { is_admin: number } | undefined;
  return row?.is_admin === 1;
}

