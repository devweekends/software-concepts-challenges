# Challenge 8, part 1: split usage out, and give it a contract

Goal: usage counting gets a home of its own. Today the usage rows of challenge 4 are written and read from four places: the waiting Generate route, the background route, the daily limit and the worker. Each speaks the tasks side's words. You move all of it behind one folder, `src/usage/`, with its own words and a translating layer at its edge, and you publish what it answers as a versioned contract: `GET /usage/v1/days/:date`. A small dashboard reads that contract, and its team writes down exactly what it reads. A contract test runs their file against your Errand, so a change that would break the dashboard fails on your laptop, before anyone else sees it. Then you break it on purpose, and in the drill you find out why a harmless change fails another team's test.

This challenge goes with module 8 of the course, Domain boundaries and contracts between teams.

## Get the files of this challenge

If your copy was made before this challenge was added (the `template` remote is from challenge 2; add it first if `git remote -v` does not list it):

```
git fetch template
git checkout template/challenge-8 -- challenges/challenge-8-usage-contract drill-8 src/usage src/db.js contracts/usage-v1.json contracts/consumers tools/verify-contract.mjs tools/compare-schemas.mjs tools/usage-dashboard.mjs tools/drill.mjs tools/restore.mjs restore
git commit -m "Add the files of challenge 8"
```

`src/db.js` gets one new function, `inTransaction` (step 5 uses it); nothing else in it changes. `src/routes.js`, `src/services/limits.js`, `src/services/tasks.js`, `src/services/generations.js`, `src/repositories/generations.js`, `src/repositories/usage.js` and `worker/store.js` are not in the list: they are yours, and you change them in steps 4 and 5. Nothing new to install, and no migration: the `usage` table of challenge 4 stays as it is.

## Start the challenge

Finish challenge 7 first (or `node tools/restore.mjs 7`), then:

```
node tools/start-challenge.mjs 8
```

It copies the tests `test/usage-contract.test.js` into place.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Context (bounded context) | A part of the code with its own words, where each word means one thing. Errand now has two: tasks and usage |
| One language | Inside a context everyone (the code, the tests, the people) uses the same words for the same things |
| Translating layer | The code at the edge of a context that turns the other side's words into its own: `src/usage/translate.js` |
| Contract | What a provider promises its consumers: the address, and the shape of the answer. Here `contracts/usage-v1.json` |
| Provider | The side that answers: Errand's usage API |
| Consumer | A program that reads the answer: the dashboard, `tools/usage-dashboard.mjs` |
| Consumer-driven contract test | The consumer writes down what it reads (`contracts/consumers/dashboard.json`), and the provider checks every change against that file: `tools/verify-contract.mjs` |
| Breaking change | A change after which a consumer that worked stops working, such as a removed or renamed field |
| Version | `v1` in the address. A breaking change gets a new version (`/usage/v2/`), and `v1` keeps working until its consumers have moved |

## Two contexts, two languages

The same thing has a different name on each side of the line. The translating layer is the only code that knows both.

