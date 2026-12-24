# Challenge 7, part 2: stop and lock

Goal: the worker becomes one program that runs in the background and can be stopped politely. `node worker.js stop` writes a stop request into the database; the worker reads it when it looks for new work (when it starts, every 10 seconds and when a job ends), lets each running step finish and be recorded, and exits. Ctrl+C does the same, and a second Ctrl+C stops at once, passing the cancellation down to the model API call with an `AbortController`. A lock file holds the worker's process id, so a second start is refused, and a lock left by a worker that was killed is found and removed. You start from your own part 1.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Safe point | A place in the loop where stopping cuts nothing: before a claim and before a step |
| Stop request | A time written into `worker_control.stop_requested_at` by `node worker.js stop`. It works on every system, with no signals |
| `SIGINT` | What Node gets when you press Ctrl+C in its terminal. A listener (`process.on('SIGINT', ...)`) replaces Node's own "end at once", so the listener must end the worker itself |
| `AbortController` | Gives a `signal` to `fetch`. `controller.abort()` ends the wait for the answer. It does not undo a call the API already accepted: that call may still be charged |
| Lock file | `.worker.lock`, with `{"pid": ..., "startedAt": ...}`. It exists while a worker runs |
| Stale lock | A lock file whose process is gone: the worker was killed and could not delete it |
| `process.kill(pid, 0)` | Sends no signal. It only asks "is there a process with this id?": it throws `ESRCH` when there is none |

## Why `node worker.js`, not `npm run`

Start the worker with `node worker.js start`. Started that way, Ctrl+C reaches the worker itself, not a wrapper such as `npm run`, so the worker can finish its step and remove its lock. (The lock always holds the worker's own process id, however it was started.)

## Steps

Each place to change has a comment that starts with `TODO(worker) part 2`. Run the commands in PowerShell, in your copy.

| # | Do this | What you should see |
|---|---|---|
| 1 | `node --env-file=.env --test test/worker-process.test.js` | 5 tests, all failing. `node worker.js stop` is not written yet, so a worker never stops (`'timeout' !== 0`) |
| 2 | [worker/lock.js](../../../worker/lock.js): `isRunning`, and the live or stale lock in `acquireLock` | 1 passes (the stale lock), 4 fail |
| 3 | [worker/loop.js](../../../worker/loop.js): the stop request in `fill`, and the safe point in `runJob` | |
| 4 | [worker.js](../../../worker.js): clear an old stop request at start, the `SIGINT` listener, and the `stop` command | All 5 pass. Until both 3 and 4 are done, a test can wait up to a minute for a worker that never stops |
| 5 | Start, refuse, status, stop, below | |
| 6 | A dead worker's lock, below | |
| 7 | `node --test challenges/challenge-7-worker/part-2-stop-and-lock/verify.mjs` | Every check passes once `results.md` is filled in |

### Step 5: start, refuse, status, stop

Terminal 1 (Errand stays running in its own terminal, `npm start`):

```
node worker.js start
```

Terminal 2:

```
node worker.js start
node worker.js status
node worker.js stop
```

The second start answers `A worker is already running (process <pid>, started <time>). Only one may run.` and ends with exit code 1 (`$LASTEXITCODE` in PowerShell, `echo $?` on macOS and Linux). `status` names the process and counts the jobs. `stop` waits until the worker has stopped; terminal 1 shows `worker stopping: each running job finishes its step first` and `The worker stopped.`

Now press Generate, and while the worker waits on the model API (2 to 30 seconds), press Ctrl+C in terminal 1 once: the worker says it stops after the running step, the step is recorded, and it exits. Do it again and press Ctrl+C twice: the call is aborted, the job goes back to `queued`, and the next start finishes it with the same key. Look at the practice API's log (`docker compose logs practice-api`): the aborted call was charged anyway, and the next start got the same answer back without a second charge (`"replayed":true` in the worker's log).

### Step 6: a lock left by a dead worker

`Stop-Process -Force` ends a program the way "End task" does: no handler runs, so the lock file stays.

```
node worker.js start
```

In terminal 2:

```
Get-Process node
Get-Content .worker.lock
Stop-Process -Id <the pid in the lock> -Force
node worker.js status
node worker.js start
```

`status` says the lock is stale, and the next start says `Removed a stale lock: process <pid> ... is not running any more.` On macOS and Linux: `ps -ax | grep "node worker.js"`, `cat .worker.lock`, `kill -9 <pid>`.

A process id can be used again by another program later (after a restart, for example). Then a stale lock looks alive, and the worker refuses to start. The comment at the top of `worker/lock.js` says how to tell, and when to delete the file by hand.

### Cancel a job

`node worker.js cancel <job id>` marks a job `cancelled` (the user no longer wants it). A running job is noticed at its next lease renewal, and the worker aborts its call. A waiting one is never claimed: the cancel itself ends it and fails its generation. The state check only catches a cancel that lands between a claim and the check.

## Other systems

On macOS and Linux a service manager (systemd, for example) stops a program with `SIGTERM`, waits, and then kills it. `worker.js` treats `SIGTERM` like the first Ctrl+C. Windows has no `SIGTERM`: there, another program can only end Node outright, which is why the stop request is in the database.

## Results

Fill in [results.md](results.md).

## If you are stuck

`node tools/restore.mjs 7` puts in all of challenge 7. Read the answers only after you have tried.
