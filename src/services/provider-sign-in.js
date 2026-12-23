// src/services/provider-sign-in.js (challenge 6)
// "Sign in with" the provider: the rules. No HTTP here (the controller redirects and sets the
// cookie) and no SQL (src/repositories/provider.js).
//
//   start     makes state, nonce and the PKCE verifier, keeps them with this browser's session,
//             and says where to send the browser
//   finish    checks the state, swaps the code for tokens (the library checks the ID token), maps the
//             provider's sub to an Errand user, and starts a new Errand session
//   freshAccessToken   the user's access token, refreshed first when it is about to expire
import * as repo from '../repositories/provider.js';
import * as sessions from '../repositories/sessions.js';
import { beginSignIn, finishSignIn, refreshWith, whyRefused } from '../auth/provider.js';
import { newSessionToken, hashToken, SESSION_SECONDS } from '../auth/sessions.js';
import { log } from '../log.js';

/** A pre-sign-in session lives 10 minutes on the server: long enough to sign in at the provider. */
export const PRE_SIGN_IN_SECONDS = 10 * 60;
/** Refresh an access token this many seconds before it expires, so it never runs out mid-request. */
export const REFRESH_EARLY_SECONDS = 60;

/**
 * @param {string | null} token  the sid the browser sent, if any
 * @param {Date} now
 * @returns {Promise<{ redirectTo: string, token: string }>} the provider address, and the sid to (re)set
 */
export async function start(token, now) {
  // Reuse the browser's session if it has a live one (signed in or not); otherwise make a short
  // pre-sign-in session with no user. The state must be kept somewhere tied to this browser.
  let sid = token;
  if (!sid || !(await repo.sessionExists(hashToken(sid), now))) {
    sid = newSessionToken();
    await repo.insertPreSignInSession(hashToken(sid), new Date(now.getTime() + PRE_SIGN_IN_SECONDS * 1000));
  }
  const attempt = await beginSignIn();
  await repo.saveSignIn(hashToken(sid), attempt);
  log.info('provider sign-in started', { layer: 'service' });
  return { redirectTo: attempt.url.href, token: sid };
}

/**
 * @param {string | null} token   the sid the browser sent with the callback
 * @param {string} search         the callback's query: "?code=...&state=..."
 * @param {Date} now
 * @returns {Promise<{ ok: true, user: import('../shapes/user-model.js').User, token: string } | { ok: false, reason: string }>}
 */
export async function finish(token, search, now) {
  const params = new URLSearchParams(search);
  if (params.has('error')) return { ok: false, reason: `the provider said: ${params.get('error')}` };

  // The state check. With no session, or no sign-in kept with it, Errand cannot know this sign-in:
  // someone else may have started it (a forged callback). takeSignIn deletes what it reads.
  const saved = token ? await repo.takeSignIn(hashToken(token), now) : null;
  // TODO(oauth): the state check, before anything else.
  //   No saved sign-in (no sid cookie, none started with this session, or already used):
  //     return { ok: false, reason: 'unknown state' };
  //   A state in the address that is not the saved one:
  //     return { ok: false, reason: 'state does not match' };
  // Until then, a callback with no saved sign-in fails further down with a TypeError as its reason.

  /** @type {Awaited<ReturnType<typeof finishSignIn>>} */
  let result;
  try {
    result = await finishSignIn(search, /** @type {NonNullable<typeof saved>} */ (saved));
  } catch (err) {
    // The library refused: the provider's answer to the code swap, or a check on the ID token
    // (signature, iss, aud, exp, nonce). Its message says which.
    return { ok: false, reason: `the provider's answer was refused: ${whyRefused(err)}` };
  }
  const { tokens, claims, issuer } = result;

  // sub is the key: it never changes for a person at this issuer. The email is profile data.
  const user = await userFor(issuer, String(claims.sub), typeof claims.email === 'string' ? claims.email : null);
  if (!user) return { ok: false, reason: 'that email already has an Errand account with a password: sign in with your password' };

  await repo.saveTokens({
    userId: user.id, issuer,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token ?? null,
    idToken: /** @type {string} */ (tokens.id_token),
    expiresAt: new Date(now.getTime() + (tokens.expires_in ?? 0) * 1000),
  });

  // A new Errand session with a new id, as in challenge 5: the pre-sign-in session (or the session
  // the browser had) ends here.
  await sessions.remove(hashToken(/** @type {string} */ (token)));
  const fresh = newSessionToken();
  await sessions.insert(hashToken(fresh), user.id, new Date(now.getTime() + SESSION_SECONDS * 1000));
  log.info('user signed in with the provider', { layer: 'service', userId: user.id });
  return { ok: true, user, token: fresh };
}

/**
 * The Errand user for a provider account: found by issuer and sub, or made on the first sign-in.
 * An email that already belongs to a password account is never linked by itself: a provider that
 * lets anyone claim any email would then take over that account. That user gets null.
 * @param {string} issuer @param {string} subject @param {string | null} email
 */
async function userFor(issuer, subject, email) {
  const known = await repo.findUserByIdentity(issuer, subject);
  if (known) return known;
  const made = await repo.insertUserWithoutPassword((email ?? `${subject}@users.invalid`).trim().toLowerCase());
  if (!made) return null;
  let linked;
  try {
    linked = await repo.insertIdentity(issuer, subject, made.id);
  } catch (err) {
    // Leave no user behind without its identity: the next sign-in would find its email taken.
    await repo.deleteUser(made.id);
    throw err;
  }
  if (linked) return made;
  // Another callback for the same person linked first: use that user, drop the one made here.
  await repo.deleteUser(made.id);
  return repo.findUserByIdentity(issuer, subject);
}

/**
 * The user's access token for calling the provider, refreshed first if it expires within
 * REFRESH_EARLY_SECONDS. With rotation, the provider sends a new refresh token each time, and the
 * old one stops working, so the new one must be stored.
 * @param {number} userId @param {Date} now
 * @returns {Promise<string | null>} null when the user has no provider tokens
 */
export async function freshAccessToken(userId, now) {
  const stored = await repo.findTokens(userId);
  if (!stored) return null;
  if (stored.expiresAt.getTime() - now.getTime() > REFRESH_EARLY_SECONDS * 1000) return stored.accessToken;
  if (!stored.refreshToken) return null;
  const tokens = await refreshWith(stored.refreshToken);
  await repo.saveTokens({
    ...stored,
    accessToken: tokens.access_token,
    // TODO(oauth): rotation. The answer holds a NEW refresh token (tokens.refresh_token), and the
    // provider now refuses the old one. Keep the new one, or the old one if the answer has none.
    refreshToken: stored.refreshToken,
    idToken: tokens.id_token ?? stored.idToken,
    expiresAt: new Date(now.getTime() + (tokens.expires_in ?? 0) * 1000),
  });
  log.info('provider token refreshed', { layer: 'service', userId });
  return tokens.access_token;
}
