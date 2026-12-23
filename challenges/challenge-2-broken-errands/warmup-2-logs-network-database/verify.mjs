// Checks challenge 2, warm-up 2. Run it from the project folder:
//   node --test challenges/challenge-2-broken-errands/warmup-2-logs-network-database/verify.mjs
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

test('the log tests pass', () => {
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'challenges/challenge-2-broken-errands/warmup-2-logs-network-database/log.check.js'], { env: childEnv, cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, `log.check.js fails. Read the first failure:\n${run.stdout}`);
});

test('results.md has no placeholder left', () => {
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line. Paste your own output there.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
});

test('results.md shows a log line, a refused request, curl -v and psql', () => {
  assert.match(results, /"requestId":"r-[0-9a-f]{6}"/, 'paste log lines that carry a requestId');
  assert.match(results, /"status":400/, 'paste the router line of the refused task: it has "status":400');
  assert.match(results, /^> GET /m, 'paste the output of curl.exe -v: the lines that start with > are what curl sent');
  assert.match(results, /Database\s+\|\s+\w+|You are connected to database/, 'paste the output of \\conninfo');
});
