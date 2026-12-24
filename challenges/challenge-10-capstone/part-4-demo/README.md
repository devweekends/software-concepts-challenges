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
| 2 | The worker stopped mid-task and resumed, with one charge | stop it during a job, start it again, the fake's or the practice API's charges (module 7) |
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
| 4 | Ask your mentor for your question (it can come with your pack), and write it and your answer in `DEFENCE.md` | |
| 5 | Record: `node tools/check.mjs --capstone` on camera first (it runs `npm test` inside it), then the script. Any recording tool on your laptop works; no paid service is needed | |
| 6 | Put the link in `DEMO.md`, then `node tools/check-demo.mjs` | every line `PASS`, the last one `DEMO.md holds one link (the recording)` |
| 7 | `node --test challenges/challenge-10-capstone/part-4-demo/verify.mjs` | Every check passes once `results.md` is written |

The check in step 5 is not in the five minutes. Phone only: write the script and rehearse it aloud with the recorded outputs of the course; the recording needs a laptop.

## Submit

When the four parts pass, commit everything the workflow checks, by file name (never `git add .`), check that nothing is left, then tag and push the tag:

```
git add challenges/challenge-10-capstone/part-3-planted-fault/FAULT.md challenges/challenge-10-capstone/part-3-planted-fault/results.md
git add challenges/challenge-10-capstone/part-4-demo/DEMO-SCRIPT.md challenges/challenge-10-capstone/part-4-demo/DEFENCE.md challenges/challenge-10-capstone/part-4-demo/DEMO.md challenges/challenge-10-capstone/part-4-demo/results.md
git commit -m "Fault write-up, demo script, defence and the recording link"
git status --short
git tag -a -f capstone-1 -m "capstone-1"
git push -f origin capstone-1
```

`git status --short` should list nothing but folders you keep out of Git on purpose: `restore-backup/` if you used a restore, and your mentor's pack folder. Never commit your mentor's pack: your repository is public, and the pack would show the fault to the next learner. The workflow sees only what is committed. The workflow `.github/workflows/capstone.yml` runs on that tag on GitHub: it starts the database and the practice API, writes a `.env` from `.env.example` for the run, and runs `node tools/check.mjs --capstone`. Its log ends with the `CAPSTONE:` line. Your mentor reads that log, your `FAULT.md`, your `DEFENCE.md` and your recording.

## Results

Fill in [results.md](results.md).
