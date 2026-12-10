import { BACKUP_TABLES, type WorkspaceSnapshot } from './backupTables.js';

export interface WorkspaceMergeConflict {
  table: keyof typeof BACKUP_TABLES | 'workspace';
  id: string;
  reason: 'row-changed' | 'duplicate-import-row' | 'email-already-used' | 'username-already-used' | 'invalid-data';
}

export interface WorkspaceMergeResult {
  snapshot: WorkspaceSnapshot;
  existingCounts: Record<string, number>;
  incomingCounts: Record<string, number>;
  addedCounts: Record<string, number>;
  identicalCounts: Record<string, number>;
  conflicts: WorkspaceMergeConflict[];
  conflictCount: number;
}

export function validateWorkspaceSnapshot(value: unknown): { snapshot?: WorkspaceSnapshot; error?: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { error: 'A workspace snapshot is required.' };
  }
  const record = { ...(value as Record<string, unknown>) };
  if (record.notebookArchives === undefined) {
    record.notebookArchives = [];
  }
  for (const key of Object.keys(BACKUP_TABLES) as (keyof typeof BACKUP_TABLES)[]) {
    if (!Array.isArray(record[key]) || record[key].length > 100_000 || record[key].some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
      return { error: `Invalid snapshot table: ${key}.` };
    }
  }
  if (Object.keys(record).some((key) => !Object.hasOwn(BACKUP_TABLES, key))) {
    return { error: 'Snapshot contains an unsupported table.' };
  }
  return { snapshot: record as WorkspaceSnapshot };
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function emptyCounts(): Record<string, number> {
  return Object.fromEntries(Object.keys(BACKUP_TABLES).map((key) => [key, 0]));
}

function normalizeIdentity(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLocaleLowerCase('en-US');
  return normalized || null;
}

/** Merge a desktop snapshot without replacing any different hosted record. */
export function mergeWorkspaceSnapshots(
  existing: WorkspaceSnapshot,
  incoming: WorkspaceSnapshot
): WorkspaceMergeResult {
  const merged = structuredClone(existing) as WorkspaceSnapshot;
  const existingCounts = emptyCounts();
  const incomingCounts = emptyCounts();
  const addedCounts = emptyCounts();
  const identicalCounts = emptyCounts();
  const conflicts: WorkspaceMergeConflict[] = [];
  let conflictCount = 0;
  const addConflict = (conflict: WorkspaceMergeConflict) => {
    conflictCount += 1;
    if (conflicts.length < 100) conflicts.push(conflict);
  };

  for (const key of Object.keys(BACKUP_TABLES) as (keyof typeof BACKUP_TABLES)[]) {
    existingCounts[key] = existing[key].length;
    incomingCounts[key] = incoming[key].length;
    const existingById = new Map<string, Record<string, unknown>>();
    for (const row of existing[key]) {
      if (typeof row.id === 'string' && row.id.trim()) existingById.set(row.id, row);
    }

    const incomingIds = new Set<string>();
    const identityFields = key === 'users' ? ['email', 'username'] as const : [];
    const usedIdentities = new Map<string, Map<string, string>>();
    for (const field of identityFields) {
      const fieldValues = new Map<string, string>();
      for (const row of existing[key]) {
        const normalized = normalizeIdentity(row[field]);
        if (normalized && typeof row.id === 'string') fieldValues.set(normalized, row.id);
      }
      usedIdentities.set(field, fieldValues);
    }

    for (const row of incoming[key]) {
      const id = typeof row.id === 'string' ? row.id.trim() : '';
      if (!id) {
        addConflict({ table: key, id: '(missing id)', reason: 'duplicate-import-row' });
        continue;
      }
      if (incomingIds.has(id)) {
        addConflict({ table: key, id, reason: 'duplicate-import-row' });
        continue;
      }
      incomingIds.add(id);

      // Workspace settings are a local configuration singleton; importing a
      // second copy would create ambiguous UI behavior, so retain the target's.
      if (key === 'settings' && existing[key].length > 0) {
        identicalCounts[key] += 1;
        continue;
      }

      const current = existingById.get(id);
      if (current) {
        const comparableCurrent = key === 'users' ? { ...current, last_active: undefined } : current;
        const comparableIncoming = key === 'users' ? { ...row, last_active: undefined } : row;
        if (canonical(comparableCurrent) === canonical(comparableIncoming)) {
          identicalCounts[key] += 1;
        } else {
          addConflict({ table: key, id, reason: 'row-changed' });
        }
        continue;
      }

      let identityConflict = false;
      for (const field of identityFields) {
        const identity = normalizeIdentity(row[field]);
        if (!identity) continue;
        const used = usedIdentities.get(field)!;
        const conflictingId = used.get(identity);
        if (conflictingId && conflictingId !== id) {
          addConflict({
            table: key,
            id,
            reason: field === 'email' ? 'email-already-used' : 'username-already-used',
          });
          identityConflict = true;
        }
      }
      if (identityConflict) continue;

      merged[key].push(row);
      existingById.set(id, row);
      addedCounts[key] += 1;
      for (const field of identityFields) {
        const identity = normalizeIdentity(row[field]);
        if (identity) usedIdentities.get(field)!.set(identity, id);
      }
    }
  }

  return {
    snapshot: merged,
    existingCounts,
    incomingCounts,
    addedCounts,
    identicalCounts,
    conflicts,
    conflictCount,
  };
}
