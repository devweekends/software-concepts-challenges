// Checks challenge 10, part 4. Run it from the project folder:
//   node --test challenges/challenge-10-capstone/part-4-demo/verify.mjs
// The recording itself is read by your mentor; this checks the script, the link and the written answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// A check run inside this one must report its own result (NODE_TEST_CONTEXT would hide it).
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

test('the demo script covers the seven items in five minutes or less, and DEMO.md holds the link', () => {
  const run = spawnSync(process.execPath, ['tools/check-demo.mjs'], { env: childEnv, cwd: root, encoding: 'utf8', timeout: 30000 });
  const failures = `${run.stdout ?? ''}`.split('\n').filter((line) => line.startsWith('FAIL'));
  assert.equal(run.status, 0, `node tools/check-demo.mjs failed:\n${failures.join('\n')}`);
});

test('DEFENCE.md holds the question and your answer', () => {
  const text = readText('DEFENCE.md');
  assert.ok(text.length > 0, 'DEFENCE.md is missing from this folder');
  assert.ok(!text.includes('<write here>'), 'DEFENCE.md still has a <write here> line.');
  const answer = text.split('## My answer')[1] ?? '';
  assert.ok(answer.split(/\s+/).filter(Boolean).length >= 30 || /https?:\/\//.test(answer), 'the answer is short: write it in your own words (at least a few sentences), or link your voice note or diagram.');
});

test('results.md has no placeholder left', () => {
  const results = readText('results.md');
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
});
