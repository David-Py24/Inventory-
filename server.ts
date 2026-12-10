import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function snapshotLegacyWorkspaceBeforeServerOpen(): void {
  if (!process.env.LOCAL_ACCOUNT_REGISTRY_PATH || process.env.LEGACY_WORKSPACE_EXISTED !== '1' || process.env.LEGACY_WORKSPACE_SNAPSHOT_PATH) return;
  const databasePath = process.env.SQLITE_DB_PATH || path.resolve(process.cwd(), 'data', 'tallyledger.db');
  if (!fs.existsSync(databasePath) || fs.statSync(databasePath).size === 0) return;
  const backupDirectory = path.join(path.dirname(process.env.LOCAL_ACCOUNT_REGISTRY_PATH), 'backups');
  fs.mkdirSync(backupDirectory, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:.]/g, '');
  const snapshotPath = path.join(backupDirectory, `legacy-pre-isolation-${stamp}.sqlite`);
  const database = new DatabaseSync(databasePath);
  try {
    database.exec('PRAGMA wal_checkpoint(FULL);');
    database.exec(`VACUUM INTO '${snapshotPath.replace(/'/g, "''")}'`);
  } finally {
    database.close();
  }
  const verification = new DatabaseSync(snapshotPath);
  try {
    const result = verification.prepare('PRAGMA integrity_check').get() as { integrity_check?: string };
    if (result.integrity_check !== 'ok') throw new Error('Legacy workspace snapshot failed its integrity check.');
  } finally {
    verification.close();
  }
  process.env.LEGACY_WORKSPACE_SNAPSHOT_PATH = snapshotPath;
}

export async function startServer(options: { port?: number; host?: string; hostedWorkspace?: boolean } = {}) {
  if (options.hostedWorkspace) process.env.VERCEL = '1';
  if (process.env.ELECTRON_PREVIEW === 'true') {
    process.env.LOCAL_ACCOUNT_REGISTRY_PATH ||= path.resolve(process.cwd(), 'data', 'local-accounts.sqlite');
    const localDbPath = process.env.SQLITE_DB_PATH || path.resolve(process.cwd(), 'data', 'tallyledger.db');
    process.env.LEGACY_WORKSPACE_EXISTED ||= fs.existsSync(localDbPath) && fs.statSync(localDbPath).size > 0 ? '1' : '0';
  }
  snapshotLegacyWorkspaceBeforeServerOpen();
  const { createApp } = await import('./server/app.js');
  const app = createApp({ hostedWorkspace: options.hostedWorkspace });
  const defaultPort = options.hostedWorkspace ? 8082 : 8080;
  const PORT = options.port ?? (Number(process.env.HOSTED_WORKSPACE_PORT || process.env.PORT) || defaultPort);
  const HOST = options.host ?? (options.hostedWorkspace || process.env.ELECTRON_PREVIEW === 'true' ? '127.0.0.1' : '0.0.0.0');

  const isDev = process.argv.includes('--dev');

  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const server = await new Promise<import('node:http').Server>((resolve, reject) => {
    const listener = app.listen(PORT, HOST, () => resolve(listener));
    listener.once('error', reject);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : PORT;
  const displayHost = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`Server running on http://${displayHost}:${port}`);
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer({ hostedWorkspace: process.argv.includes('--hosted-workspace') }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
