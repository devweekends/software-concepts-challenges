// tools/fault.mjs
// Challenge 2: ten broken copies of Errand. Each one has one everyday fault.
//
//   node tools/fault.mjs 3           make broken copy 3 in .faults/fault-3/ and say how to start it
//   node tools/fault.mjs check 3     is fault 3 fixed, and is your write-up for it filled in?
//   node tools/fault.mjs stop        stop the background programs that faults 6, 7 and 10 started
//   node tools/fault.mjs list        what each fault looks like from the outside
//
// Your own Errand in src/ is never touched. Each copy is Errand as it is at the end of
// challenge 1 (the files in tools/faults/base/), with one thing changed.
//
// Do not read tools/faults/faults.mjs before you have found a fault: it says what each one is.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { FAULTS } from './faults/faults.mjs';

const ROOT = process.cwd();
const FAULTS_DIR = join(ROOT, '.faults');
const PIDS_FILE = join(FAULTS_DIR, 'pids.json');
const FAULT_PORT = 3002;

// The environment before .env is read. Copies start with this, so your own .env never leaks into a copy.
const BASE_ENV = { ...process.env };
const fail = (message) => { console.error(`FAILED: ${message}`); process.exit(1); };

if (!existsSync(join(ROOT, 'docker-compose.yml')) || !existsSync(join(ROOT, 'tools', 'faults', 'base'))) {
  fail('run this from the project folder (the one with docker-compose.yml).');
}
try { process.loadEnvFile(join(ROOT, '.env')); } catch { fail('there is no .env file. Make it first: Copy-Item .env.example .env'); }
if (!process.env.DATABASE_URL) fail('DATABASE_URL is not set in .env.');

