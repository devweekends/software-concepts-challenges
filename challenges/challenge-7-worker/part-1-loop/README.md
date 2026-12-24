# Challenge 7, part 1: the worker loop

Goal: Generate stops doing its work inside Errand. Pressing Generate now writes a job and answers `202` at once, and a separate program, the worker (`node worker.js start`), claims the job and does it. Before each step the worker checks four things: is the job still wanted, is the owner still signed in, may the owner still do this, and is there credit left today. While a step runs, the worker keeps its claim alive with a lease. Each finished step is recorded, and each paid call carries an idempotency key made from the job and the step, so nothing is done twice. You prove the lease renewal with a test that runs one step under fake timers.

This challenge goes with module 7 of the course, Workers and local daemons: stop safely, resume without paying twice. It has three parts: this one, [part 2](../part-2-stop-and-lock/README.md) (stop and lock) and [part 3](../part-3-kill-test/README.md) (the kill test).

## Get the files of this challenge

If your copy was made before this challenge was added (the `template` remote is from challenge 2; add it first if `git remote -v` does not list it):

```
git fetch template
git checkout template/challenge-7 -- challenges/challenge-7-worker drill-7 worker worker.js src/repositories/jobs.js tools/temp-db.mjs tools/drill.mjs tools/restore.mjs practice-api/server.js restore
git commit -m "Add the files of challenge 7"
```

`src/services/generations.js`, `test/async-generate.test.js` and `.gitignore` are not in the list: they are yours, and you change a few lines in each yourself (steps 1 and 4). Nothing new to install.

## Start the challenge

Finish challenge 6 first (or `node tools/restore.mjs 6`), then:

```
node tools/start-challenge.mjs 7
```

It copies the migration `db/migrations/009_worker_jobs.sql`, the tests `test/worker.test.js` (this part), `test/worker-process.test.js` (part 2), their helper `test/helpers/worker-data.js`, the kill test `tools/kill-test.mjs` (part 3) and a check of the practice API, `practice-api/checks/jobs-idempotency.check.js`, into place. **Do not run `node tools/migrate.mjs` yet**: first finish the migration (step 2). If you ran it too early, add the key in a new file, `010_job_steps_primary_key.sql`.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Worker | A program of its own that does the slow work Errand used to do on a timer. Errand writes a job; the worker does it |
| Job | One row in the `jobs` table: one press of Generate. `queued`, then `running`, then `done`, `failed` or `cancelled` |
| Claim | The worker takes a job: `running`, with a lease. One SQL statement does it, in `worker/claim.js` |
| Lease | How long the claim lasts: 30 seconds. While a step runs, the worker pushes it forward every 10 seconds. If the worker dies, nobody pushes it, it runs out, and the job can be claimed again |
| Step | One piece of a job that is done once and recorded, such as `generate`, the paid call to the model API |
| Checkpoint | The record of a finished step, a row in `job_steps`. After a crash the worker skips every step that has one |
| Idempotency key | A name for one paid call that stays the same when the call is sent again: `job-41:generate`. The model API charges for a key once and sends the same answer to a repeat |
| Fake timers | `node:test`'s `mock.timers`: a test moves the clock forward by hand (`tick(10000)`) instead of waiting 10 seconds |

## How a job goes

| # | Who | What happens | Code |
|---|---|---|---|
| 1 | Browser | `POST /tasks/41/generations`. Errand checks the owner and the day's credits, writes a generation and a job in one statement, and answers `202` with the status address | [services/generations.js](../../../src/services/generations.js), [repositories/jobs.js](../../../src/repositories/jobs.js) |
| 2 | Worker | Claims the job: `running`, lease 30 seconds, `attempts` up by one | [worker/claim.js](../../../worker/claim.js) |
| 3 | Worker | Reads the job's checkpoints, and skips each recorded step | [worker/loop.js](../../../worker/loop.js) `runJob` |
| 4 | Worker | The four checks, in order: state, sign-in, permission, credit limit. The first one that says no ends the job with its reason | [worker/checks.js](../../../worker/checks.js) |
| 5 | Worker | The step: `POST /v1/generate` with `Idempotency-Key: job-41:generate`. The lease is renewed every 10 seconds while it waits | [worker/loop.js](../../../worker/loop.js) `runStep`, [worker/model-call.js](../../../worker/model-call.js) |
| 6 | Worker | Records the step and its usage row in one statement (the checkpoint) | [worker/store.js](../../../worker/store.js) `recordStep` |
| 7 | Worker | Every step is recorded: the job is `done`, and the generation gets the text | [worker/store.js](../../../worker/store.js) `finishJob` |
| 8 | Browser | `GET /generations/41` says `done`, with the text | |

`worker/claim.js`, `worker/store.js` and `worker/model-call.js` are provided: read them, you do not change them. The claim's SQL uses `FOR UPDATE SKIP LOCKED`, so that two claims at the same moment take two different jobs. Locks and several workers are the subject of the Database challenges course; this course runs one worker. That one worker may run two jobs at the same time (`WORKER_SLOTS`, 2), because Node can wait on two calls at once.

**Why the worker calls the waiting `POST /v1/generate`, not challenge 4's `POST /v1/jobs` and its webhook.** The worker is the one that waits now, so it does not need the webhook. And a call that it waits for can be sent again after a crash with the same key, and gives the answer back to the worker itself. The webhook route stays for challenge 4's flow and its tests.

