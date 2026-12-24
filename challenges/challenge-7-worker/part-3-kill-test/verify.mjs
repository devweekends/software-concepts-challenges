// Checks challenge 7, part 3. Run it from the project folder, with your own worker stopped:
//   node --test challenges/challenge-7-worker/part-3-kill-test/verify.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// A program run inside this check must report its own result, so Node's test context is not passed on.
const childEnv = { ...process.env };
delete childEnv.NODE_TEST_CONTEXT;
delete childEnv.CRASH_AT;
delete childEnv.KILL_SEED;

const root = fileURLToPath(new URL('../../../', import.meta.url));
const results = readFileSync(new URL('results.md', import.meta.url), 'utf8');

test('a seed always picks the same crash point', async () => {
  const { crashPlan, CRASH_POINTS } = await import('../../../worker/crash.js');
  const first = crashPlan({ KILL_SEED: '4711' });
  assert.ok(first, 'KILL_SEED=4711 must give a plan');
  assert.deepEqual(crashPlan({ KILL_SEED: '4711' }), first, 'the same seed must give the same plan');
  assert.ok(CRASH_POINTS.includes(first.point));
  assert.ok([1, 2, 3].includes(first.nth));
  assert.deepEqual(crashPlan({ CRASH_AT: 'after-read' }), { point: 'after-read', nth: 1, seed: null });
});

test('the kill test passes at all four points and for a seeded run', () => {
  const run = spawnSync(process.execPath, ['tools/kill-test.mjs'], { env: childEnv, cwd: root, encoding: 'utf8', timeout: 600000 });
  assert.equal(run.status, 0, `node tools/kill-test.mjs failed. Its output:\n${run.stdout}${run.stderr}`);
  assert.match(run.stdout, /All 5 runs passed/);
});

test('results.md has no placeholder left', () => {
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
  assert.match(results, /KILL_SEED=[0-9]+/, 'paste the kill test output, with its seed');
  assert.match(results, /crash: ending the worker at/, 'paste the crash line of your run by hand');
});

test('drill-7.md is written', () => {
  let drill = '';
  try { drill = readFileSync(new URL('drill-7.md', import.meta.url), 'utf8'); } catch { /* not there */ }
  assert.ok(drill.trim().length > 200, 'write up the drill in drill-7.md, in this folder, from the challenge 2 template');
});
