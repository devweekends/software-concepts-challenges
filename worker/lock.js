// worker/lock.js (challenge 7, part 2)
// One worker at a time. The worker writes a lock file, .worker.lock, with its process id when it starts,
// and deletes it when it stops. A second start finds the file, sees that the process in it is alive,
// and refuses. A file left by a worker that was killed (no clean-up ran) names a process that is not
// running any more: that lock is stale, and a start removes it.
//
// The limit of this check, honestly: the system reuses process ids. After a restart, the id in an old
// lock file can belong to another program, and then the lock looks alive. The file also keeps the
// start time, and `node worker.js status` shows both: if Get-Process -Id <pid> (ps -p <pid>) shows a
// program that is not node, delete .worker.lock by hand. Telling the two apart for sure would need the
// process's own start time from the system, which Node does not give.
import { writeFileSync, linkSync, readFileSync, unlinkSync } from 'node:fs';

/** @param {NodeJS.ProcessEnv} [env] */
export function lockPath(env = process.env) {
  return env.WORKER_LOCK_FILE ?? '.worker.lock';
}

/**
 * Is a process with this id running? process.kill(pid, 0) sends no signal: it only checks.
 * @param {number} pid
 */
export function isRunning(pid) {
  // TODO(worker) part 2: process.kill(pid, 0) sends no signal: it only checks. It returns when the process
  //   runs, and throws when it does not: err.code ESRCH (no such process) means not running, EPERM (it
  //   runs, but belongs to another user) means running. A pid that is not a whole number above 0 is not running.
  void pid;
  return false;
}

/**
 * What the lock file says, or null when there is none.
 * @param {string} path @returns {{ pid: number, startedAt: string, alive: boolean } | null}
 */
export function readLock(path) {
  let text;
  try { text = readFileSync(path, 'utf8'); } catch { return null; }
  let data = {};
  try { data = JSON.parse(text); } catch { /* a broken file counts as stale */ }
  const pid = Number(data.pid);
  return { pid, startedAt: String(data.startedAt ?? 'unknown'), alive: isRunning(pid) };
}

/**
 * Takes the lock, or says who has it.
 * @param {string} path
 * @returns {{ ok: true, removedStale: { pid: number, startedAt: string } | null } | { ok: false, pid: number, startedAt: string }}
 */
export function acquireLock(path) {
  let removedStale = null;
  for (let tries = 0; tries < 2; tries++) {
    // Write the content to a file of this process's own first, then link it to the lock's name. A link
    // fails when the name is taken, so checking and creating is one step: two starts at the same moment
    // cannot both get the lock, and nobody ever reads a lock file that is still empty.
    const own = `${path}.${process.pid}`;
    writeFileSync(own, `${JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })}\n`);
    try {
      linkSync(own, path);
      return { ok: true, removedStale };
    } catch (err) {
      if (/** @type {NodeJS.ErrnoException} */ (err).code !== 'EEXIST') throw err;
    } finally {
      unlinkSync(own);
    }
    const lock = readLock(path);
    // TODO(worker) part 2: a live lock refuses the start: return { ok: false, pid: lock.pid, startedAt: lock.startedAt }.
    //   A stale one (its process is gone) is removed: keep { pid, startedAt } in removedStale, unlinkSync(path),
    //   and let the loop try once more.
    void removedStale;
    return { ok: false, pid: lock?.pid ?? 0, startedAt: lock?.startedAt ?? 'unknown' };
  }
  const lock = readLock(path);
  return { ok: false, pid: lock?.pid ?? 0, startedAt: lock?.startedAt ?? 'unknown' };
}

/** Deletes the lock file, but only if it is this process's own. @param {string} path */
export function releaseLock(path) {
  const lock = readLock(path);
  if (lock && lock.pid === process.pid) {
    try { unlinkSync(path); } catch { /* already gone */ }
  }
}
