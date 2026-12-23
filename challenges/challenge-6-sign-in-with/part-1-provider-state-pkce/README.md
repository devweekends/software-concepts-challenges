# Challenge 6, part 1: sign in with a local identity provider

Goal: Errand gets a "Sign in with the local provider" link. You click it, the browser goes to an identity provider that runs on your laptop, you sign in there, and the provider sends you back to Errand, which now knows who you are. Errand never sees a password. It uses a maintained library, `openid-client`, for the flow and for every check on the tokens. You add the `state`, the `nonce` and PKCE, map the provider's `sub` to an Errand user, keep the three tokens on the server, and refresh them when the provider rotates the refresh token. Then you find out why a copy of Errand cannot finish a sign-in.

This challenge goes with module 6 of the course, Sign in with another site: tokens, OAuth and PKCE.

**The provider is a fake made for tests.** Its own README says "testing only". Any name signs in, with no password. Never type a real account name or a real password into it.

## Get the files of this challenge

If your copy was made before this challenge was added (the `template` remote is from challenge 2; add it first if `git remote -v` does not list it):

```
git fetch template
git checkout template/challenge-6 -- challenges/challenge-6-sign-in-with drill-6 provider docker-compose.yml package.json package-lock.json .env.example src/auth/provider.js src/services/provider-sign-in.js src/repositories/provider.js src/controllers/provider.js tools/drill.mjs tools/restore.mjs tools/decode-jwt.mjs restore
npm install
git commit -m "Add the files of challenge 6"
```

`src/routes.js` and `src/views/sign-in.js` are not in the list: you add a few lines to each yourself in step 4. If you changed `docker-compose.yml` yourself, compare with `git diff HEAD~1` after the commit.

## Install and start the provider

```
npm install
docker compose --profile auth up -d
curl.exe http://localhost:8080/isalive
```

`npm install` adds `openid-client` 6.9.1 (pinned in `package.json`) and the two packages it uses, `jose` and `oauth4webapi`: about 600 KB, no install scripts. The second line starts the provider, `ghcr.io/navikt/mock-oauth2-server:6.1.4`. The first time it downloads 142 MiB (501 MB on disk); idle, it uses about 150 MiB of memory. It is a Java program, so give it 10 to 20 seconds before the last line answers `alive and well`. A plain `docker compose up -d` never starts it: it belongs to the Compose profile `auth`. Stop it when you are done for the day with `docker compose --profile auth stop provider`.

Then copy the three `OIDC_` lines from `.env.example` into your `.env`:

```
OIDC_ISSUER=http://localhost:8080/errand
OIDC_CLIENT_ID=errand
OIDC_REDIRECT_URI=http://127.0.0.1:3000/auth/provider/callback
```

There is no client secret. Errand is a public client: it is copied to many laptops, so a secret inside it would not be a secret. PKCE does the job a secret cannot do here.

**Why `localhost` for the provider, when Errand is always `127.0.0.1`?** For the browser, `localhost` and `127.0.0.1` are two different sites (a site ignores the port). A real provider is usually another site than the app (a provider on a sister address such as `accounts.example.com` for `app.example.com` would be the same site), so the provider is reached as `localhost` to behave like the usual case. Everything else in Errand stays on `127.0.0.1`.

The provider's settings are in `provider/config.json`: it shows a sign-in page (`"interactiveLogin": true`), it rotates refresh tokens (`"rotateRefreshToken": true`), and it puts an `email` claim in each token, made from the name you type: `nadia` becomes `nadia@example.com`.

## Start the challenge

```
node tools/start-challenge.mjs 6
```

