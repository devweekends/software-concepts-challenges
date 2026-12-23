# Results: challenge 4, part 1

Replace every line in angle brackets with your own output or words.

## 202 Accepted

The output of `curl.exe -s -i -X POST http://127.0.0.1:3000/tasks/<id>/generations`:

```
<paste here>
```

## The delivery log

The output of `curl.exe -s http://127.0.0.1:4010/deliveries` after the answer arrived:

```
<paste here>
```

## The usage rows

```
<paste here>
```

## The tests

The summary lines of `node --env-file=.env --test test/async-generate.test.js`:

```
<paste here>
```

## The drill

The delivery log of the drill's practice API (`curl.exe -s http://127.0.0.1:4011/deliveries`):

```
<paste here>
```

The fault write-up line (symptom, first hypothesis, evidence, cause, minutes to find). The full write-up is in `drill-4.md`:

<write here>

## One call, defended

Which of the four styles (wait for the answer, a queue, a callback, a webhook) fits Generate, and what still breaks if Errand restarts while a job is out:

<write here>
