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
//   node tools/drill.mjs 9     makes the copy's own database (errand_drill_9, 200,004 tasks) the first time,
//                              starts a copy of Errand (drill-9/src/) on port 3002, times a few searches, and
//                              stops the copy. The database stays, for EXPLAIN. Your own database is not touched.
//   node tools/drill.mjs 9 --remove   deletes the database errand_drill_9 again.
//   node tools/drill.mjs --pack <folder>   challenge 10: loads your mentor's pack (drill.env and data.sql) into a
//                              database of its own (errand_pack, made the first time, then your migrations), and
//                              starts YOUR Errand on port 3002 and your worker, with drill.env over your .env, and
//                              a practice API of their own on 4012. They run until --stop. Your database is not touched.
//   node tools/drill.mjs --stop    stops what --pack started. The database errand_pack stays.
//   node tools/drill.mjs --reset   stops it and deletes the database errand_pack.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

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
// Drills that start a copy of Errand on a database of its own, filled with seeded tasks, and time its searches.
const SEARCHES = { 9: { port: 3002, database: 'errand_drill_9' } };

// Challenge 10: a mentor's drill pack. Faults in a pack are in settings, data or the environment, never in
// code, so it is your own Errand and your own worker that run, on a database of their own.
if (['--pack', '--stop', '--reset'].includes(process.argv[2])) {
  const { openSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { parseEnv } = await import('node:util');
  const net = await import('node:net');
  const { default: pg } = await import('pg');
  const PACK = { port: 3002, apiPort: 4012, database: 'errand_pack', state: '.faults/pack' };
  // drill.mjs sets these itself: the pack never chooses your port or your database.
  const SET_HERE = ['PORT', 'DATABASE_URL'];
  try { process.loadEnvFile('.env'); } catch { /* no .env file: the settings may already be in the environment */ }
  if (!process.env.DATABASE_URL) {
    console.error('FAILED: DATABASE_URL is not set. Make your .env file first: Copy-Item .env.example .env');
    process.exit(1);
  }
  const packUrl = new URL(process.env.DATABASE_URL);
  packUrl.pathname = `/${PACK.database}`;
  const stateFile = `${PACK.state}/state.json`;
  const readState = () => { try { return JSON.parse(readFileSync(stateFile, 'utf8')); } catch { return null; } };
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; } };
  const answers = (port) => new Promise((done) => {
    const socket = net.connect({ host: '127.0.0.1', port, timeout: 1000 });
    socket.once('connect', () => { socket.destroy(); done(true); });
    socket.once('timeout', () => { socket.destroy(); done(false); });
    socket.once('error', () => done(false));
  });
  const stop = () => {
    const state = readState();
    // Only the processes this tool started, by the ids it wrote down.
    for (const [name, pid] of Object.entries(state?.pids ?? {})) {
      if (alive(pid)) { try { process.kill(pid); console.log(`Pack: stopped ${name} (process ${pid}).`); } catch { /* already gone */ } }
    }
    if (state) writeFileSync(stateFile, JSON.stringify({ ...state, pids: {} }, null, 2));
    return state;
  };

  if (process.argv[2] === '--stop') {
    const state = stop();
    console.log(state ? `Pack: stopped. Its database ${PACK.database} stays; start again with node tools/drill.mjs --pack ${state.folder}` : 'Pack: nothing was running.');
    process.exit(0);
  }
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  try { await admin.connect(); } catch (err) {
    console.error(`FAILED: no answer from your database (${err.message}). Is it running? docker compose up -d`);
    process.exit(1);
  }
  if (process.argv[2] === '--reset') {
    stop();
    await admin.query(`DROP DATABASE IF EXISTS ${PACK.database} WITH (FORCE)`);
    await admin.end();
    rmSync(PACK.state, { recursive: true, force: true });
    console.log(`Pack: the database ${PACK.database} is deleted. Your own database is not touched.`);
    process.exit(0);
  }

  // --pack <folder>
  const folder = (process.argv[3] ?? '').replaceAll('\\', '/').replace(/\/$/, '');
  if (!folder || !existsSync(`${folder}/drill.env`) || !existsSync(`${folder}/data.sql`)) {
    console.error('Usage: node tools/drill.mjs --pack <folder>   (the folder holds drill.env and data.sql)');
    process.exit(1);
  }
  const before = readState();
  if (Object.values(before?.pids ?? {}).some(alive)) {
    console.error(`FAILED: a pack is already running (from ${before.folder}). Stop it first: node tools/drill.mjs --stop`);
    process.exit(1);
  }
  const packEnv = parseEnv(readFileSync(`${folder}/drill.env`, 'utf8'));
  const refused = Object.keys(packEnv).filter((name) => SET_HERE.includes(name));
  if (refused.length > 0) {
    console.error(`FAILED: ${folder}/drill.env sets ${refused.join(' and ')}. drill.mjs sets those itself (port ${PACK.port}, database ${PACK.database}); ask your mentor for a new pack.`);
    process.exit(1);
  }
  for (const port of [PACK.port, PACK.apiPort]) {
    if (await answers(port)) {
      console.error(`FAILED: something already answers on port ${port}. Stop it first (a fault copy of challenge 2, drill 9 or an earlier pack use 3002).`);
      process.exit(1);
    }
  }

  // The pack's own database: made once from data.sql (Errand at the end of challenge 9, with the pack's
  // data), then your own migrations run on it, so your feature's tables are there too. Made once: a
  // second --pack keeps it, and what you changed in it, until --reset.
  const exists = (await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [PACK.database])).rowCount === 1;
  if (exists && before?.folder && before.folder !== folder) {
    console.error(`FAILED: ${PACK.database} was made from ${before.folder}. To load ${folder}, delete it first: node tools/drill.mjs --reset`);
    process.exit(1);
  }
  if (!exists) {
    await admin.query(`CREATE DATABASE ${PACK.database}`);
    const db = new pg.Client({ connectionString: packUrl.href });
    await db.connect();
    // psql's own commands (lines that start with a backslash) are not SQL; the pg driver cannot run them.
    const sql = readFileSync(`${folder}/data.sql`, 'utf8').split('\n').filter((line) => !line.startsWith('\\')).join('\n');
    try { await db.query(sql); } catch (err) {
      await db.end();
      await admin.query(`DROP DATABASE IF EXISTS ${PACK.database} WITH (FORCE)`);
      console.error(`FAILED: ${folder}/data.sql did not load (${err.message}). Ask your mentor.`);
      process.exit(1);
    }
    await db.end();
    console.log(`Pack: made the database ${PACK.database} from ${folder}/data.sql.`);
  } else {
    console.log(`Pack: the database ${PACK.database} is kept from the last time (to start again: node tools/drill.mjs --reset).`);
  }
  await admin.end();
  const migrated = spawnSync(process.execPath, ['tools/migrate.mjs'], { env: { ...process.env, DATABASE_URL: packUrl.href }, encoding: 'utf8' });
  console.log(`Pack: your migrations on ${PACK.database}: ${(migrated.stdout + migrated.stderr).trim().split('\n').join('; ')}`);
  if (migrated.status !== 0) {
    console.error(`FAILED: a migration of yours did not run on ${PACK.database}, which already holds the course's tables of challenges 1 to 9 (migrations 001 to 013). Tell your mentor its name and the error above.`);
    process.exit(1);
  }

  // Your settings (.env), then the pack's (drill.env) over them. An empty value means "not set".
  const env = { ...process.env };
  const api = {};
  for (const [name, value] of Object.entries(packEnv)) {
    if (name.startsWith('PACK_PRACTICE_')) api[name.replace('PACK_', '')] = value;
    else env[name] = value;
  }
  env.PORT = String(PACK.port);
  env.DATABASE_URL = packUrl.href;
  delete env.NODE_TEST_CONTEXT;
  for (const name of Object.keys(env)) if (env[name] === '') delete env[name];

  mkdirSync(PACK.state, { recursive: true });
  const log = (name) => openSync(`${PACK.state}/${name}.log`, 'w');
  const start = (name, args, childEnv) => {
    const child = spawn(process.execPath, args, { env: childEnv, stdio: ['ignore', log(name), log(`${name}.err`)], detached: true, windowsHide: true });
    child.unref();
    return child.pid;
  };
  const pids = {};
  // The pack's own practice API: its webhooks go to the pack's Errand, and its credits are its own.
  const apiEnv = { ...process.env, PORT: String(PACK.apiPort), PRACTICE_TEST_KEY: process.env.PRACTICE_API_KEY ?? '', PRACTICE_WEBHOOK_SECRET: process.env.PRACTICE_WEBHOOK_SECRET ?? '', ...api };
  for (const name of Object.keys(apiEnv)) if (apiEnv[name] === '') delete apiEnv[name];
  pids['practice API'] = start('practice-api', ['practice-api/server.js'], apiEnv);
  pids.Errand = start('errand', ['src/server.js'], env);
  pids.worker = start('worker', ['worker.js', 'start'], env);
  writeFileSync(stateFile, JSON.stringify({ folder, started: new Date().toISOString(), pids }, null, 2));

  // Wait up to 20 seconds for Errand to listen. A pack may stop it from starting: that is a symptom too.
  let up = false;
  for (let i = 0; i < 40 && !up; i++) { await new Promise((done) => setTimeout(done, 500)); up = await answers(PACK.port); }
  const base = `http://127.0.0.1:${PACK.port}`;
  console.log(`Pack ${folder}: your Errand ${up ? `answers on ${base}` : `does NOT answer on ${base} after 20 s`}; its worker and its own practice API (http://127.0.0.1:${PACK.apiPort}) run beside it.`);
  for (const [name, pid] of Object.entries(pids)) console.log(`  ${name.padEnd(13)} process ${pid}, ${alive(pid) ? 'running' : 'NOT running'}`);
  console.log(`Pack: its logs: ${PACK.state}/errand.log, worker.log, practice-api.log (and *.err.log)`);
  console.log(`Pack: its database: docker compose exec db psql -U errand -d ${PACK.database}`);
  console.log(`Pack: your own Errand, your database errand and your .env are not touched. Stop it: node tools/drill.mjs --stop`);
  process.exit(0);
}

