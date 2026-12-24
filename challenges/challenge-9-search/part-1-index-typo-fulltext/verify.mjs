// Checks challenge 9, part 1. Run it from the project folder, with the database running:
//   node --test challenges/challenge-9-search/part-1-index-typo-fulltext/verify.mjs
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
try { process.loadEnvFile(`${root}.env`); } catch { /* no .env file: the database tests say so */ }

/** A text file as a string, whether it was saved as UTF-8 or UTF-16 (PowerShell 5.1's > writes UTF-16). */
function readText(name) {
  let bytes;
  try { bytes = readFileSync(new URL(name, import.meta.url)); } catch { return ''; }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString('utf16le');
  return bytes.toString('utf8').replace(/^\uFEFF/, '');
}

test('the trigram index and the full-text column and index are in the database', async () => {
  assert.ok(process.env.DATABASE_URL, 'DATABASE_URL is not set. Make your .env file first.');
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query("SELECT indexdef FROM pg_indexes WHERE tablename = 'tasks'");
    const defs = rows.map((row) => row.indexdef);
    assert.ok(defs.some((def) => /USING gin \(title gin_trgm_ops\)/.test(def)), 'no GIN index on tasks (title gin_trgm_ops): write it in 011_trigram.sql and run node tools/migrate.mjs (README step 4)');
    assert.ok(defs.some((def) => /USING gin \(search\)/.test(def)), 'no GIN index on tasks (search): write the column and its index in 012_fulltext.sql and run node tools/migrate.mjs (README step 4)');
  } finally {
    await db.end();
  }
});

test('the search tests pass', () => {
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/search.test.js'], { env: childEnv, cwd: root, encoding: 'utf8', timeout: 120000 });
  assert.equal(run.status, 0, `test/search.test.js failed. Did you run node tools/start-challenge.mjs 9? Read the first failure:\n${run.stdout}`);
});

test('every test in test/ passes', () => {
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/**/*.test.js'], { env: childEnv, cwd: root, encoding: 'utf8', timeout: 300000 });
  assert.equal(run.status, 0, `a test in test/ failed. Read the first failure:\n${run.stdout}`);
});

test('results/before.txt holds the plans before the indexes', () => {
  const before = readText('results/before.txt');
  assert.ok(before.length > 0, 'save the output of queries/before.sql in results/before.txt (README step 3)');
  assert.match(before, /Seq Scan on tasks/, 'results/before.txt has no Seq Scan: save it before you run the migrations of step 4');
  assert.match(before, /Execution Time/, 'results/before.txt has no Execution Time: is it the output of EXPLAIN (ANALYZE, BUFFERS)?');
});

test('results/after.txt holds the plans after the indexes', () => {
  const after = readText('results/after.txt');
  assert.ok(after.length > 0, 'save the output of queries/after.sql in results/after.txt (README step 7)');
  assert.match(after, /Bitmap Index Scan on/, 'results/after.txt has no Bitmap Index Scan: run it after the migrations of step 4');
  assert.match(after, /Execution Time/, 'results/after.txt has no Execution Time: is it the output of EXPLAIN (ANALYZE, BUFFERS)?');
});

test('results.md has no placeholder left', () => {
  const results = readText('results.md');
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
});

test('drill-9.md is written', () => {
  const drill = readText('drill-9.md');
  assert.ok(drill.trim().length > 200, 'write up the drill in drill-9.md, in this folder, from the challenge 2 template');
});
