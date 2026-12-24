// src/repositories/usage.js (provided in challenge 5)
// Reads the usage rows of challenge 4: one row per call that spent credits.
import { query } from '../db.js';

/**
 * The credits one user has spent since a moment (for the daily limit: since 00:00 UTC today).
 *   SELECT COALESCE(sum(credits), 0) FROM usage WHERE owner_id = $1 AND created_at >= $2
 * @param {number} ownerId
 * @param {Date} since
 * @returns {Promise<number>}
 */
export async function creditsUsedSince(ownerId, since) {
  const result = await query(
    'SELECT COALESCE(sum(credits), 0)::int AS used FROM usage WHERE owner_id = $1 AND created_at >= $2',
    [ownerId, since],
  );
  return result.rows[0].used;
}
