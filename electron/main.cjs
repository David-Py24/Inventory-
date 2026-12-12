const { app, BrowserWindow, ipcMain, safeStorage, session, shell } = require('electron');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const crypto = require('node:crypto');
const http = require('node:http');

// The desktop main process must read the public OAuth client ID itself; loading
// dotenv only in the separately spawned development API process is not enough.
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

let autoUpdater = null;
try {
  autoUpdater = require('electron-updater').autoUpdater;
} catch {
  autoUpdater = null;
}

const developmentUrl = process.env.ELECTRON_RENDERER_URL || 'http://localhost:8080';
const appRoot = app.isPackaged ? app.getAppPath() : path.resolve(__dirname, '..');
let localServer = null;
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DRIVE_FOLDER_NAME = 'Inventory Backups';
const SALES_NOTEBOOKS_FOLDER = 'Sales Notebooks';
const MAX_DRIVE_BACKUP_BYTES = 100 * 1024 * 1024;
const driveAuthPath = () => path.join(app.getPath('userData'), 'google-drive-auth.json');
const hasSingleInstanceLock = app.requestSingleInstanceLock();

function workspaceKey(workspaceId) {
  if (typeof workspaceId !== 'string' || !/^[a-zA-Z0-9_-]{1,160}$/.test(workspaceId)) {
    throw new Error('The local workspace identifier is invalid.');
  }
  return crypto.createHash('sha256').update(workspaceId).digest('hex');
}

async function readDriveAuth() {
  const file = driveAuthPath();
  try {
    const raw = JSON.parse(await fsp.readFile(file, 'utf8'));
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure credential storage is unavailable on this device.');
    const result = {};
    for (const [key, value] of Object.entries(raw)) {
      result[key] = { ...JSON.parse(safeStorage.decryptString(Buffer.from(value.encrypted, 'base64'))) };
    }
    return result;
  } catch (error) {
    if (error && error.code === 'ENOENT') return {};
    throw error;
  }
}

async function writeDriveAuth(auth) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure credential storage is unavailable on this device.');
  const encrypted = {};
  for (const [key, value] of Object.entries(auth)) {
    encrypted[key] = { encrypted: safeStorage.encryptString(JSON.stringify(value)).toString('base64') };
  }
  await fsp.mkdir(path.dirname(driveAuthPath()), { recursive: true });
  const temporaryPath = `${driveAuthPath()}.${process.pid}.tmp`;
  await fsp.writeFile(temporaryPath, JSON.stringify(encrypted), { mode: 0o600 });
  await fsp.rename(temporaryPath, driveAuthPath());
}

function googleClientId() {
  const clientId = process.env.TALLYLEDGER_GOOGLE_DRIVE_CLIENT_ID;
  if (!clientId || !clientId.endsWith('.apps.googleusercontent.com')) {
    throw new Error('Google Drive is not configured yet. Add the Google OAuth desktop client ID to this app.');
  }
  return clientId;
}

function googleClientSecret() {
  const clientSecret = process.env.TALLYLEDGER_GOOGLE_DRIVE_CLIENT_SECRET?.trim();
  if (!clientSecret) throw new Error('Google Drive needs the OAuth desktop client secret in the app .env file.');
  return clientSecret;
}

async function requestGoogleToken(form) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...form, client_secret: googleClientSecret() }),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error_description || body.error || 'Google authorization failed.');
  return body;
}

