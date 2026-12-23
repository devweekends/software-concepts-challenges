# Challenge 4, part 1: accept now, finish later

Goal: Generate stops making the browser wait. Errand answers `202 Accepted` at once with an address to ask later, sends the work to the practice API as a background job, and finishes when the practice API calls back with a signed webhook. Errand checks the signature on the exact bytes that arrived, ignores a delivery it has already handled, writes one usage row per call, and tries again after a `429` with backoff and jitter. Then you find out why a copy of Errand refuses every webhook.

This challenge goes with module 4 of the course, Synchronous and asynchronous work.

## Get the files of this challenge

If your copy was made before this challenge was added (the `template` remote is from challenge 2; add it first if `git remote -v` does not list it):

```
git fetch template
git checkout template/challenge-4 -- challenges/challenge-4-async-and-webhook drill-4 practice-api docker-compose.yml src/backoff.js src/webhooks src/services/generations.js src/controllers/generations.js src/repositories/generations.js src/repositories/deliveries.js src/routes.js src/practice-client.js tools/drill.mjs tools/restore.mjs tools/start-challenge.mjs restore package.json
git commit -m "Add the files of challenge 4"
```

`src/routes.js` gains lines, and `src/practice-client.js` gains `startJob` and a setting for its wait. If you changed either yourself, compare with `git diff HEAD~1` after the commit.

Then add one line to your `.env` (the secret both sides know; `.env.example` has it too):

```
PRACTICE_WEBHOOK_SECRET=whsec_practice_0123456789abcdefghij
```

and rebuild the practice API, which now does background jobs (version 1.1.0):

```
docker compose up -d --build
curl.exe -s http://127.0.0.1:4010/version
```

## Start the challenge

```
node tools/start-challenge.mjs 4
```

It copies the migration `db/migrations/003_generations_deliveries_usage.sql` and the tests `test/async-generate.test.js` into place. **Do not run `node tools/migrate.mjs` yet**: first finish the migration (step 1). A migration that has run cannot be edited; if you ran it too early, add the key in a new file, `004_delivery_id_is_unique.sql`.

## 101: words you need

| Word | Plain meaning |
|---|---|
| `202 Accepted` | "I have your request and will do it later." The answer comes before the work is done |
| Status address | Where the caller asks later how the work is going: here `/generations/<id>` |
| Job | Work the practice API does in the background after it answers |
| Webhook | A request the practice API sends to Errand when the job is done |
| HMAC | A signature made from a message and a secret. Only someone who knows the secret can make the right one |
| Raw body | The exact bytes that arrived, before any parsing. The signature is over these bytes |
| Delivery id | The `webhook-id` header. A retry of the same delivery has the same id |
| Backoff with jitter | Wait longer after each failure, and pick a random point below that wait, so many callers do not retry at the same moment |
| `Retry-After` | A header with a `429`: how many seconds to wait before trying again |

## How a press of Generate goes now

| Step | Who | What happens | Code |
|---|---|---|---|
| 1 | Browser | `POST /tasks/7/generations` | [routes.js](../../../src/routes.js) |
| 2 | Errand | Writes a `queued` generation and answers `202` with `/generations/<id>` | [controllers/generations.js](../../../src/controllers/generations.js) `create` |
| 3 | Errand, on a timer | Sends `POST /v1/jobs` with the prompt and its own name for the job, `gen-<id>`; tries again after a `429` | [services/generations.js](../../../src/services/generations.js) `sendJob` |
| 4 | Practice API | Answers `202` with a job id at once, charges 40 credits; Errand marks it `sent` and writes a usage row | |
| 5 | Practice API, 2 to 30 s later | Signs `id.timestamp.body` with the secret and sends the result to `http://host.docker.internal:3000/webhooks/practice`. If Errand does not answer 2xx, it tries again 1, 5 and 30 seconds after the first try, with the same `webhook-id` | `practice-api/server.js` `deliver` |
| 6 | Errand | Reads the raw body, checks the signature and the time, records the delivery id, finishes the generation found by `gen-<id>` | [controllers/generations.js](../../../src/controllers/generations.js) `receiveWebhook` |
| 7 | Browser | Asks `/generations/<id>` every 2 seconds until it says `done` | the page script |

When a `429` asks Errand to wait longer than `MAX_WAIT_MS` (60 seconds), Errand does not wait: the generation fails with `no credits left: the practice API says try again in <n> seconds`. A real `429` from the practice API asks you to wait until 00:00 UTC, so this is the usual case when the credits are gone.

Why `gen-<id>` and not the job id: the practice API can finish so fast that its webhook arrives before Errand has saved the job id. Errand's own name is in the database before the job is even sent.

