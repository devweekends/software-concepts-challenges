// src/practice-client.js
// Calls the practice model API. This is a stand-in service, not a real paid one.

/**
 * @typedef {{ id: string, text: string, creditsCharged: number, creditsRemaining: number }} PracticeAnswer
 * @typedef {{ ok: true, answer: PracticeAnswer } | { ok: false, status: number, error: string, retryAfterSeconds: number | null }} PracticeResult
 */

/**
 * Asks for an answer and waits for it. Waiting takes 2 to 30 seconds.
 * @param {string} prompt
 * @returns {Promise<PracticeResult>}
 */
export async function generate(prompt) {
  const url = process.env.PRACTICE_API_URL;
  const key = process.env.PRACTICE_API_KEY;
  if (!url || !key) return { ok: false, status: 0, error: 'PRACTICE_API_URL or PRACTICE_API_KEY is not set', retryAfterSeconds: null };
  let response;
  try {
    response = await fetch(`${url}/v1/generate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
      // How long Errand waits before it gives up. PRACTICE_TIMEOUT_MS in .env changes it (module 4 sets it to 10000).
      signal: AbortSignal.timeout(Number(process.env.PRACTICE_TIMEOUT_MS ?? 60000)),
    });
  } catch (err) {
    return { ok: false, status: 0, error: `no answer from the practice API (${/** @type {Error} */ (err).message})`, retryAfterSeconds: null };
  }
  const body = await response.json().catch(() => ({}));
  if (response.ok) return { ok: true, answer: body };
  const retryAfter = Number(response.headers.get('retry-after'));
  return { ok: false, status: response.status, error: body.error ?? `status ${response.status}`, retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null };
}

// The client as an object. Code that calls practiceClient.generate(...) can be given a test double:
// node:test's mock.method(practiceClient, 'generate', ...) swaps the function for one test.
// (A test cannot swap an imported function itself: an ES module's exports are read-only.)
export const practiceClient = { generate, startJob };

/**
 * Asks the practice API to do the work in the background (challenge 4). It answers at once:
 * 202 with a job id, and the result arrives later as a signed webhook.
 * @param {string} prompt
 * @param {string} reference  Errand's own name for the job; the webhook brings it back
 * @returns {Promise<{ ok: true, jobId: string, creditsCharged: number } | { ok: false, status: number, error: string, retryAfterSeconds: number | null }>}
 */
export async function startJob(prompt, reference) {
  const url = process.env.PRACTICE_API_URL;
  const key = process.env.PRACTICE_API_KEY;
  if (!url || !key) return { ok: false, status: 0, error: 'PRACTICE_API_URL or PRACTICE_API_KEY is not set', retryAfterSeconds: null };
  let response;
  try {
    response = await fetch(`${url}/v1/jobs`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, reference }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    return { ok: false, status: 0, error: `no answer from the practice API (${/** @type {Error} */ (err).message})`, retryAfterSeconds: null };
  }
  const body = await response.json().catch(() => ({}));
  if (response.status === 202) return { ok: true, jobId: body.jobId, creditsCharged: body.creditsCharged };
  const retryAfter = Number(response.headers.get('retry-after'));
  return { ok: false, status: response.status, error: body.error ?? `status ${response.status}`, retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null };
}