const number = process.argv[2];
const ALL = [...Object.keys(PORTS), ...Object.keys(TEST_FILES), ...Object.keys(WORKERS), ...Object.keys(CONTRACTS), ...Object.keys(SEARCHES)];
if (!number || !ALL.includes(number)) {
  console.error(`Usage: node tools/drill.mjs <number>   (available drills: ${ALL.sort((a, b) => a - b).join(', ')})`);
  process.exit(1);
}
try { process.loadEnvFile('.env'); } catch { /* no .env file: the settings may already be in the environment */ }
if (!process.env.DATABASE_URL) {
  console.error('FAILED: DATABASE_URL is not set. Make your .env file first: Copy-Item .env.example .env');
  process.exit(1);
}

if (number in SEARCHES) {
  const { port, database } = SEARCHES[number];
  const folder = `drill-${number}`;
  if (!existsSync(`${folder}/src/server.js`) || !existsSync(`${folder}/db/migrations`) || !existsSync('tools/seed-tasks.mjs')) {
    console.error(`FAILED: ${folder}/src/server.js, ${folder}/db/migrations or tools/seed-tasks.mjs is missing. Run this from the project folder.`);
    process.exit(1);
  }
  const { default: pg } = await import('pg');
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = `/${database}`;
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  try { await admin.connect(); } catch (err) {
    console.error(`FAILED: no answer from your database (${err.message}). Is it running? docker compose up -d`);
    process.exit(1);
  }
  if (process.argv.includes('--remove')) {
    await admin.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
    await admin.end();
    console.log(`Drill ${number}: the database ${database} is deleted.`);
    process.exit(0);
  }
  // The copy signs in as this user. Its tasks are the 200,004 of tools/seed-tasks.mjs.
  const email = 'drill-9@example.com';
  const password = 'drill password, throwaway';
  const exists = (await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [database])).rowCount === 1;
  if (!exists) {
    console.log(`Drill ${number}: making the copy's own database, ${database}, with its migrations (${folder}/db/migrations) and 200,004 tasks. Only the first time.`);
    const started = performance.now();
    await admin.query(`CREATE DATABASE ${database}`);
    const migrated = spawnSync(process.execPath, [resolve('tools/migrate.mjs')], { cwd: folder, env: { ...process.env, DATABASE_URL: url.href }, encoding: 'utf8' });
    if (migrated.status !== 0) {
      await admin.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
      console.error(`FAILED: the copy's migrations did not run:\n${migrated.stdout}${migrated.stderr}`);
      process.exit(1);
    }
    process.env.PASSWORD_SCRYPT_N ??= '16384';
    const { hashPassword } = await import(new URL(`../${folder}/src/auth/passwords.js`, import.meta.url).href);
    const { seedTasks } = await import(new URL('./seed-tasks.mjs', import.meta.url).href);
    const db = new pg.Client({ connectionString: url.href });
    await db.connect();
    const user = await db.query('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [email, await hashPassword(password)]);
    // Adding 200,000 rows to the indexes one at a time is slow. Building them once the rows are in is
    // quick, so the copy's indexes on tasks are taken away, the rows go in, and the same indexes come back.
    const { rows: indexes } = await db.query("SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'tasks' AND indexname <> 'tasks_pkey'");
    for (const index of indexes) await db.query(`DROP INDEX ${index.indexname}`);
    const added = await seedTasks(db, user.rows[0].id);
    for (const index of indexes) await db.query(index.indexdef);
    await db.query('ANALYZE tasks');
    await db.end();
    console.log(`Drill ${number}: ${added.toLocaleString('en')} tasks for ${email}, in ${((performance.now() - started) / 1000).toFixed(1)} s.`);
  }
  await admin.end();

  const base = `http://127.0.0.1:${port}`;
  console.log(`Drill ${number}: a copy of Errand (its code in ${folder}/src/) starts on ${base}, on its own database ${database}.`);
  const copy = spawn(process.execPath, [`${folder}/src/server.js`], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, PORT: String(port), DATABASE_URL: url.href, LOG_LEVEL: 'error' } });
  const listening = await new Promise((done) => {
    copy.stdout.on('data', (chunk) => { if (String(chunk).includes('listening')) done(true); });
    copy.on('exit', () => done(false));
  });
  if (!listening) {
    console.error(`FAILED: the copy did not start. Is port ${port} free?`);
    process.exit(1);
  }
  try {
    const signIn = await fetch(`${base}/auth/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    if (signIn.status !== 200) throw new Error(`sign-in answered ${signIn.status}`);
    const cookie = signIn.headers.get('set-cookie').split(';')[0];
    console.log(`Drill ${number}: signed in as ${email}, who has 200,004 tasks. Each search, timed from here:`);
    for (const [q, mode] of [['receive', 'plain'], ['receive', 'plain'], ['receive', 'plain'], ['recieve', 'typo'], ['running late', 'words']]) {
      const path = `/tasks?q=${encodeURIComponent(q)}&mode=${mode}`;
      const started = performance.now();
      const response = await fetch(`${base}${path}`, { headers: { Cookie: cookie } });
      const body = await response.json();
      const ms = performance.now() - started;
      const found = Array.isArray(body) ? `${body.length} task${body.length === 1 ? '' : 's'}` : JSON.stringify(body);
      console.log(`  GET ${path.padEnd(38)} ${response.status}  ${found.padEnd(8)} ${ms.toFixed(0).padStart(5)} ms`);
    }
  } catch (err) {
    console.error(`FAILED: ${err.message}`);
    process.exitCode = 1;
  } finally {
    copy.kill();
  }
  console.log(`Drill ${number}: the copy on ${base} is stopped. Its database stays: docker compose exec db psql -U errand -d ${database}`);
  console.log(`Drill ${number}: when you are done, delete it: node tools/drill.mjs 9 --remove`);
  process.exit(process.exitCode ?? 0);
} else if (number in CONTRACTS) {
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
