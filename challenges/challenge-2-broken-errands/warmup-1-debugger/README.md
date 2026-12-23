# Challenge 2, warm-up 1: the VS Code debugger

Goal: find one bug you do not know yet, with the debugger only. You will pause the program at a line, look at the values it holds, step through it line by line, stop only on the call you care about, and print a value without editing the file. Then you start Errand with `node --inspect` and attach to it.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Breakpoint | A red dot next to a line. The program pauses there, before it runs that line |
| Step over | Run this line and pause on the next one (F10) |
| Step into | Go inside the function this line calls (F11). Step out (Shift+F11) finishes it and comes back |
| Variables panel | The values of every variable at the paused line |
| Watch | An expression you type once; VS Code shows its value at every pause |
| Conditional breakpoint | A breakpoint that pauses only when an expression is true, for example `i === 6` |
| Logpoint | A breakpoint that prints a message and does not pause. You add no `console.log` to the file |
| `--inspect` | Starts Node with the inspector open on `127.0.0.1:9229`, so a debugger can attach |

## The bug

`calls.json` holds twelve calls to the practice API, 40 credits each: four on 1 December and eight on 2 December. The report should say 160 and 320. Run it:

```
node challenges/challenge-2-broken-errands/warmup-1-debugger/run.js
```

```text
2026-12-01: 160 credits
2026-12-02: 80404040404040 credits
```

The test says the same thing in its own words:

```
node --test challenges/challenge-2-broken-errands/warmup-1-debugger/usage-report.check.js
```

## Steps

Open your copy in VS Code. The configurations are in [.vscode/launch.json](../../../.vscode/launch.json). The steps are the same on Windows, macOS and Linux.

| # | Do this | What you should see |
|---|---|---|
| 1 | Write in `results.md` what you think is wrong, before you open the debugger | Your first hypothesis |
| 2 | Open [usage-report.js](usage-report.js) and click left of line 18 to set a breakpoint | A red dot |
| 3 | Run and Debug (Ctrl+Shift+D), choose "Warm-up 1: usage report", press F5 | The program pauses on line 18. The Variables panel shows `i`, `call`, `day`, `before`, `totals` |
| 4 | Press F5 (continue) a few times and watch `before` | It grows 0, 40, 80, 120 on 1 December |
| 5 | Add a watch: `typeof totals['2026-12-02']` | `undefined` until the first call of 2 December, then `number`, then `string` after the seventh call |
| 6 | Right-click the red dot, "Edit Breakpoint", choose Expression, type `i === 6`. Restart (Ctrl+Shift+F5) | It pauses once, on the seventh call. Look at `call.credits` in the Variables panel |
| 7 | Remove the breakpoint. Right-click left of line 18, "Add Logpoint", type `{day} {before} {call.credits}`. Run again | The Debug Console prints one line per call. You changed no code |
| 8 | Fix the line so the total is always a number. Run the test again | `pass 2`, `fail 0` |
| 9 | In a terminal: `node --inspect src/server.js` | `Debugger listening on ws://127.0.0.1:9229/...`, then `Errand is listening on http://127.0.0.1:3000` |
| 10 | Run and Debug, choose "Attach to a program started with --inspect", F5. Set a breakpoint in [src/controllers/tasks.js](../../../src/controllers/tasks.js) in `list`, then open http://127.0.0.1:3000/tasks | The browser waits. VS Code pauses in `list`. Press F5 and the page loads |
| 11 | In PowerShell: `Get-NetTCPConnection -LocalPort 9229 -State Listen` | `LocalAddress` is `127.0.0.1`. macOS and Linux: `lsof -i :9229` |
| 12 | Stop Errand (Ctrl+C) and run `node --test challenges/challenge-2-broken-errands/warmup-1-debugger/verify.mjs` | Every check passes |

## Why the inspector must listen only on your own machine

Anyone who can connect to the inspector can run any code inside your program, with your files and your keys. Node's own documentation says to keep it on `127.0.0.1`, which is the default. Never start it with `--inspect=0.0.0.0`: on a cafe's Wi-Fi, that is an open door to your laptop.

## If you are stuck

The fixed file is in `restore/challenge-2/challenges/challenge-2-broken-errands/warmup-1-debugger/usage-report.js.answer`. Read it only after you have paused on the seventh call yourself.
