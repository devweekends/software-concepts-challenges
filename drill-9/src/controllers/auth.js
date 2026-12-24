// src/controllers/auth.js (provided in challenge 5)
// HTTP in, HTTP out, for sign-up, sign-in and sign-out. The cookie is set here; the rules are in
// src/services/auth.js. A password is never logged, and never sent back.
import * as service from '../services/auth.js';
import { sessionCookie, clearedSessionCookie, readSessionToken } from '../auth/sessions.js';
import { toUserResponse } from '../shapes/user-response.js';
import { readJson } from '../http.js';
import { now } from '../clock.js';
import { log } from '../log.js';

/** The body must be { "email": "...", "password": "..." }, both text. @param {unknown} value */
function credentials(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { email, password } = /** @type {Record<string, unknown>} */ (value);
  return typeof email === 'string' && typeof password === 'string' ? { email, password } : null;
}

const BAD_BODY = { errors: ['send a JSON body like {"email":"you@example.com","password":"at least 12 characters"}'] };

/** POST /auth/sign-up: 201 and the new user. It does not sign in. @type {import('../router.js').Handler} */
export async function signUp(req, res) {
  const body = await readJson(req);
  const input = body.ok ? credentials(body.value) : null;
  if (!input) return res.status(400).json(BAD_BODY);
  const result = await service.signUp(input.email, input.password);
  if (!result.ok) return res.status(result.reason === 'conflict' ? 409 : 400).json({ errors: result.errors });
  res.status(201).json(toUserResponse(result.user));
}

/** POST /auth/sign-in: 200, the user, and a new session cookie. @type {import('../router.js').Handler} */
export async function signIn(req, res) {
  const body = await readJson(req);
  const input = body.ok ? credentials(body.value) : null;
  if (!input) return res.status(400).json(BAD_BODY);
  const result = await service.signIn(input.email, input.password, readSessionToken(req), now());
  if (!result.ok) {
    log.warn('sign-in refused', { layer: 'controller' });
    // The same answer for an unknown email and a wrong password: it does not tell which emails exist.
    return res.status(401).json({ error: 'email or password is wrong' });
  }
  res.setHeader('Set-Cookie', sessionCookie(result.token));
  res.json(toUserResponse(result.user));
}

/** POST /auth/sign-out: ends the session on the server and tells the browser to drop the cookie. @type {import('../router.js').Handler} */
export async function signOut(req, res) {
  await service.signOut(readSessionToken(req));
  res.setHeader('Set-Cookie', clearedSessionCookie());
  res.json({ signedOut: true });
}
