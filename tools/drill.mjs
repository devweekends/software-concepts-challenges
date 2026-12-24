// tools/drill.mjs
// Fault drills.
//   node tools/drill.mjs 1     starts a second copy of Errand, with one fault in its code, on port 3001.
//                              The code of the copy is in drill-1/. Your own Errand is not touched.
//                              Press Ctrl+C to stop it.
//   node tools/drill.mjs 3     runs a teammate's test file in drill-3/. One test in it fails.
//   node tools/drill.mjs 3 --only "<test name>"   runs just that one test.
//   node tools/drill.mjs 4     starts a copy of Errand on port 3001 and its own practice API on port 4011,
//                              which sends its webhooks to that copy. Press Ctrl+C to stop both.
//   node tools/drill.mjs 5     starts a copy of Errand on port 3001 with the inspector open on 127.0.0.1:9229,
//                              so the VS Code debugger can attach to it. Press Ctrl+C to stop it.
//   node tools/drill.mjs 6     starts a copy of Errand on port 3001 that signs in with the local provider
//                              (start it first: docker compose --profile auth up -d). Press Ctrl+C to stop it.
//   node tools/drill.mjs 7     starts a copy of the worker (drill-7/) and your fake model API on port 4020 in
//                              slow mode. Stop your own worker first. Press Ctrl+C to stop both.
//   node tools/drill.mjs 8     starts a copy of Errand (drill-8/src/), the usage provider, on port 3001, runs a
//                              consumer's contract test against it (drill-8/consumers/), and stops the copy.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

// Drills that start a broken copy of Errand, and the port each one uses.
const PORTS = { 1: 3001, 4: 3001, 5: 3001, 6: 3001 };
// Drills that also need their own practice API, and its port.
const OWN_API = { 4: 4011 };
// Drills whose copy starts with the inspector open, for the debugger.
const INSPECT = { 5: '127.0.0.1:9229' };
// Drills that sign in with the local identity provider, which must be running.
const PROVIDER = { 6: true };
// Drills that run a test file.
const TEST_FILES = { 3: 'drill-3/generate-modes.check.js' };
// Drills that start a copy of the worker, and the port of the fake model API it calls.
const WORKERS = { 7: 4020 };
// Drills that start a copy of Errand as a provider and run a consumer's contract test against it.
const CONTRACTS = { 8: { port: 3001, consumer: 'drill-8/consumers/invoice-export.json' } };

const number = process.argv[2];
const ALL = [...Object.keys(PORTS), ...Object.keys(TEST_FILES), ...Object.keys(WORKERS), ...Object.keys(CONTRACTS)];
if (!number || !ALL.includes(number)) {
  console.error(`Usage: node tools/drill.mjs <number>   (available drills: ${ALL.sort((a, b) => a - b).join(', ')})`);
  process.exit(1);
}
try { process.loadEnvFile('.env'); } catch { /* no .env file: the settings may already be in the environment */ }
if (!process.env.DATABASE_URL) {
  console.error('FAILED: DATABASE_URL is not set. Make your .env file first: Copy-Item .env.example .env');
  process.exit(1);
}

