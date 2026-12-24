// tools/capstone-check.mjs (provided in challenge 10)
// The capstone part of tools/check.mjs. Run it through check.mjs, which checks your setup first:
//   node tools/check.mjs --capstone
// check.mjs runs this part by itself once test/feature/ holds a test file of yours.
//
// Six checks, in this order, each with one PASS or FAIL line:
//   npm-test           npm test: every test of challenges 1 to 9 and yours (the provider tests may skip)
//   kill-test          node tools/kill-test.mjs: the worker killed at the four named points, one charge per job
//   contract-verifier  node tools/verify-contract.mjs against your Errand, started here on port 3003
//   secret-scan        node tools/secret-scan.mjs: no secret in any file Git tracks
//   feature-tests      the tests in test/feature/, your feature (the example file alone does not count)
//   demo-script        node tools/check-demo.mjs --script-only: the seven items, five minutes at most
// Each check runs as its own program, as you would run it, and a FAIL line says what to run to see more.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

export const CHECK_PORT = 3003;
export const EXAMPLE_TEST = 'test/feature/example.test.js';

// A program started from here must report its own result. Without this, a test run started inside a
// test run (NODE_TEST_CONTEXT) is treated as part of it and always exits 0, even when its tests fail.
const childEnv = { ...process.env };
delete childEnv.NODE_TEST_CONTEXT;

/** Runs a command and collects what it prints. On Windows npm is npm.cmd, hence the shell for npm (one string, no list). */
function run(command, args, { timeoutMs = 600000, shell = false } = {}) {
  const result = spawnSync(command, args, { env: childEnv, encoding: 'utf8', timeout: timeoutMs, shell, maxBuffer: 64 * 1024 * 1024 });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.replace(/\r/g, '');
  return { status: result.status, output, timedOut: result.error?.code === 'ETIMEDOUT' };
}

/** The summary numbers of a node:test run: { tests, pass, fail, skipped, ... }. */
export function testCounts(output) {
  const counts = {};
  for (const match of output.matchAll(/^\S*\s*(tests|suites|pass|fail|cancelled|skipped|todo) (\d+)$/gm)) counts[match[1]] = Number(match[2]);
  return counts;
}

/** The names of the failing tests, from the "failing tests" list at the end of a node:test run. */
export function failingTests(output) {
  const at = output.indexOf('failing tests:');
  if (at < 0) return [];
  return [...output.slice(at).matchAll(/^\u2716 (.+?)(?: \([\d.]+ms\))?$/gm)].map((match) => match[1]).filter((name) => name !== 'failing tests:');
}

