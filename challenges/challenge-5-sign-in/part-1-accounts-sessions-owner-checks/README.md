# Challenge 5, part 1: accounts, sessions and owner checks

Goal: Errand stops having one local user. People make an account, sign in and sign out. Errand stores each password as a slow, salted hash, keeps a server session for each signed-in browser, and sends a `sid` cookie with the right flags. Every task route checks two things: is someone signed in (401 if not), and is this their task (404 if not). Each user may spend 200 credits a day on Generate. Then you find out why some people cannot sign in to a copy of Errand.

This challenge goes with module 5 of the course, Signing in: passwords, sessions and permissions.

**Never type a real password into Errand, its tests or this README's commands.** Use a throwaway one, like the ones below.

## Get the files of this challenge

If your copy was made before this challenge was added (the `template` remote is from challenge 2; add it first if `git remote -v` does not list it):

```
git fetch template
git checkout template/challenge-5 -- challenges/challenge-5-sign-in drill-5 src/auth src/controllers/auth.js src/controllers/generations.js src/controllers/profile.js src/services/auth.js src/services/limits.js src/services/profile.js src/repositories/sessions.js src/repositories/usage.js src/repositories/users.js src/views/sign-in.js src/routes.js tools/drill.mjs tools/restore.mjs restore .env.example
git commit -m "Add the files of challenge 5"
```

`src/routes.js`, `src/repositories/users.js` and `src/services/profile.js` only gain lines; if you changed one yourself, compare with `git diff HEAD~1` after the commit. The files you edited in earlier challenges (`src/controllers/tasks.js`, `src/services/tasks.js`, `src/repositories/tasks.js`, `src/views/task-list.js` and the tests) are not in the list: you change them yourself in the steps below.

## Start the challenge

```
node tools/start-challenge.mjs 5
```

It copies the migration `db/migrations/005_sessions_and_limits.sql`, the tests `test/auth.test.js` and the test helper `test/helpers/session.js` into place. **Do not run `node tools/migrate.mjs` yet**: first finish the migration (step 1). If you ran it too early, add the index in a new file, `006_usage_owner_created_at_index.sql`.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Hash | A fixed-length fingerprint of a text. The same text always gives the same hash, and the hash cannot be turned back into the text |
| Salt | Random bytes stored next to each hash and mixed into it, so two users with the same password get different hashes |
| scrypt | A hash made slow and memory-hungry on purpose. Its cost `N` says how slow. Errand uses N=131072 (2^17), r=8, p=1 |
| Session | What the server remembers about one signed-in browser: a row in `sessions` with the user and an expiry time |
| Session token | The random secret in the `sid` cookie. The database keeps only its SHA-256, never the token |
| `HttpOnly`, `Secure`, `SameSite` | Cookie flags. No script can read it; it travels over HTTPS only; another site cannot make the browser send it with a POST |
| Session fixation | Someone plants a session id in your browser before you sign in, then uses it after. A new id at every sign-in stops it |
| 401 | "Sign in first": nobody is signed in |
| 404 for another user's task | Errand answers exactly as if the task did not exist, so a guessed id tells nothing |
| `Retry-After` | With a `429`: how many seconds to wait. For the daily limit, the seconds until 00:00 UTC |

## How a signed-in request goes

| Step | Who | What happens | Code |
|---|---|---|---|
| 1 | Browser | `POST /auth/sign-in` with `{"email","password"}` | [controllers/auth.js](../../../src/controllers/auth.js) |
| 2 | Errand | Finds the user, hashes the typed password with the stored salt and cost, compares | [services/auth.js](../../../src/services/auth.js), [auth/passwords.js](../../../src/auth/passwords.js) |
| 3 | Errand | Ends any session the browser already had, makes a new random token, stores its SHA-256 in `sessions` | [services/auth.js](../../../src/services/auth.js) `signIn` |
| 4 | Errand | Answers with `Set-Cookie: sid=<token>; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800` | [auth/sessions.js](../../../src/auth/sessions.js) |
| 5 | Browser | Sends `Cookie: sid=<token>` with every later request to Errand | |
| 6 | Errand | `signedIn(...)` looks up the session (not expired) and its user, or answers 401 | [auth/current-user.js](../../../src/auth/current-user.js) |
| 7 | Errand | A route about one task loads it by id, then `authorize(user, action, task)` says yes, 404 or 400 | [auth/authorize.js](../../../src/auth/authorize.js) |
| 8 | Errand | Generate first checks the user's credits spent today, from the usage rows of challenge 4 | [services/limits.js](../../../src/services/limits.js) |

The tasks that are already in your database belong to `lina@example.com`, the local user of the earlier challenges. Nobody knows her password, so nobody can sign in as her. Her tasks are a handy "someone else's task" for step 14.

