// src/controllers/provider.js (provided in challenge 6)
// HTTP in, HTTP out, for "Sign in with" the provider. Both routes are plain browser visits (GET),
// so the answers are redirects and small pages, not JSON. The rules are in src/services/provider-sign-in.js.
import * as service from '../services/provider-sign-in.js';
import { sessionCookie, readSessionToken } from '../auth/sessions.js';
import { now } from '../clock.js';
import { log } from '../log.js';

/** @param {string} text */
const escapeHtml = (text) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);

/** @param {string} reason */
function failedPage(reason) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Errand: sign-in failed</title></head>
<body style="font-family: system-ui, sans-serif; max-width: 40rem; margin: 2rem auto; padding: 0 1rem;">
<h1>Sign-in with the provider failed</h1>
<p id="reason">${escapeHtml(reason)}</p>
<p><a href="/">Back to Errand</a></p>
</body>
</html>
`;
}

/** GET /auth/provider/start: keeps state, nonce and verifier with the session, then 302 to the provider. @type {import('../router.js').Handler} */
export async function start(req, res) {
  let result;
  try {
    result = await service.start(readSessionToken(req), now());
  } catch (err) {
    log.error('provider sign-in could not start', { layer: 'controller', err });
    return res.status(502).html(failedPage(`Errand could not reach the provider: ${/** @type {Error} */ (err).message}`));
  }
  // The sid cookie is set again on every start: a new pre-sign-in session, or the same one.
  res.setHeader('Set-Cookie', sessionCookie(result.token));
  res.setHeader('Location', result.redirectTo);
  res.status(302).end();
}

/** GET /auth/provider/callback?code=...&state=...: finishes the sign-in, then 302 to the task list. @type {import('../router.js').Handler} */
export async function callback(req, res) {
  const search = new URL(req.url ?? '/', 'http://127.0.0.1').search;
  const result = await service.finish(readSessionToken(req), search, now());
  if (!result.ok) {
    log.warn('provider sign-in refused', { layer: 'controller', reason: result.reason });
    return res.status(400).html(failedPage(result.reason));
  }
  res.setHeader('Set-Cookie', sessionCookie(result.token));
  res.setHeader('Location', '/');
  res.status(302).end();
}
