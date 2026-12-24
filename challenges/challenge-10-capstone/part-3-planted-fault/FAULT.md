# The planted fault

Write each section as you go, not at the end. Replace every line in angle brackets.

Pack: <write here: the folder of your mentor's pack, such as packs/mentor>

Started at: <write here: the time you loaded the pack, such as 14:05>

## Symptom

What you saw, in the pack's Errand on port 3002, before you looked at any code or setting:

<write here>

## Hypothesis

Your first guess at the cause, and the prediction it makes ("if it is X, then Y will show Z"):

<write here>

## Evidence

Each command you ran, and the part of its output that mattered. Logs, `psql`, `curl.exe -v`, the debugger, `docker compose ps`. Paste the real output. Include at least one place you checked and ruled out, with its output: a first guess that the output killed, or another box along the request's path.

```
<paste here>
```

## Cause

The one setting, row or part of the environment that is wrong, and why it gives the symptom:

<write here>

## Fix

What you changed (in the pack's `drill.env` or in the database `errand_pack`), and what showed it worked:

<write here>

## Minutes

Minutes from loading the pack to finding the cause: <write here: a whole number>
