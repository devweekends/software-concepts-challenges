// Checks challenge 4, part 1. Run it from the project folder:
//   node --test challenges/challenge-4-async-and-webhook/part-1-accept-verify-retry/verify.mjs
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

test('nextDelayMs follows the backoff rule', async () => {
  const { nextDelayMs } = await import('../../../src/backoff.js');
  const options = { baseMs: 1000, capMs: 8000 };
  assert.equal(nextDelayMs(0, options, () => 0.5), 500, 'attempt 0, random 0.5: half of 1000');
  assert.equal(nextDelayMs(2, options, () => 0.5), 2000, 'attempt 2: the ceiling is 4000');
  assert.equal(nextDelayMs(10, options, () => 0.5), 4000, 'a large attempt stays under the cap of 8000');
  assert.equal(nextDelayMs(0, { ...options, retryAfterSeconds: 7 }, () => 0.5), 7000, 'Retry-After: 7 means at least 7000');
  assert.throws(() => nextDelayMs(-1, options, () => 0.5), RangeError);
});

test('verifyWebhook accepts a good signature and refuses the bad ones', async () => {
  const { createHmac } = await import('node:crypto');
  const { verifyWebhook } = await import('../../../src/webhooks/verify.js');
  const secret = 'whsec_verify';
  const now = 1_800_000_000;
  const body = Buffer.from('{\n  "type": "job.completed"\n}');
  const sign = (id, ts, raw) => `v1=${createHmac('sha256', secret).update(`${id}.${ts}.${raw}`).digest('hex')}`;
  const good = { id: 'msg_1', timestamp: String(now), signature: sign('msg_1', now, body), rawBody: body, secret, nowSeconds: now };
  assert.deepEqual(verifyWebhook(good), { ok: true });
  assert.deepEqual(verifyWebhook({ ...good, rawBody: Buffer.from('{"type":"job.completed"}') }), { ok: false, reason: 'bad-signature' }, 'the same JSON with other spacing must fail');
  assert.deepEqual(verifyWebhook({ ...good, signature: 'v1=abc' }), { ok: false, reason: 'bad-signature' }, 'a short signature must fail, not throw');
  assert.deepEqual(verifyWebhook({ ...good, nowSeconds: now + 301 }), { ok: false, reason: 'timestamp-too-old' });
  assert.deepEqual(verifyWebhook({ ...good, nowSeconds: now - 301 }), { ok: false, reason: 'timestamp-in-future' });
  assert.deepEqual(verifyWebhook({ ...good, timestamp: 'soon' }), { ok: false, reason: 'bad-timestamp' });
  assert.deepEqual(verifyWebhook({ ...good, id: undefined }), { ok: false, reason: 'missing-headers' });
});

test('delivery_id is the primary key of webhook_deliveries', async () => {
  assert.ok(process.env.DATABASE_URL, 'DATABASE_URL is not set. Make your .env file first.');
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000 });
  await client.connect();
  try {
    const key = (await client.query(
      "SELECT 1 FROM pg_constraint WHERE conrelid = 'webhook_deliveries'::regclass AND contype = 'p'",
    )).rows.length;
    assert.equal(key, 1, 'webhook_deliveries has no primary key. If 003 already ran, add it with a new migration (004)');
  } finally { await client.end(); }
});

test('the async Generate tests pass', () => {
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/async-generate.test.js'], { env: childEnv, cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, `test/async-generate.test.js failed. Did you run node tools/start-challenge.mjs 4? Read the first failure:\n${run.stdout}`);
});

test('results.md has no placeholder left', () => {
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
  assert.match(results, /"status":\s*401/, 'paste the delivery log from drill 4: it shows the 401 answers');
});
