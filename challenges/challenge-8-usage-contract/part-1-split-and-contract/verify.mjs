// Checks challenge 8, part 1. Run it from the project folder, with the database running:
//   node --test challenges/challenge-8-usage-contract/part-1-split-and-contract/verify.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

// A test run inside this check must report its own result: without this, Node treats it as part of
// this run (NODE_TEST_CONTEXT) and it always exits 0, even when its tests fail.
const childEnv = { ...process.env };
delete childEnv.NODE_TEST_CONTEXT;

const root = fileURLToPath(new URL('../../../', import.meta.url));
const results = readFileSync(new URL('results.md', import.meta.url), 'utf8');
try { process.loadEnvFile(`${root}.env`); } catch { /* no .env file: the database tests say so */ }

test('only src/usage/ touches the usage table', () => {
  const files = [
    ...readdirSync(`${root}src`, { recursive: true }).map((name) => `src/${name}`),
    ...readdirSync(`${root}worker`, { recursive: true }).map((name) => `worker/${name}`),
    'worker.js',
  ].map((name) => name.replaceAll('\\', '/')).filter((name) => name.endsWith('.js') && !name.startsWith('src/usage/'));
  const offenders = files.filter((name) => /\b(FROM|INTO|UPDATE|JOIN)\s+usage\b/i.test(readFileSync(`${root}${name}`, 'utf8')));
  assert.deepEqual(offenders, [], `these files still hold SQL on the usage table: ${offenders.join(', ')}. Move them to src/usage/ (README step 5).`);
});

test('the usage contract tests pass', () => {
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/usage-contract.test.js'], { env: childEnv, cwd: root, encoding: 'utf8', timeout: 120000 });
  assert.equal(run.status, 0, `test/usage-contract.test.js failed. Did you run node tools/start-challenge.mjs 8? Read the first failure:\n${run.stdout}`);
});

test("every consumer's contract test passes against your Errand", async () => {
  assert.ok(process.env.DATABASE_URL, 'DATABASE_URL is not set. Make your .env file first.');
  const { startServer } = await import('../../../src/server.js');
  const { server, base } = await startServer(0);
  try {
    // The verifier runs as its own program while this one answers its requests, so it must not block.
    const { stdout } = await promisify(execFile)(process.execPath, ['tools/verify-contract.mjs', base], { env: childEnv, cwd: root, timeout: 60000 })
      .catch((err) => ({ stdout: `${err.stdout ?? ''}${err.stderr ?? err.message}`, failed: true }));
    assert.match(stdout, /RESULT: the provider keeps every consumer's contract/, `node tools/verify-contract.mjs failed:\n${stdout}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('every test in test/ passes', () => {
  const run = spawnSync(process.execPath, ['--env-file=.env', '--test', 'test/**/*.test.js'], { env: childEnv, cwd: root, encoding: 'utf8', timeout: 300000 });
  assert.equal(run.status, 0, `a test in test/ failed. Read the first failure:\n${run.stdout}`);
});

test('results.md has no placeholder left', () => {
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
  assert.match(results, /PASS dashboard/, 'paste the output of node tools/verify-contract.mjs, passing');
  assert.match(results, /- \$\.credits/, 'paste the failing output after the rename, with its - $.credits line');
  assert.match(results, /BREAKING/, 'paste what node tools/compare-schemas.mjs said about the rename');
  assert.match(results, /\$\.timeZone/, 'paste what the drill showed');
});

test('drill-8.md is written', () => {
  let drill = '';
  try { drill = readFileSync(new URL('drill-8.md', import.meta.url), 'utf8'); } catch { /* not there */ }
  assert.ok(drill.trim().length > 200, 'write up the drill in drill-8.md, in this folder, from the challenge 2 template');
});
