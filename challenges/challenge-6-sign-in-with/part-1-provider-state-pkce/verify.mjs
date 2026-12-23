// Checks challenge 6, part 1. Run it from the project folder, with the provider running:
//   docker compose --profile auth up -d
//   node --test challenges/challenge-6-sign-in-with/part-1-provider-state-pkce/verify.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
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
process.env.OIDC_ISSUER ??= 'http://localhost:8080/errand';
process.env.OIDC_CLIENT_ID ??= 'errand';
process.env.OIDC_REDIRECT_URI ??= 'http://127.0.0.1:3000/auth/provider/callback';
const ISSUER = process.env.OIDC_ISSUER;

test('the provider is running', async () => {
  const alive = await fetch(new URL('/isalive', ISSUER), { signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false);
  assert.ok(alive, `the provider does not answer at ${new URL('/isalive', ISSUER).href}. Start it: docker compose --profile auth up -d`);
});

test('the sign-in address carries state, nonce and an S256 challenge of the verifier', async () => {
  const { beginSignIn } = await import('../../../src/auth/provider.js');
  const { url, state, nonce, verifier } = await beginSignIn();
  const p = url.searchParams;
  assert.equal(p.get('state'), state);
  assert.ok(nonce, 'beginSignIn must make a nonce');
  assert.equal(p.get('nonce'), nonce, 'the nonce must go to the provider, which copies it into the ID token');
  assert.match(verifier, /^[A-Za-z0-9._~-]{43,128}$/, 'a PKCE verifier is 43 to 128 unreserved characters');
  assert.equal(p.get('code_challenge_method'), 'S256');
  assert.equal(p.get('code_challenge'), createHash('sha256').update(verifier).digest('base64url'),
    'the challenge must be the base64url SHA-256 of the verifier');
  assert.ok(!url.href.includes(verifier), 'the verifier itself must never go to the provider in the address');
});

test('migration 007 ran, with the unique index on (issuer, subject)', async () => {
  assert.ok(process.env.DATABASE_URL, 'DATABASE_URL is not set. Make your .env file first.');
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000 });
  await client.connect();
  try {
    const table = (await client.query("SELECT to_regclass('provider_identities') AS t")).rows[0].t;
    assert.ok(table, 'there is no provider_identities table. Did you run node tools/start-challenge.mjs 6 and node tools/migrate.mjs?');
    const unique = (await client.query(`
      SELECT string_agg(a.attname, ',' ORDER BY k.n) AS columns
        FROM pg_index i
        CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(attnum, n)
        JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
       WHERE i.indrelid = 'provider_identities'::regclass AND i.indisunique
       GROUP BY i.indexrelid`)).rows.map((row) => row.columns);
    assert.ok(unique.includes('issuer,subject'),
      'provider_identities has no UNIQUE index on (issuer, subject). If 007 already ran, add it in 008.');
  } finally { await client.end(); }
});

test('the provider sign-in tests pass, none skipped', () => {
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/provider-sign-in.test.js'], { env: childEnv, cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, `test/provider-sign-in.test.js failed. Did you run node tools/start-challenge.mjs 6? Read the first failure:\n${run.stdout}`);
  assert.match(run.stdout, /(ℹ|#) skipped 0\b/, 'some tests were skipped: is the provider running? docker compose --profile auth up -d');
});

test('every test in test/ passes', () => {
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/**/*.test.js'], { env: childEnv, cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, `a test in test/ failed. Read the first failure:\n${run.stdout}`);
});

test('results.md has no placeholder left', () => {
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
  assert.match(results, /\/auth\/provider\/callback\?code=/, 'paste the addresses of one sign-in, with the callback');
  assert.match(results, /"iss"/, 'paste the claims of your ID token');
  assert.match(results, /invalid_grant/, "paste the provider's answer to a code without the verifier");
  assert.match(results, /unknown state/, 'paste what the drill copy showed');
});
