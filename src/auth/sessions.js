// src/auth/sessions.js (challenge 5: two cookie headers to finish, marked TODO(auth))
// The session token, the sid cookie that carries it, and reading it back from a request.
//
// The token is 32 random bytes from a cryptographically secure source (randomBytes), written in
// base64url: 43 characters that are safe in a cookie. It cannot be guessed. The database stores
// only its SHA-256, so a copy of the sessions table cannot be used to sign in.
import { createHash, randomBytes } from 'node:crypto';

export const COOKIE_NAME = 'sid';
/** How long a session lasts: 7 days. The server checks it (sessions.expires_at), not only the browser. */
export const SESSION_SECONDS = 7 * 24 * 60 * 60;

/** @returns {string} a new token, for one sign-in */
export function newSessionToken() {
  return randomBytes(32).toString('base64url');
}

/** @param {string} token @returns {string} the SHA-256 of the token in hex: the id the database keeps */
export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

// Secure means "send this cookie over HTTPS only". Errand runs on plain http://127.0.0.1, so it is
// off unless COOKIE_SECURE=true is in .env. In production, behind HTTPS, it must be on.
const secureFlag = () => (process.env.COOKIE_SECURE === 'true' ? '; Secure' : '');

/**
 * The Set-Cookie header that starts a session.
 * @param {string} token
 */
export function sessionCookie(token) {
  // TODO(auth): add the flags, in this order, so the header reads exactly
  //   sid=<token>; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800
  // and ends with secureFlag() ('; Secure' when COOKIE_SECURE=true in .env, nothing otherwise).
  // Chapter 5.4 says what each flag blocks. Max-Age is SESSION_SECONDS.
  void secureFlag;
  return `${COOKIE_NAME}=${token}; Path=/`;
}

/** The Set-Cookie header that ends a session. */
export function clearedSessionCookie() {
  // TODO(auth): the same name, path and flags as sessionCookie, an empty value and Max-Age=0:
  //   sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0   (then secureFlag())
  return `${COOKIE_NAME}=; Path=/`;
}

/**
 * The token from the request's Cookie header, or null. A value that is not 43 base64url characters
 * cannot be one of Errand's tokens, so it is not looked up at all.
 * @param {import('node:http').IncomingMessage} req
 * @returns {string | null}
 */
export function readSessionToken(req) {
  const header = req.headers.cookie ?? '';
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === COOKIE_NAME) {
      const value = rest.join('=');
      return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
    }
  }
  return null;
}
