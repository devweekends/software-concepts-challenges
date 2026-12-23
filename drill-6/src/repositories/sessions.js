// src/repositories/sessions.js (provided in challenge 5)
// All the SQL about sessions. The id is the SHA-256 of the token (see src/auth/sessions.js).
import { query } from '../db.js';
import { fromUserRow } from '../shapes/user-model.js';

/**
 * @param {string} idHash  hashToken(token)
 * @param {number} userId
 * @param {Date} expiresAt
 */
export async function insert(idHash, userId, expiresAt) {
  await query('INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)', [idHash, userId, expiresAt]);
}

/**
 * The user of a session that has not expired yet. An expired row is treated as no session.
 *   SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1 AND s.expires_at > $2
 * @param {string} idHash
 * @param {Date} now
 * @returns {Promise<import('../shapes/user-model.js').User | null>}
 */
export async function findUser(idHash, now) {
  const result = await query(
    `SELECT u.id, u.email, u.password_hash, u.created_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = $1 AND s.expires_at > $2`,
    [idHash, now],
  );
  return result.rows[0] ? fromUserRow(result.rows[0]) : null;
}

/** Ends a session on the server. @param {string} idHash */
export async function remove(idHash) {
  await query('DELETE FROM sessions WHERE id = $1', [idHash]);
}
