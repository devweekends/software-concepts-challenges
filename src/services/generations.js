// src/services/generations.js (challenge 4)
// Generate in the background: say "accepted" at once, do the work later, and let the
// practice API's webhook bring the result. No HTTP and no SQL here.
import * as generations from '../repositories/generations.js';
import { recordDelivery, forgetDelivery } from '../repositories/deliveries.js';
import { getTask } from './tasks.js';
import { practiceClient } from '../practice-client.js';
import { nextDelayMs } from '../backoff.js';
import { log } from '../log.js';

const MAX_TRIES = 4;
// The longest wait before a retry that Errand accepts. A longer Retry-After fails the generation.
const MAX_WAIT_MS = 60000;
const BACKOFF = { baseMs: 500, capMs: 8000 };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Press Generate: write a queued generation and start the work on a timer in this same process.
 * (Module 7 moves the work to a worker process, so it survives a restart.)
 * @param {number} ownerId @param {number} taskId
 */
export async function requestGeneration(ownerId, taskId) {
  const found = await getTask(ownerId, taskId);
  if (!found.ok) return { ok: /** @type {const} */ (false) };
  const generation = await generations.insert(ownerId, taskId);
  setTimeout(() => { sendJob(generation.id, ownerId, found.task.title).catch((err) => log.error('job failed', { layer: 'service', err })); }, 0);
  return { ok: /** @type {const} */ (true), generation };
}

/** Sends the job, and tries again after a 429 with backoff and jitter. */
async function sendJob(generationId, ownerId, prompt) {
  // TODO(retry): call practiceClient.startJob(prompt, `gen-${generationId}`) up to MAX_TRIES times.
  //   accepted: generations.markSent(generationId, result.jobId), then generations.addUsage(ownerId,
  //     generationId, result.creditsCharged), and stop.
  //   a 429 that is not the last try: wait nextDelayMs(attempt, { ...BACKOFF, retryAfterSeconds:
  //     result.retryAfterSeconds }, Math.random), then try again. If that wait is longer than
  //     MAX_WAIT_MS, do not wait: markFailed with a message that says when to try again, and stop.
  //   anything else, or the last try: generations.markFailed(generationId, result.error), and stop.
  void practiceClient; void nextDelayMs; void sleep; void MAX_TRIES; void MAX_WAIT_MS; void BACKOFF;
  await generations.markFailed(generationId, 'sendJob is not written yet');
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
  // TODO(dedupe): first recordDelivery(deliveryId): false means this delivery was handled before,
  // so return 'duplicate'. Then read the generation id from event.reference ('gen-41' is 41) and
  // call generations.finish(id, event.jobId, event.text). Return 'done', or 'not-waiting' when
  // finish changed nothing. If finishing throws, call forgetDelivery(deliveryId) and throw again,
  // so the sender's retry is not mistaken for a repeat.
  void recordDelivery; void forgetDelivery; void deliveryId; void event;
  return 'not-waiting';
}