**The four checks, exactly.** State: the job's row still says `running` (not `cancelled`), and its task still exists and is not `done`. Sign-in: the owner has at least one session row whose `expires_at` is still in the future (signing out deletes the row); for a user who signed in with the provider, the worker also gets a fresh access token with `freshAccessToken` from challenge 6, which uses the refresh token when the stored access token expires within 60 seconds, and a refused refresh stops the job. Permission: `authorize(owner, 'generate', task)` from challenge 5. Credit limit: `checkDailyLimit` from challenge 5, only before a step that spends credits.

## Steps

Each place to change has a comment that starts with `TODO(worker) part 1`. Run the commands in PowerShell, in your copy. They are the same on macOS and Linux.

| # | Do this | What you should see |
|---|---|---|
| 1 | `.gitignore`: add a line `.worker.lock*` if it is not there yet (the worker's lock file from part 2 must never be committed) | |
| 2 | `db/migrations/009_worker_jobs.sql`: add the primary key on `job_steps (job_id, step)` (`TODO(worker)`). Then `node tools/migrate.mjs` | `applied 009_worker_jobs.sql` |
| 3 | `node --env-file=.env --test test/worker.test.js` | 13 tests: 5 pass, 8 fail. The checks for sign-in, permission and the credit limit find nothing, no lease is renewed (`0 !== 1`), and the key is `generate` instead of `job-41:generate` |
| 4 | [src/services/generations.js](../../../src/services/generations.js) `requestGeneration` and [test/async-generate.test.js](../../../test/async-generate.test.js): the code below | |
| 5 | [worker/checks.js](../../../worker/checks.js): `checkSignIn`, `checkPermission`, `checkCredits` (`checkState` is done, as an example) | 9 pass, 4 fail |
| 6 | [worker/loop.js](../../../worker/loop.js): `stepKey`, the lease renewal in `runStep`, and in `runJob` the checkpoint and the four checks (each `TODO(worker) part 1`) | All 13 pass |
| 7 | Run it: `npm start` in one terminal, sign in at http://127.0.0.1:3000 and press Generate on a task. In a second terminal: `node worker.js start` | The worker logs `job claimed`, `step started` with `"key":"job-<id>:generate"`, `step recorded` and `job ended` with `"outcome":"done"`. The page shows the answer. Stop the worker with Ctrl+C, then delete the lock file it leaves behind: `Remove-Item .worker.lock` (macOS and Linux: `rm .worker.lock`). Part 2 makes both of these the worker's own job |
| 8 | `npm test` | Every test passes except part 2's `test/worker-process.test.js` (that is the next part). Without the provider running, eight provider tests are skipped |
| 9 | `node --test challenges/challenge-7-worker/part-1-loop/verify.mjs` | Every check passes once `results.md` is filled in |

### Step 4: Generate leaves the work to the worker

In `src/services/generations.js`, add the import next to the others:

```js
import { insertGenerationWithJob } from '../repositories/jobs.js';
```

and in `requestGeneration`, replace the last three lines (the `insert`, the `setTimeout` and the `return`) with:

```js
  if (process.env.GENERATE_WITH === 'timer') {
    const generation = await generations.insert(ownerId, taskId);
    setTimeout(() => { sendJob(generation.id, ownerId, found.task.title).catch((err) => log.error('job failed', { layer: 'service', err })); }, 0);
    return { ok: /** @type {const} */ (true), generation };
  }
  // Challenge 7: one statement writes the generation and its job. The worker claims the job.
  const { generation, workerJobId } = await insertGenerationWithJob(ownerId, taskId, found.task.title);
  log.info('job queued for the worker', { layer: 'service', generationId: generation.id, jobId: workerJobId });
  return { ok: /** @type {const} */ (true), generation };
```

The `GENERATE_WITH=timer` branch keeps challenge 4's way (a timer in Errand, and the webhook) for challenge 4's own tests. Only they set it: in `test/async-generate.test.js`, add this line as the first line inside `before(async () => {`:

```js
  process.env.GENERATE_WITH = 'timer';
```

Without it those tests wait for a webhook that never comes, because no worker runs inside `npm test`.

### Step 6: the fake runner test

`test/worker.test.js` runs one step in the same process with fake timers:

```js
t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
// ... start runStep with a step that does not answer yet ...
t.mock.timers.tick(10000);   // 10 seconds pass at once
assert.equal(renew.mock.callCount(), 1, 'one renewal at 10 seconds');
```

The step and the renewal are functions the test hands in, so nothing touches the database or the network, and 30 seconds of lease take no time at all. Your `setInterval` must be the global one (not imported from `node:timers`), so that the fake timers can replace it.

## Results

Fill in [results.md](results.md).

## If you are stuck

`node tools/restore.mjs 7` puts in the whole of challenge 7: the migration (and `010`, in case `009` ran before its key was written), `src/services/generations.js`, the line in `test/async-generate.test.js`, `worker.js`, `worker/checks.js`, `worker/loop.js`, `worker/lock.js`, `worker/crash.js` and the tests. It does not edit `.gitignore`. Read the answers only after you have tried.
