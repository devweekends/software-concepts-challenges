// tools/temp-db.mjs (provided in challenge 7)
// A throwaway database for the worker's tests and the kill test. The worker claims every waiting job in
// its database, so it must never share one with other tests that run at the same time, or with your own
// Errand. This makes a new, empty database in the same Postgres (errand_tmp_<random>), applies every
// migration to it, and drops it again at the end.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import pg from 'pg';

/**
 * @param {string} [baseUrl]  the address of your own database, from DATABASE_URL
 * @returns {Promise<{ url: string, name: string, drop: () => Promise<void> }>}
 */
export async function createTempDatabase(baseUrl = process.env.DATABASE_URL) {
  if (!baseUrl) throw new Error('DATABASE_URL is not set. Make your .env file first.');
  const name = `errand_tmp_${randomBytes(4).toString('hex')}`;
  const admin = new pg.Client({ connectionString: baseUrl });
  await admin.connect();
  try { await admin.query(`CREATE DATABASE ${name}`); } finally { await admin.end(); }
  const url = new URL(baseUrl);
  url.pathname = `/${name}`;
  const migrated = spawnSync(process.execPath, ['tools/migrate.mjs'], { env: { ...process.env, DATABASE_URL: url.href }, encoding: 'utf8' });
  if (migrated.status !== 0) {
    await dropDatabase(baseUrl, name);
    throw new Error(`the migrations failed on ${name}:\n${migrated.stdout}${migrated.stderr}`);
  }
  return { url: url.href, name, drop: () => dropDatabase(baseUrl, name) };
}

async function dropDatabase(baseUrl, name) {
  const admin = new pg.Client({ connectionString: baseUrl });
  await admin.connect();
  try { await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`); } finally { await admin.end(); }
}