## Steps

Each place to change in the new files has a comment that starts with `TODO(auth)`. Run the commands in PowerShell, in your copy. They are the same on macOS and Linux (`curl` instead of `curl.exe`, `cp` instead of `Copy-Item`).

| # | Do this | What you should see |
|---|---|---|
| 1 | `db/migrations/005_sessions_and_limits.sql`: add the index the daily limit needs (`TODO(auth)`). Then `node tools/migrate.mjs` | `applied 005_sessions_and_limits.sql` |
| 2 | `node --env-file=.env --test test/auth.test.js` | Seventeen tests, all failing. The first says `500 !== 201`: sign-up cannot hash a password yet |
| 3 | [src/auth/passwords.js](../../../src/auth/passwords.js): `hashPassword` and `verifyPassword` with `scrypt`, a new salt each time, and `timingSafeEqual` (`TODO(auth)`) | 7 pass, 10 fail. The stored-hash and same-password tests pass |
| 4 | [src/auth/sessions.js](../../../src/auth/sessions.js): the flags of `sessionCookie` and `clearedSessionCookie` (`TODO(auth)`) | 9 pass: the two cookie tests too |
| 5 | [src/services/auth.js](../../../src/services/auth.js): end the old session in `signIn`, and the server session in `signOut` (`TODO(auth)`) | Run the auth tests again. Before you look, guess: will more of them pass than after step 4? Write the count down |
| 6 | [src/auth/authorize.js](../../../src/auth/authorize.js): the rules of code exercise 5.6 (`TODO(auth)`) | |
| 7 | [src/routes.js](../../../src/routes.js): wrap every task, generation and profile route in `signedIn(...)` (`TODO(auth)`) | 14 pass, 3 fail. `curl.exe -s -i http://127.0.0.1:3000/tasks` answers `401` and `{"error":"sign in first"}` |
| 8 | Load a task for `authorize` (code below): add `findByIdForAnyOwner` to `src/repositories/tasks.js` and `loadTask` to `src/services/tasks.js` | |
| 9 | Controllers (code below): in `src/controllers/tasks.js` use `ctx.user` instead of `LOCAL_USER_ID`, and ask `authorize` before `show`, `markDone` and `generate`; the same in `src/controllers/generations.js` (`create` and `show`) and `src/controllers/profile.js` (`TODO(auth)` in those two) | 16 pass: the "another user's task is 404" test too. Only the daily limit fails |
| 10 | [src/services/limits.js](../../../src/services/limits.js): `checkDailyLimit` (`TODO(auth)`). Call it at the start of `generateAnswer` (`src/services/tasks.js`) and `requestGeneration` (`src/services/generations.js`), write a usage row in `generateAnswer` after a charged call, and answer `429` with `Retry-After` in both controllers (code below) | All seventeen tests in `test/auth.test.js` pass |
| 11 | `npm test` | 22 of 73 fail (24 if you ran challenge 4's tests today): the older tests do not sign in, so they get `401`. See "The older tests" below |
| 12 | Update the older tests (below), then `npm test` again | `tests 73`, `pass 73` |
| 13 | The page: `npm start`, open http://127.0.0.1:3000 | The sign-in page. Make an account with a throwaway password; you see your own (empty) list. Copy the "Sign out" parts from `restore/challenge-5/src/views/task-list.js.answer` into your `src/views/task-list.js` if you want the button |
| 14 | The cookie, by hand (below) | `Set-Cookie: sid=...; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800` |
| 15 | In Chrome: DevTools (F12, macOS Cmd+Option+I), Application, Cookies, http://127.0.0.1:3000 | One row, `sid`, with HttpOnly ticked. Delete it and reload: the sign-in page again |
| 16 | The drill (below) | |
| 17 | `node --test challenges/challenge-5-sign-in/part-1-accounts-sessions-owner-checks/verify.mjs` | Every check passes |

### Step 8: load a task by id, for authorize

In `src/repositories/tasks.js`, next to `findById`:

```js
/** Challenge 5: a task by its id alone, whoever owns it. Only the controllers' load-then-authorize path uses it. */
export async function findByIdForAnyOwner(id) {
  const result = await query(`SELECT ${COLUMNS} FROM tasks WHERE id = $1`, [id]);
  return result.rows[0] ? fromTaskRow(result.rows[0]) : null;
}
```

In `src/services/tasks.js`:

```js
/** Challenge 5: the task with this id, whoever owns it. Only for a caller that asks authorize() next. */
export function loadTask(id) {
  return tasks.findByIdForAnyOwner(id);
}
```

Everything else still reads by owner. Lists stay `WHERE owner_id = $1` in SQL: a list is never loaded first and filtered after.

### Step 9: the controllers

Add these imports to `src/controllers/tasks.js` and one helper that loads the task and asks `authorize`:

```js
import { authorize } from '../auth/authorize.js';
import { currentUser } from '../auth/current-user.js';
import { renderSignIn } from '../views/sign-in.js';

/** Loads the task in the URL and asks authorize(). When the answer is no, it answers and returns null. */
async function allowedTask(res, ctx, action) {
  const id = parseId(ctx.params.id);
  const task = id === null ? null : await service.loadTask(id);
  const check = authorize(ctx.user, action, task);
  if (!check.ok) {
    res.status(check.status).json({ error: check.reason });
    return null;
  }
  return task;
}
```

Then, for example, `show` becomes:

```js
export async function show(req, res, ctx) {
  const task = await allowedTask(res, ctx, 'read');
  if (!task) return;
  res.json(toTaskResponse(task, now()));
}
```

`list` and `create` use `ctx.user.id`; `markDone` uses `'update'` and `generate` uses `'generate'`. `listPage` is not behind `signedIn`: it calls `currentUser(req)` itself and answers `res.html(renderSignIn())` when nobody is signed in. In `src/controllers/generations.js`, `create` does the same with `loadTask` from `src/services/tasks.js` and the action `'generate'`, and `show` uses `ctx.user.id`. In `src/controllers/profile.js`, `show` uses `getProfile(ctx.user.id)`.

### Step 10: the daily limit in the services and controllers

At the start of `generateAnswer` in `src/services/tasks.js`, after the task is found (import `checkDailyLimit` from `./limits.js` and `addUsage` from `../repositories/generations.js`):

```js
const limit = await checkDailyLimit(ownerId);
if (!limit.ok) return { ok: false, reason: 'limit', retryAfterSeconds: limit.retryAfterSeconds };
const result = await practiceClient.generate(found.task.title);
if (result.ok) await addUsage(ownerId, null, result.answer.creditsCharged);
```

`requestGeneration` in `src/services/generations.js` gets the same two lines before it inserts the generation. Both controllers then answer:

```js
if (!outcome.ok && outcome.reason === 'limit') {
  res.setHeader('Retry-After', String(outcome.retryAfterSeconds));
  return res.status(429).json({ error: 'daily credit limit reached' });
}
```

Until now only the background route wrote usage rows, so the waiting route of module 3 was free. Now both count. The check runs before the call, so two presses at the same moment can still both pass at 160 credits; for a limit of credits, that small overrun is accepted.

## The older tests

Once the routes need a session, the tests of challenges 1, 3 and 4 get `401` everywhere. `npm test` shows failures like this one (from `test/leak.test.js`):

```
AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:

401 !== 201
```

`test/helpers/session.js` has what they need:

| Helper | What it does |
|---|---|
| `signedInUser(base, { label })` | Makes a new user through `POST /auth/sign-up`, signs in, and returns `{ id, email, password, cookie }`. Send `cookie` as the `Cookie` header |
| `createUser(db, label)` | Makes a user straight in the database, for a test with no server (`test/generate-unit.test.js`) |
| `removeUsers(db, [id])` | Deletes test users and everything they own, in the order the foreign keys need |

For each of `test/leak.test.js`, `test/priority.test.js`, `test/generate.test.js`, `test/generate-unit.test.js` and `test/async-generate.test.js`: make a user in `before`, send `Cookie: user.cookie` with every request to a task route, make test tasks with `owner_id` set to the user's id (not 1), and call `removeUsers` in `after`. Two more things:

- `test/generate.test.js` presses Generate about a dozen times, 40 credits each. The sixth press would hit the daily limit, so delete the user's usage rows in `beforeEach`: `await db.query('DELETE FROM usage WHERE owner_id = $1', [user.id]);`
- `test/generate-unit.test.js` calls the service with user 1, and so did challenge 4's tests. Their usage rows add up: one run of `test/async-generate.test.js` presses Generate five times, 200 credits, and after that the unit tests fail with `false !== true` for the rest of the UTC day, because user 1 reached the limit. Give the file its own user with `createUser`.
- The log check of challenge 2 (`challenges/challenge-2-broken-errands/warmup-2-logs-network-database/log.check.js`) and drill 3 (`drill-3/generate-modes.check.js`) call Errand too. They need the same change if you run them again.

The finished versions are in `restore/challenge-5/test/` and next to them. Read them only after you have tried.

## The cookie, by hand

Make the two files once (throwaway passwords):

```
Set-Content -NoNewline login.json '{"email":"amina@example.com","password":"orange kettle fence 42"}'
Set-Content -NoNewline login-bilal.json '{"email":"bilal@example.com","password":"orange kettle fence 42"}'
```

(macOS and Linux: `printf '%s' '{"email":...}' > login.json`.) Then, with Errand running:

```
curl.exe -s -i -X POST http://127.0.0.1:3000/auth/sign-up -H "Content-Type: application/json" --data "@login.json"
curl.exe -s -i -X POST http://127.0.0.1:3000/auth/sign-up -H "Content-Type: application/json" --data "@login-bilal.json"
docker compose exec db psql -U errand -d errand -c "SELECT email, password_hash FROM users ORDER BY id DESC LIMIT 2;"
curl.exe -s -i -c cookies.txt -X POST http://127.0.0.1:3000/auth/sign-in -H "Content-Type: application/json" --data "@login.json"
curl.exe -s -i -b cookies.txt http://127.0.0.1:3000/tasks
Copy-Item cookies.txt old-cookies.txt
curl.exe -s -i -b cookies.txt -c cookies.txt -X POST http://127.0.0.1:3000/auth/sign-out
curl.exe -s -i -b old-cookies.txt http://127.0.0.1:3000/tasks
```

`-c cookies.txt` saves the cookies an answer sets; `-b cookies.txt` sends them back, as a browser does. The two hashes differ although the password is the same: that is the salt. The last command sends the cookie from before sign-out, as someone who copied it would: `401`, because sign-out deleted the session on the server.

For the owner check, sign in as Bilal into his own file (`-c second.txt`), add a task as Amina, and ask for it as Bilal with `-b second.txt`.

`Secure` is off because Errand runs on plain `http://127.0.0.1`. Put `COOKIE_SECURE=true` in `.env`, restart Errand and sign in again: the header ends with `; Secure`. curl still keeps the cookie and sends it back to `http://127.0.0.1` over plain HTTP, and browsers relax `Secure` on localhost too, so on your own machine you cannot see `Secure` at work. That is why the tests check the header text, not what a browser does. Set it back to `false` (or remove the line) when you are done.

## The drill (15 minutes)

```
node tools/drill.mjs 5
```

It starts a copy of Errand on port 3001, with the inspector open on `127.0.0.1:9229`. The copy is Errand at the end of this challenge, with one thing changed; its code is in `drill-5/src/`. The tool is the debugger: in VS Code, Run and Debug, "Attach to a program started with --inspect", and put your breakpoints in `drill-5/src/`.

A support ticket arrives: "Some people made an account a minute ago and cannot sign in. Others can." Here are four throwaway accounts from that day. Make the files, sign each one up, then sign each one in with the very same file (PowerShell; on macOS and Linux write the files with `printf` and loop with `for name in dana eli farah gus; do ...; done` and `curl`):

```
Set-Content dana.json '{"email":"dana@example.com","password":"blue window garden "}'
Set-Content eli.json '{"email":"eli@example.com","password":"green paper kettle"}'
Set-Content farah.json '{"email":"farah@example.com","password":"quiet river stone "}'
Set-Content gus.json '{"email":"gus@example.com","password":"orange lamp market"}'
foreach ($name in 'dana','eli','farah','gus') { curl.exe -s -w " HTTP %{http_code}\n" -X POST http://127.0.0.1:3001/auth/sign-up -H "Content-Type: application/json" --data "@$name.json" }
foreach ($name in 'dana','eli','farah','gus') { curl.exe -s -w " HTTP %{http_code}\n" -X POST http://127.0.0.1:3001/auth/sign-in -H "Content-Type: application/json" --data "@$name.json" }
```

If you run it a second time, sign-up answers 409 (the addresses are taken): change the addresses. Write a hypothesis and a prediction before you look for the cause, then write it up in `drill-5.md` in this folder, from the challenge 2 template. Press Ctrl+C to stop the drill.

Your support during the drill is three questions only, the ones a mentor would ask: what do you see, what do you think, what will you check?

Cookies do not care about ports: a sign-in on port 3001 replaces the `sid` cookie your browser had for port 3000. Use `curl.exe` for the drill, or sign in again on 3000 afterwards.

<details><summary>Hint 1 (after 15 minutes)</summary>

Does it fail for everyone, or for some? What do the accounts that fail have in common?

</details>
<details><summary>Hint 2</summary>

Put a breakpoint where a password is hashed, in sign-up and in sign-in, and compare the two values the hash gets. Are they the same text?

</details>
<details><summary>Hint 3</summary>

One place changes the string before it is hashed.

</details>

## Results

Fill in [results.md](results.md).

## If you are stuck

`node tools/restore.mjs 5` puts in a finished migration (and `006`, in case `005` ran before its index was written), the password, cookie, sign-in and limit code, `authorize`, the controllers, the routes, the page and the updated tests. Read the answers only after you have tried.
