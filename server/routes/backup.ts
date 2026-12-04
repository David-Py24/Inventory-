import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { readWorkspaceSnapshot } from '../db/backupSnapshot.js';
import { mergeWorkspaceSnapshots, validateWorkspaceSnapshot } from '../db/mergeWorkspaceSnapshots.js';
import { restoreWorkspaceSnapshot } from '../db/backupSnapshot.js';

export const backupRouter = Router();

backupRouter.get('/snapshot', requireAuth, (_req, res, next) => {
  try {
    res.json(readWorkspaceSnapshot());
  } catch (err) {
    next(err);
  }
});

backupRouter.post('/merge-preview', requireAuth, (req, res) => {
  if (process.env.VERCEL) {
    res.status(403).json({ error: 'Desktop workspace imports are not available on the hosted runtime.' });
    return;
  }
  const validation = validateWorkspaceSnapshot(req.body?.snapshot);
  if (!validation.snapshot) {
    res.status(400).json({ error: validation.error });
    return;
  }
  const result = mergeWorkspaceSnapshots(readWorkspaceSnapshot().snapshot, validation.snapshot);
  res.json({ ...result, canMerge: result.conflictCount === 0 });
});

backupRouter.post('/merge', requireAuth, (req, res) => {
  if (process.env.VERCEL) {
    res.status(403).json({ error: 'Desktop workspace imports are not available on the hosted runtime.' });
    return;
  }
  if (req.body?.confirmMerge !== true) {
    res.status(400).json({ error: 'Review the merge preview and explicitly confirm the import.' });
    return;
  }
  const validation = validateWorkspaceSnapshot(req.body?.snapshot);
  if (!validation.snapshot) {
    res.status(400).json({ error: validation.error });
    return;
  }
  const result = mergeWorkspaceSnapshots(readWorkspaceSnapshot().snapshot, validation.snapshot);
  if (result.conflictCount > 0) {
    res.status(409).json({ error: 'The merge has conflicts. No local data was changed.', conflicts: result.conflicts });
    return;
  }
  try {
    restoreWorkspaceSnapshot(result.snapshot);
    res.json({ ok: true, ...result });
  } catch {
    res.status(409).json({ error: 'The import contains records incompatible with this local workspace. No data was changed.' });
  }
});
