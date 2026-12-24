# Challenge 10, part 3: find the planted fault

Goal: your mentor plants one fault in a copy of **your** Errand and sends it to you as a pack. You find it from running evidence, with the tools of module 2, and write down your hypothesis, your evidence, the cause, the fix and the minutes it took. No template steps, no hints: the support is your own write-ups from the drills.

## Ask for the pack first

The first thing to do in this part: tell your mentor you are ready for your pack. Write "Ready for my capstone pack" and the link of your repository in the course's help thread. The pack can take up to two working days to arrive. If nothing has arrived after two working days, ask again in the same thread. While you wait, do part 4 (the demo script and a rehearsal), then come back.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Pack | A folder from your mentor with two files: `drill.env` (settings over your `.env`) and `data.sql` (a database). The fault is in one of them, or in what they make your Errand do |
| `errand_pack` | The database the pack is loaded into. Yours, `errand`, is never touched |
| Control pack | `packs/control/`, a pack with no fault, so you know what "working" looks like on port 3002 |

## How a pack runs

```
node tools/drill.mjs --pack packs/control
```

| What | Where |
|---|---|
| Your own Errand (your `src/`), with the pack's settings over your `.env` | http://127.0.0.1:3002 |
| Your own worker (`worker.js`), with the same settings | its log: `.faults/pack/worker.log` |
| A practice API of the pack's own, whose webhooks go to port 3002 and whose credits are its own | http://127.0.0.1:4012 |
| The pack's database: Errand at the end of challenge 9, the pack's rows, then **your** migrations, so your feature's tables are there | `docker compose exec db psql -U errand -d errand_pack` |
| The logs | `.faults/pack/errand.log`, `worker.log`, `practice-api.log`, and their `.err.log` |

It made `errand_pack` the first time; a second `--pack` keeps it, with what you changed in it. `node tools/drill.mjs --stop` stops the three programs; `node tools/drill.mjs --reset` also deletes `errand_pack`, so the next `--pack` starts fresh. Every fault in a pack is in settings, data or the environment, never in code: it is your own code that runs, so there is no code diff to read. You may compare your mentor's pack with `packs/control/`, as engineers compare with a copy they know is good. A difference is a place to look, not yet a cause: write it in your evidence, then show on port 3002 the symptom that it explains.

Sign in on port 3002 as `pack-owner@example.com`, password `pack password, throwaway`. A browser keeps one `sid` cookie for `127.0.0.1`, whatever the port, so signing in on 3002 signs you out of your own Errand on 3000, and back. That is the browser, not a fault. "Sign in with" needs the provider (`docker compose --profile auth up -d`).

## Steps

| # | Do this |
|---|---|
| 1 | Ask your mentor for your pack |
| 2 | Load the control pack, try Errand on 3002 (sign in, add a task, Generate, search with a typo, the usage dashboard: `node tools/usage-dashboard.mjs pack-owner@example.com http://127.0.0.1:3002`), then `node tools/drill.mjs --reset` |
| 3 | When your pack arrives, put its folder next to `packs/control/` (for example `packs/mentor/`), write the time in `FAULT.md`, and `node tools/drill.mjs --pack packs/mentor`. A pack is private. Git ignores every folder in `packs/` except `control/` (see `packs/.gitignore`), and still: never commit it, because your repository is public and the pack would show the fault to the next learner |
| 4 | Write the symptom, then your hypothesis and its prediction, **before** you look for the cause. Then the evidence, the cause, the fix, the minutes, in `FAULT.md` |
| 5 | Fix it in the pack, not in your code: in its `drill.env`, in its `data.sql`, or in the environment, such as the database `errand_pack`. Then `--stop` and `--pack` again, and check the symptom is gone. A change to `data.sql` needs `--reset` before `--pack`, which also deletes what you changed in `errand_pack` |
| 6 | Run `node tools/check.mjs --capstone` on your own Errand again: it still passes (as in part 2) |
| 7 | `node --test challenges/challenge-10-capstone/part-3-planted-fault/verify.mjs` |

The check of step 7 reads only the shape of `FAULT.md`. Your mentor reads whether the cause is right, and how you got there.

If you have hunted for about three hours and still have no cause, stop. Write `FAULT.md` with what you saw, what you ruled out and the output of each, and the minutes so far, and say in the course's help thread that it is ready for your mentor. An honest write-up without a cause still shows how you hunt, and your mentor decides the next step.

## Results

Fill in [results.md](results.md) and [FAULT.md](FAULT.md).
