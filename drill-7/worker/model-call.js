// worker/model-call.js (challenge 7)
// The one paid step of a Generate job: ask the practice model API for an answer, and wait for it.
// It sends an Idempotency-Key made from the job and the step (job-41:generate). The key is the same
// every time this step of this job runs, also after a crash, so the API charges for it only once and
// sends the same answer again to a repeat.
import { setTimeout as sleep } from 'node:timers/promises';
import { nextDelayMs } from '../src/backoff.js';
import { crashIf } from './crash.js';

// The longest wait for a 429 that the worker accepts inside a step. A longer Retry-After means the
// day's credits are gone, so the job fails and says when to try again.
const MAX_WAIT_MS = 60000;
const MAX_TRIES = 4;
const BACKOFF = { baseMs: 500, capMs: 8000 };

/** A refusal that ends the job with a named reason, such as the practice API's 429 with a long wait. */
export class StepRefused extends Error {
  /** @param {'credit limit' | 'practice API'} check @param {string} reason */
  constructor(check, reason) { super(`${check}: ${reason}`); this.check = check; this.reason = reason; }
}

/**
 * @param {{ id: number, prompt: string }} job
 * @param {string} key  the idempotency key, such as job-41:generate
 * @param {AbortSignal} signal  aborted when the job is cancelled, or when the worker must stop now
 * @returns {Promise<{ answerId: string, text: string, creditsCharged: number, replayed: boolean }>}
 */
export async function callModel(job, key, signal) {
  const url = process.env.PRACTICE_API_URL;
  const apiKey = process.env.PRACTICE_API_KEY;
  if (!url || !apiKey) throw new StepRefused('practice API', 'PRACTICE_API_URL or PRACTICE_API_KEY is not set');
  const timeoutMs = Number(process.env.PRACTICE_TIMEOUT_MS ?? 60000);
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${url}/v1/generate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify({ prompt: job.prompt }),
      // Either one ends the wait: the job's own signal (cancel, stop now) or the time limit.
      signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    });
    // The request was sent and the API has charged for it (a 2xx). The answer is not read yet.
    if (response.ok) crashIf('after-charge', job);
    const body = await response.json().catch(() => ({}));
    if (response.ok) {
      return { answerId: body.id, text: body.text, creditsCharged: body.creditsCharged, replayed: response.headers.get('idempotency-replayed') === 'true' };
    }
    // 409: a call with this key is still running at the API (the one from before a crash). It was paid
    // for, so do not start another: wait a moment and ask again with the same key.
    if (response.status === 409 && attempt < 120) {
      await sleep(1000, undefined, { signal });
      continue;
    }
    if (response.status === 429) {
      const retryAfterSeconds = Number(response.headers.get('retry-after')) || null;
      const wait = nextDelayMs(attempt, { ...BACKOFF, retryAfterSeconds }, Math.random);
      if (wait > MAX_WAIT_MS || attempt >= MAX_TRIES - 1) {
        throw new StepRefused('credit limit', `no credits left: the practice API says try again in ${retryAfterSeconds} seconds`);
      }
      // A 429 is not saved against the key by the practice API, so the same key can be sent again.
      await sleep(wait, undefined, { signal });
      continue;
    }
    // Another 4xx (a wrong key, a key used with another prompt) will not get better by trying again.
    if (response.status < 500) throw new StepRefused('practice API', `it answered ${response.status}: ${body.error ?? 'no error message'}`);
    // A 5xx may pass. The job is tried again when its lease runs out (see whenItFails in loop.js).
    throw new Error(`the practice API answered ${response.status}: ${body.error ?? 'no error message'}`);
  }
}

/** The steps of a Generate job, in order. spendsCredits: the credit limit is checked before it. */
export const GENERATE_STEPS = [
  { name: 'generate', spendsCredits: true, run: callModel, credits: (result) => result.creditsCharged ?? 0 },
];
