// worker/loop.js (challenge 7, parts 1 and 2)
// The worker loop: claim a job, check it, do its next step, record the step, and so on until the job is
// done. A worker can be killed at any line, so the loop is built for that first:
//   - a lease: the claim owns a job for 30 seconds, and the worker pushes that time forward every
//     10 seconds while a step runs. If the worker dies, the lease runs out and the job can be claimed
//     again: when the worker starts, and every 10 seconds after that.
//   - a checkpoint per step (job_steps): a recorded step is never done again.
//   - an idempotency key per step (job-41:generate), the same after a crash, so a repeated paid call
//     is not paid twice.
// Stopping politely (a stop request, Ctrl+C) is an extra on top: the job finishes its step first.
import { claimNextJob } from './claim.js';
import * as realStore from './store.js';
import { errandLook, firstRefusal } from './checks.js';
import { GENERATE_STEPS, StepRefused } from './model-call.js';
import { crashIf } from './crash.js';
void crashIf; // used in part 3
import { log } from '../src/log.js';

/** The course's numbers: a 30-second lease, renewed every 10 seconds; free slots filled every 10 seconds. */
export function settingsFrom(env = process.env) {
  const leaseMs = Number(env.WORKER_LEASE_MS ?? 30000);
  return {
    leaseMs,
    renewEveryMs: Number(env.WORKER_RENEW_MS ?? Math.round(leaseMs / 3)),
    sweepEveryMs: Number(env.WORKER_SWEEP_MS ?? Math.round(leaseMs / 3)),
    // One worker, but it may run two jobs at the same time (Node waits on both calls at once).
    slots: Number(env.WORKER_SLOTS ?? 2),
  };
}

/** A step that failed for a reason that may pass (no answer, a 500) is tried again, up to this many claims.
 *  It is not given back at once: the job keeps its lease, which runs out, and then the sweep claims it
 *  again. So a short outage of the model API costs one lease of waiting, not all the tries in a row. */
export const MAX_ATTEMPTS = 3;

/** Thrown into a running call when the worker must stop now (a second Ctrl+C). */
export class StopNow extends Error {}

/**
 * The idempotency key of one step of one job. It is made from the job and the step only, never from a
 * clock or a random number, so it is the same after a crash.
 * @param {{ id: number }} job @param {string} stepName
 */
export function stepKey(job, stepName) {
  // TODO(worker) part 1: the key of this step of this job, such as job-41:generate (code exercise 7.5).
  void job;
  return stepName;
}

/**
 * Runs one step, with the lease renewed every renewEveryMs while it runs, then records the step.
 * @param {{ id: number, attempts: number, ownerId: number, generationId: number }} job
 * @param {{ name: string, run: Function, credits?: (result: any) => number }} step
 * @param {{ renew: (job: any) => Promise<boolean>, record: Function, renewEveryMs: number, controller: AbortController }} deps
 */
export async function runStep(job, step, { renew, record, renewEveryMs, controller }) {
  const key = stepKey(job, step.name);
  // TODO(worker) part 1: renew the lease while the step runs. Start a timer with setInterval(..., renewEveryMs)
  //   BEFORE the step starts. Each time it fires, call renew(job): it answers true while the job is still
  //   this worker's. On false (the job was cancelled, or claimed again), abort the step's call:
  //   controller.abort(new Error('the job is no longer this worker\'s: it was cancelled or claimed again')).
  //   Log a renewal that throws with log.warn('lease renewal failed', ...). Stop the timer in finally.
  let timer = null;
  void renew; void renewEveryMs; void log;
  try {
    const result = await step.run(job, key, controller.signal);
    // The answer is read. It is not saved yet.
    // TODO(worker) part 3: crashIf('after-read', job);
    await record(job, step.name, result, step.credits?.(result) ?? 0);
    // The answer is saved (the checkpoint). The job is not marked done yet.
    // TODO(worker) part 3: crashIf('after-save', job);
    return result;
  } finally {
    clearInterval(timer);
  }
}

/**
 * Takes one claimed job through its steps: skip each recorded step, check, do, record. Then done.
 * @returns {Promise<'done' | 'released' | 'failed' | 'cancelled' | 'lost'>}
 */
export async function runJob(job, { store, look, steps, renewEveryMs, leaseMs, controller, stopping }) {
  const recorded = await store.readSteps(job.id);
  let last = null;
  for (const step of steps) {
    // TODO(worker) part 1: a checkpoint. If step.name is in recorded, this step finished before a crash: keep
    //   its result in last and go on to the next step. Do it before the checks, so a step's own charge can
    //   never stop its own job at the credit limit.
    // TODO(worker) part 2: a safe point. If stopping() is true, give the job back (store.releaseJob(job))
    //   and return 'released'.
    // TODO(worker) part 1: the four checks. const refusal = await firstRefusal(job, step, look, new Date()).
    //   A refusal ends the job: store.endJob(job, refusal.status, `${refusal.check}: ${refusal.reason}`),
    //   log it with log.warn('job stopped by a check', ...), and return refusal.status.
    void recorded; void stopping; void firstRefusal;
    log.info('step started', { layer: 'worker', jobId: job.id, step: step.name, key: stepKey(job, step.name) });
    last = await runStep(job, step, {
      renew: (j) => store.renewLease(j, leaseMs),
      record: (j, name, result, credits) => store.recordStep(j, name, result, credits),
      renewEveryMs,
      controller,
    });
    recorded[step.name] = last;
    log.info('step recorded', { layer: 'worker', jobId: job.id, step: step.name, replayed: last?.replayed ?? false });
  }
  return (await store.finishJob(job, last?.text ?? '')) ? 'done' : 'lost';
}