It copies the migration `db/migrations/007_provider_sign_in.sql` and the tests `test/provider-sign-in.test.js` into place. **Do not run `node tools/migrate.mjs` yet**: first finish the migration (step 1). If you ran it too early, add the index in a new file, `008_provider_identities_unique.sql`.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Identity provider | The site that knows who you are and signs you in, such as Google. Here: the fake on port 8080 |
| Issuer | The provider's own address, `http://localhost:8080/errand`. Every token it makes says so in its `iss` claim |
| Client id | Errand's name at the provider, `errand`. Tokens made for Errand carry it in their `aud` claim |
| Public client | An app that cannot keep a secret, because every user has a copy of it. Errand is one |
| Authorization code | A short-lived, one-time code the provider puts in the address that sends you back. Errand swaps it for tokens, server to server |
| `state` | Random text Errand makes, keeps on its server, and sends along. The provider sends it back unchanged. If the two differ, the callback was not started by you |
| `nonce` | Random text Errand makes and keeps. The provider copies it into the ID token, so an ID token made for another sign-in is refused |
| PKCE verifier and challenge | Errand keeps a random verifier and sends only its SHA-256 (the challenge, `S256`). To swap the code, the verifier must come with it, so a stolen code is useless |
| ID token | A signed JWT that says who signed in, for which app (`aud`), from which issuer (`iss`), until when (`exp`) |
| Access token | What Errand would send to the provider's other services to act for you |
| Refresh token | Gets a new access token when the old one expires. With rotation, each refresh gives a new refresh token and the old one stops working |
| `sub` | The person's id at the issuer. It never changes, so Errand links accounts by issuer and `sub`, never by email |
| Discovery document | `http://localhost:8080/errand/.well-known/openid-configuration`: where the sign-in page, the token address and the public keys (JWKS) are |

## How one sign-in goes

| # | Who | Address | What happens | Code |
|---|---|---|---|---|
| 1 | Browser | `GET http://127.0.0.1:3000/auth/provider/start` | Errand makes `state`, `nonce` and a verifier, keeps them with the browser's session (a short pre-sign-in session if there is none), sets the `sid` cookie and answers 302 | [services/provider-sign-in.js](../../../src/services/provider-sign-in.js) `start`, [auth/provider.js](../../../src/auth/provider.js) `beginSignIn` |
| 2 | Browser | `GET http://localhost:8080/errand/authorize?client_id=errand&redirect_uri=...&state=...&nonce=...&code_challenge=...&code_challenge_method=S256` | The provider's sign-in page | |
| 3 | Browser | `POST http://localhost:8080/errand/authorize` | You type a name and press Sign-in. The provider answers 302 | |
| 4 | Browser | `GET http://127.0.0.1:3000/auth/provider/callback?code=...&state=...` | Errand checks the state, swaps the code with the verifier, checks the ID token, finds or makes the user, starts a new session and answers 302 | [services/provider-sign-in.js](../../../src/services/provider-sign-in.js) `finish`, [auth/provider.js](../../../src/auth/provider.js) `finishSignIn` |
| 5 | Errand | `POST http://localhost:8080/errand/token` | Server to server: the code and the verifier go in, the three tokens come out. The browser never sees this | `openid-client` |
| 6 | Browser | `GET http://127.0.0.1:3000/` | Your task list | |

The tables are in the migration: a session may now have no user (a pre-sign-in session), `provider_sign_ins` keeps the state, nonce and verifier with the session until the callback reads them (once), `provider_identities` links an issuer and `sub` to an Errand user, and `provider_tokens` keeps the tokens on the server, one row per user. A user made by the provider has no password (`password_hash` is empty), so password sign-in always refuses them. If the provider's email already belongs to an Errand account with a password, Errand refuses the sign-in instead of joining the two: a provider that let anyone claim any email would otherwise hand over that account.

## Steps

Each place to change in the new files has a comment that starts with `TODO(oauth)`. Run the commands in PowerShell, in your copy, with the provider running. They are the same on macOS and Linux (`curl` instead of `curl.exe`).

