// Neon session-level migration locks require a direct connection, not PgBouncer.
const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');

const envFile = path.resolve(__dirname, '../.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required for production migrations.');
  process.exit(1);
}

const url = new URL(process.env.DATABASE_URL);
if (url.hostname.endsWith('.neon.tech')) {
  url.hostname = url.hostname.replace('-pooler.', '.');
}

const result = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], {
  cwd: path.resolve(__dirname, '..'),
  env: { ...process.env, DATABASE_URL: url.toString() },
  stdio: 'inherit',
});
if (result.error) console.error('Unable to start Prisma migrations:', result.error.message);
process.exit(result.status ?? 1);
