// src/services/generations.js (challenge 4, changed in challenges 7 and 8)
// Generate in the background: say "accepted" at once, and do the work later. From challenge 7 the
// worker (node worker.js start) does the work; challenge 4's timer and webhook stay for its own tests.
// No HTTP and no SQL here.
import * as generations from '../repositories/generations.js';
import { insertGenerationWithJob } from '../repositories/jobs.js';
import { recordDelivery, forgetDelivery } from '../repositories/deliveries.js';
import { getTask } from './tasks.js';
import { checkDailyLimit } from './limits.js';
import { recordCall, toUsageRecord } from '../usage/index.js';
import { practiceClient } from '../practice-client.js';
import { nextDelayMs } from '../backoff.js';
import { log } from '../log.js';

const MAX_TRIES = 4;
// The longest wait before a retry that Errand accepts. A longer Retry-After fails the generation.
const MAX_WAIT_MS = 60000;
const BACKOFF = { baseMs: 500, capMs: 8000 };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Press Generate: write a queued generation and a job for the worker, and answer at once.
 * The worker is a separate program, so the work survives a restart of Errand.
 * GENERATE_WITH=timer keeps challenge 4's way instead: a timer in this process, and the webhook.
 * Only test/async-generate.test.js sets it.
 * @param {number} ownerId @param {number} taskId
 */
export async function requestGeneration(ownerId, taskId) {
  const found = await getTask(ownerId, taskId);
  if (!found.ok) return { ok: /** @type {const} */ (false), reason: /** @type {const} */ ('not-found') };
  // Challenge 5: the daily credit limit is checked before any job is sent.
  const limit = await checkDailyLimit(ownerId);
  if (!limit.ok) return { ok: /** @type {const} */ (false), reason: /** @type {const} */ ('limit'), retryAfterSeconds: limit.retryAfterSeconds };
  if (process.env.GENERATE_WITH === 'timer') {
    const generation = await generations.insert(ownerId, taskId);
    setTimeout(() => { sendJob(generation.id, ownerId, found.task.title).catch((err) => log.error('job failed', { layer: 'service', err })); }, 0);
    return { ok: /** @type {const} */ (true), generation };
  }
  // Challenge 7: one statement writes the generation and its job. The worker claims the job.
  const { generation, workerJobId } = await insertGenerationWithJob(ownerId, taskId, found.task.title);
  log.info('job queued for the worker', { layer: 'service', generationId: generation.id, jobId: workerJobId });
  return { ok: /** @type {const} */ (true), generation };
}

/** Sends the job, and tries again after a 429 with backoff and jitter. */
async function sendJob(generationId, ownerId, prompt) {
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const result = await practiceClient.startJob(prompt, `gen-${generationId}`);
    if (result.ok) {
      await generations.markSent(generationId, result.jobId);
      await recordCall(toUsageRecord({ ownerId, generationId, creditsCharged: result.creditsCharged }));
      log.info('job sent', { layer: 'service', generationId, jobId: result.jobId, attempt });
      return;
    }
    if (result.status !== 429 || attempt === MAX_TRIES - 1) {
      await generations.markFailed(generationId, result.error);
      log.warn('job refused', { layer: 'service', generationId, status: result.status, error: result.error });
      return;
    }
    const wait = nextDelayMs(attempt, { ...BACKOFF, retryAfterSeconds: result.retryAfterSeconds }, Math.random);
    // A Retry-After of hours means the daily credits are gone. Waiting that long inside one request's
    // timer is not a plan: fail the generation and say when to try again.
    if (wait > MAX_WAIT_MS) {
      await generations.markFailed(generationId, `no credits left: the practice API says try again in ${result.retryAfterSeconds} seconds`);
      log.warn('429 with a long Retry-After, not waiting', { layer: 'service', generationId, retryAfterSeconds: result.retryAfterSeconds });
      return;
    }
    log.info('429, waiting before the next try', { layer: 'service', generationId, attempt, waitMs: Math.round(wait) });
    await sleep(wait);
  }
}

/** @param {number} ownerId @param {number} id */
export function getGeneration(ownerId, id) {
  return generations.findById(ownerId, id);
}

/**
 * A verified webhook arrived. A repeated delivery is noticed and does nothing.
 * The generation is found by the reference Errand sent with the job (gen-<id>), not by the job id:
 * the webhook can arrive before Errand has saved the job id.
 * @param {string} deliveryId @param {{ type?: string, jobId?: string, reference?: string, text?: string }} event
 * @returns {Promise<'done' | 'duplicate' | 'not-waiting'>}
 */
export async function handleJobCompleted(deliveryId, event) {
  if (!(await recordDelivery(deliveryId))) return 'duplicate';
  try {
    const id = Number(/^gen-([0-9]+)$/.exec(String(event.reference))?.[1]);
    const finished = Number.isInteger(id) && (await generations.finish(id, String(event.jobId), String(event.text ?? '')));
    return finished ? 'done' : 'not-waiting';
  } catch (err) {
    // Handling failed: forget the mark, so the sender's retry is handled and not ignored.
    await forgetDelivery(deliveryId);
    throw err;
  }
}
