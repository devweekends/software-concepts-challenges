// src/services/limits.js (challenge 5, changed in challenge 8)
// The daily credit limit: each user may spend 200 credits per day (UTC), counted by the usage context.
// Both Generate routes and the worker ask here before they call the practice API.
// Challenge 8: the credits come from src/usage/, in its words (an account's credits on a day), not from the table.
import { creditsOn, dayOf } from '../usage/index.js';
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
  const used = await creditsOn(ownerId, dayOf(now));
  if (used < DAILY_CREDIT_LIMIT) return { ok: true, used };
  const nextMidnight = midnight + 24 * 60 * 60 * 1000;
  return { ok: false, used, retryAfterSeconds: Math.max(1, Math.ceil((nextMidnight - now.getTime()) / 1000)) };
}
