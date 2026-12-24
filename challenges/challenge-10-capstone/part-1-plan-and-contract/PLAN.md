# Plan

Write this before any code, and commit it with your first feature test (README step 5). Replace every line in angle brackets.

## The feature in one sentence

<write here: who does what, and what they get. For example: "A user hands one of their tasks to another user, who then sees it in their own list and can find it with search.">

## The three modules it touches

One row per module, by its number from 1 to 9. At least three rows, three different modules.

| Module | What the feature needs from it |
|---|---|
| <module number> | <write here> |
| <module number> | <write here> |
| <module number> | <write here> |

## The contract

The new answer that another program (or your own page) will read, written down before it exists, in the format of `contracts/usage-v1.json` (challenge 8): `request` and `response`, each with a `schema` that uses only `type`, `required`, `properties` and `enum`.

Contract file: <write here: contracts/your-name-v1.json>

What it promises, in one or two sentences: <write here>

What may change under v1, and what would need a v2: <write here, for example: a field may be added; none is removed, renamed or given another type>

## The tests

Your test file or files in `test/feature/`, and what each test proves. Name the module in each test's name.

| Test | Module it proves |
|---|---|
| <write here> | <module number> |
| <write here> | <module number> |
| <write here> | <module number> |

## What is out

What the feature will not do, so it stays small enough to finish: <write here>
