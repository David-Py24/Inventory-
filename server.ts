import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function startServer(options: { port?: number; host?: string; hostedWorkspace?: boolean } = {}) {
  if (options.hostedWorkspace) process.env.VERCEL = '1';
  const { createApp } = await import('./server/app.js');
  const app = createApp({ hostedWorkspace: options.hostedWorkspace });
  const defaultPort = options.hostedWorkspace ? 8082 : 8080;
  const PORT = options.port ?? (Number(process.env.HOSTED_WORKSPACE_PORT || process.env.PORT) || defaultPort);
  const HOST = options.host ?? (options.hostedWorkspace ? '127.0.0.1' : '0.0.0.0');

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
