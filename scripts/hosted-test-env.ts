import path from 'node:path';
import dotenv from 'dotenv';

export function loadHostedTestEnv(): { workspaceId: string; databaseHost: string } {
  const envPath = path.resolve(process.cwd(), '.env.hosted-test');
  const loaded = dotenv.config({ path: envPath, override: true });
  if (loaded.error) {
    throw new Error('Missing .env.hosted-test. Copy .env.hosted-test.example and fill in test-only values.');
  }

  const required = ['SUPABASE_DATABASE_URL', 'JWT_SECRET', 'INITIAL_ADMIN_EMAIL', 'CLOUD_BACKUP_TOKEN', 'CLOUD_BACKUP_WORKSPACE_ID'];
  const missing = required.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) throw new Error(`Missing hosted test settings: ${missing.join(', ')}`);

  const databaseUrl = process.env.SUPABASE_DATABASE_URL!.trim();
  const secretValues = [databaseUrl, process.env.JWT_SECRET!, process.env.CLOUD_BACKUP_TOKEN!];
  if (secretValues.some((value) => /\[TEST-|REPLACE_WITH|YOUR-DATABASE/i.test(value))) {
    throw new Error('Replace all example placeholders in .env.hosted-test with real test-project values.');
  }

  let parsedDatabaseUrl: URL;
  try {
    parsedDatabaseUrl = new URL(databaseUrl);
  } catch {
    throw new Error('SUPABASE_DATABASE_URL is not a valid URL. Copy the Session Pooler connection string from the Supabase test project.');
  }
  if (!['postgres:', 'postgresql:'].includes(parsedDatabaseUrl.protocol)) {
    throw new Error('SUPABASE_DATABASE_URL must use the postgresql:// scheme.');
  }

  const workspaceId = process.env.CLOUD_BACKUP_WORKSPACE_ID!.trim();
  if (!workspaceId.startsWith('local-test-')) {
    throw new Error('For safety, CLOUD_BACKUP_WORKSPACE_ID must start with "local-test-".');
  }
  if (Buffer.byteLength(process.env.JWT_SECRET!, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters.');
  }
  if (Buffer.byteLength(process.env.CLOUD_BACKUP_TOKEN!, 'utf8') < 32) {
    throw new Error('CLOUD_BACKUP_TOKEN must be at least 32 characters.');
  }
  if (!process.env.INITIAL_ADMIN_EMAIL!.includes('@')) {
    throw new Error('INITIAL_ADMIN_EMAIL must be a test email address.');
  }

  return { workspaceId, databaseHost: parsedDatabaseUrl.hostname };
}
