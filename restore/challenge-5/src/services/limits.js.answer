// src/services/limits.js (challenge 5)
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
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const used = await creditsUsedSince(ownerId, new Date(midnight));
  if (used < DAILY_CREDIT_LIMIT) return { ok: true, used };
  const nextMidnight = midnight + 24 * 60 * 60 * 1000;
  return { ok: false, used, retryAfterSeconds: Math.max(1, Math.ceil((nextMidnight - now.getTime()) / 1000)) };
}