async function authorizeGoogleDrive() {
  const clientId = googleClientId();
  const state = crypto.randomBytes(24).toString('hex');
  const verifier = crypto.randomBytes(48).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const server = http.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Could not start secure Google sign-in callback.');
  const redirectUri = `http://127.0.0.1:${address.port}`;
  const callback = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Google sign-in timed out. Please try again.')), 180000);
    server.on('request', (req, res) => {
      const callbackUrl = new URL(req.url, redirectUri);
      if (callbackUrl.pathname !== '/') { res.writeHead(404).end(); return; }
      if (callbackUrl.searchParams.get('state') !== state) {
        res.writeHead(400).end('Sign-in could not be verified. You may close this tab.');
        clearTimeout(timeout); reject(new Error('Google sign-in could not be verified.')); return;
      }
      const code = callbackUrl.searchParams.get('code');
      const oauthError = callbackUrl.searchParams.get('error');
      res.writeHead(code ? 200 : 400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(code ? 'Google Drive connected. You may return to Inventory.' : 'Google Drive was not connected. You may return to Inventory.');
      clearTimeout(timeout);
      if (code) resolve(code); else reject(new Error(oauthError || 'Google sign-in was cancelled.'));
    });
  });
  try {
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.search = new URLSearchParams({
      client_id: clientId, redirect_uri: redirectUri, response_type: 'code',
      scope: `openid email ${DRIVE_SCOPE}`, access_type: 'offline', prompt: 'consent',
      state, code_challenge: challenge, code_challenge_method: 'S256',
    }).toString();
    await shell.openExternal(authUrl.toString());
    const code = await callback;
    const tokens = await requestGoogleToken({
      client_id: clientId, code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: redirectUri,
    });
    const grantedScopes = String(tokens.scope || '').split(/\s+/);
    if (!grantedScopes.includes(DRIVE_SCOPE)) {
      throw new Error('Google sign-in succeeded, but Drive file access was not granted. Add drive.file under Google Auth Platform → Data Access, reconnect, and approve Drive access.');
    }
    if (!tokens.refresh_token) throw new Error('Google did not provide offline access. Please reconnect and approve access.');
    const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!profileResponse.ok) throw new Error('Could not verify the connected Google account.');
    const profile = await profileResponse.json();
    return { refreshToken: tokens.refresh_token, email: profile.email || '', folderId: '' };
  } finally {
    server.close();
  }
}

async function driveAccessToken(credentials) {
  const tokens = await requestGoogleToken({
    client_id: googleClientId(), refresh_token: credentials.refreshToken, grant_type: 'refresh_token',
  });
  return tokens.access_token;
}

async function driveRequest(credentials, endpoint, init = {}) {
  const accessToken = await driveAccessToken(credentials);
  const response = await fetch(endpoint, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${accessToken}` } });
  if (!response.ok) {
    let message = `Google Drive request failed (${response.status}).`;
    try {
      const body = await response.json();
      message = body.error?.message || message;
      if (response.status === 403 && /insufficient authentication scopes/i.test(message)) {
        message = 'Google did not grant Drive file access. Add drive.file under Google Auth Platform → Data Access, reconnect, and approve Drive access.';
      }
    } catch { /* retain status */ }
    throw new Error(message);
  }
  return response;
}

async function ensureDriveFolder(credentials) {
  if (credentials.folderId) return credentials.folderId;
  const query = new URLSearchParams({
    q: `name='${DRIVE_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    spaces: 'drive', fields: 'files(id,name)', pageSize: '100',
  });
  const response = await driveRequest(credentials, `https://www.googleapis.com/drive/v3/files?${query}`);
  const result = await response.json();
  const existing = result.files?.[0];
  if (existing?.id) { credentials.folderId = existing.id; return existing.id; }
  const created = await driveRequest(credentials, 'https://www.googleapis.com/drive/v3/files', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: DRIVE_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
  });
  const folder = await created.json();
  credentials.folderId = folder.id;
  return folder.id;
}

async function withDriveCredentials(workspaceId, callback) {
  const key = workspaceKey(workspaceId);
  const auth = await readDriveAuth();
  const credentials = auth[key];
  if (!credentials) throw new Error('Connect Google Drive for this local account first.');
  const result = await callback(credentials);
  auth[key] = credentials;
  await writeDriveAuth(auth);
  return result;
}

ipcMain.handle('app:getVersion', async () => app.getVersion());

ipcMain.handle('shell:openExternal', async (_event, url) => {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
    throw new Error('Only http(s) URLs can be opened externally.');
  }
  await shell.openExternal(url);
  return { ok: true };
});

function safeNotebookSegment(value) {
  const cleaned = String(value ?? '').normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  if (!cleaned || cleaned === '.' || cleaned === '..') throw new Error('Notebook folder name is invalid.');
  return cleaned;
}

