// Checks challenge 5, part 1. Run it from the project folder:
//   node --test challenges/challenge-5-sign-in/part-1-accounts-sessions-owner-checks/verify.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

// A test run inside this check must report its own result: without this, Node treats it as part of
// this run (NODE_TEST_CONTEXT) and it always exits 0, even when its tests fail.
const childEnv = { ...process.env };
delete childEnv.NODE_TEST_CONTEXT;

const root = fileURLToPath(new URL('../../../', import.meta.url));
const results = readFileSync(new URL('results.md', import.meta.url), 'utf8');
try { process.loadEnvFile(`${root}.env`); } catch { /* no .env file: the database test says so */ }
// A smaller scrypt cost keeps this check fast. Each stored hash names its own cost.
process.env.PASSWORD_SCRYPT_N = '16384';

test('authorize follows the rules of code exercise 5.6', async () => {
  const { authorize } = await import('../../../src/auth/authorize.js');
  const owner = { id: 41 };
  const task = { id: 7, ownerId: '41' };
  for (const action of ['read', 'update', 'delete', 'generate']) {
    assert.deepEqual(authorize(owner, action, task), { ok: true }, `the owner may ${action} (ids 41 and '41' are the same user)`);
  }
  assert.equal(authorize(null, 'read', task).status, 401, 'no user: 401');
  assert.equal(authorize(owner, 'read', null).status, 404, 'no task: 404');
  assert.equal(authorize(owner, 'share', task).status, 400, 'an unknown action: 400');
  assert.deepEqual(authorize({ id: 42 }, 'read', task), authorize({ id: 42 }, 'read', null), "another user's task must get exactly the answer of a missing task");
  assert.equal(authorize({ id: 42 }, 'read', task, { hideExistence: false }).status, 403, 'hideExistence: false gives 403');
});

test('passwords are stored as salted scrypt hashes and checked again', async () => {
  const { hashPassword, verifyPassword } = await import('../../../src/auth/passwords.js');
  const password = 'a throwaway password ';
  const first = await hashPassword(password);
  const second = await hashPassword(password);
  assert.match(first, /^\$scrypt\$N=16384,r=8,p=1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/, 'the stored string should look like the one in migration 001');
  assert.notEqual(first, second, 'the same password twice gave the same string: make a new random salt each time');
  assert.equal(await verifyPassword(password, first), true, 'the right password must check');
  assert.equal(await verifyPassword(password.trim(), first), false, 'a password must be checked exactly as typed (here without its last space)');
  assert.equal(await verifyPassword('another password', first), false, 'a wrong password must not check');
});

test('the session cookie has the flags, and Secure only with COOKIE_SECURE=true', async () => {
  const { sessionCookie, clearedSessionCookie } = await import('../../../src/auth/sessions.js');
  const token = 'A'.repeat(43);
  delete process.env.COOKIE_SECURE;
  assert.equal(sessionCookie(token), `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`);
  assert.equal(clearedSessionCookie(), 'sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  process.env.COOKIE_SECURE = 'true';
  try {
    assert.equal(sessionCookie(token), `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800; Secure`);
  } finally { delete process.env.COOKIE_SECURE; }
});

test('the sessions table exists, and usage has an index on (owner_id, created_at)', async () => {
  assert.ok(process.env.DATABASE_URL, 'DATABASE_URL is not set. Make your .env file first.');
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000 });
  await client.connect();
  try {
    const sessions = (await client.query("SELECT to_regclass('sessions') AS t")).rows[0].t;
    assert.ok(sessions, 'there is no sessions table. Did you run node tools/start-challenge.mjs 5 and node tools/migrate.mjs?');
    // The columns of every index on usage, in index order, such as "owner_id,created_at".
    const indexes = (await client.query(`
      SELECT string_agg(a.attname, ',' ORDER BY k.n) AS columns
        FROM pg_index i
        CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(attnum, n)
        JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
       WHERE i.indrelid = 'usage'::regclass
       GROUP BY i.indexrelid`)).rows.map((row) => row.columns);
    assert.ok(indexes.some((columns) => columns.startsWith('owner_id,created_at')),
      `usage has no index on (owner_id, created_at); its indexes are on: ${indexes.join(' | ')}. If 005 already ran, add the index in 006.`);
  } finally { await client.end(); }
});

test('the sign-in tests pass', () => {
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/auth.test.js'], { env: childEnv, cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, `test/auth.test.js failed. Did you run node tools/start-challenge.mjs 5? Read the first failure:\n${run.stdout}`);
});

test('every test in test/ passes, the older ones now signed in', () => {
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/**/*.test.js'], { env: childEnv, cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, `a test in test/ failed. The older tests must sign in now (step 12 of the README). Read the first failure:\n${run.stdout}`);
});

test('results.md has no placeholder left', () => {
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
  assert.match(results, /Set-Cookie: sid=[^\s;]+; Path=\/; HttpOnly; SameSite=Lax/i, 'paste the Set-Cookie header of your sign-in');
  assert.match(results, /429/, 'paste the 429 answer of the daily limit');
});
