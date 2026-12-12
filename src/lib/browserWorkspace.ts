import type { WorkspacePayload, WorkspaceSnapshot } from '../api/client';
import type { UserAccount } from '../types';
import {
  createSupabaseWorkspaceRecord,
  ensureValidSupabaseSession,
  fetchSupabaseSyncRecord,
  saveSupabaseWorkspaceRecord,
  type SupabaseSession,
} from './supabase';

/**
 * Browser workspace contract: one RLS-protected `user_workspace_sync` row per Supabase user.
 * `payload` = { schemaVersion, workspace }. Rows written by desktop snapshot sync have a different
 * (table-keyed) shape; they are never overwritten here and must be imported explicitly.
 */
export const BROWSER_WORKSPACE_SCHEMA_VERSION = 1;

interface BrowserWorkspaceEnvelope {
  schemaVersion: number;
  workspace: WorkspacePayload;
}

export class LegacyWorkspaceSnapshotError extends Error {
  constructor() {
    super(
      'This account already holds a desktop snapshot in the cloud. Browser import of snapshots is not available yet, so it was left untouched.'
    );
    this.name = 'LegacyWorkspaceSnapshotError';
  }
}

let knownVersion: number | null = null;

export function emptyBrowserWorkspace(): WorkspacePayload {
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
    settings: null,
  };
}

export function userFromSession(session: SupabaseSession): UserAccount {
  const now = new Date().toISOString();
  return {
    id: session.user.id,
    name: session.user.email.split('@')[0] || session.user.email,
    email: session.user.email,
    password: '',
    role: 'Admin',
    department: 'Owner',
    status: 'Active',
    createdAt: now,
    lastActive: now,
  };
}

function toPayload(workspace: WorkspacePayload): WorkspaceSnapshot {
  const envelope: BrowserWorkspaceEnvelope = {
    schemaVersion: BROWSER_WORKSPACE_SCHEMA_VERSION,
    workspace,
  };
  return envelope as unknown as WorkspaceSnapshot;
}

function countsOf(workspace: WorkspacePayload): Record<string, number> {
  return {
    inventory: workspace.inventory.length,
    sales: workspace.sales.length,
    notebooks: workspace.notebookArchives?.length ?? 0,
    accounts: workspace.accounts.length,
  };
}

function parseEnvelope(payload: unknown): WorkspacePayload {
  const env = payload as Partial<BrowserWorkspaceEnvelope> | null;
  if (!env || env.schemaVersion !== BROWSER_WORKSPACE_SCHEMA_VERSION || !env.workspace) {
    throw new LegacyWorkspaceSnapshotError();
  }
  return { ...emptyBrowserWorkspace(), ...env.workspace };
}

async function requireSession(): Promise<SupabaseSession> {
  const session = await ensureValidSupabaseSession();
  if (!session) throw new Error('Your session has expired. Please sign in again.');
  return session;
}

/** Loads the signed-in user's workspace; a first login starts empty (no silent import). */
export async function loadBrowserWorkspace(): Promise<{ user: UserAccount; workspace: WorkspacePayload }> {
  const session = await requireSession();
  const user = userFromSession(session);
  const record = await fetchSupabaseSyncRecord(session);
  if (!record) {
    const workspace = emptyBrowserWorkspace();
    const created = await createSupabaseWorkspaceRecord(session, {
      payload: toPayload(workspace),
      counts: countsOf(workspace),
    });
    knownVersion = created.version ?? 1;
    return { user, workspace };
  }
  const workspace = parseEnvelope(record.payload);
  knownVersion = record.version ?? 1;
  return { user, workspace };
}

/** Compare-and-set save. Throws SupabaseVersionConflictError if another session saved first. */
export async function saveBrowserWorkspace(workspace: WorkspacePayload): Promise<void> {
  if (knownVersion === null) throw new Error('Cloud workspace is not loaded.');
  const session = await requireSession();
  const saved = await saveSupabaseWorkspaceRecord(session, knownVersion, {
    payload: toPayload(workspace),
    counts: countsOf(workspace),
  });
  knownVersion = saved.version ?? knownVersion + 1;
}

export function resetBrowserWorkspaceVersion(): void {
  knownVersion = null;
}
