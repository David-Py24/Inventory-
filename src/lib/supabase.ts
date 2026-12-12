import type { WorkspaceSnapshot } from '../api/client';

export interface SupabaseAuthUser {
  id: string;
  email: string;
}

export interface SupabaseSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user: SupabaseAuthUser;
}

export interface SupabaseWorkspaceSyncRecord {
  user_id: string;
  email: string;
  local_account_id: string | null;
  local_username: string | null;
  payload: WorkspaceSnapshot;
  counts: Record<string, number>;
  synced_at: string;
  /** Optimistic-concurrency counter (migration 0012). Missing on pre-0012 rows. */
  version?: number;
}

const SUPABASE_SESSION_STORAGE_KEY = 'tallyledger_supabase_session_v1';

function getSupabaseConfig(): { url: string; publishableKey: string } {
  const url = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const publishableKey = String(
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''
  ).trim();
  return { url, publishableKey };
}

export function isSupabaseClientConfigured(): boolean {
  const { url, publishableKey } = getSupabaseConfig();
  return (
    Boolean(url && publishableKey) &&
    !url.includes('your-project-ref.supabase.co') &&
    !publishableKey.includes('PASTE_YOUR_SUPABASE_ANON_KEY_HERE')
  );
}

function requireSupabaseConfig(): { url: string; publishableKey: string } {
  const config = getSupabaseConfig();
  if (!config.url || !config.publishableKey) {
    throw new Error(
      'Supabase client is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.'
    );
  }
  return config;
}

export function loadSupabaseSession(): SupabaseSession | null {
  try {
    const raw = localStorage.getItem(SUPABASE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SupabaseSession>;
    if (!parsed.access_token || !parsed.refresh_token || !parsed.user?.id) return null;
    return {
      access_token: parsed.access_token,
      refresh_token: parsed.refresh_token,
      expires_at: Number(parsed.expires_at ?? 0),
      user: {
        id: parsed.user.id,
        email: String(parsed.user.email ?? ''),
      },
    };
  } catch {
    return null;
  }
}

export function saveSupabaseSession(session: SupabaseSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SUPABASE_SESSION_STORAGE_KEY);
      return;
    }
    localStorage.setItem(SUPABASE_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota or restricted context errors.
  }
}

function parseSupabaseError(body: unknown, fallback: string): string {
  if (typeof body === 'object' && body !== null) {
    const record = body as Record<string, unknown>;
    if (typeof record.error_description === 'string' && record.error_description) {
      return record.error_description;
    }
    if (typeof record.msg === 'string' && record.msg) return record.msg;
    if (typeof record.message === 'string' && record.message) return record.message;
    if (typeof record.error === 'string' && record.error) return record.error;
  }
  return fallback;
}

function toSession(data: Record<string, unknown>): SupabaseSession {
  const user = (data.user ?? {}) as Record<string, unknown>;
  const expiresIn = Number(data.expires_in ?? 3600);
  const expiresAt =
    typeof data.expires_at === 'number'
      ? data.expires_at
      : Math.floor(Date.now() / 1000) + expiresIn;
  return {
    access_token: String(data.access_token ?? ''),
    refresh_token: String(data.refresh_token ?? ''),
    expires_at: expiresAt,
    user: {
      id: String(user.id ?? ''),
      email: String(user.email ?? ''),
    },
  };
}

export async function signInWithSupabasePassword(
  email: string,
  password: string
): Promise<SupabaseSession> {
  const { url, publishableKey } = requireSupabaseConfig();
  const response = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || !body.access_token) {
    throw new Error(parseSupabaseError(body, 'Supabase sign-in failed.'));
  }
  const session = toSession(body);
  saveSupabaseSession(session);
  return session;
}

export async function signUpWithSupabasePassword(
  email: string,
  password: string
): Promise<{ session: SupabaseSession | null; needsEmailConfirmation: boolean }> {
  const { url, publishableKey } = requireSupabaseConfig();
  const response = await fetch(`${url}/auth/v1/signup`, {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(parseSupabaseError(body, 'Supabase account creation failed.'));
  }
  if (typeof body.access_token === 'string' && body.access_token) {
    const session = toSession(body);
    saveSupabaseSession(session);
    return { session, needsEmailConfirmation: false };
  }
  return { session: null, needsEmailConfirmation: true };
}

export async function refreshSupabaseSession(
  session: SupabaseSession
): Promise<SupabaseSession> {
  const { url, publishableKey } = requireSupabaseConfig();
  const response = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || !body.access_token) {
    saveSupabaseSession(null);
    throw new Error(parseSupabaseError(body, 'Supabase session expired. Please sign in again.'));
  }
  const refreshed = toSession(body);
  saveSupabaseSession(refreshed);
  return refreshed;
}

