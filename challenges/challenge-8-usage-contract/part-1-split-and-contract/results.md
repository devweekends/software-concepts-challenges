# Results: challenge 8, part 1

Replace every line in angle brackets with your own output or words.

## The dashboard

The output of `node tools/usage-dashboard.mjs <your email>`, after you pressed Generate at least once today and its answer came back. Generate only queues a job, so start the worker first (`node worker.js start` in its own terminal):

```
<paste here>
```

## The contract test, passing

The output of `node tools/verify-contract.mjs`, with your Errand running:

```
<paste here>
```

## The contract test, after a rename

The output of `node tools/verify-contract.mjs` after you renamed `credits` to `creditsUsed` in `src/usage/report.js` and started Errand again (step 9), and the dashboard's output at that moment:

```
<paste here>
```

What `node tools/compare-schemas.mjs` said about the same rename in a copy of the contract:

```
<paste here>
```

## The tests

The summary lines of `node --env-file=.env --test test/usage-contract.test.js`:

```
<paste here>
```

## The drill

What `node tools/drill.mjs 8` showed the first time:

```
<paste here>
```

The fault write-up line (symptom, first hypothesis, evidence, cause, minutes to find). The full write-up is in `drill-8.md`:

<write here>

## Two words

In one sentence each: what "task" means in Errand's tasks code, and what the usage context counts instead. Then: which change to the usage answer could you make in version 1, and which one needs version 2?

<write here>
