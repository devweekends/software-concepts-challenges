# Challenge 10, part 1: plan and contract

Goal: you choose one new feature for Errand that touches at least three modules of the course, and you write down what it will do before you write it: a plan, a contract for its new answer, and tests that fail because the feature does not exist yet. Part 2 builds it until those tests pass.

This challenge goes with module 10 of the course, the capstone: Your Errand, defended.

## Get the files of this challenge

If your copy was made before this challenge was added (the `template` remote is from challenge 2; add it first if `git remote -v` does not list it):

```
git fetch template
git checkout template/challenge-10 -- challenges/challenge-10-capstone packs tools/check.mjs tools/capstone-check.mjs tools/check-demo.mjs tools/secret-scan.mjs tools/drill.mjs tools/restore.mjs restore .github/workflows/capstone.yml
git commit -m "Add the files of challenge 10"
```

Nothing new to install.

## Start the challenge

Finish challenge 9 first. If you have not, rebuild Errand as it is at the end of challenge 9, and **commit what it changed before you start**, so that your plan comes first in your history (step 5 is checked from Git):

```
node tools/restore.mjs 9
git add .gitignore src db test tools worker worker.js contracts drill-3 fake practice-api challenges
git commit -m "Restore 9: Errand at the end of challenge 9"
```

Then:

```
node tools/start-challenge.mjs 10
```

It copies one file into place: `test/feature/example.test.js`, which shows the shape of a feature test. It already passes, and it does not count as one of yours.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Feature | One thing a user can do that they could not do before, from the page or the API to the database and back |
| Plan | A short file, `PLAN.md`, that says what the feature does, which modules it uses, what it promises and how you will prove it, before any code |
| Contract | The written promise of an answer's shape (challenge 8). Here it is written first, so the code has something to keep |
| Test first | You write the test before the code. It fails, for the right reason ("there is no such route yet"), and part 2 makes it pass |
| Scope | What the feature does and does not do. Small enough to finish in part 2 is the rule |

## Choose a feature

It must touch at least three of modules 1 to 9, use what those modules taught, and stay small. Some that fit:

| Feature | Modules |
|---|---|
| Hand a task to another user, who then sees it in their own list and finds it with search | 5 permissions, 1 a field through every layer, 9 search |
| A history of the Generate answers of one task, which another program reads | 5 only your own tasks, 8 a new contract, 3 tests that make the answers with the fake |
| Generate for many tasks at once, through the worker, within the credit limit | 4 async, 7 the worker, 5 the limit |
| Sign-in with the provider shows where each task came from | 6 the provider, 1 a field through every layer, 5 only the owner sees it |

The course's own example feature, shared task lists, is not in this table on purpose. It is in every learner's copy (see "The example" below), so read it to see the shape, and do not submit it. Choosing an idea from the table is fine, as long as the plan, the contract, the code and the tests are your own. A new contract must not be `contracts/usage-v1.json` with its names changed.

Every module in your plan needs a test that runs in the capstone workflow on GitHub, where only the database and the practice API run. The provider does not run there, so the provider tests of challenge 6 skip. Test module 6 the way the ninth new test of challenge 6 does: with a fake provider inside the test file.

<details><summary>Hint 1</summary>

Think of one thing a second user, or another program, would need from Errand.

</details>
<details><summary>Hint 2</summary>

List the modules that thing touches. Fewer than three: make it a little bigger. A fourth new idea: make it smaller.

</details>
<details><summary>Hint 3</summary>

Write the contract of the one new answer first. The rest of the plan follows from it.

</details>

## Steps