| # | Do this | What you should see |
|---|---|---|
| 1 | `db/migrations/007_provider_sign_in.sql`: add the unique index on `provider_identities (issuer, subject)` (`TODO(oauth)`). Then `node tools/migrate.mjs` | `applied 007_provider_sign_in.sql` |
| 2 | `node --env-file=.env --test test/provider-sign-in.test.js` | Nine tests, all failing. Most say `start answered 404`: the routes are not there yet |
| 3 | Read `src/repositories/provider.js` and `src/controllers/provider.js` (provided) | |
| 4 | [src/routes.js](../../../src/routes.js): add the two routes, and [src/views/sign-in.js](../../../src/views/sign-in.js): add the link (code below) | 3 pass, 6 fail. One failure is `200 !== 400` in "the provider refuses to swap a code without the PKCE verifier": with no challenge in the address, a stolen code works |
| 5 | [src/auth/provider.js](../../../src/auth/provider.js) `beginSignIn`: a nonce, a verifier, and three more parameters (`TODO(oauth)`) | 2 pass, 7 fail. That is progress: the provider now refuses Errand's own swap, `invalid_pkce: code_verifier is required when code_challenge is present`, because Errand does not send the verifier yet |
| 6 | [src/auth/provider.js](../../../src/auth/provider.js) `finishSignIn`: send the verifier, check the nonce (`TODO(oauth)`) | 6 pass, 3 fail. You can sign in now (try the page). The state tests and the refresh test fail |
| 7 | [src/services/provider-sign-in.js](../../../src/services/provider-sign-in.js) `finish`: the state check (`TODO(oauth)`) | 8 pass, 1 fail |
| 8 | [src/services/provider-sign-in.js](../../../src/services/provider-sign-in.js) `freshAccessToken`: keep the rotated refresh token (`TODO(oauth)`) | All nine pass |
| 9 | `npm test` | Every test passes; the nine new ones are part of the count. Without the provider running, eight of the nine are skipped with a message that says how to start it |
| 10 | The page: `npm start`, open http://127.0.0.1:3000, sign out if you are signed in, and click "Sign in with the local provider" | The provider's page. Type a name (`nadia`) and press Sign-in: you are back on Errand, "Signed in as nadia@example.com" |
| 11 | The addresses (below) | Six addresses: Errand's sign-in page, then rows 1 to 4 and 6 of the table above. Row 5 is not there: Errand's server makes that call, not the browser |
| 12 | Your ID token: `node tools/decode-jwt.mjs` | Its header (`"alg": "RS256"`) and claims: `iss`, `aud`, `sub`, `nonce`, `exp`, `email` |
| 13 | A code without the verifier, by hand (below) | `400` with `"error" : "invalid_grant"` |
| 14 | The drill (below) | |
| 15 | `node --test challenges/challenge-6-sign-in-with/part-1-provider-state-pkce/verify.mjs` | Every check passes |

### Step 4: the two routes and the link

In `src/routes.js`, next to the other imports:

```js
import * as provider from './controllers/provider.js';
```

and after the three `/auth` routes:

```js
  // Challenge 6: "Sign in with" the local identity provider. Both are open: nobody is signed in yet.
  router.add('GET', '/auth/provider/start', provider.start);
  router.add('GET', '/auth/provider/callback', provider.callback);
```

They are not wrapped in `signedIn(...)`: the person is not signed in yet. Both are plain browser visits (GET), so they answer with redirects and small pages, not JSON.

In `src/views/sign-in.js`, put the link between the sign-in form and the "New here? Make an account" heading:

```html
<h2>Or sign in with another site</h2>
<p><a id="sign-in-with-provider" href="/auth/provider/start">Sign in with the local provider</a></p>
```

It is a plain link, not a form or a script: the browser simply goes to Errand's start address, and Errand sends it on to the provider.

### Step 5 and 6: what the library does for you

`beginSignIn` and `finishSignIn` are thin: the library makes the random values, builds the address and does every check. The comments in `src/auth/provider.js` name the functions to call. Two settings in `providerConfiguration` are worth reading. `allowInsecureRequests` lets the library talk to a provider on plain `http`, which is only right for this local one. `enableNonRepudiationChecks` makes the library check the ID token's signature against the provider's public keys too; by default it trusts a token that comes straight from the token address over HTTPS.