export async function ensureValidSupabaseSession(): Promise<SupabaseSession | null> {
  const current = loadSupabaseSession();
  if (!current) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (current.expires_at > nowSec + 60) return current;
  return refreshSupabaseSession(current);
}

export async function signOutSupabase(): Promise<void> {
  const current = loadSupabaseSession();
  saveSupabaseSession(null);
  if (!current || !isSupabaseClientConfigured()) return;
  const { url, publishableKey } = getSupabaseConfig();
  await fetch(`${url}/auth/v1/logout`, {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${current.access_token}`,
    },
  }).catch(() => undefined);
}

export async function fetchSupabaseSyncRecord(
  session: SupabaseSession
): Promise<SupabaseWorkspaceSyncRecord | null> {
  const { url, publishableKey } = requireSupabaseConfig();
  const response = await fetch(
    `${url}/rest/v1/user_workspace_sync?user_id=eq.${encodeURIComponent(session.user.id)}&select=*`,
    {
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${session.access_token}`,
      },
    }
  );
  const body = (await response.json().catch(() => ({}))) as unknown;
  if (!response.ok) {
    throw new Error(parseSupabaseError(body, 'Could not read Supabase sync record.'));
  }
  if (!Array.isArray(body) || body.length === 0) return null;
  return body[0] as SupabaseWorkspaceSyncRecord;
}

export async function upsertSupabaseSyncRecord(
  session: SupabaseSession,
  input: {
    email: string;
    localAccountId?: string;
    localUsername?: string;
    payload: WorkspaceSnapshot;
    counts: Record<string, number>;
  }
): Promise<SupabaseWorkspaceSyncRecord> {
  const { url, publishableKey } = requireSupabaseConfig();
  const response = await fetch(`${url}/rest/v1/user_workspace_sync?on_conflict=user_id`, {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: JSON.stringify({
      user_id: session.user.id,
      email: input.email,
      local_account_id: input.localAccountId ?? null,
      local_username: input.localUsername ?? null,
      payload: input.payload,
      counts: input.counts,
      synced_at: new Date().toISOString(),
    }),
  });
  const body = (await response.json().catch(() => ({}))) as unknown;
  if (!response.ok) {
    throw new Error(parseSupabaseError(body, 'Could not save Supabase sync record.'));
  }
  const rows = Array.isArray(body) ? (body as SupabaseWorkspaceSyncRecord[]) : [];
  if (rows.length === 0) {
    throw new Error('Supabase did not return the saved sync record.');
  }
  return rows[0];
}

export class SupabaseVersionConflictError extends Error {
  constructor() {
    super('This workspace was changed in another session. Reload to get the latest data before saving.');
    this.name = 'SupabaseVersionConflictError';
  }
}

/** Creates the user's first workspace row. Fails (409) instead of overwriting an existing row. */
export async function createSupabaseWorkspaceRecord(
  session: SupabaseSession,
  input: { payload: WorkspaceSnapshot; counts: Record<string, number> }
): Promise<SupabaseWorkspaceSyncRecord> {
  const { url, publishableKey } = requireSupabaseConfig();
  const response = await fetch(`${url}/rest/v1/user_workspace_sync`, {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      user_id: session.user.id,
      email: session.user.email,
      payload: input.payload,
      counts: input.counts,
      version: 1,
      synced_at: new Date().toISOString(),
    }),
  });
  const body = (await response.json().catch(() => ({}))) as unknown;
  if (!response.ok) {
    throw new Error(parseSupabaseError(body, 'Could not create the cloud workspace.'));
  }
  const rows = Array.isArray(body) ? (body as SupabaseWorkspaceSyncRecord[]) : [];
  if (rows.length === 0) throw new Error('Supabase did not return the new workspace record.');
  return rows[0];
}

/** Compare-and-set save: only succeeds if the stored version still equals expectedVersion. */
export async function saveSupabaseWorkspaceRecord(
  session: SupabaseSession,
  expectedVersion: number,
  input: { payload: WorkspaceSnapshot; counts: Record<string, number> }
): Promise<SupabaseWorkspaceSyncRecord> {
  const { url, publishableKey } = requireSupabaseConfig();
  const response = await fetch(
    `${url}/rest/v1/user_workspace_sync?user_id=eq.${encodeURIComponent(session.user.id)}&version=eq.${expectedVersion}`,
    {
      method: 'PATCH',
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        payload: input.payload,
        counts: input.counts,
        version: expectedVersion + 1,
        synced_at: new Date().toISOString(),
      }),
    }
  );
  const body = (await response.json().catch(() => ({}))) as unknown;
  if (!response.ok) {
    throw new Error(parseSupabaseError(body, 'Could not save the cloud workspace.'));
  }
  const rows = Array.isArray(body) ? (body as SupabaseWorkspaceSyncRecord[]) : [];
  if (rows.length === 0) throw new SupabaseVersionConflictError();
  return rows[0];
}
