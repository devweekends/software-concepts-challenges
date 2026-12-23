// Checks challenge 2, warm-up 1. Run it from the project folder:
//   node --test challenges/challenge-2-broken-errands/warmup-1-debugger/verify.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// A test run inside this check must report its own result: without this, Node treats it as part of
// this run (NODE_TEST_CONTEXT) and it always exits 0, even when its tests fail.
const childEnv = { ...process.env };
delete childEnv.NODE_TEST_CONTEXT;

const here = fileURLToPath(new URL('.', import.meta.url));
const results = readFileSync(new URL('results.md', import.meta.url), 'utf8');

test('the usage report test passes', () => {
  const run = spawnSync(process.execPath, ['--test', `${here}usage-report.check.js`], { env: childEnv, encoding: 'utf8' });
  assert.equal(run.status, 0, `usage-report.check.js still fails. Read the first failure:\n${run.stdout}`);
});

test('calls.json is unchanged: the fix is in the code, not in the data', () => {
  const calls = JSON.parse(readFileSync(new URL('calls.json', import.meta.url), 'utf8'));
  assert.equal(calls.length, 12, 'calls.json should still hold twelve calls');
  assert.equal(calls[6].credits, '40', 'the seventh call still has its credits as the text "40". Fix the code so it copes with data like this');
});

test('results.md has no placeholder left', () => {
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line. Paste your own output there.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
});

test('results.md shows the inspector on 127.0.0.1 only', () => {
  assert.ok(/127\.0\.0\.1\s+9229|127\.0\.0\.1:9229|localhost:9229/.test(results), 'paste the output that shows the inspector listening on 127.0.0.1 port 9229');
  assert.ok(!/0\.0\.0\.0\s+9229|0\.0\.0\.0:9229|\*:9229/.test(results), 'the inspector listened on every network. Start it with plain --inspect, which means 127.0.0.1');
});