When a check fails, the library's message is general (`unexpected JWT claim value encountered`) and the exact reason is in its `cause` (`unexpected ID Token "nonce" claim value`). `whyRefused` joins the two, so the page and the log say what went wrong.

### Step 8: refresh and rotation

`freshAccessToken(userId, now)` gives the user's access token, and refreshes it first when it expires within 60 seconds. The provider's tokens last 3600 seconds, so the test passes a `now` one hour later instead of waiting. With rotation on, the answer holds a new refresh token and the provider refuses the old one from then on (`400`, `invalid_grant`, `unknown refresh_token`). If Errand kept the old one, the next refresh would fail and the person would have to sign in again.

## The addresses, in Chrome

Open DevTools (F12, macOS Cmd+Option+I), Network, tick **Preserve log** (the sign-in moves between two sites, and without it the list is cleared), and sign in as in step 10. Copy the address and status of each request into `results.md`. The provider's page also loads a font from `fonts.googleapis.com`; that request is the page's style, not part of the sign-in.

## A code without the verifier, by hand

Play the attacker who caught the code on its way back to Errand: you have the code, not the verifier. With Errand running:

```
curl.exe -s -i http://127.0.0.1:3000/auth/provider/start
```

Copy the `Location` address (the provider's, with `state`, `nonce` and `code_challenge` in it). Fill in the provider's form by hand, with the address in double quotes:

```
curl.exe -s -i -X POST "<the Location address>" --data "username=nadia"
```

Its `Location` is Errand's callback with `code=...`. Do not open it. Swap the code without a verifier:

```
curl.exe -s -i -X POST http://localhost:8080/errand/token --data "grant_type=authorization_code" --data "client_id=errand" --data-urlencode "redirect_uri=http://127.0.0.1:3000/auth/provider/callback" --data "code=<the code>"
```

The provider answers `400` with `invalid_grant` and `invalid_pkce: code_verifier is required when code_challenge is present`, and its log says the same: `docker compose logs provider`. The code is now used up.

## The drill (15 minutes)

```
node tools/drill.mjs 6
```

It starts a copy of Errand on port 3001 that signs in with the same provider (the provider must be running). The copy is Errand at the end of this challenge, with one thing changed; its code is in `drill-6/src/`. In Chrome, open http://127.0.0.1:3001, sign out if you are signed in, click "Sign in with the local provider", type a name and press Sign-in. The provider signs you in, and the copy says the sign-in failed. Your tools are the Network tab (with Preserve log) and the provider's log, `docker compose logs provider`.

Write a hypothesis and a prediction before you look for the cause, then write it up in `drill-6.md` in this folder, from the challenge 2 template. Press Ctrl+C to stop the drill.

Your support during the drill is three questions only, the ones a mentor would ask: what do you see, what do you think, what will you check?

Cookies do not care about ports: the copy on 3001 and your Errand on 3000 share the `sid` cookie. Sign in again on 3000 afterwards.

<details><summary>Hint 1 (after 15 minutes)</summary>

What do you see, what do you think, what will you check? Start with the callback request in the Network tab.

</details>
<details><summary>Hint 2</summary>

Does that request carry the `sid` cookie? Look at the answer to `/auth/provider/start` just before it: which cookie did Errand set there, with which flags?

</details>
<details><summary>Hint 3</summary>

Which `SameSite` value does a cookie need to travel on a navigation that comes back from another site, and what did module 5 say about it?

</details>

## Results

Fill in [results.md](results.md).

## If you are stuck

`node tools/restore.mjs 6` puts in a finished migration (and `008`, in case `007` ran before its index was written), `src/auth/provider.js`, `src/services/provider-sign-in.js`, the routes, the link and the tests. It does not install packages or edit your `.env`: it says so if `openid-client` or the `OIDC_` lines are missing. Read the answers only after you have tried.
