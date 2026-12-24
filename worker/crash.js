// worker/crash.js (challenge 7, part 3)
// Ends the worker on purpose at a named point, the way a dead battery or "End task" would: at once,
// with no handler, no clean-up and no goodbye. The kill test uses it to prove that a job survives a
// kill at every point.
//
//   CRASH_AT=after-claim | after-charge | after-read | after-save    crash the first time that point is reached
//   KILL_SEED=<a number>   pick a point and which time it is reached (1st, 2nd or 3rd) from the seed.
//                          The same seed always picks the same, so a failing run can be run again.
import { writeSync } from 'node:fs';

export const CRASH_POINTS = ['after-claim', 'after-charge', 'after-read', 'after-save'];

/** A small seeded random number generator (mulberry32): the same seed gives the same numbers. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Which point to crash at, and the how-manyth time it is reached, from CRASH_AT or KILL_SEED.
 * @param {NodeJS.ProcessEnv} env
 * @returns {{ point: string, nth: number, seed: number | null } | null}
 */
export function crashPlan(env = process.env) {
  if (env.CRASH_AT) {
    if (!CRASH_POINTS.includes(env.CRASH_AT)) throw new Error(`CRASH_AT must be one of ${CRASH_POINTS.join(', ')}, not "${env.CRASH_AT}"`);
    return { point: env.CRASH_AT, nth: 1, seed: null };
  }
  // TODO(worker) part 3: KILL_SEED. Turn env.KILL_SEED into a whole number (throw if it is not one), make
  //   const random = seededRandom(seed), then pick the point, CRASH_POINTS[Math.floor(random() * 4)], and
  //   then nth = 1 + Math.floor(random() * 3). Return { point, nth, seed }. Pick them in that order, so a
  //   seed always gives the same plan.
  return null;
}

const plan = crashPlan();
const reached = new Map();
if (plan) {
  const which = plan.seed === null ? `CRASH_AT=${plan.point}` : `KILL_SEED=${plan.seed}`;
  // writeSync: the line is written before the next line of code runs, so it is never lost in a crash.
  writeSync(1, `kill plan: ${which}: the worker ends itself at ${plan.point}, the ${['1st', '2nd', '3rd'][plan.nth - 1]} time it gets there\n`);
}

/**
 * Called at each named point. Ends the process right here when the plan says so.
 * The kill is a hard one: process.kill(process.pid, 'SIGKILL'). Unlike process.exit(), it runs no
 * 'exit' handler, so the lock file stays behind, exactly as after "End task" or a dead battery.
 * @param {string} point @param {{ id: number }} [job]
 */
export function crashIf(point, job) {
  // TODO(worker) part 3: when the plan names this point, count this visit in reached. When the count is
  //   plan.nth, write the line `crash: ending the worker at ${point} (job ${job?.id ?? '?'})\n` with
  //   writeSync(1, ...) (the kill test reads it), then end the process at once:
  //   process.kill(process.pid, 'SIGKILL').
  void point; void job; void reached;
}