/** Small helpers the fault definitions use. */
const ctx = {
  root: ROOT,
  port: FAULT_PORT,
  dir: (n) => join(FAULTS_DIR, `fault-${n}`),
  read: (n, file) => readFileSync(join(FAULTS_DIR, `fault-${n}`, file), 'utf8'),
  write: (n, file, text) => writeFileSync(join(FAULTS_DIR, `fault-${n}`, file), text),
  // Changes one piece of text in a copied file. The piece must be there exactly once.
  change(n, file, from, to) {
    const text = ctx.read(n, file);
    if (text.split(from).length !== 2) throw new Error(`fault ${n}: ${file} does not hold the text to change once`);
    ctx.write(n, file, text.replace(from, to));
  },
  // Reads one setting from a copy's .env file without loading it into this process.
  setting(n, name, file = '.env') {
    const path = join(FAULTS_DIR, `fault-${n}`, file);
    if (!existsSync(path)) return undefined;
    const line = readFileSync(path, 'utf8').split(/\r?\n/).find((l) => l.startsWith(`${name}=`));
    return line === undefined ? undefined : line.slice(name.length + 1).trim();
  },
  docker(args) {
    return spawnSync('docker', ['compose', ...args], { cwd: ROOT, encoding: 'utf8' });
  },
  // Starts a program that keeps running after this tool ends. Its process id is saved for `stop`.
  background(name, args, options = {}) {
    const child = spawn(process.execPath, args, { cwd: options.cwd ?? ROOT, env: { ...BASE_ENV, ...options.env }, detached: true, stdio: 'ignore', windowsHide: true });
    child.unref();
    const pids = existsSync(PIDS_FILE) ? JSON.parse(readFileSync(PIDS_FILE, 'utf8')) : {};
    pids[name] = child.pid;
    writeFileSync(PIDS_FILE, JSON.stringify(pids, null, 2));
    return child.pid;
  },
  async get(url, options) {
    try { return await fetch(url, { ...options, signal: AbortSignal.timeout(5000) }); } catch { return null; }
  },
  async canQuery(connectionString, sql = 'SELECT 1') {
    const client = new pg.Client({ connectionString, connectionTimeoutMillis: 3000 });
    try { await client.connect(); return (await client.query(sql)).rows; } catch { return null; } finally { await client.end().catch(() => {}); }
  },
  // Starts the copy's own server on a spare port, runs fn(base), then stops it.
  // The copy reads its own .env, the way npm start does there.
  async withCopy(n, fn) {
    const port = 3003;
    const child = spawn(process.execPath, ['src/server.js'], { cwd: ctx.dir(n), env: { ...BASE_ENV, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let output = '';
    child.stdout.on('data', (d) => { output += d; });
    child.stderr.on('data', (d) => { output += d; });
    try {
      for (let i = 0; i < 50 && !output.includes('listening'); i++) {
        if (child.exitCode !== null) break;
        await ctx.wait(100);
      }
      if (!output.includes('listening')) return { ok: false, message: `the copy does not start: ${output.trim().split('\n')[0] || 'no output'}` };
      return await fn(`http://127.0.0.1:${port}`);
    } finally {
      child.kill();
    }
  },
  // The process id a fault saved when it started a background program, or null.
  backgroundPid(name) {
    if (!existsSync(PIDS_FILE)) return null;
    return JSON.parse(readFileSync(PIDS_FILE, 'utf8'))[name] ?? null;
  },
  isRunning(pid) {
    try { process.kill(pid, 0); return true; } catch { return false; }
  },
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

// The copy starts from the base files, with your .env, on its own port.
function makeCopy(n) {
  const dir = ctx.dir(n);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  // The copies are scratch work: this file keeps the whole .faults folder out of Git.
  writeFileSync(join(FAULTS_DIR, '.gitignore'), '*\n');
  cpSync(join(ROOT, 'tools', 'faults', 'base'), dir, { recursive: true });
  const env = readFileSync(join(ROOT, '.env'), 'utf8').replace(/^PORT=.*$/m, `PORT=${FAULT_PORT}`);
  writeFileSync(join(dir, '.env'), /^PORT=/m.test(env) ? env : `${env.trimEnd()}\nPORT=${FAULT_PORT}\n`);
}

// Every copy needs the priority column from challenge 1 in your database.
async function needChallenge1() {
  const rows = await ctx.canQuery(process.env.DATABASE_URL,
    "SELECT 1 FROM information_schema.columns WHERE table_name = 'tasks' AND column_name = 'priority'");
  if (rows === null) fail('cannot reach your database. Start it with docker compose up -d, then run node tools/check.mjs.');
  if (rows.length === 0) fail('your tasks table has no priority column yet. Finish challenge 1 first, or run node tools/restore.mjs 1.');
}

const FIELDS = [
  'What I see', 'My first hypothesis', 'If I am right, the test shows', 'If I am wrong, the test shows',
  'The test I ran and what it showed', 'The cause', 'The fix', 'Minutes to find',
];

// The write-up for fault n: every heading has your own words under it, and the minutes are a number.
function checkWriteUp(n) {
  const part = n <= 5 ? 'part-1-faults-1-to-5' : 'part-2-faults-6-to-10';
  const relative = `challenges/challenge-2-broken-errands/${part}/fault-${n}.md`;
  const file = join(ROOT, relative);
  if (!existsSync(file)) return [`${relative} is missing. Copy the template (macOS and Linux: cp): Copy-Item challenges/challenge-2-broken-errands/write-up-template.md ${relative}`];
  const text = readFileSync(file, 'utf8');
  const problems = [];
  for (const field of FIELDS) {
    const match = text.match(new RegExp(`^## ${field}\\s*\\n([\\s\\S]*?)(?=\\n## |$)`, 'm'));
    const answer = match ? match[1].replace(/<write here>/g, '').trim() : '';
    if (!match) problems.push(`the heading "## ${field}" is missing in fault-${n}.md`);
    else if (answer === '') problems.push(`"${field}" is still empty in fault-${n}.md`);
    else if (field === 'Minutes to find' && !/^\d+/.test(answer)) problems.push(`"Minutes to find" should start with a number, for example 12`);
  }
  return problems;
}

function stopAll() {
  if (!existsSync(PIDS_FILE)) { console.log('No background programs were started by the faults.'); return; }
  const pids = JSON.parse(readFileSync(PIDS_FILE, 'utf8'));
  for (const [name, pid] of Object.entries(pids)) {
    try { process.kill(pid); console.log(`stopped ${name} (process ${pid})`); } catch { console.log(`${name} (process ${pid}) was not running`); }
  }
  rmSync(PIDS_FILE, { force: true });
}

const [command, arg] = process.argv.slice(2);
const pick = (text) => {
  const n = Number(text);
  if (!Number.isInteger(n) || !FAULTS[n]) fail(`there is no fault "${text}". Use a number from 1 to 10. See: node tools/fault.mjs list`);
  return n;
};

if (command === undefined || command === 'list') {
  for (const [n, fault] of Object.entries(FAULTS)) console.log(`${String(n).padStart(2)}  ${fault.symptom}`);
  console.log('\nnode tools/fault.mjs <number>   make that broken copy');
} else if (command === 'stop') {
  stopAll();
} else if (command === 'check') {
  const n = pick(arg);
  if (!existsSync(ctx.dir(n))) fail(`there is no copy of fault ${n} yet. Make it: node tools/fault.mjs ${n}`);
  const fixed = await FAULTS[n].check(ctx, n);
  const writeUp = checkWriteUp(n);
  console.log(fixed.ok ? `PASS fault ${n} is fixed: ${fixed.message}` : `FAIL fault ${n} is not fixed yet: ${fixed.message}`);
  if (writeUp.length === 0) console.log(`PASS the write-up for fault ${n} is filled in`);
  else for (const problem of writeUp) console.log(`FAIL ${problem}`);
  process.exitCode = fixed.ok && writeUp.length === 0 ? 0 : 1;
} else if (process.argv[3] === '--deploy') {
  const n = pick(command);
  if (!FAULTS[n].deploy) fail(`fault ${n} has no deploy step.`);
  if (!existsSync(ctx.dir(n))) fail(`there is no copy of fault ${n} yet. Make it: node tools/fault.mjs ${n}`);
  await FAULTS[n].deploy(ctx, n);
} else {
  const n = pick(command);
  await needChallenge1();
  makeCopy(n);
  await FAULTS[n].setup(ctx, n);
  console.log(`Fault ${n} is ready in .faults/fault-${n}/`);
  console.log(FAULTS[n].start.replaceAll('{dir}', `.faults/fault-${n}`).replaceAll('{port}', String(FAULT_PORT)));
}