| # | Do this | What you should see |
|---|---|---|
| 1 | Choose a feature (above) | |
| 2 | Fill in `PLAN.md` in this folder: the feature in one sentence, the three modules, the contract file, what it promises and what may change under v1, the tests, what is out | `PLAN.md` with no line in angle brackets |
| 3 | Write the contract, in the format of `contracts/usage-v1.json`: `contracts/<your name>-v1.json`, with a `request` and a `response`, each with a `schema` that uses only `type`, `required`, `properties` and `enum` (module 8's subset) | `node tools/compare-schemas.mjs contracts/<yours> contracts/<yours> response` prints `RESULT: nothing breaking or risky.` |
| 4 | Copy `test/feature/example.test.js` to a name of your own that ends in `.test.js`, such as `test/feature/my-feature.test.js`, and write your tests in it: one or more per module of your plan, each naming its module. One of them checks a real answer against your contract file (see "Check your contract in a test" below) | |
| 5 | Commit the plan, the contract and your tests, **before any change under `src/`**: `git add <the four files by name>`, `git commit -m "Plan, contract and tests of <your feature>"` | `git log --oneline -5 --name-only` shows them |
| 6 | `node --env-file=.env --test "test/feature/**/*.test.js"` | Your tests fail, and the first failure says the feature is missing (a `404 !== 201` for a route that does not exist, for example), not that the test is wrong |
| 7 | `node --test challenges/challenge-10-capstone/part-1-plan-and-contract/verify.mjs` | Every check passes once `results.md` is written |

The order of step 5 is checked from your Git history (`challenges/challenge-10-capstone/plan-history.mjs`): no commit from the first commit with `PLAN.md` filled in to the first commit that adds your feature test (both included) may change `src/`. Part 2's check then looks the other way: `src/` must have changed since, because the feature is built after its plan. A check of history can be fooled; it is there to keep the habit honest, not to catch anyone.

## Check your contract in a test

The `contract-verifier` line of the one command (part 2) checks only the dashboard's contract from challenge 8, `contracts/consumers/dashboard.json`. It never reads your contract file. So write one test that calls your new route and compares the real answer with your contract, whatever modules your feature uses. `differences()` from `tools/verify-contract.mjs` (challenge 8) lists how an answer differs from a schema, and an item with `fails` breaks the promise. These are the lines, with your own file and route in place of `my-feature`. The end of `test/feature/example.test.js` has them too, commented out:

```js
import { readFileSync } from 'node:fs';
import { differences } from '../../tools/verify-contract.mjs';

const contract = JSON.parse(readFileSync(new URL('../../contracts/my-feature-v1.json', import.meta.url), 'utf8'));

test('module 8: GET /my-feature/v1 keeps the promise of contracts/my-feature-v1.json', async () => {
  const answer = await fetch(`${base}/my-feature/v1`, { headers: { Cookie: alice.cookie } });
  assert.equal(answer.status, contract.response.status);
  const broken = differences(contract.response.schema, await answer.json()).filter((item) => item.fails);
  assert.deepEqual(broken, [], `the answer breaks the contract: ${JSON.stringify(broken)}`);
});
```

Name the file `<something>.test.js`, not `.mjs`: `npm test` runs only files that end in `.test.js`.

## Your feature's tables

If your feature adds a table, add a migration with the next free number (`014_...sql` after a `restore 9`; check `db/migrations/`). Make every key to `users` or `tasks` `ON DELETE CASCADE`: the tests' `removeUsers` deletes users and their tasks, and a key without it stops that delete, and with it every other test file.

## The example

`node tools/restore.mjs 10` puts in the course's complete example feature, shared task lists (permissions from module 5, a contract from module 8, search from module 9): its plan, its contract `contracts/lists-v1.json`, its migration `014_shared_lists.sql`, its code and its tests `test/feature/shared-lists.test.js`. Read it after you have tried, to compare, and do not submit it. Copying it is not the capstone: your mentor asks about **your** feature, and the example is in every learner's copy.

**`restore 10` replaces your own files**: your `src/routes.js`, your `PLAN.md` and your `DEMO-SCRIPT.md` (yours are saved in `restore-backup/` first). To read the example without that, open its files in `restore/challenge-10/` (each ends in `.answer`), or run `restore 10` in a second clone of your repository.

## Results

Fill in [results.md](results.md).