if (number in CONTRACTS) {
  const { port, consumer } = CONTRACTS[number];
  const folder = `drill-${number}`;
  if (!existsSync(`${folder}/src/server.js`) || !existsSync(consumer) || !existsSync('tools/verify-contract.mjs')) {
    console.error(`FAILED: ${folder}/src/server.js, ${consumer} or tools/verify-contract.mjs is missing. Run this from the project folder.`);
    process.exit(1);
  }
  const base = `http://127.0.0.1:${port}`;
  console.log(`Drill ${number}: the usage provider (a copy of Errand, its code in ${folder}/src/) starts on ${base}.`);
  const provider = spawn(process.execPath, [`${folder}/src/server.js`], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, PORT: String(port), LOG_LEVEL: 'error' } });
  const listening = await new Promise((resolve) => {
    provider.stdout.on('data', (chunk) => { if (String(chunk).includes('listening')) resolve(true); });
    provider.on('exit', () => resolve(false));
  });
  if (!listening) {
    console.error(`FAILED: the copy did not start. Is port ${port} free? Is the database running (docker compose up -d)?`);
    process.exit(1);
  }
  console.log(`Drill ${number}: the provider's team shipped a change this week. The consumer's contract test runs now:`);
  console.log(`> node tools/verify-contract.mjs ${base} ${consumer}`);
  const check = spawnSync(process.execPath, ['tools/verify-contract.mjs', base, consumer], { stdio: 'inherit' });
  provider.kill();
  console.log(`Drill ${number}: the provider on ${base} is stopped.`);
  process.exit(check.status ?? 1);
} else if (number in WORKERS) {
  // Your own worker would claim the job before the copy does, so it must not run.
  let lock = null;
  try { lock = JSON.parse(readFileSync('.worker.lock', 'utf8')); } catch { /* no lock file: no worker */ }
  let alive = false;
  try { if (lock?.pid) { process.kill(lock.pid, 0); alive = true; } } catch (err) { alive = err.code === 'EPERM'; }
  if (alive) {
    console.error(`FAILED: your own worker is running (process ${lock.pid}). Stop it first: node worker.js stop`);
    process.exit(1);
  }
  const folder = `drill-${number}`;
  if (!existsSync(`${folder}/worker.js`) || !existsSync('fake/model-api.js')) {
    console.error(`FAILED: ${folder}/worker.js or fake/model-api.js is missing. Run this from the project folder.`);
    process.exit(1);
  }
  // Your fake from challenge 3, in slow mode: each answer takes 50 seconds. It writes the charge down
  // before it waits, as the real API does.
  const { startFakeModelApi } = await import(new URL(`../fake/model-api.js`, import.meta.url).href);
  const fake = await startFakeModelApi({ port: WORKERS[number], slowMs: 50000, log: (line) => console.log(line) });
  fake.setMode('slow');
  console.log(`Drill ${number}: your fake model API runs on ${fake.url} in slow mode (50 seconds an answer). Its charges: curl.exe -s ${fake.url}/__calls`);
  console.log(`Drill ${number}: a copy of the worker starts now. Its code is in ${folder}/. Press Generate once on one of your tasks, in Errand.`);
  console.log(`Drill ${number}: the jobs table: docker compose exec db psql -U errand -d errand -c "SELECT id, status, attempts, lease_expires_at, now() FROM jobs ORDER BY id DESC LIMIT 3;"`);
  console.log(`Drill ${number}: press Ctrl+C to stop the copy and the fake.`);
  const child = spawn(process.execPath, [`${folder}/worker.js`, 'start'], {
    stdio: 'inherit',
    env: {
      ...process.env, PRACTICE_API_URL: fake.url, PRACTICE_API_KEY: fake.key,
      WORKER_LOCK_FILE: `${folder}/.worker.lock`, PRACTICE_TIMEOUT_MS: '120000',
    },
  });
  child.on('exit', async (code) => { await fake.close(); process.exit(code ?? 0); });
  // Ctrl+C reaches the copy too (it shares this terminal); it stops after its running step.
  process.on('SIGINT', () => {});
} else if (number in TEST_FILES) {
  const only = process.argv[3] === '--only' ? process.argv[4] : null;
  const args = ['--test', ...(only ? ['--test-name-pattern', only] : []), TEST_FILES[number]];
  console.log(`Drill ${number}: node ${args.map((a) => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`);
  const run = spawn(process.execPath, args, { stdio: 'inherit' });
  run.on('exit', (code) => process.exit(code ?? 0));
} else {
  const folder = `drill-${number}`;
  if (!existsSync(`${folder}/src/server.js`)) {
    console.error(`FAILED: ${folder}/src/server.js is missing. Run this from the project folder.`);
    process.exit(1);
  }
  const port = PORTS[number];
  const env = { ...process.env, PORT: String(port) };
  const children = [];
  if (number in OWN_API) {
    const apiPort = OWN_API[number];
    env.PRACTICE_API_URL = `http://127.0.0.1:${apiPort}`;
    children.push(spawn(process.execPath, ['practice-api/server.js'], {
      stdio: 'inherit',
      env: {
        ...process.env, PORT: String(apiPort), PRACTICE_MODE: 'test', PRACTICE_TEST_KEY: process.env.PRACTICE_API_KEY ?? '',
        PRACTICE_MIN_DELAY_MS: '2000', PRACTICE_MAX_DELAY_MS: '5000',
        PRACTICE_WEBHOOK_URL: `http://127.0.0.1:${port}/webhooks/practice`, PRACTICE_WEBHOOK_SECRET: process.env.PRACTICE_WEBHOOK_SECRET ?? '',
      },
    }));
    console.log(`Drill ${number}: its own practice API runs on http://127.0.0.1:${apiPort} (delivery log: http://127.0.0.1:${apiPort}/deliveries).`);
  }
  if (number in PROVIDER) {
    env.OIDC_ISSUER ??= 'http://localhost:8080/errand';
    env.OIDC_CLIENT_ID ??= 'errand';
    // The provider must send the browser back to the copy, on its own port.
    env.OIDC_REDIRECT_URI = `http://127.0.0.1:${port}/auth/provider/callback`;
    const alive = await fetch(new URL('/isalive', env.OIDC_ISSUER), { signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false);
    if (!alive) {
      console.error(`FAILED: the provider does not answer at ${new URL('/isalive', env.OIDC_ISSUER).href}. Start it: docker compose --profile auth up -d`);
      process.exit(1);
    }
    console.log(`Drill ${number}: the provider is ${env.OIDC_ISSUER}. Its log: docker compose logs provider`);
  }
  console.log(`Drill ${number}: Errand with one fault starts on http://127.0.0.1:${port}. Its code is in ${folder}/. Press Ctrl+C to stop.`);
  if (number in INSPECT) {
    console.log(`Drill ${number}: attach the debugger with "Attach to a program started with --inspect" (Run and Debug). Breakpoints go in ${folder}/src/.`);
  }
  const inspect = number in INSPECT ? [`--inspect=${INSPECT[number]}`] : [];
  children.push(spawn(process.execPath, [...inspect, `${folder}/src/server.js`], { stdio: 'inherit', env }));
  for (const child of children) child.on('exit', (code) => { for (const other of children) other.kill(); process.exit(code ?? 0); });
  process.on('SIGINT', () => { for (const child of children) child.kill(); });
}