/**
 * The worker: fills its free slots with claimed jobs when it starts and every sweepEveryMs, and again
 * each time a job ends. start() resolves when the worker has stopped.
 */
export function createWorker({
  settings = settingsFrom(), claim = claimNextJob, store = realStore, look = errandLook, steps = GENERATE_STEPS,
} = {}) {
  const { leaseMs, renewEveryMs, sweepEveryMs, slots } = settings;
  /** @type {Map<number, { job: any, controller: AbortController }>} */
  const running = new Map();
  let stopping = false;
  let filling = false;
  let sweepTimer = null;
  let resolveStopped = () => {};
  const stopped = new Promise((resolve) => { resolveStopped = resolve; });

  function finishStopIfIdle() {
    if (stopping && running.size === 0 && !filling) {
      clearInterval(sweepTimer);
      resolveStopped(undefined);
    }
  }

  /** A safe point: no step is cut. Jobs finish the step they are in, record it, and then stop. */
  function stop(why) {
    if (!stopping) {
      stopping = true;
      log.info('worker stopping: each running job finishes its step first', { layer: 'worker', why, running: running.size });
    }
    finishStopIfIdle();
  }

  /** Stop now: abort every running call. The jobs go back to the queue, and their keys make the next try free. */
  function stopNow(why) {
    stop(why);
    for (const { controller } of running.values()) controller.abort(new StopNow(why));
  }

  async function fill() {
    if (filling) return;
    filling = true;
    try {
      // TODO(worker) part 2: the stop request. If the worker is not stopping yet and store.stopRequested()
      //   is true, call stop('a stop request in the database').
      while (!stopping && running.size < slots) {
        const job = await claim(leaseMs);
        if (!job) break;
        log.info('job claimed', { layer: 'worker', jobId: job.id, attempt: job.attempts });
        // The job is claimed and its lease runs. Nothing else has happened yet.
        // TODO(worker) part 3: crashIf('after-claim', job);
        startJob(job);
      }
    } catch (err) {
      log.error('claiming failed', { layer: 'worker', err });
    } finally {
      filling = false;
      finishStopIfIdle();
    }
  }

  async function whenItFails(job, controller, err) {
    if (controller.signal.aborted) {
      if (controller.signal.reason instanceof StopNow) {
        await store.releaseJob(job);
        log.warn('job given back: the worker had to stop at once. If the call reached the API it may be charged; the same key makes the next try free', { layer: 'worker', jobId: job.id });
      } else {
        log.warn('job left: it was cancelled or claimed again. Aborting does not undo a call the API already accepted, so it may still be charged', { layer: 'worker', jobId: job.id, why: String(controller.signal.reason?.message ?? controller.signal.reason) });
      }
      return;
    }
    if (err instanceof StepRefused) {
      await store.endJob(job, 'failed', err.message);
      log.warn('job stopped', { layer: 'worker', jobId: job.id, reason: err.message });
      return;
    }
    if (job.attempts < MAX_ATTEMPTS) {
      log.warn('step failed; the job is tried again with the same key when its lease runs out', { layer: 'worker', jobId: job.id, attempt: job.attempts, err });
      return;
    }
    await store.endJob(job, 'failed', `failed after ${job.attempts} attempts: ${err.message}`);
    log.error('job failed', { layer: 'worker', jobId: job.id, err });
  }

  function startJob(job) {
    const controller = new AbortController();
    running.set(job.id, { job, controller });
    runJob(job, { store, look, steps, renewEveryMs, leaseMs, controller, stopping: () => stopping })
      .then((outcome) => log.info('job ended', { layer: 'worker', jobId: job.id, outcome }))
      .catch((err) => whenItFails(job, controller, err))
      .catch((err) => log.error('could not save the end of a job', { layer: 'worker', jobId: job.id, err }))
      .finally(() => {
        running.delete(job.id);
        if (stopping) finishStopIfIdle();
        else fill();
      });
  }

  return {
    /** Starts claiming (expired leases too) at once and every sweepEveryMs. Resolves when stopped. */
    start() {
      log.info('worker started', { layer: 'worker', pid: process.pid, slots, leaseMs, renewEveryMs, sweepEveryMs });
      sweepTimer = setInterval(fill, sweepEveryMs);
      fill();
      return stopped;
    },
    stop,
    stopNow,
    running: () => running.size,
  };
}
