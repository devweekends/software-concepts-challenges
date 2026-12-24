# Challenge 10, part 4: record the demo

Goal: five minutes on video that show your Errand doing the seven things of the demo checklist, from a script you wrote and rehearsed once, and one answer to a question from your mentor. You can write the script and rehearse while you wait for your pack (part 3); the recording comes after.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Demo script | A table: the seven items, what you show and say for each, and how many seconds it takes. It is how five minutes stay five minutes |
| Time budget | The seconds of each row, added up. `node tools/check-demo.mjs` adds them and fails over 5:00 |
| Defence question | One question your mentor asks about a module you finished, such as: what happens if the webhook arrives twice; what an attacker can do with a stolen refresh token; what your fake cannot catch; why this search and not `LIKE`; which team owns the usage contract |

## The seven items

| # | Item | A hint of what to show |
|---|---|---|
| 1 | One task traced from the form to the database and back, each shape named | the request body, the DTO, the domain model, the row, the view model (module 1) |
| 2 | The worker stopped mid-task and resumed, with one charge | kill it during a job as in challenge 7 (`Stop-Process -Force`, not `node worker.js stop`), start it again, the practice API's one charge (module 7) |
| 3 | A test run against the fake model API | one test file of module 3, and how long it took |
| 4 | Sign-in with the local identity provider, and what each of the three tokens proves | the ID token, the access token, the refresh token (module 6) |
| 5 | A misspelled search that still finds the task | `recieve` in the typo search (module 9) |
| 6 | The planted fault, found from evidence | your `FAULT.md`, in a minute: symptom, hypothesis, evidence, cause |
| 7 | Your answer to the mentor's question | from `DEFENCE.md`, said without notes |

## Steps

| # | Do this | What you should see |
|---|---|---|
| 1 | Fill in `DEMO-SCRIPT.md`: a row for each item, with a time | |
| 2 | `node tools/check-demo.mjs --script-only` | `PASS` for each of the seven items and for the total |
| 3 | Rehearse once, with a timer. Write how long it took in `DEMO-SCRIPT.md`, and cut what ran over | |
| 4 | Ask your mentor for your question (it can come with your pack), and write it and your answer in `DEFENCE.md`. A voice note or a labelled diagram with a link counts too; also write the limit of your answer in a sentence there | |
| 5 | Record: stop your worker (`node worker.js stop`), then run `node tools/check.mjs --capstone` on camera first (it runs `npm test` inside it). After its `RESULT` line, start the provider (`docker compose --profile auth up -d`), start Errand with `npm start` in its own terminal if it is not running, and start your worker (`node worker.js start`) in another, then follow the script. Any recording tool on your laptop works; no paid service is needed | |
| 6 | Put the link in `DEMO.md`, then `node tools/check-demo.mjs` | every line `PASS`, with `DEMO.md holds one link (the recording)` just before the `RESULT` line |
| 7 | `node --test challenges/challenge-10-capstone/part-4-demo/verify.mjs` | Every check passes once `results.md` is written |

The check in step 5 is not in the five minutes. Phone only: write the script and rehearse it aloud with the recorded outputs of the course; the recording needs a laptop.

## Submit

When the four parts pass, commit everything the workflow checks, by file name (never `git add .`), check that nothing is left, then tag and push the tag:

```
git add challenges/challenge-10-capstone/part-1-plan-and-contract/results.md challenges/challenge-10-capstone/part-2-build-it/results.md
git add challenges/challenge-10-capstone/part-3-planted-fault/FAULT.md challenges/challenge-10-capstone/part-3-planted-fault/results.md
git add challenges/challenge-10-capstone/part-4-demo/DEMO-SCRIPT.md challenges/challenge-10-capstone/part-4-demo/DEFENCE.md challenges/challenge-10-capstone/part-4-demo/DEMO.md challenges/challenge-10-capstone/part-4-demo/results.md
git commit -m "Fault write-up, demo script, defence and the recording link"
git status --short
git tag -a -f capstone-1 -m "capstone-1"
git push -f origin capstone-1
```

`git status --short` should list nothing but folders you keep out of Git on purpose, such as `restore-backup/` if you used a restore. Git ignores your mentor's pack folder (`packs/.gitignore`). Never add it anyway: your repository is public, and the pack would show the fault to the next learner. The workflow sees only what is committed. The workflow `.github/workflows/capstone.yml` runs on that tag on GitHub: it starts the database and the practice API, writes a `.env` from `.env.example` for the run, and runs `node tools/check.mjs --capstone`. Near the end of its log are the `CAPSTONE:` and `RESULT:` lines. Your mentor reads that log, your `FAULT.md`, your `DEFENCE.md` and your recording.

**Do not change `.github/workflows/capstone.yml`.** The capstone check compares it with the course's copy, and a changed file scores the checks 0, which fails the capstone. If a run is red, read its first `FAIL` line and fix your code. If it is red before the `CAPSTONE:` line, in a step such as starting the database or installing, the problem may be the course's: post the link of the run in the course's help thread, and do not edit the workflow to make it pass.

## Results

Fill in [results.md](results.md).
