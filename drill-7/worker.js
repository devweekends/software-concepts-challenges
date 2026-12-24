// worker.js (challenge 7)
// Errand's worker: a separate program that does the work of Generate.
//   node worker.js start         runs the worker in this terminal until it is stopped
//   node worker.js status        is a worker running, and how many jobs are in each state
//   node worker.js stop          asks the running worker to stop (it finishes its step first)
//   node worker.js cancel <id>   cancels one job (the user no longer wants it)
// Start it with node, not through npm run: then Ctrl+C reaches the worker itself, not a wrapper.
// It reads .env by itself, so no --env-file is needed.
import { setTimeout as sleep } from 'node:timers/promises';
import { createWorker, settingsFrom } from './worker/loop.js';
import { lockPath, acquireLock, releaseLock, readLock } from './worker/lock.js';
import * as store from './worker/store.js';
import { closePool } from './src/db.js';

try { process.loadEnvFile('.env'); } catch { /* no .env file: the settings may already be in the environment */ }

const [command, argument] = process.argv.slice(2);
const LOCK = lockPath();

async function start() {
  const lock = acquireLock(LOCK);
  if (!lock.ok) {
    console.error(`A worker is already running (process ${lock.pid}, started ${lock.startedAt}). Only one may run.`);
    console.error('Stop it first: node worker.js stop');
    process.exitCode = 1;
    return;
  }
  if (lock.removedStale) {
    console.log(`Removed a stale lock: process ${lock.removedStale.pid} (started ${lock.removedStale.startedAt}) is not running any more.`);
  }
  try {
    // A stop request left from before this start is not meant for this worker.
    await store.clearStopRequest();
    const worker = createWorker({ settings: settingsFrom() });
    // Ctrl+C: the first one stops at a safe point (each job finishes its step); a second one stops now.
    // A SIGINT listener replaces Node's own "end at once", so this code must end the worker itself.
    let presses = 0;
    process.on('SIGINT', () => {
      presses++;
      if (presses === 1) {
        console.log('Ctrl+C: stopping after the running steps finish. Press Ctrl+C again to stop now.');
        worker.stop('Ctrl+C');
      } else {
        worker.stopNow('Ctrl+C twice');
      }
    });
    // SIGTERM (a service manager on macOS and Linux) stops at a safe point too. Windows never sends it.
    process.on('SIGTERM', () => worker.stop('SIGTERM'));
    await worker.start();
  } finally {
    releaseLock(LOCK);
    await closePool();
  }
  console.log('The worker stopped.');
  // No process.exit(): it can cut off output that is still being written. The process ends by itself
  // when nothing is left to do.
}

async function status() {
  const lock = readLock(LOCK);
  if (!lock) console.log('No worker is running (no lock file).');
  else if (lock.alive) console.log(`A worker is running: process ${lock.pid}, started ${lock.startedAt}.`);
  else console.log(`No worker is running. The lock file is stale: process ${lock.pid} (started ${lock.startedAt}) is gone. The next start removes it.`);
  try {
    const counts = await store.countJobs();
    const stop = await store.stopRequested();
    console.log(`Jobs: ${Object.entries(counts).map(([state, n]) => `${state} ${n}`).join(', ') || 'none'}`);
    if (stop) console.log('A stop request is waiting.');
  } finally {
    await closePool();
  }
}

async function stop() {
  const lock = readLock(LOCK);
  if (!lock || !lock.alive) {
    console.log(lock ? `No worker is running (the lock file of process ${lock.pid} is stale).` : 'No worker is running.');
    return;
  }
  try {
    await store.requestStop();
  } finally {
    await closePool();
  }
  console.log(`Stop requested. Waiting for process ${lock.pid} to finish its running steps...`);
  // The worker reads the request at its next safe point: before each claim and step, and every 10 seconds.
  for (let waited = 0; waited < 120; waited++) {
    if (!readLock(LOCK)) { console.log('The worker stopped.'); return; }
    await sleep(1000);
  }
  console.error('The worker is still running after 120 seconds. Look at its terminal.');
  process.exitCode = 1;
}

async function cancel() {
  const id = Number(argument);
  if (!Number.isInteger(id)) { console.error('Usage: node worker.js cancel <job id>'); process.exitCode = 1; return; }
  try {
    const cancelled = await store.cancelJob(id);
    console.log(cancelled ? `Job ${id} cancelled.` : `Job ${id} was not waiting or running: nothing to cancel.`);
  } finally {
    await closePool();
  }
}

const commands = { start, status, stop, cancel };
if (!(command in commands)) {
  console.error('Usage: node worker.js start | status | stop | cancel <job id>');
  process.exitCode = 1;
} else {
  await commands[command]();
}
