// src/services/auth.js (challenge 5)
// Sign-up, sign-in and sign-out: the rules. No HTTP here (the controller sets the cookie) and no SQL.
import * as users from '../repositories/users.js';
import * as sessions from '../repositories/sessions.js';
import { hashPassword, verifyPassword } from '../auth/passwords.js';
import { newSessionToken, hashToken, SESSION_SECONDS } from '../auth/sessions.js';
import { log } from '../log.js';

export const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 1024;

/** @param {string} email */
const cleanEmail = (email) => email.trim().toLowerCase();

/**
 * Rules: the email is stored lower-case and without spaces around it; the password has at least
 * 12 characters and is hashed exactly as typed (a space at its end is part of it).
 * @param {string} email @param {string} password
 * @returns {Promise<{ ok: true, user: import('../shapes/user-model.js').User } | { ok: false, reason: 'invalid' | 'conflict', errors: string[] }>}
 */
export async function signUp(email, password) {
  const address = cleanEmail(email);
  const errors = [];
  if (!/^[^\s@]+@[^\s@]+$/.test(address) || address.length > 254) errors.push('email must look like name@example.com');
  if (password.length < MIN_PASSWORD_LENGTH) errors.push(`password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  if (password.length > MAX_PASSWORD_LENGTH) errors.push(`password must be at most ${MAX_PASSWORD_LENGTH} characters`);
  if (errors.length > 0) return { ok: false, reason: 'invalid', errors };
  const user = await users.insert(address, await hashPassword(password));
  if (!user) return { ok: false, reason: 'conflict', errors: ['email is already used'] };
  log.info('user signed up', { layer: 'service', userId: user.id });
  return { ok: true, user };
}

// A stored hash for "no such user", made once. Checking a password against it takes as long as a
// real check, so a wrong email is not answered faster than a wrong password.
/** @type {Promise<string> | null} */
let noUserHash = null;

/**
 * @param {string} email @param {string} password
 * @param {string | null} oldToken  the session token the browser already sent, if any
 * @param {Date} now
 * @returns {Promise<{ ok: true, user: import('../shapes/user-model.js').User, token: string } | { ok: false }>}
 */
export async function signIn(email, password, oldToken, now) {
  const user = await users.findByEmail(cleanEmail(email));
  if (!user) {
    noUserHash ??= hashPassword('no user has this password');
    await verifyPassword(password, await noUserHash);
    return { ok: false };
  }
  if (!(await verifyPassword(password, user.passwordHash))) return { ok: false };
  // A session the browser had before signing in ends here, and the new session gets a new token.
  // A token someone planted in the browser before sign-in is then worth nothing (session fixation).
  if (oldToken) await sessions.remove(hashToken(oldToken));
  const token = newSessionToken();
  await sessions.insert(hashToken(token), user.id, new Date(now.getTime() + SESSION_SECONDS * 1000));
  log.info('user signed in', { layer: 'service', userId: user.id });
  return { ok: true, user, token };
}

/** Ends the session on the server. Deleting only the cookie would leave the session usable. @param {string | null} token */
export async function signOut(token) {
  if (token) await sessions.remove(hashToken(token));
}

/**
 * @param {string | null} token @param {Date} now
 * @returns {Promise<import('../shapes/user-model.js').User | null>}
 */
export function userForToken(token, now) {
  return token ? sessions.findUser(hashToken(token), now) : Promise.resolve(null);
}
