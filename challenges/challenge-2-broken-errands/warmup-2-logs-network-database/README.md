# Challenge 2, warm-up 2: logs, the network and the database

Goal: when the screen says "Something went wrong", find out what each of the three sides saw. The server tells you through its logs, the browser through its network tab, and the database through `psql`. You add the logs yourself.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Log line | One line a program writes about one event |
| Structured log | A log line written as JSON, with named fields, so you can search it: `"level":"error"`, `"requestId":"r-3f9a1c"` |
| Level | How much a line matters: `debug`, `info`, `warn`, `error`. `LOG_LEVEL` in `.env` sets the lowest level that is printed (default `info`) |
| Request id | A short id given to one request. Every line that request writes carries it, so you can pick its lines out of a busy log |
| Network tab | A list of every request the page made, with what was sent, what came back, the status, and the time |
| `psql` | Postgres's own command-line client. It runs inside the database container |

## The logger you are given

[src/log.js](../../../src/log.js) is provided and finished. Read it first: it is 50 lines. It writes one JSON line per event:

```text
{"time":"2026-12-23T20:16:20.812Z","level":"info","msg":"row inserted","requestId":"r-b6df8b","layer":"repository","table":"tasks","id":62}
```

`withRequestId(fn)` gives one request its id. Node's `AsyncLocalStorage` keeps the id while that request runs, so the repository can write it without being handed it.

## Steps

Each place to change has a comment that starts with `TODO(logs)`. If you copied the template before challenge 2, your own files do not have those comments: the table names each place. Run the commands in PowerShell, in your copy. macOS and Linux notes are in the last column.

| # | Do this | What you should see | Notes |
|---|---|---|---|
| 1 | `node --env-file=.env --test challenges/challenge-2-broken-errands/warmup-2-logs-network-database/log.check.js` | Four tests fail. The first says `adding a task wrote no log lines at all` | |
| 2 | [src/router.js](../../../src/router.js): run each request inside `withRequestId`, and write `request done` when the answer is sent. Replace `console.error` with `log.error` | | |
| 3 | [src/controllers/tasks.js](../../../src/controllers/tasks.js) `create`: `log.warn` when the DTO refuses the body, `log.info` when it accepts it | | |
| 4 | [src/services/tasks.js](../../../src/services/tasks.js) `createTask` and [src/repositories/tasks.js](../../../src/repositories/tasks.js) `insert`: one `log.info` each | | |
| 5 | Run the test from step 1 again | `pass 4`, `fail 0` | |
| 6 | `npm start`, then add a task on http://127.0.0.1:3000 | Four lines with the same `requestId`: controller, repository, service, router | |
| 7 | Add a task with a due date in the past | `due date in the past` from the service, then `request done` with `"status":400` | |
| 8 | Open the page, press F12, choose Network, tick "Preserve log" (the page reloads after you add a task, and the list would be cleared), then add a task. Click the `tasks` request | Headers (method, status), Payload (what the form sent), Response (what came back), Timing | Same in every browser built on Chromium. Firefox: Request and Response tabs |
| 9 | `curl.exe -v http://127.0.0.1:3000/tasks/7` (use an id you have) | Lines with `>` are what curl sent, lines with `<` what came back, then the body | macOS and Linux: `curl -v` |
| 10 | `docker compose exec db psql -U errand -d errand` | The prompt `errand=#` | |
| 11 | In `psql`: `\conninfo`, then `\dt`, then `\d tasks`, then `SELECT id, title, due_at, priority FROM tasks ORDER BY id;`, then `\q` | Which database you are in, its tables, the columns of `tasks`, and your rows | |
| 12 | `node --test challenges/challenge-2-broken-errands/warmup-2-logs-network-database/verify.mjs` | Every check passes | |

Why `curl.exe` and not `curl` in PowerShell: in Windows PowerShell 5.1, `curl` is a short name for `Invoke-WebRequest`, a different program with different options. `curl.exe` is the real curl, which ships with Windows 10 and 11.

## What to look for when it breaks

| Side | Where | Ask it |
|---|---|---|
| Server | the terminal with `npm start` | Which layer wrote the last line before the error? What does the `error` line's `err` say? |
| Browser | Network tab | Was the request sent at all? What status came back? What exactly was in the Payload? |
| Database | `psql` | Am I in the database I think I am in (`\conninfo`)? Is the row there? |

## If you are stuck

`node tools/restore.mjs 2` puts in a finished version of the four files (your own versions are saved in `restore-backup/` first).