ipcMain.handle('salesNotebook:ensureFolder', async (_event, { code, title }) => {
  const folderName = `${safeNotebookSegment(code)} - ${safeNotebookSegment(title)}`;
  const folderPath = path.join(app.getPath('documents'), SALES_NOTEBOOKS_FOLDER, folderName);
  await fsp.mkdir(folderPath, { recursive: true });
  return { folderPath };
});

ipcMain.handle('salesNotebook:saveArtifact', async (_event, { code, title, filename, bytes }) => {
  const folderName = `${safeNotebookSegment(code)} - ${safeNotebookSegment(title)}`;
  const safeFilename = safeNotebookSegment(filename);
  const folderPath = path.join(app.getPath('documents'), SALES_NOTEBOOKS_FOLDER, folderName);
  await fsp.mkdir(folderPath, { recursive: true });
  const targetPath = path.resolve(folderPath, safeFilename);
  if (!targetPath.startsWith(`${path.resolve(folderPath)}${path.sep}`)) throw new Error('Notebook export path is invalid.');
  const content = Buffer.from(bytes);
  if (content.length > 50 * 1024 * 1024) throw new Error('Notebook export exceeds the 50 MB limit.');
  await fsp.writeFile(targetPath, content);
  return { path: targetPath };
});

ipcMain.handle('drive:status', async (_event, workspaceId) => {
  const auth = await readDriveAuth();
  const credentials = auth[workspaceKey(workspaceId)];
  return { configured: Boolean(process.env.TALLYLEDGER_GOOGLE_DRIVE_CLIENT_ID && process.env.TALLYLEDGER_GOOGLE_DRIVE_CLIENT_SECRET), connected: Boolean(credentials), email: credentials?.email || '' };
});

ipcMain.handle('drive:connect', async (_event, workspaceId) => {
  const key = workspaceKey(workspaceId);
  const credentials = await authorizeGoogleDrive();
  await ensureDriveFolder(credentials);
  const auth = await readDriveAuth();
  auth[key] = credentials;
  await writeDriveAuth(auth);
  return { connected: true, email: credentials.email };
});

ipcMain.handle('drive:disconnect', async (_event, workspaceId) => {
  const key = workspaceKey(workspaceId);
  const auth = await readDriveAuth();
  delete auth[key];
  await writeDriveAuth(auth);
  return { disconnected: true };
});

