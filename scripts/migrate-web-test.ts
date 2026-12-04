import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { loadHostedTestEnv } from './hosted-test-env.js';

try {
  const testEnv = loadHostedTestEnv();
  console.log(`Applying migrations to hosted test workspace ${testEnv.workspaceId} on ${testEnv.databaseHost}.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Hosted test settings are invalid.');
  process.exit(1);
}

const drizzleCli = path.resolve(process.cwd(), 'node_modules', 'drizzle-kit', 'bin.cjs');
const result = spawnSync(
  process.execPath,
  [drizzleCli, 'migrate', '--config=drizzle.supabase.config.ts'],
  { cwd: process.cwd(), env: process.env, stdio: 'inherit' }
);
if (result.error) {
  console.error('Could not run Drizzle migrations:', result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
