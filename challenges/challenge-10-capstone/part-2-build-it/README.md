# Challenge 10, part 2: build it

Goal: you build the feature of your plan until its tests pass, and every test of challenges 1 to 9 still passes, with one command. You start from your own part 1: your plan, your contract and your failing tests.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Regression | Something that worked before and broke when you changed something else. `npm test` runs every earlier test to catch one |
| One command | `node tools/check.mjs --capstone`: the setup checks, then six capstone checks, one line each. A mentor, and the workflow on GitHub, run the same command |
| Production bar | The three lines a real team would ask for before shipping: the tests pass on a clean machine, the kill test passes at every named crash point, the secret check passes |

## The one command

```
node tools/check.mjs --capstone
```

It runs the setup checks of challenge 0 first, then these six, in order. Each prints one `PASS` or `FAIL` line, and a `FAIL` line says what to run to see more.

| Line | What it runs | It needs |
|---|---|---|
| `npm-test` | `npm test`: every test of challenges 1 to 9, and yours (the eight provider tests of challenge 6 skip when the provider is not running) | the database; your own worker stopped (`node worker.js stop`) |
| `kill-test` | `node tools/kill-test.mjs`: your worker killed at the four named points (`after-claim`, `after-charge`, `after-read`, `after-save`) and one seeded point, one charge per job | the database |
| `contract-verifier` | your Errand started on port 3003, then `node tools/verify-contract.mjs` against it, then stopped. It checks the dashboard's contract of challenge 8 only, never your own contract file: your feature test does that (part 1, "Check your contract in a test") | port 3003 free |
| `secret-scan` | `node tools/secret-scan.mjs`: no `.env` file and no secret in any file Git tracks | |
| `feature-tests` | the tests in `test/feature/`. The example file does not count: there must be a file of yours, and its name ends in `.test.js`, so that `npm test` runs it too | the database |
| `demo-script` | `node tools/check-demo.mjs --script-only`: your demo script (part 4) | |

The last line is the score, for example `CAPSTONE: 5 of 6 checks passed`, then `RESULT`. Until you write the demo script in part 4, `demo-script` fails: that is expected here. Once `test/feature/` holds a test file, a plain `node tools/check.mjs` runs the capstone checks too.

A failing feature test turns two lines red, `npm-test` and `feature-tests`, because `npm test` runs every file under `test/`. Fix the feature test and both pass.

`secret-scan` is the repository-wide cousin of the hook of challenge 0. The hook (`tools/secret-check.mjs`) looks only at what is staged for one commit; `secret-scan` reads every tracked file, as a reviewer of your repository would. It prints the file and the line, never the value.

## Steps

| # | Do this | What you should see |
|---|---|---|
| 1 | Build the feature, one module at a time, and run `node --env-file=.env --test "test/feature/**/*.test.js"` after each | One more test passes each time |
| 2 | `npm test` (your own worker stopped) | Every test passes; the provider's eight skip without the provider |
| 3 | `node tools/check.mjs --capstone` | Every line passes except `demo-script` |
| 4 | Commit your feature: by file name, never `git add .` | |
| 5 | `node --test challenges/challenge-10-capstone/part-2-build-it/verify.mjs` | Every check passes once `results.md` is written. It runs `check.mjs` inside it, so it takes a few minutes |

## When a line fails

For each failing area, three steps: which module's test failed (its name says), what that module's gate diagram says should happen (the five shapes, the attack table, the worker's states, the context map), and the line of code that does it. The tools of module 2 work here as everywhere: the debugger, the logs, `psql`.

## The example

`node tools/restore.mjs 10` puts in the example feature, shared task lists, complete. Read it after you have tried, to compare. Copying it is not the capstone. It replaces your own `src/routes.js`, `PLAN.md` and `DEMO-SCRIPT.md` (saved in `restore-backup/` first): to read the example without that, open its `.answer` files in `restore/challenge-10/`, or run it in a second clone.

## Results

Fill in [results.md](results.md).
