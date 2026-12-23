// src/repositories/users.js
// Repository: all the SQL about users. It hands up domain models.
import { query } from '../db.js';
import { fromUserRow } from '../shapes/user-model.js';

/**
 * @param {number} id
 * @returns {Promise<import('../shapes/user-model.js').User | null>}
 */
export async function findById(id) {
  const result = await query('SELECT id, email, password_hash, created_at FROM users WHERE id = $1', [id]);
  return result.rows[0] ? fromUserRow(result.rows[0]) : null;
}

/**
 * Challenge 5: find a user to sign in.
 * @param {string} email  already lower-case and trimmed
 * @returns {Promise<import('../shapes/user-model.js').User | null>}
 */
export async function findByEmail(email) {
  const result = await query('SELECT id, email, password_hash, created_at FROM users WHERE email = $1', [email]);
  return result.rows[0] ? fromUserRow(result.rows[0]) : null;
}

/**
 * Challenge 5: a new user. The UNIQUE constraint on email decides whether the email is free, in the
 * same statement: ON CONFLICT DO NOTHING inserts no row when it is taken. (Checking first and inserting
 * after would let two sign-ups with the same email both pass the check.)
 * @param {string} email
 * @param {string} passwordHash
 * @returns {Promise<import('../shapes/user-model.js').User | null>} null when the email is already used
 */
export async function insert(email, passwordHash) {
  const result = await query(
    'INSERT INTO users (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING id, email, password_hash, created_at',
    [email, passwordHash],
  );
  return result.rows[0] ? fromUserRow(result.rows[0]) : null;
}
