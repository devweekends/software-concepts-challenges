// Checks challenge 7, part 1. Run it from the project folder:
//   node --test challenges/challenge-7-worker/part-1-loop/verify.mjs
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

test('migration 009 ran, with the primary key on job_steps (job_id, step)', async () => {
  assert.ok(process.env.DATABASE_URL, 'DATABASE_URL is not set. Make your .env file first.');
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000 });
  await client.connect();
  try {
    const table = (await client.query("SELECT to_regclass('job_steps') AS t")).rows[0].t;
    assert.ok(table, 'there is no job_steps table. Did you run node tools/start-challenge.mjs 7 and node tools/migrate.mjs?');
    const key = (await client.query(`
      SELECT string_agg(a.attname, ',' ORDER BY k.n) AS columns
        FROM pg_constraint c
        CROSS JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS k(attnum, n)
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
       WHERE c.conrelid = 'job_steps'::regclass AND c.contype = 'p'
       GROUP BY c.oid`)).rows.map((row) => row.columns);
    assert.deepEqual(key, ['job_id,step'], 'job_steps has no primary key on (job_id, step). If 009 already ran, add it in 010.');
  } finally { await client.end(); }
});

test('Generate writes a queued job for the worker', () => {
  const source = readFileSync(`${root}src/services/generations.js`, 'utf8');
  assert.match(source, /insertGenerationWithJob\(/, 'requestGeneration should call insertGenerationWithJob (step 4 of the README)');
  const asyncTest = readFileSync(`${root}test/async-generate.test.js`, 'utf8');
  assert.match(asyncTest, /process\.env\.GENERATE_WITH = 'timer'/, "test/async-generate.test.js should set GENERATE_WITH = 'timer' in before() (step 4)");
});

test('the worker loop tests pass', () => {
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/worker.test.js'], { env: childEnv, cwd: root, encoding: 'utf8', timeout: 120000 });
  assert.equal(run.status, 0, `test/worker.test.js failed. Did you run node tools/start-challenge.mjs 7? Read the first failure:\n${run.stdout}`);
});

test("challenge 4's tests still pass, with the timer", () => {
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/async-generate.test.js'], { env: childEnv, cwd: root, encoding: 'utf8', timeout: 120000 });
  assert.equal(run.status, 0, `test/async-generate.test.js failed. Does its before() set GENERATE_WITH? Read the first failure:\n${run.stdout}`);
});

test('results.md has no placeholder left', () => {
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
  assert.match(results, /job-[0-9]+:generate/, 'paste the worker log of one job: it shows the key, job-<id>:generate');
});
