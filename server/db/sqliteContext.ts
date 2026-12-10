import { AsyncLocalStorage } from 'node:async_hooks';
import type { DatabaseSync } from 'node:sqlite';

const workspaceDatabase = new AsyncLocalStorage<DatabaseSync>();

export function runWithWorkspaceDatabase<T>(database: DatabaseSync, callback: () => T): T {
  return workspaceDatabase.run(database, callback);
}

export function getWorkspaceDatabase(fallback: DatabaseSync): DatabaseSync {
  return workspaceDatabase.getStore() ?? fallback;
}

