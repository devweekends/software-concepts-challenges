// src/repositories/provider.js (provided in challenge 6)
// All the SQL about "Sign in with": pre-sign-in sessions, sign-ins under way, provider identities
// and the provider's tokens. The tables are in db/migrations/007_provider_sign_in.sql.
import { query } from '../db.js';
import { fromUserRow } from '../shapes/user-model.js';

/** Is there a session with this id that has not expired? (Signed in or not.) @param {string} idHash @param {Date} now */
export async function sessionExists(idHash, now) {
  const result = await query('SELECT 1 FROM sessions WHERE id = $1 AND expires_at > $2', [idHash, now]);
  return result.rowCount === 1;
}

/**
 * A session with no user yet, for a browser that starts a sign-in with the provider.
 *   INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, NULL, $2)
 * @param {string} idHash @param {Date} expiresAt
 */
export async function insertPreSignInSession(idHash, expiresAt) {
  await query('INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, NULL, $2)', [idHash, expiresAt]);
}

/**
 * Keeps the state, nonce and verifier of a sign-in with the session. A second start in the same
 * browser replaces the first one.
 * @param {string} sessionIdHash @param {{ state: string, nonce: string, verifier: string }} attempt
 */
export async function saveSignIn(sessionIdHash, { state, nonce, verifier }) {
  await query(
    `INSERT INTO provider_sign_ins (session_id, state, nonce, code_verifier) VALUES ($1, $2, $3, $4)
     ON CONFLICT (session_id) DO UPDATE SET state = $2, nonce = $3, code_verifier = $4, created_at = now()`,
    [sessionIdHash, state, nonce, verifier],
  );
}

/**
 * Reads the sign-in kept with this session AND deletes it, in one statement, so it works once.
 * Only a sign-in started in the last 10 minutes counts.
 * @param {string} sessionIdHash @param {Date} now
 * @returns {Promise<{ state: string, nonce: string, verifier: string } | null>}
 */
export async function takeSignIn(sessionIdHash, now) {
  const result = await query(
    `DELETE FROM provider_sign_ins WHERE session_id = $1
     RETURNING state, nonce, code_verifier, created_at > $2::timestamptz - interval '10 minutes' AS fresh`,
    [sessionIdHash, now],
  );
  const row = result.rows[0];
  return row && row.fresh ? { state: row.state, nonce: row.nonce, verifier: row.code_verifier } : null;
}

/**
 * The Errand user that this provider account maps to, or null the first time.
 * @param {string} issuer @param {string} subject
 */
export async function findUserByIdentity(issuer, subject) {
  const result = await query(
    `SELECT u.id, u.email, u.password_hash, u.created_at
       FROM provider_identities p JOIN users u ON u.id = p.user_id
      WHERE p.issuer = $1 AND p.subject = $2`,
    [issuer, subject],
  );
  return result.rows[0] ? fromUserRow(result.rows[0]) : null;
}

/**
 * A new Errand user with no password (password_hash NULL: password sign-in always refuses it).
 * @param {string} email
 * @returns {Promise<import('../shapes/user-model.js').User | null>} null when the email is already used
 */
export async function insertUserWithoutPassword(email) {
  const result = await query(
    'INSERT INTO users (email, password_hash) VALUES ($1, NULL) ON CONFLICT (email) DO NOTHING RETURNING id, email, password_hash, created_at',
    [email],
  );
  return result.rows[0] ? fromUserRow(result.rows[0]) : null;
}

/**
 * Links a provider account to an Errand user. Needs the unique index on (issuer, subject).
 * @param {string} issuer @param {string} subject @param {number} userId
 * @returns {Promise<boolean>} false when another request linked this account first
 */
export async function insertIdentity(issuer, subject, userId) {
  const result = await query(
    'INSERT INTO provider_identities (issuer, subject, user_id) VALUES ($1, $2, $3) ON CONFLICT (issuer, subject) DO NOTHING',
    [issuer, subject, userId],
  );
  return result.rowCount === 1;
}

/** @param {number} userId */
export async function deleteUser(userId) {
  await query('DELETE FROM users WHERE id = $1', [userId]);
}

/**
 * @typedef {{ userId: number, issuer: string, accessToken: string, refreshToken: string | null, idToken: string, expiresAt: Date }} ProviderTokens
 */

/** Stores (or replaces) a user's tokens. @param {ProviderTokens} t */
export async function saveTokens(t) {
  await query(
    `INSERT INTO provider_tokens (user_id, issuer, access_token, refresh_token, id_token, expires_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, now())
     ON CONFLICT (user_id) DO UPDATE SET issuer = $2, access_token = $3, refresh_token = $4, id_token = $5, expires_at = $6, updated_at = now()`,
    [t.userId, t.issuer, t.accessToken, t.refreshToken, t.idToken, t.expiresAt],
  );
}

/** @param {number} userId @returns {Promise<ProviderTokens | null>} */
export async function findTokens(userId) {
  const result = await query(
    'SELECT user_id, issuer, access_token, refresh_token, id_token, expires_at FROM provider_tokens WHERE user_id = $1',
    [userId],
  );
  const row = result.rows[0];
  return row ? {
    userId: row.user_id, issuer: row.issuer, accessToken: row.access_token,
    refreshToken: row.refresh_token, idToken: row.id_token, expiresAt: row.expires_at,
  } : null;
}
