// src/auth/provider.js (challenge 6)
// Everything Errand asks the identity provider, through openid-client (a maintained OpenID Connect
// library, pinned in package.json). Errand never writes its own JWT or PKCE code for real use: the
// library checks the ID token's signature, iss, aud, exp and nonce, and the PKCE and state values.
//
// Errand is a public client: it is copied to many laptops, so a secret inside it would not be a
// secret. It has a client id and no client secret, and it always uses PKCE with S256.
//
// Settings, read at each call (tests and the drill change them):
//   OIDC_ISSUER        the provider's address, such as http://localhost:8080/errand
//   OIDC_CLIENT_ID     Errand's client id at the provider, such as errand
//   OIDC_REDIRECT_URI  where the provider sends the browser back, such as http://127.0.0.1:3000/auth/provider/callback
import * as client from 'openid-client';

/** The three settings, or an error that says which one is missing. */
export function providerSettings() {
  const settings = {
    issuer: process.env.OIDC_ISSUER,
    clientId: process.env.OIDC_CLIENT_ID,
    redirectUri: process.env.OIDC_REDIRECT_URI,
  };
  for (const [name, value] of [['OIDC_ISSUER', settings.issuer], ['OIDC_CLIENT_ID', settings.clientId], ['OIDC_REDIRECT_URI', settings.redirectUri]]) {
    if (!value) throw new Error(`${name} is not set. Copy the three OIDC_ lines from .env.example into your .env and restart Errand.`);
  }
  return /** @type {{ issuer: string, clientId: string, redirectUri: string }} */ (settings);
}

// The provider's own description of itself (its discovery document, at
// <issuer>/.well-known/openid-configuration): where to send the browser, where to swap a code for
// tokens, and where its public keys are. Fetched on first use and kept. A failed fetch is not kept,
// so Errand starts even when the provider is down, and works once it is up.
/** @type {Map<string, Promise<client.Configuration>>} */
const configurations = new Map();

/** @returns {Promise<client.Configuration>} */
export function providerConfiguration() {
  const { issuer, clientId } = providerSettings();
  const key = `${issuer} ${clientId}`;
  if (!configurations.has(key)) {
    const plainHttp = new URL(issuer).protocol === 'http:';
    const loading = client.discovery(new URL(issuer), clientId, undefined, client.None(), {
      execute: [
        // The local provider runs on plain http on your laptop. A real provider is always https:
        // never allow plain http for one.
        ...(plainHttp ? [client.allowInsecureRequests] : []),
        // By default the library trusts an ID token that comes straight from the token endpoint,
        // because the TLS connection proves who sent it. Errand also checks its signature against
        // the provider's public keys (its JWKS), as the course asks.
        client.enableNonRepudiationChecks,
      ],
    });
    loading.catch(() => configurations.delete(key));
    configurations.set(key, loading);
  }
  return /** @type {Promise<client.Configuration>} */ (configurations.get(key));
}

/**
 * Step 1 of a sign-in: the values this browser's sign-in will be checked against, and the
 * provider address to send the browser to.
 *   state     one-time random text; the callback must bring the same one back (stops a forged callback)
 *   nonce     one-time random text the provider copies into the ID token (stops a replayed ID token)
 *   verifier  the PKCE code verifier: kept on Errand's server; only its SHA-256 (the code challenge,
 *             S256) goes to the provider. A stolen code is useless without it.
 * @returns {Promise<{ url: URL, state: string, nonce: string, verifier: string }>}
 */
export async function beginSignIn() {
  const config = await providerConfiguration();
  const { redirectUri } = providerSettings();
  const state = client.randomState();
  // TODO(oauth): make a nonce and a PKCE code verifier with the library (client.randomNonce() and
  // client.randomPKCECodeVerifier()), and add three parameters to the address below: nonce,
  // code_challenge (await client.calculatePKCECodeChallenge(verifier)) and code_challenge_method 'S256'.
  // Until then the provider gets no challenge, so a stolen code works for anyone, and the ID token has no nonce.
  const nonce = '';
  const verifier = '';
  const url = client.buildAuthorizationUrl(config, {
    redirect_uri: redirectUri,
    scope: 'openid email',
    state,
  });
  return { url, state, nonce, verifier };
}

/**
 * Step 2: the provider sent the browser back with ?code=...&state=... . Swap the code for tokens,
 * server to server, sending the verifier, and check the ID token. Throws when anything is wrong.
 * @param {string} search  the query part of the callback address, such as "?code=...&state=..."
 * @param {{ state: string, nonce: string, verifier: string }} saved  what beginSignIn made for this browser
 */
export async function finishSignIn(search, saved) {
  const config = await providerConfiguration();
  const { redirectUri } = providerSettings();
  // The library sends the redirect address again with the code (it must be exactly the one the
  // authorize step used), so build the current address from the setting, never from the Host header.
  const currentUrl = new URL(redirectUri);
  currentUrl.search = search;
  // TODO(oauth): send the verifier with the code (pkceCodeVerifier: saved.verifier), and ask the
  // library to check the ID token's nonce against the saved one (expectedNonce: saved.nonce).
  const tokens = await client.authorizationCodeGrant(config, currentUrl, {
    expectedState: saved.state,
    idTokenExpected: true,
  });
  const claims = tokens.claims();
  if (!claims) throw new Error('the provider sent no ID token');
  return { tokens, claims, issuer: config.serverMetadata().issuer };
}

/**
 * Asks the provider for a new access token with a refresh token. With rotation, the answer also
 * holds a new refresh token, and the old one stops working.
 * @param {string} refreshToken
 */
export async function refreshWith(refreshToken) {
  const config = await providerConfiguration();
  return client.refreshTokenGrant(config, refreshToken);
}

/**
 * The library's errors are general ("invalid response encountered") and keep the exact reason in
 * err.cause, such as: unexpected ID Token "nonce" claim value. This joins them into one line.
 * @param {unknown} err
 */
export function whyRefused(err) {
  const parts = [];
  for (let e = /** @type {any} */ (err); e && parts.length < 4; e = e.cause) {
    if (typeof e.message === 'string' && !parts.includes(e.message)) parts.push(e.message);
    else if (typeof e.error === 'string') parts.push(`${e.error}${e.error_description ? `: ${e.error_description}` : ''}`);
  }
  return parts.join(': ') || String(err);
}
