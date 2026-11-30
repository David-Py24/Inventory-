import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { loadHostedTestEnv } from './hosted-test-env.js';

let testEnv: ReturnType<typeof loadHostedTestEnv>;
try {
  testEnv = loadHostedTestEnv();
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Hosted test settings are invalid.');
  process.exit(1);
}

process.env.VERCEL = '1';
const projectionId = createHash('sha256').update(testEnv.workspaceId).digest('hex').slice(0, 16);
process.env.SQLITE_DB_PATH = path.join(os.tmpdir(), `tallyledger-hosted-test-${projectionId}.db`);
if (!process.argv.includes('--dev')) process.argv.push('--dev');
const { startServer } = await import('../server.ts');
const port = Number(process.env.HOSTED_WORKSPACE_PORT) || 8082;
const host = '127.0.0.1';
console.log(`Hosted test workspace: ${testEnv.workspaceId}`);
console.log(`Test database host: ${testEnv.databaseHost}`);
await startServer({ host, port, hostedWorkspace: true });
