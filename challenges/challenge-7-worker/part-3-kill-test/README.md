# Challenge 7, part 3: the kill test

Goal: prove that the worker survives being killed at four named points and at a random one. You add four named crash points to your own worker, `CRASH_AT=after-claim | after-charge | after-read | after-save`, and a random one picked from a seed, `KILL_SEED=<n>`. The provided kill test kills your worker at each point, starts it again, and checks that every job finished once and that the model API charged once per job. This is the production bar: a worker that passes it can lose its battery, its terminal or its process at any of these points. Then a drill: a copy of the worker charges twice, and you find out why from its log and the database.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Hard kill | The process ends at once, with no handler and no clean-up: "End task", a dead battery, `Stop-Process -Force`, `kill -9` |
| Crash point | A named place where the kill test ends the worker on purpose |
| Seed | A number that picks the crash point and which time it is reached. The same seed always picks the same, so a failing run can be run again |
| Kill test | `tools/kill-test.mjs`: it kills your worker at each point, starts it again, and counts jobs and charges |

## The four points

| Point | Where | What is left behind |
|---|---|---|
| `after-claim` | `worker/loop.js` `fill`, right after the claim | The job says `running`; nothing was called, nothing charged |
| `after-charge` | `worker/model-call.js`, after `fetch` has its answer and before the body is read (provided) | The model API charged; the worker never read the answer |
| `after-read` | `worker/loop.js` `runStep`, after the step returned and before it is recorded | Charged and read, but not saved |
| `after-save` | `worker/loop.js` `runStep`, right after the step is recorded | The checkpoint and its usage row are saved; the job is not `done` yet |

The kill is `process.kill(process.pid, 'SIGKILL')`, not `process.exit()`. On Windows both end the process, but `process.exit()` still runs `exit` handlers (one could delete the lock file), and the kill runs nothing, exactly like "End task". On Windows the killed worker's exit code is 1.

The model API's fake from challenge 3 (`fake/model-api.js`) writes each charge down before it answers, so "after the charge" happens at the same place every run.

## Steps

Each place to change has a comment that starts with `TODO(worker) part 3`. Run the commands in PowerShell, in your copy. Stop your own worker first (`node worker.js stop`): the kill test runs its own, against a throwaway database and your fake, and never touches your Errand or your `.worker.lock`.

| # | Do this | What you should see |
|---|---|---|
| 1 | `node tools/kill-test.mjs after-claim` | `FAIL`: `the worker never killed itself`, after 30 seconds |
| 2 | [worker/crash.js](../../../worker/crash.js): `crashIf`, and the `KILL_SEED` part of `crashPlan` | |
| 3 | [worker/loop.js](../../../worker/loop.js): the three `crashIf(...)` lines (`after-claim`, `after-read`, `after-save`) | |
| 4 | `node tools/kill-test.mjs` | The four points and one seeded run, each `PASS`, and `All 5 runs passed: every job finished once, and each was charged once.` About a minute |
| 5 | By hand, one point (below) | |
| 6 | The drill (below) | |
| 7 | `node --test challenges/challenge-7-worker/part-3-kill-test/verify.mjs` | Every check passes once `results.md` and `drill-7.md` are filled in |

The kill test uses a lease of 3 seconds instead of 30 (`WORKER_LEASE_MS=3000`), so a restart does not wait half a minute for a killed worker's lease to run out. Everything else is as in the course. If a run fails, it prints what was wrong and, for the seeded run, the command that runs the same seed again: `node tools/kill-test.mjs --seed <n>`.

### Step 5: one point by hand

With Errand running, press Generate on a task, then:

```
$env:CRASH_AT = "after-charge"; node worker.js start
docker compose exec db psql -U errand -d errand -c "SELECT id, status, attempts, lease_expires_at FROM jobs ORDER BY id DESC LIMIT 1;"
docker compose logs --since 2m practice-api
Remove-Item Env:CRASH_AT
node worker.js start
```

The first start prints `crash: ending the worker at after-charge (job <id>)` and ends. The job says `running`, and the practice API's log says it charged 40 credits. **Remove `CRASH_AT` before the next start** (the fourth line), or the worker kills itself again. The next start removes the stale lock, waits for the lease to run out and for its next 10-second look (up to 40 seconds), claims the job again, and finishes it with `"replayed":true`: the same key got the same answer, with no second charge. Stop it with `node worker.js stop`. On macOS and Linux: `CRASH_AT=after-charge node worker.js start`, then `node worker.js start`.

## The drill (15 minutes)

Stop your own worker first (`node worker.js stop`), keep Errand running, then:

```
node tools/drill.mjs 7
```

It starts your fake model API on port 4020 in slow mode (each answer takes 50 seconds), and a copy of the worker whose code is in `drill-7/`. The copy is the worker at the end of this challenge with one thing changed. Press Generate once on one of your tasks, and wait two minutes. The copy finishes the job, but the fake charged twice. Your tools are the copy's log (in the drill's terminal) and `psql`:

```
docker compose exec db psql -U errand -d errand -c "SELECT id, status, attempts, lease_expires_at, now() FROM jobs ORDER BY id DESC LIMIT 3;"
curl.exe -s http://127.0.0.1:4020/__calls
```

Write a hypothesis and a prediction before you look for the cause, then write it up in `drill-7.md` in this folder, from the challenge 2 template. Press Ctrl+C to stop the drill (twice, if a step is still running).

Your support during the drill is three questions only, the ones a mentor would ask: what do you see, what do you think, what will you check?

<details><summary>Hint 1 (after 15 minutes)</summary>

Does the job row change while the step is still running? Run the `psql` line every few seconds, from the moment you press Generate.

</details>
<details><summary>Hint 2</summary>

Compare `lease_expires_at` with `now()`. Is the lease moving forward while the fake is still thinking?

</details>
<details><summary>Hint 3</summary>

Which code should push that time forward, and when does it start to run?

</details>

The real practice API would have answered the second call with `409` (a call with that key is still running), and the worker would have waited for the first one. The fake has no such check, which makes the fault visible as money.

## Results

Fill in [results.md](results.md).

## If you are stuck

`node tools/restore.mjs 7` puts in all of challenge 7, `worker/crash.js` and the crash points included. Read the answers only after you have tried.
