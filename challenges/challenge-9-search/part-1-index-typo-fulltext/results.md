# Results: challenge 9, part 1

Replace every line in angle brackets with your own output or words. The full plans go in `results/before.txt` and `results/after.txt` (README steps 3 and 7).

## The seed

The output of `node tools/seed-tasks.mjs`:

```
<paste here>
```

## Before and after

From `results/before.txt` and `results/after.txt`: the scan at the bottom of each plan, and its `Execution Time`. One run on your laptop: write the numbers you got.

| Search | Before: scan | Before: time | After: scan | After: time |
|---|---|---|---|---|
| plain, `receive` | <write here> | <write here> | <write here> | <write here> |
| typo, `recieve` | <write here> | <write here> | <write here> | <write here> |
| words, `running late` | <write here> | <write here> | <write here> | <write here> |

## Your threshold

The number in `TYPO_THRESHOLD`, and why you chose it. What did a lower number let in, and what did a higher one miss?

<write here>

## What each search finds

What `recieve` found in the typo search, and what `running late` found and did not find in the words search (the two `SELECT` outputs at the end of `results/after.txt`):

```
<paste here>
```

In one or two sentences: why does `running late` find `he runs late again` but not `ran late to the dentist`?

<write here>

## The tests

The summary lines of `node --env-file=.env --test test/search.test.js`:

```
<paste here>
```

## The drill

What `node tools/drill.mjs 9` showed the first time:

```
<paste here>
```

The fault write-up line (symptom, first hypothesis, evidence, cause, minutes to find). The full write-up is in `drill-9.md`:

<write here>
