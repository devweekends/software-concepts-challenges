// src/services/limits.js (challenge 5: one function to write, marked TODO(auth))
// The daily credit limit: each user may spend 200 credits per day (UTC), counted from the usage rows.
// Both Generate routes ask here before they call the practice API.
import { creditsUsedSince } from '../repositories/usage.js';
import { now as clockNow } from '../clock.js';

export const DAILY_CREDIT_LIMIT = 200;

/**
 * @param {number} ownerId
 * @param {Date} [now]
 * @returns {Promise<{ ok: true, used: number } | { ok: false, used: number, retryAfterSeconds: number }>}
 *   retryAfterSeconds: the seconds until 00:00 UTC, when the day's count starts again
 */
export async function checkDailyLimit(ownerId, now = clockNow()) {
  // TODO(auth): add up the credits this user has spent since 00:00 UTC today:
  //   creditsUsedSince(ownerId, <00:00 UTC of now's day>)   (Date.UTC(...) gives it)
  // Under DAILY_CREDIT_LIMIT: { ok: true, used }. At or over it: { ok: false, used, retryAfterSeconds },
  // where retryAfterSeconds is the whole seconds (rounded up, at least 1) until the next 00:00 UTC.
  void creditsUsedSince; void ownerId; void now;
  return { ok: true, used: 0 };
}