ipcMain.handle('drive:upload', async (_event, payload) => {
  const { workspaceId, accountName, schemaVersion, exportedAt, bytes } = payload || {};
  const buffer = Buffer.from(bytes || []);
  if (!buffer.length || buffer.length > MAX_DRIVE_BACKUP_BYTES) throw new Error('The backup must be between 1 byte and 100 MB.');
  return withDriveCredentials(workspaceId, async (credentials) => {
    const folderId = await ensureDriveFolder(credentials);
    const stamp = new Date(exportedAt || Date.now()).toISOString().replace(/[:.]/g, '-');
    const safeAccountName = String(accountName || 'workspace').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'workspace';
    const boundary = `tallyledger_${crypto.randomBytes(12).toString('hex')}`;
    const metadata = {
      name: `Inventory-${safeAccountName}-${stamp}.sqlite`, mimeType: 'application/vnd.sqlite3', parents: [folderId],
      appProperties: { workspaceId, schemaVersion: String(schemaVersion), exportedAt: new Date(exportedAt || Date.now()).toISOString() },
    };
    const head = Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/vnd.sqlite3\r\n\r\n`);
    const tail = Buffer.from(`\r\n--${boundary}--`);
    const response = await driveRequest(credentials, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size,appProperties', {
      method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: Buffer.concat([head, buffer, tail]),
    });
    return response.json();
  });
});

ipcMain.handle('drive:list', async (_event, workspaceId) => withDriveCredentials(workspaceId, async (credentials) => {
  const folderId = await ensureDriveFolder(credentials);
  const query = new URLSearchParams({
    q: `'${folderId}' in parents and trashed=false`, spaces: 'drive',
    fields: 'files(id,name,size,modifiedTime,appProperties)', pageSize: '100', orderBy: 'modifiedTime desc',
  });
  const response = await driveRequest(credentials, `https://www.googleapis.com/drive/v3/files?${query}`);
  const result = await response.json();
  return (result.files || []).filter((file) => typeof file.appProperties?.workspaceId === 'string');
}));

ipcMain.handle('drive:download', async (_event, { workspaceId, fileId }) => withDriveCredentials(workspaceId, async (credentials) => {
  const fileUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  const folderId = await ensureDriveFolder(credentials);
  const details = await driveRequest(credentials, `${fileUrl}?fields=id,size,parents,appProperties`);
  const metadata = await details.json();
  const expectedSize = Number(metadata.size || 0);
  if (!Array.isArray(metadata.parents) || !metadata.parents.includes(folderId) || typeof metadata.appProperties?.workspaceId !== 'string') {
    throw new Error('The selected file is not an Inventory backup in this Google Drive folder.');
  }
  if (!expectedSize || expectedSize > MAX_DRIVE_BACKUP_BYTES) throw new Error('The selected Drive backup has an invalid size.');
  const query = new URLSearchParams({ alt: 'media' });
  const response = await driveRequest(credentials, `${fileUrl}?${query}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length !== expectedSize || bytes.length > MAX_DRIVE_BACKUP_BYTES) throw new Error('The selected Drive backup has an invalid size.');
  return { bytes, fileId, sourceWorkspaceId: metadata.appProperties.workspaceId, schemaVersion: Number(metadata.appProperties.schemaVersion || 0) };
}));

if (!hasSingleInstanceLock) app.quit();

app.on('second-instance', () => {
  const [window] = BrowserWindow.getAllWindows();
  if (window) {
    if (window.isMinimized()) window.restore();
    window.focus();
  }
});

// Electron only accepts documented app path names here. Its cache path is
// writable under the system temp directory; GPU cache is Chromium-managed.
app.setPath('cache', path.join(app.getPath('temp'), 'tallyledger-cache'));
if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
  // Dev preview spawns/kills Electron frequently, which can corrupt Chromium's
  // disk cache and trigger net::ERR_CACHE_READ_FAILURE on Vite module loads.
  app.commandLine.appendSwitch('disable-http-cache');
}

function createWindow(rendererUrl) {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    icon: path.join(appRoot, app.isPackaged ? 'dist/app-icon.png' : 'public/app-icon.png'),
    webPreferences: {
      preload: path.join(appRoot, 'electron/preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    window.loadURL(developmentUrl);
  } else {
    window.loadURL(rendererUrl);
  }

  return window;
}

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return;
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    await session.defaultSession.clearCache().catch(() => {});
  }
  let rendererUrl = developmentUrl;
  if (!process.env.ELECTRON_RENDERER_URL) {
    process.env.SQLITE_DB_PATH = path.join(app.getPath('userData'), 'tallyledger.db');
    process.env.LOCAL_ACCOUNT_REGISTRY_PATH = path.join(app.getPath('userData'), 'local-accounts.sqlite');
    const legacyDb = process.env.SQLITE_DB_PATH;
    process.env.LEGACY_WORKSPACE_EXISTED = fs.existsSync(legacyDb) && fs.statSync(legacyDb).size > 0 ? '1' : '0';
    process.env.DATABASE_URL ||= 'postgres://localhost:5432/tallyledger';
    const { startServer } = await import(pathToFileURL(path.join(appRoot, 'server.js')).href);
    localServer = await startServer({ port: 0, host: '127.0.0.1' });
    const address = localServer.address();
    if (!address || typeof address === 'string') throw new Error('Local API server did not provide a TCP address.');
    rendererUrl = `http://127.0.0.1:${address.port}`;
  }
  createWindow(rendererUrl);

  if (app.isPackaged && autoUpdater) {
    autoUpdater.on('error', (error) => {
      console.error('[updater] Update check failed:', error);
    });
    autoUpdater.checkForUpdatesAndNotify().catch((error) => {
      console.error('[updater] Update check failed:', error);
    });
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  if (localServer) localServer.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