## Steps

Each place to change has a comment that starts with `TODO(`. Run the commands in PowerShell, in your copy. They are the same on macOS and Linux (`curl` instead of `curl.exe`).

| # | Do this | What you should see |
|---|---|---|
| 1 | `db/migrations/003_generations_deliveries_usage.sql`: make `delivery_id` the primary key (`TODO(dedupe)`). Then `node tools/migrate.mjs` | `applied 003_generations_deliveries_usage.sql` |
| 2 | `node --env-file=.env --test test/async-generate.test.js` | Nine tests. Four pass already (202 at once, and the three "refused" tests, because the starter refuses everything); five fail |
| 3 | [src/backoff.js](../../../src/backoff.js): `nextDelayMs`, the rule from code exercise 4.7 (`TODO(backoff)`) | |
| 4 | [src/webhooks/verify.js](../../../src/webhooks/verify.js): `verifyWebhook` with `createHmac`, a length check and `timingSafeEqual` (`TODO(verify)`) | The three "refused" tests pass |
| 5 | [src/services/generations.js](../../../src/services/generations.js): `sendJob` with retries (`TODO(retry)`) and `handleJobCompleted` with the delivery record (`TODO(dedupe)`) | All nine tests pass. After `sendJob` alone, five pass (the new one: a 429 that asks for a long wait fails the job at once) |
| 6 | Switch the page to the new route: copy the click handler for Generate from `restore/challenge-4/src/views/task-list.js.answer` into your `src/views/task-list.js` (only that part) | |
| 7 | `npm start`, open http://127.0.0.1:3000, press Generate | "Accepted", then the answer a few seconds later |
| 8 | `curl.exe -s -i -X POST http://127.0.0.1:3000/tasks/7/generations` (use one of your task ids) | `HTTP/1.1 202 Accepted` and a `Location: /generations/<id>` header |
| 9 | `curl.exe -s http://127.0.0.1:4010/deliveries` | One line per try: the delivery id, the try number, and the status Errand answered |
| 10 | `docker compose exec db psql -U errand -d errand -c "SELECT id, generation_id, credits FROM usage ORDER BY id DESC LIMIT 3;"` | One row of 40 credits per accepted job |
| 11 | The drill (below) | |
| 12 | `node --test challenges/challenge-4-async-and-webhook/part-1-accept-verify-retry/verify.mjs` | Every check passes |

The page and the tests do not need the practice API in Docker to be fast: `test/async-generate.test.js` starts its own practice API inside the test, with waits of milliseconds.

The old waiting route, `POST /tasks/:id/generate`, is still there, so the tests of challenge 3 keep passing and you can compare the two. Set `PRACTICE_TIMEOUT_MS=10000` in `.env` and press the old route a few times to see what module 4 opens with: Errand gives up after 10 seconds, and the practice API's log (`docker compose logs practice-api`) shows the answer was made and charged anyway.

## The drill (15 minutes)

```
node tools/drill.mjs 4
```

It starts a copy of Errand on port 3001 and its own practice API on port 4011, which sends its webhooks to that copy. Press Generate on http://127.0.0.1:3001 (or `curl.exe -s -X POST http://127.0.0.1:3001/tasks/7/generations`). The status never reaches `done`. Write a hypothesis and a prediction, then use the evidence: the copy's log lines and `curl.exe -s http://127.0.0.1:4011/deliveries`. Write it up in `drill-4.md` in this folder, from the challenge 2 template. Press Ctrl+C to stop the drill.

<details><summary>Hint 1 (after 15 minutes)</summary>

Read the delivery log: what did the practice API get back each time, and when did it try?

</details>
<details><summary>Hint 2</summary>

The copy is yours to change. In `drill-4/src/controllers/generations.js`, add `console.log(rawBody.toString('utf8'));` just before the call to `verifyWebhook`, start the drill again and press Generate. Compare what it prints with how the practice API builds the body (`practice-api/server.js`, the line that calls `deliver`). Are they the same bytes, or only the same data?

</details>
<details><summary>Hint 3</summary>

Which line turns the body into something else before the check?

</details>

## Results

Fill in [results.md](results.md).

## On Linux

Docker Desktop (Windows and macOS) lets the container reach Errand on `127.0.0.1` through `host.docker.internal`. On Docker Engine on Linux, `host-gateway` is the address of Docker's bridge, and Errand listens only on `127.0.0.1`, so the webhook does not arrive. This was not tested for the course. The tests and the drill do not need it: both run their own practice API on your machine.

## If you are stuck

`node tools/restore.mjs 4` puts in a finished migration, backoff, signature check, service and page. Read the answers only after you have tried.