| In the tasks code | In the usage context | Why they differ |
|---|---|---|
| a task: a to-do item, such as "Renew the passport" | (no such word) | Usage never counts to-do items. One task can be generated many times |
| a press of Generate, a generation | a call: one billed model call | What usage counts is the call that cost credits |
| a usage row | a record: one billed call | |
| the owner, the user | the account: who pays | |
| `creditsCharged` (the model API's word) | `credits` | |
| the daily limit, 200 credits | (no such word) | The limit is a rule of the tasks side. Usage only counts; the limit asks it how much |

The table keeps its old column names (`owner_id`, `generation_id`): renaming a column is itself a breaking change for every file that reads it (the tests, the kill test). `src/usage/records.js` is the one file that knows the columns, and it speaks usage's words to everyone else.

## How it fits together

| # | Who | What happens | Code |
|---|---|---|---|
| 1 | Generate (both routes) and the worker | A charge, in the tasks words `{ ownerId, generationId, creditsCharged }`, is turned into a record `{ account, call, credits }` | [usage/translate.js](../../../src/usage/translate.js) `toUsageRecord` |
| 2 | The same | The record is kept: `recordCall(record)`. The worker passes its transaction, so its checkpoint and the record are kept together, or neither | [usage/index.js](../../../src/usage/index.js), [usage/records.js](../../../src/usage/records.js) (all the SQL) |
| 3 | The daily limit | `creditsOn(account, day)`: how many credits the account spent today | [services/limits.js](../../../src/services/limits.js) |
| 4 | Any program, signed in | `GET /usage/v1/days/2026-12-24`: one day of the signed-in account, as version 1 promises | [usage/http.js](../../../src/usage/http.js), [usage/report.js](../../../src/usage/report.js) `dayReport` |
| 5 | The dashboard | Signs in, asks for the last seven days, prints the credits of each | [tools/usage-dashboard.mjs](../../../tools/usage-dashboard.mjs) |
| 6 | You, before every change | `node tools/verify-contract.mjs` replays each consumer's requests against your Errand and checks each answer against what that consumer reads | [tools/verify-contract.mjs](../../../tools/verify-contract.mjs) |

`src/usage/records.js`, `src/usage/index.js`, `src/usage/http.js` and the three tools are provided: read them. Code outside `src/usage/` imports from `src/usage/index.js` only, and in the app's own code (`src/`, `worker/` and `worker.js`) nothing outside `src/usage/` touches the `usage` table. The tests and the tools, the kill test among them, still read the table to check results. A test checks both rules, over those app folders.

The account is always the signed-in user, never a parameter in the address (`?owner=7`): module 5 showed what happens when the address picks whose data you get.

## The contract: version 1

`contracts/usage-v1.json` says what `GET /usage/v1/days/:date` answers, in a small part of JSON Schema: `type`, `required`, `properties` (also inside a property) and `enum`. That is all the course uses, on purpose. One real answer, for a user who pressed Generate twice that day (40 credits each):

```json
{"account":71,"date":"2026-12-24","credits":80,"records":2,"state":"open","window":{"from":"2026-12-24T00:00:00.000Z","to":"2026-12-25T00:00:00.000Z"}}
```

| Field | What it is |
|---|---|
| `account` | The signed-in user's id |
| `date` | The day asked for, a UTC day (the daily limit uses UTC days too) |
| `credits` | The credits spent that day |
| `records` | How many billed calls that was |
| `state` | `open` while the day has not ended (the number can still grow), `closed` after it |
| `window` | `from` and `to`: where the day starts and ends, as ISO times |

A date that is not a real day (`2026-02-30`) or a day that has not started gets `400` with an `error` text. No session gets `401`, as every other route.

The rules of version 1 are the course's three: add, do not change; mark a field old before you remove it; a breaking change gets a new version. Adding a field keeps `v1`. Removing, renaming or retyping one does not.

## Steps

Each place to change in the new files has a comment that starts with `TODO(usage)`. Run the commands in PowerShell, in your copy, with the database running. They are the same on macOS and Linux.

| # | Do this | What you should see |
|---|---|---|
| 1 | `node --env-file=.env --test test/usage-contract.test.js` | 10 tests, all failing: the first lines say `TODO(usage): toUsageRecord is not written yet` |
| 2 | [src/usage/report.js](../../../src/usage/report.js) `dayReport`: the three missing fields. [contracts/usage-v1.json](../../../contracts/usage-v1.json): add them to the contract, as its `$comment` says, then delete the `$comment` line | Nothing changes yet: every test still stops at `toUsageRecord` |
| 3 | [src/usage/translate.js](../../../src/usage/translate.js) `toUsageRecord` | 3 pass, 7 fail. Most failures are `404 !== 200`: the route is not there yet |
| 4 | [src/routes.js](../../../src/routes.js): the route (code below) | 8 pass, 2 fail: the rename test (step 6) and `only src/usage/ touches the usage table` |
| 5 | Move the old callers behind the usage context (code below) | 9 pass, 1 fail |
| 6 | [test/usage-contract.test.js](../../../test/usage-contract.test.js): the rename test (`TODO(usage)`) | All 10 pass |
| 7 | `npm test` | Every test passes: `tests 112`, `pass 104`, `skipped 8` without the provider of challenge 6 running (its eight tests are skipped) |
| 8 | Run it: `npm start` in one terminal. In a second terminal: `node tools/verify-contract.mjs`. Then start the worker in a third terminal (`node worker.js start`: Generate only queues a job), press Generate on the page, wait for the answer, and run `node tools/usage-dashboard.mjs <your email>`. Stop the worker before you run `npm test` or `verify.mjs` | `PASS dashboard: the credits of one day` and `RESULT: the provider keeps every consumer's contract`. The dashboard asks for your password (it does not show it as you type) and prints seven days |
| 9 | Break it on purpose (below), then undo it | `FAIL` with `- $.credits`, an empty dashboard, and `BREAKING` from the compare tool |
| 10 | The drill (below) | |
| 11 | `node --test challenges/challenge-8-usage-contract/part-1-split-and-contract/verify.mjs` | Every check passes once `results.md` and `drill-8.md` are written |

### Step 4: the route

In `src/routes.js`, next to the other imports:

```js
import * as usage from './usage/index.js';
```

and after the challenge 6 routes:

```js
  // Challenge 8: version 1 of the usage contract. The account is the signed-in user.
  router.add('GET', '/usage/v1/days/:date', signedIn(usage.showDay));
```

### Step 5: every caller goes through the usage context

Four places still reach the `usage` table from outside `src/usage/`: the daily limit and the two Generate services through the old repository functions, and the worker with its own SQL. Change each one to call `src/usage/index.js` instead.

In `src/services/limits.js`, replace the import of `creditsUsedSince` with:

```js
import { creditsOn, dayOf } from '../usage/index.js';
```

and the line that adds up the credits with:

```js
  const used = await creditsOn(ownerId, dayOf(now));
```

In `src/services/tasks.js` (the waiting route), replace the import of `addUsage` with:

```js
import { recordCall, toUsageRecord } from '../usage/index.js';
```

and the line that writes the usage row with:

```js
  if (result.ok) await recordCall(toUsageRecord({ ownerId, generationId: null, creditsCharged: result.answer.creditsCharged }));
```

In `src/services/generations.js` (the background route of challenge 4), add the same import and replace `await generations.addUsage(ownerId, generationId, result.creditsCharged);` with:

```js
      await recordCall(toUsageRecord({ ownerId, generationId, creditsCharged: result.creditsCharged }));
```

In `worker/store.js`, the checkpoint and its usage row were one SQL statement, so that a crash could never keep one without the other (challenge 7's kill test checks it). The usage row now belongs to the usage context, so the two become two statements in one transaction: both are kept, or neither is. Change the import line to:

```js
import { query, inTransaction } from '../src/db.js';
import { recordCall, toUsageRecord } from '../src/usage/index.js';
```

and replace `recordStep` with:

```js
export async function recordStep(job, step, result, credits) {
  await inTransaction(async (run) => {
    const saved = await run(
      `INSERT INTO job_steps (job_id, step, result) VALUES ($1, $2, $3)
       ON CONFLICT (job_id, step) DO NOTHING
       RETURNING job_id`,
      [job.id, step, JSON.stringify(result)],
    );
    if (saved.rowCount === 1) {
      await recordCall(toUsageRecord({ ownerId: job.ownerId, generationId: job.generationId, creditsCharged: credits }), run);
    }
  });
}
```

Also change the comment above `recordStep`: it still shows the old SQL on `usage`, and the test reads comments too. Then remove what nobody uses any more: delete `src/repositories/usage.js` (`Remove-Item src/repositories/usage.js`; macOS and Linux: `rm src/repositories/usage.js`), and delete the function `addUsage` at the end of `src/repositories/generations.js`.

`inTransaction` (in `src/db.js`, provided) runs its statements between `BEGIN` and `COMMIT` on one connection, and `ROLLBACK` undoes them all if one fails. Transactions in depth belong to the Database challenges course; here it is one helper, used in one place. Run challenge 7's kill test once more after this step, with your own worker stopped: `node tools/kill-test.mjs`. It must still say `All 5 runs passed`.

### Step 6: the rename test

The test makes a copy of the real answer as the provider would send it after renaming `credits` to `creditsUsed`, checks the copy against the dashboard's file with `differences()` from `tools/verify-contract.mjs`, and expects exactly one failure, on `$.credits`. A test that passes when the contract test fails sounds odd. It proves the contract test can fail: a check that never fails protects nobody.

## Break it on purpose

With Errand stopped, open `src/usage/report.js` and rename `credits` to `creditsUsed` in the body (`creditsUsed: credits,`). Start Errand again (`npm start`) and run, in the second terminal:

```
node tools/verify-contract.mjs
node tools/usage-dashboard.mjs <your email>
```

The contract test fails and says what differs: a line with `-` is a field the consumer needs and the answer does not have; a line with `+` is a field in the answer that the consumer's file does not list. The dashboard prints each date with no number, and a total of 0. `npm test` fails only four tests, all in `test/usage-contract.test.js`, the ones that check the contract: nothing on the tasks side reads `credits`. Without those tests nobody would see it until someone opened the dashboard. That is the rename of module 8's first chapter.

Now ask the course's rules about the same rename, in a copy of the contract:

```
Copy-Item contracts/usage-v1.json usage-renamed.json
```

(macOS and Linux: `cp`). In `usage-renamed.json`, rename `credits` to `creditsUsed` in the response's `properties` and in its `required` list. Then:

```
node tools/compare-schemas.mjs contracts/usage-v1.json usage-renamed.json response
```

It says `BREAKING $.properties.credits: removed`: a rename is a remove and an add, and the remove breaks every consumer that reads the old name. Undo the rename in `src/usage/report.js`, delete `usage-renamed.json`, start Errand again, and run the contract test again: `PASS`.

`tools/compare-schemas.mjs` uses the rules of code exercise 8.5. The response rules: a removed property, a changed type, or a required property that becomes optional is breaking; an added enum value is risky (a consumer may not know what to do with it); a new property is safe. The request rules go the other way: a new required property, an optional property that becomes required, a changed type or a removed enum value is breaking; a removed property is risky; a new optional property is safe.

## A race this challenge does not fix

The daily limit is "check, then add one". Generate reads today's credits (say 160), sees that is under 200, calls the model API, and only when the answer comes back is a record of 40 added. Two presses that arrive at the same moment can both read 160, both pass, and the day ends at 240. Moving usage behind a contract does not change that: the check and the add are still two steps, done at two times. Making them safe together is about locks and transactions, the subject of the [Database challenges course](https://github.com/ZeeshanAdilButt/database-challenges). This course names the race and leaves it there.

## Tools you will meet elsewhere

Real teams use **Pact** for consumer-driven contracts: the consumer's own tests write the contract file, and the provider's build replays it. Pact JS is free (MIT), about 34 MiB installed. It is an optional stretch, not needed here: `tools/verify-contract.mjs` is the same idea in 60 lines. **OpenAPI** is the usual format for a provider's published contract; it uses JSON Schema for the shapes, of which `contracts/usage-v1.json` uses four keywords.

## The drill (15 minutes)

```
node tools/drill.mjs 8
```

It starts a copy of Errand on port 3001, the usage provider as its team shipped it this week, runs a consumer's contract test against it, and stops the copy again. The copy's code is in `drill-8/src/`, the provider's contract in `drill-8/contracts/`, and the consumer's file in `drill-8/consumers/`. The test fails. The provider's team says their change was harmless, and `node tools/compare-schemas.mjs contracts/usage-v1.json drill-8/contracts/usage-v1.json response` agrees with them. Your tool is the contract test's diff.

Write a hypothesis and a prediction before you look for the cause, then write it up in `drill-8.md` in this folder, from the challenge 2 template. When you have fixed it, run `node tools/drill.mjs 8` again: it should say `PASS`.

This drill gives no prompt: start from the symptom and the failing test's diff. Open the hints below only after 15 minutes.

<details><summary>Hint 1 (after 15 minutes)</summary>

Read the diff of the failing test: what exactly differs?

</details>
<details><summary>Hint 2</summary>

Is the new field something the consumer uses?

</details>
<details><summary>Hint 3</summary>

Which line of the consumer's file forbids fields it does not list?

</details>

## Results

Fill in [results.md](results.md).

## If you are stuck

`node tools/restore.mjs 8` puts in the whole of challenge 8: `src/usage/translate.js`, `src/usage/report.js`, the full contract, the route, the four moved callers, `src/repositories/generations.js` without `addUsage`, an empty `src/repositories/usage.js` (a restore copies files and cannot delete one; delete it yourself if you like) and the tests. Read the answers only after you have tried.
