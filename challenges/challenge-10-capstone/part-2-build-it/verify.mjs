// Checks challenge 10, part 2. Run it from the project folder, with the database and the practice API
// running (docker compose up -d) and your own worker stopped:
//   node --test challenges/challenge-10-capstone/part-2-build-it/verify.mjs
// It runs node tools/check.mjs --capstone and needs every line to pass except demo-script, which is
// part 4's. It takes a few minutes: npm test and the kill test run inside it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { planHistory } from '../plan-history.mjs';

// A test run inside this check must report its own result: without this, Node treats it as part of
// this run (NODE_TEST_CONTEXT) and it always exits 0, even when its tests fail.
const childEnv = { ...process.env };
delete childEnv.NODE_TEST_CONTEXT;
const root = fileURLToPath(new URL('../../../', import.meta.url));

/** A text file as a string, whether it was saved as UTF-8 or UTF-16 (PowerShell 5.1's > writes UTF-16). */
function readText(name) {
  let bytes;
  try { bytes = readFileSync(new URL(name, import.meta.url)); } catch { return ''; }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString('utf16le');
  return bytes.toString('utf8').replace(/^\uFEFF/, '');
}

const run = spawnSync(process.execPath, ['tools/check.mjs', '--capstone'], { env: childEnv, cwd: root, encoding: 'utf8', timeout: 900000 });
const output = `${run.stdout ?? ''}${run.stderr ?? ''}`.replace(/\r/g, '');
const lineOf = (name) => output.split('\n').find((line) => new RegExp(`^(PASS|FAIL) ${name}\\b`).test(line)) ?? '';

test('the setup checks pass (the first lines of node tools/check.mjs)', () => {
  const setup = output.split('\n').filter((line) => /^FAIL /.test(line) && !/^FAIL (npm-test|kill-test|contract-verifier|secret-scan|feature-tests|demo-script|capstone)\b/.test(line));
  assert.deepEqual(setup, [], `a setup check failed. Run node tools/check.mjs and fix the first FAIL line.`);
});

for (const name of ['npm-test', 'kill-test', 'contract-verifier', 'secret-scan', 'feature-tests']) {
  test(`check.mjs: ${name} passes`, () => {
    const line = lineOf(name);
    assert.ok(line.startsWith('PASS'), `${line || `no ${name} line`}\nRun node tools/check.mjs --capstone and read its FAIL lines.`);
  });
}

test('Git shows the feature built after the plan and its first test (best effort, ../plan-history.mjs)', () => {
  const { problems, ready, srcChangedSince } = planHistory(root);
  assert.deepEqual(problems, [], problems.join('\n'));
  assert.ok(srcChangedSince, `src/ is the same as at ${ready?.slice(0, 7)}, where the plan and the first feature test are complete. Commit your feature (step 4). If it was committed before the plan, say so to your mentor.`);
});

test('results.md has no placeholder left', () => {
  const results = readText('results.md');
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
});