/** When a whole test file failed to load, the first error line says why (a missing file, a syntax error). */
export function loadError(output, names) {
  if (!names.some((name) => /\.test\.m?js$/.test(name))) return '';
  const line = output.split('\n').find((text) => /^\s*(\w*Error|Error \[|\[Error)/.test(text) || /ENOENT|Cannot find module/.test(text));
  return line ? `\n      ${line.trim().slice(0, 200)}` : '';
}

const countsText = (c) => `tests ${c.tests ?? '?'}, pass ${c.pass ?? '?'}, fail ${c.fail ?? '?'}, skipped ${c.skipped ?? 0}`;
const firstLines = (text, n) => text.split('\n').filter((line) => line.trim() !== '').slice(0, n).map((line) => `      ${line}`).join('\n');

/** Is your own worker running? Its lock file names its process (challenge 7). */
function ownWorker() {
  let lock = null;
  try { lock = JSON.parse(readFileSync('.worker.lock', 'utf8')); } catch { return null; }
  try { if (lock?.pid) { process.kill(lock.pid, 0); return lock.pid; } } catch (err) { if (err.code === 'EPERM') return lock.pid; }
  return null;
}

/** Every test file in test/feature/, as project paths. */
export function featureTests() {
  if (!existsSync('test/feature')) return [];
  return readdirSync('test/feature', { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.test\.(js|mjs)$/.test(entry.name))
    .map((entry) => relative('.', join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .sort();
}

/** Starts your Errand on the check's own port and resolves when it listens, or with null. */
function startErrand() {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['src/server.js'], { env: { ...childEnv, PORT: String(CHECK_PORT), LOG_LEVEL: 'error' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    const timer = setTimeout(() => { child.kill(); resolve({ child: null, output: `${output}\n(no "listening" line after 20 s)` }); }, 20000);
    child.stdout.on('data', (chunk) => { output += chunk; if (output.includes('listening')) { clearTimeout(timer); resolve({ child, output }); } });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('exit', () => { clearTimeout(timer); resolve({ child: null, output }); });
  });
}

/**
 * Runs the six checks. pass(name, note) and fail(name, message) print the lines, as in check.mjs.
 * @returns {Promise<{ passed: number, total: number }>}
 */
export async function runCapstone(pass, fail) {
  let passed = 0;
  const ok = (name, note) => { passed++; pass(name, note); };

  // 1. npm test. Your own worker would take the tests' jobs, so it must not run (challenge 7).
  const worker = ownWorker();
  if (worker) {
    fail('npm-test', `your own worker is running (process ${worker}), and it would take the tests' jobs. Stop it: node worker.js stop`);
  } else {
    const tests = run('npm test', [], { shell: true });
    const counts = testCounts(tests.output);
    if (tests.status === 0 && counts.fail === 0) ok('npm-test', `(${countsText(counts)})`);
    else {
      const names = failingTests(tests.output);
      fail('npm-test', `${tests.timedOut ? 'stopped after 10 minutes. ' : ''}${countsText(counts)}. Run npm test to see each failure.${names.length ? `\n${names.slice(0, 5).map((name) => `      failed: ${name}`).join('\n')}` : `\n${firstLines(tests.output.slice(-1500), 8)}`}${loadError(tests.output, names)}`);
    }
  }

  // 2. The kill test (challenge 7).
  if (!existsSync('tools/kill-test.mjs')) {
    fail('kill-test', 'tools/kill-test.mjs is missing. It comes with challenge 7: node tools/start-challenge.mjs 7');
  } else {
    const kill = run(process.execPath, ['tools/kill-test.mjs']);
    const summary = /All \d+ runs passed[^\n]*|\d+ of \d+ runs failed\.?/.exec(kill.output)?.[0] ?? '';
    if (kill.status === 0) ok('kill-test', `(${summary})`);
    else {
      const failures = kill.output.split('\n').filter((line) => line.startsWith('FAIL')).slice(0, 5).map((line) => `      ${line.trim()}`).join('\n');
      fail('kill-test', `${summary || 'it did not finish'}. Run node tools/kill-test.mjs to see each run.${failures ? `\n${failures}` : `\n${firstLines(kill.output.slice(-1200), 8)}`}`);
    }
  }

  // 3. The contract verifier (challenge 8), against your own Errand on its own port.
  const started = await startErrand();
  if (!started.child) {
    fail('contract-verifier', `your Errand did not start on port ${CHECK_PORT}. Is the port free? Run: PORT=${CHECK_PORT} node src/server.js\n${firstLines(started.output, 6)}`);
  } else {
    const verify = run(process.execPath, ['tools/verify-contract.mjs', `http://127.0.0.1:${CHECK_PORT}`], { timeoutMs: 60000 });
    started.child.kill();
    const lines = verify.output.split('\n').filter((line) => /^(PASS|FAIL) /.test(line));
    const failed = lines.filter((line) => line.startsWith('FAIL'));
    if (verify.status === 0 && failed.length === 0) ok('contract-verifier', `(${lines.length} interaction(s), every consumer's contract kept)`);
    else fail('contract-verifier', `${failed.length} interaction(s) failed. Start Errand, then run node tools/verify-contract.mjs\n${firstLines(verify.output, 8)}`);
  }

  // 4. The secret scan of every tracked file.
  const scan = run(process.execPath, ['tools/secret-scan.mjs'], { timeoutMs: 60000 });
  if (scan.status === 0) ok('secret-scan', `(${/(\d+) tracked files/.exec(scan.output)?.[1] ?? '?'} tracked files)`);
  else fail('secret-scan', `Run node tools/secret-scan.mjs to see each line.\n${firstLines(scan.output, 6)}`);

  // 5. The feature tests. The example file shows the shape and does not count as a feature test.
  const files = featureTests();
  const own = files.filter((file) => file !== EXAMPLE_TEST);
  if (own.length === 0) {
    fail('feature-tests', 'test/feature/ holds no test of your own yet. Write your feature\'s tests there (part 1 of challenge 10); the example file does not count.');
  } else {
    const feature = run(process.execPath, ['--env-file=.env', '--test', ...files]);
    const counts = testCounts(feature.output);
    if (feature.status === 0 && counts.fail === 0 && (counts.pass ?? 0) > 0) ok('feature-tests', `(${own.length} file(s) of yours; ${countsText(counts)})`);
    else {
      const names = failingTests(feature.output);
      fail('feature-tests', `${countsText(counts)}. Run node --env-file=.env --test ${own.join(' ')}${names.length ? `\n${names.slice(0, 5).map((name) => `      failed: ${name}`).join('\n')}` : ''}${loadError(feature.output, names)}`);
    }
  }

  // 6. The demo script (the recording link is checked by part 4 of challenge 10).
  const demo = run(process.execPath, ['tools/check-demo.mjs', '--script-only'], { timeoutMs: 30000 });
  if (demo.status === 0) ok('demo-script', `(${/add up to (\d+:\d\d)/.exec(demo.output)?.[1] ?? '?'} of 5:00)`);
  else fail('demo-script', `Run node tools/check-demo.mjs to see each item.\n${firstLines(demo.output.split('\n').filter((line) => line.startsWith('FAIL')).join('\n'), 7)}`);

  return { passed, total: 6 };
}
