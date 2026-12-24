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
| Shared task lists: an owner shares a list, others may read and search it | 5 permissions, 8 a contract, 9 search |
| A daily usage report another team reads, with a CSV export | 8 a contract, 5 only your own usage, 3 a test with the fake |
| Generate for many tasks at once, through the worker, within the credit limit | 4 async, 7 the worker, 5 the limit |
| Sign-in with the provider shows where each task came from | 6 the provider, 1 a field through every layer, 2 logs |

Copying one of these is fine; copying the example feature's code is not (see "The example" below).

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
| 2 | Fill in `PLAN.md` in this folder: the feature in one sentence, the three modules, the contract file, the tests, what is out | `PLAN.md` with no line in angle brackets |
| 3 | Write the contract, in the format of `contracts/usage-v1.json`: `contracts/<your name>-v1.json`, with a `request` and a `response`, each with a `schema` that uses only `type`, `required`, `properties` and `enum` (module 8's subset) | `node tools/compare-schemas.mjs contracts/<yours> contracts/<yours> response` prints `RESULT: nothing breaking or risky.` |
| 4 | Copy `test/feature/example.test.js` to a name of your own, such as `test/feature/shared-lists.test.js`, and write your tests in it: one or more per module of your plan, each naming its module | |
| 5 | Commit the plan, the contract and your tests, **before any change under `src/`**: `git add <the four files by name>`, `git commit -m "Plan, contract and tests of <your feature>"` | `git log --oneline -3 --name-only` shows them |
| 6 | `node --env-file=.env --test "test/feature/**/*.test.js"` | Your tests fail, and the first failure says the feature is missing (a `404 !== 201` for a route that does not exist, for example), not that the test is wrong |
| 7 | `node --test challenges/challenge-10-capstone/part-1-plan-and-contract/verify.mjs` | Every check passes once `results.md` is written |

The order of step 5 is checked from your Git history (`challenges/challenge-10-capstone/plan-history.mjs`): no commit from the first commit with `PLAN.md` filled in to the first commit that adds your feature test (both included) may change `src/`. Part 2's check then looks the other way: `src/` must have changed since, because the feature is built after its plan. A check of history can be fooled; it is there to keep the habit honest, not to catch anyone.

## Your feature's tables

If your feature adds a table, add a migration with the next free number (`014_...sql` after a `restore 9`; check `db/migrations/`). Make every key to `users` or `tasks` `ON DELETE CASCADE`: the tests' `removeUsers` deletes users and their tasks, and a key without it stops that delete, and with it every other test file.

## The example

`node tools/restore.mjs 10` puts in a complete example feature, shared task lists (permissions from module 5, a contract from module 8, search from module 9): its plan, its contract `contracts/lists-v1.json`, its migration `014_shared_lists.sql`, its code and its tests `test/feature/shared-lists.test.js`. Read it after you have tried, to compare. Copying it is not the capstone: your mentor asks about **your** feature, and the example is in every learner's copy.

**`restore 10` replaces your own files**: your `src/routes.js`, your `PLAN.md` and your `DEMO-SCRIPT.md` (yours are saved in `restore-backup/` first). To read the example without that, open its files in `restore/challenge-10/` (each ends in `.answer`), or run `restore 10` in a second clone of your repository.

## Results

Fill in [results.md](results.md).
