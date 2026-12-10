import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getLocalAccountById, localAccountsEnabled, resolveLocalWorkspace } from '../db/localAccounts.js';
import { runWithWorkspaceDatabase } from '../db/sqliteContext.js';

function getJwtSecret(): string {
  const registryPath = process.env.LOCAL_ACCOUNT_REGISTRY_PATH;
  if (registryPath) {
    const secretPath = path.join(path.dirname(registryPath), 'local-session.secret');
    try {
      return fs.readFileSync(secretPath, 'utf8');
    } catch {
      const secret = crypto.randomBytes(48).toString('base64url');
      try {
        fs.writeFileSync(secretPath, secret, { flag: 'wx', mode: 0o600 });
        return secret;
      } catch {
        return fs.readFileSync(secretPath, 'utf8');
      }
    }
  }
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  return 'dev-secret-change-me';
}

export interface AuthedRequest extends Request {
  userId?: string;
  localAccountId?: string;
  localSessionVersion?: number;
}

export function signToken(userId: string, localAccountId?: string, sessionVersion?: number): string {
  return jwt.sign({ sub: userId, ...(localAccountId ? { localAccountId, sessionVersion } : {}) }, getJwtSecret(), { expiresIn: '7d' });
}

export function authMiddleware(req: AuthedRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(header.slice(7), getJwtSecret()) as { sub: string; localAccountId?: string; sessionVersion?: number };
      req.userId = payload.sub;
      req.localAccountId = payload.localAccountId;
      req.localSessionVersion = payload.sessionVersion;
    } catch {
      // ignore invalid token
    }
  }
  next();
}

export function localWorkspaceContext(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!localAccountsEnabled || req.path.endsWith('/local/status')) {
    next();
    return;
  }
  if (!req.userId) {
    next();
    return;
  }
  if (!req.localAccountId) {
    res.status(401).json({ error: 'This desktop session is not mapped to a local workspace.' });
    return;
  }
  if (req.path.startsWith('/api/products') || req.path.startsWith('/api/batches')) {
    res.status(404).json({ error: 'This API is not part of the local account workspace.' });
    return;
  }
  try {
    const account = getLocalAccountById(req.localAccountId);
    if (!account || account.id !== req.userId || account.status !== 'ACTIVE' || account.session_version !== req.localSessionVersion) {
      res.status(401).json({ error: 'Local session is no longer active.' });
      return;
    }
    const database = resolveLocalWorkspace(account);
    runWithWorkspaceDatabase(database, next);
  } catch {
    res.status(503).json({ error: 'The local account workspace is unavailable.' });
  }
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.userId) return res.status(401).json({ error: 'Unauthorized' });
  next();
}
