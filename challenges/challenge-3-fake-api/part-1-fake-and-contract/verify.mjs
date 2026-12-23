// Checks challenge 3, part 1. Run it from the project folder:
//   node --test challenges/challenge-3-fake-api/part-1-fake-and-contract/verify.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startFakeModelApi } from '../../../fake/model-api.js';

// A test run inside this check must report its own result: without this, Node treats it as part of
// this run (NODE_TEST_CONTEXT) and it always exits 0, even when its tests fail.
const childEnv = { ...process.env };
delete childEnv.NODE_TEST_CONTEXT;

const root = fileURLToPath(new URL('../../../', import.meta.url));
const results = readFileSync(new URL('results.md', import.meta.url), 'utf8');
const call = (fake, mode, key) => fetch(`${fake.url}/v1/generate`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${fake.key}`, 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
  body: JSON.stringify({ prompt: `verify: ${mode}` }),
});

test('the fake answers at once in normal mode and records the charge', async () => {
  const fake = await startFakeModelApi();
  try {
    const response = await call(fake, 'normal');
    assert.equal(response.status, 200);
    assert.equal(fake.calls().at(-1).charged, 40);
  } finally { await fake.close(); }
});

test('the fake has the modes error, rate-limited and slow', async () => {
  const fake = await startFakeModelApi({ slowMs: 300 });
  try {
    fake.setMode('error');
    assert.equal((await call(fake, 'error')).status, 500, 'in error mode the fake should answer 500');
    fake.setMode('rate-limited');
    const limited = await call(fake, 'rate-limited');
    assert.equal(limited.status, 429, 'in rate-limited mode the fake should answer 429');
    assert.equal(limited.headers.get('retry-after'), '30', 'a 429 should carry the header Retry-After: 30');
    assert.ok(fake.calls().every((c) => c.charged === 0), 'a 500 or a 429 must not charge');
    fake.setMode('slow');
    const started = Date.now();
    assert.equal((await call(fake, 'slow')).status, 200);
    assert.ok(Date.now() - started >= 280, 'in slow mode the fake should wait slowMs before it answers');
  } finally { await fake.close(); }
});

test('the same Idempotency-Key gets the same answer and one charge', async () => {
  const fake = await startFakeModelApi();
  try {
    const first = await (await call(fake, 'idem', 'task-7:generate')).json();
    const again = await call(fake, 'idem', 'task-7:generate');
    assert.equal(again.headers.get('idempotency-replayed'), 'true', 'a repeat should carry Idempotency-Replayed: true');
    assert.equal((await again.json()).id, first.id, 'a repeat should get the same answer');
    assert.equal(fake.calls().reduce((sum, c) => sum + c.charged, 0), 40, 'two calls with one key should be charged once');
  } finally { await fake.close(); }
});

test('the fake keeps the contract', async () => {
  const fake = await startFakeModelApi();
  try {
    // The fake runs inside this process, so the check must run without blocking it (no spawnSync).
    const run = await promisify(execFile)(process.execPath, ['tools/contract-check.mjs', fake.url, fake.key], { env: childEnv, cwd: root, encoding: 'utf8' })
      .catch((err) => err);
    assert.equal(run.code ?? 0, 0, run.stdout);
  } finally { await fake.close(); }
});

test('the service calls the client through practiceClient, so a test can swap it', () => {
  const service = readFileSync(`${root}src/services/tasks.js`, 'utf8');
  assert.match(service, /practiceClient\.generate\(/, 'src/services/tasks.js should call practiceClient.generate(...)');
});

test('the Generate tests use the fake and pass', () => {
  const source = readFileSync(`${root}test/generate.test.js`, 'utf8');
  assert.match(source, /startFakeModelApi/, 'test/generate.test.js should start the fake in before()');
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/generate.test.js'], { env: childEnv, cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, `test/generate.test.js failed:\n${run.stdout}`);
});

test('your two unit tests are written and pass', () => {
  const source = readFileSync(`${root}test/generate-unit.test.js`, 'utf8');
  assert.ok(!/todo:/.test(source), 'test/generate-unit.test.js still has a { todo: ... }. Write the test, then delete the todo part');
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/generate-unit.test.js'], { env: childEnv, cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, `test/generate-unit.test.js failed:\n${run.stdout}`);
});

test('results.md has no placeholder left and shows both contract checks', () => {
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
  assert.ok((results.match(/RESULT: the API keeps the contract/g) ?? []).length >= 2, 'paste the contract check against the fake AND against the practice API');
});
