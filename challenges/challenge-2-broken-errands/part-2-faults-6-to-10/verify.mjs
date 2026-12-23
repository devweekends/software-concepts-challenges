// Checks challenge 2, part 2 (faults 6 to 10). Run it from the project folder:
//   node --test challenges/challenge-2-broken-errands/part-2-faults-6-to-10/verify.mjs
// For each fault it runs node tools/fault.mjs check <n>: the copy works again and your write-up is filled in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const results = readFileSync(new URL('results.md', import.meta.url), 'utf8');

for (const n of [6, 7, 8, 9, 10]) {
  test(`fault ${n} is fixed and written up`, () => {
    const run = spawnSync(process.execPath, ['tools/fault.mjs', 'check', String(n)], { cwd: root, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stdout + run.stderr);
  });
}

test('results.md has the minutes for every fault', () => {
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here>. Fill in the minutes table.');
});
