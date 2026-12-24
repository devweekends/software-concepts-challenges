// src/auth/current-user.js (provided in challenge 5)
// Who sent this request? The sid cookie names a session; the session names a user.
import { readSessionToken } from './sessions.js';
import { userForToken } from '../services/auth.js';
import { now } from '../clock.js';

/**
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<import('../shapes/user-model.js').User | null>} the signed-in user, or null
 */
export function currentUser(req) {
  return userForToken(readSessionToken(req), now());
}

/**
 * Wraps a route's handler: with no live session the answer is 401 and the handler never runs.
 * With one, the handler gets the user in ctx.user. Use it in src/routes.js:
 *   router.add('GET', '/tasks', signedIn(tasks.list));
 * @param {(req: import('node:http').IncomingMessage, res: import('../http.js').Res, ctx: { params: Record<string, string>, user: import('../shapes/user-model.js').User }) => Promise<void> | void} handler
 * @returns {import('../router.js').Handler}
 */
export function signedIn(handler) {
  return async (req, res, ctx) => {
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: 'sign in first' });
    return handler(req, res, { ...ctx, user });
  };
}
