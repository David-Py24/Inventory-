import { Router, type Request, type Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { getSupabaseConnection } from '../db/supabaseClient.js';
import { BACKUP_TABLES, type WorkspaceSnapshot } from '../db/backupTables.js';
import { readPersistentWorkspacePayload, readWorkspaceSnapshot, restoreWorkspaceSnapshot } from '../db/backupSnapshot.js';
import { mergeWorkspaceSnapshots, validateWorkspaceSnapshot } from '../db/mergeWorkspaceSnapshots.js';

export const cloudBackupRouter = Router();
const MAX_SNAPSHOT_BYTES = 2_500_000;

function authorize(req: Request, res: Response): boolean {
  const expected = process.env.CLOUD_BACKUP_TOKEN;
  const supplied = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : '';
  if (!expected || expected.length < 32) {
    res.status(503).json({ error: 'Cloud backup authorization is not configured securely.' });
    return false;
  }
  if (!supplied) {
    res.status(401).json({ error: 'Cloud backup authorization is required.' });
    return false;
  }
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  if (expectedBuffer.length !== suppliedBuffer.length || !timingSafeEqual(expectedBuffer, suppliedBuffer)) {
    res.status(401).json({ error: 'Cloud backup authorization failed.' });
    return false;
  }
  return true;
}

function workspaceId(): string {
  const id = process.env.CLOUD_BACKUP_WORKSPACE_ID;
  if (!id) throw new Error('CLOUD_BACKUP_WORKSPACE_ID is not configured.');
  return id;
}

function parseSnapshot(value: unknown): { snapshot?: WorkspaceSnapshot; error?: string } {
  const validation = validateWorkspaceSnapshot(value);
  if (!validation.snapshot) return validation;
  const snapshot = validation.snapshot;
  const serialized = JSON.stringify(snapshot);
  if (Buffer.byteLength(serialized, 'utf8') > MAX_SNAPSHOT_BYTES) {
    return { error: 'Snapshot is too large for this prototype backup endpoint.' };
  }
  return { snapshot };
}

function stripDemoAdmin(snapshot: WorkspaceSnapshot): WorkspaceSnapshot {
  return {
    ...snapshot,
    users: snapshot.users.filter((user) => !(
      user.username === 'admin' &&
      user.email === 'admin@tallyledger.local' &&
      user.name === 'Demo Admin'
    )),
  };
}

function publicWorkspaceSnapshot(value: unknown): WorkspaceSnapshot {
  const payload = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return Object.fromEntries(Object.keys(BACKUP_TABLES).map((key) => [key, Array.isArray(payload[key]) ? payload[key] : []])) as WorkspaceSnapshot;
}

async function mergeIntoHostedWorkspace(snapshot: WorkspaceSnapshot, commit: boolean) {
  const { client } = getSupabaseConnection();
  const id = workspaceId();
  return client.begin(async (transaction) => {
    await transaction`SELECT pg_advisory_xact_lock(hashtext(${id}))`;
    const [savedState] = await transaction`
      SELECT payload FROM web_workspace_state WHERE workspace_id = ${id} FOR UPDATE
    `;
    if (savedState?.payload) {
      restoreWorkspaceSnapshot(savedState.payload);
    } else {
      const [latestBackup] = await transaction`
        SELECT payload FROM workspace_backup_snapshots
        WHERE workspace_id = ${id} ORDER BY backed_up_at DESC LIMIT 1
      `;
      if (latestBackup?.payload) restoreWorkspaceSnapshot(latestBackup.payload);
    }

    const existingPayload = readPersistentWorkspacePayload();
    const existing = stripDemoAdmin(readWorkspaceSnapshot().snapshot);
    const incoming = stripDemoAdmin(snapshot);
    const merge = mergeWorkspaceSnapshots(existing, incoming);
    let valid = merge.conflictCount === 0;
    if (valid) {
      try {
        restoreWorkspaceSnapshot(merge.snapshot);
      } catch {
        valid = false;
        merge.conflictCount += 1;
        merge.conflicts.push({ table: 'workspace', id: '(workspace)', reason: 'invalid-data' });
      }
    }

    if (!valid || !commit) {
      return { ...merge, canMerge: valid, mergedCounts: valid ? merge.addedCounts : undefined };
    }

    const mergedSnapshot = readPersistentWorkspacePayload();
    const timestamp = new Date().toISOString();
    const existingCounts = Object.fromEntries(
      Object.keys(BACKUP_TABLES).map((key) => [key, existing[key as keyof WorkspaceSnapshot].length])
    );
    await transaction`
      INSERT INTO workspace_backup_snapshots (workspace_id, payload, counts, backed_up_at)
      VALUES (${id}, ${JSON.stringify(existingPayload)}::jsonb, ${JSON.stringify(existingCounts)}::jsonb, ${timestamp}::timestamptz)
    `;
    await transaction`
      INSERT INTO web_workspace_state (workspace_id, payload, updated_at)
      VALUES (${id}, ${JSON.stringify(mergedSnapshot)}::jsonb, ${timestamp}::timestamptz)
      ON CONFLICT (workspace_id)
      DO UPDATE SET payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at
    `;
    return { ...merge, canMerge: true, backedUpAt: timestamp };
  });
}

cloudBackupRouter.get('/preview', async (req, res, next) => {
  if (!authorize(req, res)) return;
  try {
    const { client } = getSupabaseConnection();
    const rows = await client`
      SELECT counts, backed_up_at
      FROM workspace_backup_snapshots
      WHERE workspace_id = ${workspaceId()}
      ORDER BY backed_up_at DESC
      LIMIT 1
    `;
    const saved = rows[0];
    res.json({
      cloudCounts: saved?.counts ?? Object.fromEntries(Object.keys(BACKUP_TABLES).map((key) => [key, 0])),
      backedUpAt: saved?.backed_up_at ?? null,
      cloudHasData: Boolean(saved),
    });
  } catch (error) {
    next(error);
  }
});

cloudBackupRouter.get('/workspace', async (req, res, next) => {
  if (!authorize(req, res)) return;
  try {
    const { client } = getSupabaseConnection();
    const id = workspaceId();
    const [activeState] = await client`
      SELECT payload, updated_at
      FROM web_workspace_state
      WHERE workspace_id = ${id}
      LIMIT 1
    `;
    if (activeState?.payload) {
      res.json({ snapshot: stripDemoAdmin(publicWorkspaceSnapshot(activeState.payload)), updatedAt: activeState.updated_at });
      return;
    }
    const [latestBackup] = await client`
      SELECT payload, backed_up_at
      FROM workspace_backup_snapshots
      WHERE workspace_id = ${id}
      ORDER BY backed_up_at DESC
      LIMIT 1
    `;
    if (!latestBackup?.payload) {
      res.status(404).json({ error: 'The hosted workspace has no data to import yet.' });
      return;
    }
    res.json({ snapshot: stripDemoAdmin(latestBackup.payload as WorkspaceSnapshot), updatedAt: latestBackup.backed_up_at });
  } catch (error) {
    next(error);
  }
});

cloudBackupRouter.post('/snapshot', async (req, res, next) => {
  if (!authorize(req, res)) return;
  try {
    if (req.body?.confirmLocalToCloud !== true) {
      res.status(400).json({ error: 'Review the local snapshot and explicitly confirm the upload.' });
      return;
    }
    const snapshot = req.body?.snapshot as WorkspaceSnapshot | undefined;
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
      res.status(400).json({ error: 'A workspace snapshot is required.' });
      return;
    }
    for (const key of Object.keys(BACKUP_TABLES) as (keyof typeof BACKUP_TABLES)[]) {
      if (!Array.isArray(snapshot[key]) || snapshot[key].length > 100_000 || snapshot[key].some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
        res.status(400).json({ error: `Invalid snapshot table: ${key}.` });
        return;
      }
    }
    if (Object.keys(snapshot).some((key) => !Object.hasOwn(BACKUP_TABLES, key))) {
      res.status(400).json({ error: 'Snapshot contains an unsupported table.' });
      return;
    }
    const payload = JSON.stringify(snapshot);
    if (Buffer.byteLength(payload, 'utf8') > MAX_SNAPSHOT_BYTES) {
      res.status(413).json({ error: 'Snapshot is too large for this prototype backup endpoint.' });
      return;
    }
    const counts = Object.fromEntries(
      Object.keys(BACKUP_TABLES).map((key) => [key, snapshot[key as keyof WorkspaceSnapshot].length])
    );
    const { client } = getSupabaseConnection();
    const timestamp = new Date().toISOString();
    await client`
      INSERT INTO workspace_backup_snapshots (workspace_id, payload, counts, backed_up_at)
      VALUES (${workspaceId()}, ${payload}::jsonb, ${JSON.stringify(counts)}::jsonb, ${timestamp}::timestamptz)
    `;
    res.json({ ok: true, backedUpAt: timestamp, counts });
  } catch (error) {
    next(error);
  }
});

cloudBackupRouter.post('/merge-preview', async (req, res, next) => {
  if (!authorize(req, res)) return;
  const parsed = parseSnapshot(req.body?.snapshot);
  if (!parsed.snapshot) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    const result = await mergeIntoHostedWorkspace(parsed.snapshot, false);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

cloudBackupRouter.post('/merge', async (req, res, next) => {
  if (!authorize(req, res)) return;
  if (req.body?.confirmMerge !== true) {
    res.status(400).json({ error: 'Review the merge preview and explicitly confirm the import.' });
    return;
  }
  const parsed = parseSnapshot(req.body?.snapshot);
  if (!parsed.snapshot) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    const result = await mergeIntoHostedWorkspace(parsed.snapshot, true);
    if (!result.canMerge) {
      res.status(409).json({ error: 'The merge has conflicts. No hosted data was changed.', conflicts: result.conflicts });
      return;
    }
    res.json({ ok: true, ...result });
  } catch (error) {
    next(error);
  }
});
