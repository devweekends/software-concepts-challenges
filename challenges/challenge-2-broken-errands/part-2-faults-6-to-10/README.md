# Challenge 2, part 2: five more

Goal: find faults 6 to 10 the same way: a written hypothesis and two predictions first, one test, then the fix. These five need the debugger, the network tab and `curl.exe -v` more than the error text.

Read [the method](../README.md#the-method-the-same-for-every-fault) first. Write-ups go in `challenges/challenge-2-broken-errands/part-2-faults-6-to-10/fault-<n>.md`.

## The five faults

| Fault | What you see | About |
|---|---|---|
| 6 | Tasks work, but Generate always fails with a 401 | 15 minutes |
| 7 | You change Errand and start it again, but the page does not change | 15 minutes |
| 8 | New tasks are saved, but with a strange title | 15 minutes |
| 9 | You add a task with a due date, but the due date is always empty | 15 minutes |
| 10 | A teammate changed a button. The server sends the new code, but you still see the old button | 15 minutes |

Faults 6 and 7 start programs in the background. When you have finished them, run `node tools/fault.mjs stop`.

Fault 10 has one more step: after you open the page, run `node tools/fault.mjs 10 --deploy`, then reload the page once with F5. A fix for fault 10 is a change that stops the same thing happening on the next deploy, not only a cleared cache on your own laptop.

## Hint ladders

Open a hint only after 15 minutes on that fault. Write in your write-up which hints you opened.

<details><summary>Fault 6, hint 1</summary>

A 401 comes with a body. Read it: the practice API says why it refused.

</details>
<details><summary>Fault 6, hint 2</summary>

Ask the API the copy calls about itself: `curl.exe <address>/version`, with the address from the copy's `.env`.

</details>
<details><summary>Fault 6, hint 3</summary>

A key belongs to one mode. While you build and test, which practice API should the copy call?

</details>

<details><summary>Fault 7, hint 1</summary>

Read every line `npm start` printed in the copy's terminal. Did the new program start?

</details>
<details><summary>Fault 7, hint 2</summary>

How can you prove which program answers on port 3002? In PowerShell: `Get-NetTCPConnection -LocalPort 3002 -State Listen`. macOS and Linux: `lsof -i :3002`.

</details>
<details><summary>Fault 7, hint 3</summary>

Stop the program that owns the port: `Stop-Process -Id <the OwningProcess number>` (macOS and Linux: `kill <pid>`). Then start the copy again.

</details>

<details><summary>Fault 8, hint 1</summary>

What exactly is saved as the title? Look in the database with `psql`, not only on the page.

</details>
<details><summary>Fault 8, hint 2</summary>

Put a breakpoint in the copy's repository, in `insert` (`src/repositories/tasks.js`), and look at `dto.title` there.

</details>
<details><summary>Fault 8, hint 3</summary>

The value is a Promise. Which call returns a Promise, and what is missing in front of it?

</details>

<details><summary>Fault 9, hint 1</summary>

What exactly does the browser send? Open the Network tab, tick "Preserve log" (the page reloads after a task is added, which clears the list otherwise), add a task with a date, and read the Payload.

</details>
<details><summary>Fault 9, hint 2</summary>

Compare the names in the Payload with the names the copy's DTO reads, in `src/shapes/task-request.js`.

</details>
<details><summary>Fault 9, hint 3</summary>

Put a breakpoint in `fromCreateTaskRequest` and watch `record`. Which key holds the date, and which key does the code read?

</details>

<details><summary>Fault 10, hint 1</summary>

Is the server sending the new code? Ask it without a browser: `curl.exe http://127.0.0.1:3002/app.js` (macOS and Linux: `curl`).

</details>
<details><summary>Fault 10, hint 2</summary>

In the Network tab, reload and look at the `app.js` row. Where did it come from: the server, or the browser's memory or disk cache?

</details>
<details><summary>Fault 10, hint 3</summary>

Read the `Cache-Control` header that came with `app.js` (`curl.exe -s -v -o NUL http://127.0.0.1:3002/app.js`; macOS and Linux: `curl -s -v -o /dev/null ...`). For your own laptop, "Disable cache" in the Network tab or a hard reload clears it. For every other user, the fix is in the copy's code.

</details>

## Results

Fill in [results.md](results.md). Then:

```
node --test challenges/challenge-2-broken-errands/part-2-faults-6-to-10/verify.mjs
```
