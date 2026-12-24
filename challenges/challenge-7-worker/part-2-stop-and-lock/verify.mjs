// Checks challenge 7, part 2. Run it from the project folder:
//   node --test challenges/challenge-7-worker/part-2-stop-and-lock/verify.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// A test run inside this check must report its own result: without this, Node treats it as part of
// this run (NODE_TEST_CONTEXT) and it always exits 0, even when its tests fail.
const childEnv = { ...process.env };
delete childEnv.NODE_TEST_CONTEXT;

const root = fileURLToPath(new URL('../../../', import.meta.url));
const results = readFileSync(new URL('results.md', import.meta.url), 'utf8');

test('isRunning tells a live process from one that has ended', async () => {
  const { isRunning } = await import('../../../worker/lock.js');
  assert.equal(isRunning(process.pid), true, 'this process is running');
  const ended = spawnSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' });
  assert.equal(isRunning(Number(ended.stdout.trim())), false, 'a process that has ended is not running');
  assert.equal(isRunning(Number.NaN), false, 'a lock file with no pid is not running');
});

test('.gitignore keeps the lock file out of Git', () => {
  let ignore = '';
  try { ignore = readFileSync(`${root}.gitignore`, 'utf8'); } catch { /* no .gitignore */ }
  assert.ok(ignore.split(/\r?\n/).some((line) => line.trim().startsWith('.worker.lock')), 'add .worker.lock* to .gitignore (part 1, step 1)');
});

test('the worker process tests pass: lock, stale lock, stop request, cancel', () => {
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/worker-process.test.js'], { env: childEnv, cwd: root, encoding: 'utf8', timeout: 300000 });
  assert.equal(run.status, 0, `test/worker-process.test.js failed. Read the first failure:\n${run.stdout}`);
});

test('results.md has no placeholder left', () => {
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
  assert.match(results, /already running/, 'paste the answer of the second start');
  assert.match(results, /stale/i, "paste what status said about the dead worker's lock");
});
