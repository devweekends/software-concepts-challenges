# Challenge 2, part 1: five broken Errands

Goal: find faults 1 to 5 from evidence. For each one, write a hypothesis and two predictions before you change anything, run one test, and only then fix the copy.

Read [the method](../README.md#the-method-the-same-for-every-fault) first. In short:

```
node tools/fault.mjs 1
cd .faults/fault-1
npm start
```

Then, in your first terminal, copy the write-up template to `challenges/challenge-2-broken-errands/part-1-faults-1-to-5/fault-1.md` and fill in the first four headings. When the copy works again: `node tools/fault.mjs check 1`.

## The five faults

| Fault | What you see | About |
|---|---|---|
| 1 | Errand starts, but every page answers with an error | 15 minutes |
| 2 | Errand runs, but all your tasks have disappeared | 15 minutes |
| 3 | Errand starts, but the page says there is an error. Nothing in the code changed | 10 minutes |
| 4 | Errand starts, but every page answers with an error, and the terminal names a host it cannot find | 15 minutes |
| 5 | Tasks work, but Generate always fails | 20 minutes |

Before fault 2, add two or three tasks in your own Errand on http://127.0.0.1:3000, so there is something to disappear.

## Hint ladders

Open a hint only after 15 minutes on that fault. Write in your write-up which hints you opened. The hints point at a question to ask, never at the answer.

<details><summary>Fault 1, hint 1</summary>

Read the whole error in the terminal that runs the copy, not only the first line, and not only what the browser shows.

</details>
<details><summary>Fault 1, hint 2</summary>

The error names a login that failed. Which setting in the copy's `.env` holds the details of that login?

</details>
<details><summary>Fault 1, hint 3</summary>

Compare `DATABASE_URL` in `.faults/fault-1/.env` with `DATABASE_URL` and `POSTGRES_PASSWORD` in your own `.env`, character by character.

</details>

<details><summary>Fault 2, hint 1</summary>

Are the tasks gone, or are you looking in a different place?

</details>
<details><summary>Fault 2, hint 2</summary>

Ask each database how many tasks it holds: `docker compose exec db psql -U errand -l` lists the databases. Then `\c` into each one and count the rows.

</details>
<details><summary>Fault 2, hint 3</summary>

Which settings file does `npm start` load in the copy? Read the `start` line in `.faults/fault-2/package.json`.

</details>

<details><summary>Fault 3, hint 1</summary>

The error says nothing answered at an address. What should be answering there?

</details>
<details><summary>Fault 3, hint 2</summary>

Ask Docker what it is running: `docker compose ps -a`.

</details>
<details><summary>Fault 3, hint 3</summary>

A stopped container starts again with `docker compose start <service>`.

</details>

<details><summary>Fault 4, hint 1</summary>

Read the name in the error. Where in the copy is that name written?

</details>
<details><summary>Fault 4, hint 2</summary>

That name works only for programs that run inside Docker's own network. Where does Errand run?

</details>
<details><summary>Fault 4, hint 3</summary>

From your laptop, the database is at `127.0.0.1` on the port in `ERRAND_DB_PORT`. Compare with your own `.env`.

</details>

<details><summary>Fault 5, hint 1</summary>

Look at the address in the message. What is the first word of it?

</details>
<details><summary>Fault 5, hint 2</summary>

Set a breakpoint where the copy's practice client builds the address it calls (start the copy with `node --inspect src/server.js` and attach), press Generate, and look at the variables.

</details>
<details><summary>Fault 5, hint 3</summary>

A setting that should fill that variable is missing from the copy's `.env`.

</details>

## Results

Fill in [results.md](results.md): the minutes for each fault, and which hints you opened. Then:

```
node --test challenges/challenge-2-broken-errands/part-1-faults-1-to-5/verify.mjs
```
