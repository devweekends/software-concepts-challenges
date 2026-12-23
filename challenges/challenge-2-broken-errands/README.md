# Challenge 2: broken Errands

Goal: find faults from evidence, not from guesses. You practise two tools on small warm-ups, then you find ten everyday faults in ten broken copies of Errand. Before each fix you write what you think the cause is and what a test will show. Then you run the test.

This challenge goes with module 2 of the course, Debugging from evidence.

| Part | Folder | Course chapter | You will |
|---|---|---|---|
| Warm-up 1 | `warmup-1-debugger/` | 2.6 | Find one bug with the VS Code debugger: breakpoints, stepping, a watch, a conditional breakpoint, a logpoint, and `node --inspect` |
| Warm-up 2 | `warmup-2-logs-network-database/` | 2.7 | Add structured logs to Errand, read one request in the browser's network tab and with `curl.exe -v`, and ask the database with `psql` |
| Part 1 | `part-1-faults-1-to-5/` | 2.8 | Find faults 1 to 5 |
| Part 2 | `part-2-faults-6-to-10/` | 2.9 | Find faults 6 to 10 |

## Get the files of this challenge

If you copied the template before this challenge was added, your copy does not have these files yet. Run these four commands once, in PowerShell, in the folder of your own copy. They are the same on macOS and Linux. They add the template as a second remote called `template` and copy only the new files. Your own work is not touched.

```
git remote add template https://github.com/devweekends/software-concepts-challenges.git
git fetch template
git checkout template/challenge-2 -- challenges/challenge-2-broken-errands tools/fault.mjs tools/faults tools/restore.mjs restore .vscode src/log.js package.json
git commit -m "Add the files of challenge 2"
```

If the first command says `remote template already exists`, skip it. Each challenge has its own branch in the template (`challenge-2`, `challenge-3`, and so on) that holds the files as they should be at that challenge, so a later challenge never brings you files you are not ready for. The third command also brings `restore/`, the answers to finished challenges (see "If you are stuck" below), and a newer `package.json` whose `npm test` runs only the tests in `test/`, `tools/` and `practice-api/test/`.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Symptom | What you see from the outside: a page with an error, a task with no due date |
| Cause | The one thing that is wrong. Fix it and the symptom goes away |
| Hypothesis | Your best guess at the cause, written so a test can prove it wrong |
| Prediction | What the test will show if the hypothesis is right, written before you run it |
| Evidence | What the system itself says: an error, a log line, a value in the debugger, a row in the database |
| Fault copy | A copy of Errand with one fault in it, in `.faults/fault-<n>/`. Your own Errand in `src/` is never touched |

## The method, the same for every fault

1. Make the copy: `node tools/fault.mjs <n>`. It says how to start it.
2. Start the copy and look. Write what you see.
3. Copy the write-up template: `Copy-Item challenges/challenge-2-broken-errands/write-up-template.md challenges/challenge-2-broken-errands/part-1-faults-1-to-5/fault-<n>.md` (macOS and Linux: `cp`; faults 6 to 10 go in `part-2-faults-6-to-10/`).
4. Write your first hypothesis and both predictions **before** you change anything.
5. Run one test. Write what it showed. If it proved you wrong, write a new hypothesis.
6. Fix the copy (only the copy, in `.faults/fault-<n>/`). Write the cause, the fix and the minutes.
7. Check: `node tools/fault.mjs check <n>`. It says `PASS` when the copy works again and your write-up is filled in.

The checks prove that the copy works and that you wrote every field. They cannot prove that you wrote the hypothesis first. That part is your habit, and a mentor reads the write-ups.

## Rules of the hunt

- Do not open `tools/faults/faults.mjs`. It says what every fault is. Read it after you have found one, if you want to see how it was made.
- The hint ladder for each fault is in the README of its part, folded. Open hint 1 only after 15 minutes. Each hint costs nothing in the checks. Write in your write-up which hints you opened.
- One fault at a time. Each copy runs on port 3002, so stop one copy (Ctrl+C) before you start the next.
- Faults 6 and 7 start programs that keep running in the background. When you are done with them, run `node tools/fault.mjs stop`.
- One fault also breaks your own Errand until you fix it. That is part of the fault: finish it, and its fix brings yours back too.

## Tools you will use

| Tool | Command or place | What it tells you |
|---|---|---|
| The whole error | the terminal that runs `npm start` | What failed, where, and often why. Read every line, not only the first |
| Logs | the same terminal, after warm-up 2 | What each layer did, with a request id that ties them together |
| The VS Code debugger | Run and Debug, or `node --inspect` and "Attach" | The values in memory at one line, while the program waits |
| The network tab | F12 in the browser, then Network | What the browser sent and what came back, and from where (server or cache) |
| `curl.exe -v` | PowerShell | The same request without a browser, with every header |
| `psql` | `docker compose exec db psql -U errand -d errand` | What is really in the database, and which database you are in |
| `docker compose ps` | PowerShell | Which containers run and which stopped |

## If you are stuck

`node tools/restore.mjs 2` rebuilds Errand as it is at the end of this challenge: the logs from warm-up 2 and the fix of warm-up 1. It saves your own versions in `restore-backup/` first. The ten faults need no restore: each copy is made fresh by `node tools/fault.mjs <n>`, and making it again starts that fault over.
