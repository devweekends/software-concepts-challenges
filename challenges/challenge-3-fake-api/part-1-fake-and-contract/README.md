# Challenge 3, part 1: build the fake model API

Goal: make Errand's Generate tests fast, free and the same every time. You finish a fake of the practice model API, point the tests at it, write two tests with `node:test`'s own doubles, and prove with a contract check that the fake and the real API answer in the same shape. Then you find a fault in a teammate's test file from the fake's own log.

This challenge goes with module 3 of the course, Fakes.

## Get the files of this challenge

If your copy was made before this challenge was added, run this in your copy (the same `template` remote as in challenge 2; if `git remote -v` does not list it, first run `git remote add template https://github.com/devweekends/software-concepts-challenges.git`):

```
git fetch template
git checkout template/challenge-3 -- challenges/challenge-3-fake-api fake contracts drill-3 tools/contract-check.mjs tools/drill.mjs tools/restore.mjs tools/start-challenge.mjs restore src/practice-client.js
git commit -m "Add the files of challenge 3"
```

`src/practice-client.js` gains `export const practiceClient = { ... }` at the end, an object that holds the client's functions, and nothing you wrote in it changes.

## Start the challenge

```
node tools/start-challenge.mjs 3
```

It copies the two test files of this challenge into `test/` (they wait in `given/` until now, so that they do not run in earlier challenges). It never replaces a file that is already there.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Test double | Anything a test puts in the place of a real part, so the test controls it |
| Stub | A double that gives fixed answers |
| Spy | A double that records how it was called, so the test can check afterwards |
| Fake | A small working version of the real thing, with shortcuts: here, a real server that answers at once |
| Seam | A place where a test can swap one part for a double without editing the code under test. Here: `practiceClient.generate` |
| Contract | A written list of what one program needs from another: here, `contracts/model-api.json` |
| Contract check | A program that sends the contract's requests and compares the answers with it: `tools/contract-check.mjs` |
| Idempotency key | A name the caller gives a request, so a repeat of it gets the same answer and is not charged twice |

## What is given

| File | What it is |
|---|---|
| [test/generate.test.js](../../../test/generate.test.js) | Twelve Generate tests. As given, they call the real practice API through Errand: minutes of waiting, 480 credits, and answers that change |
| [fake/model-api.js](../../../fake/model-api.js) | The fake, with four gaps marked `TODO(fake)` |
| [contracts/model-api.json](../../../contracts/model-api.json) | What Errand needs from a model API: four requests and the shape of each answer |
| [tools/contract-check.mjs](../../../tools/contract-check.mjs) | Sends the contract's requests to any address and says PASS or FAIL for each |
| [test/generate-unit.test.js](../../../test/generate-unit.test.js) | Two unit tests for you to write, marked todo |
| [drill-3/](../../../drill-3/) | A teammate's test file with one fault, for the drill |

## Steps

Run these in PowerShell in your copy, with Docker running. They are the same on macOS and Linux, except step 1 (`time node --env-file=.env --test test/generate.test.js` there).

| # | Do this | What you should see |
|---|---|---|
| 1 | `Measure-Command { node --env-file=.env --test test/generate.test.js \| Out-Default }` | Twelve tests that take minutes, and often one or two that fail. Write the seconds and the failing tests in `results.md` |
| 2 | `node tools/reset-credits.mjs` | Your 1,000 practice credits back |
| 3 | Fill the four `TODO(fake)` gaps in `fake/model-api.js` | |
| 4 | `node fake/model-api.js`, then in a second terminal `node tools/contract-check.mjs http://127.0.0.1:4020 pk_fake_key_for_tests` | Four PASS lines and `RESULT: the API keeps the contract`. Stop the fake with Ctrl+C |
| 5 | `node tools/contract-check.mjs` | The same check against the practice API in your `.env`. It takes up to 30 seconds and spends 40 credits |
| 6 | In `test/generate.test.js`, start the fake in `before()` and point Errand at it: set `process.env.PRACTICE_API_URL` and `process.env.PRACTICE_API_KEY` to the fake's `url` and `key` before `startServer`. Reset the fake before each test | |
| 7 | Run step 1 again | About two seconds, and no credits spent. Ten pass and two fail: they were written from one real answer. Change those two so they check what Errand controls |
| 8 | Add two tests that use the modes: a 429 from the API reaches the page as a 429 with `Retry-After`, and a 500 becomes a 502 | |
| 9 | `src/services/tasks.js`: follow the `TODO(seam)` comment, so the service calls `practiceClient.generate(...)` | |
| 10 | Write the two tests in `test/generate-unit.test.js` with `t.mock.method` and `t.mock.fn`, then delete each `{ todo: ... }` | `pass 2` |
| 11 | Negative control: in the service, send `'x'` instead of the title, run the unit tests, then put it back | The spy test fails and names the argument. A guard you never saw fail proves nothing |
| 12 | The drill (below) | |
| 13 | `node --test challenges/challenge-3-fake-api/part-1-fake-and-contract/verify.mjs` | Every check passes |

## The drill (15 minutes)

```
node tools/drill.mjs 3
```

A teammate's three tests for Generate, run against the fake. One fails when the file runs, and passes when it runs alone:

```
node tools/drill.mjs 3 --only "Generate charges 40 credits"
```

The fake writes one line for each request it gets, with the mode it was in. Write a hypothesis and a prediction before you open `drill-3/generate-modes.check.js`, then find the line to change. Use the write-up template from challenge 2 (`challenges/challenge-2-broken-errands/write-up-template.md`), saved as `drill-3.md` in this folder.

<details><summary>Hint 1 (after 15 minutes)</summary>

Run the failing test alone. What is different about the fake when the test runs alone?

</details>
<details><summary>Hint 2</summary>

Read the fake's lines in the full run. Which mode was it in when the failing test called it?

</details>
<details><summary>Hint 3</summary>

Who set that mode, and who should have put it back?

</details>

## Tools you will meet elsewhere

MSW and nock fake HTTP inside one Node program, by catching its requests before they leave. That is enough for a program that runs alone. Errand gets a second program in module 7 (the worker), and a request from that program never passes through the test's own process, so this course uses a fake that is a real server. Pact is a tool for contract tests between teams, used in module 8. None of them is needed here.

## If you are stuck

`node tools/restore.mjs 3` puts in a finished fake, the rewritten tests and the seam. Read the answers only after you have tried.
