# packs/

Drill packs for challenge 10, part 3. A pack is a folder with two files:

| File | What it is |
|---|---|
| `drill.env` | Settings that go over your own `.env`, for the pack's copy only. Every pack lists the same settings, so the file alone does not tell you what is wrong |
| `data.sql` | A database: Errand's tables at the end of challenge 9 and some rows. It is loaded into a database of its own, `errand_pack` |

Load one with:

```
node tools/drill.mjs --pack packs/control
```

It makes the database `errand_pack` the first time (then runs your own migrations on it, so your feature's tables are there too) and starts **your own** Errand on http://127.0.0.1:3002, your worker, and a practice API of their own on port 4012. Your own Errand, your database `errand` and your `.env` are not touched. `node tools/drill.mjs --stop` stops them; `node tools/drill.mjs --reset` also deletes `errand_pack`.

`packs/control/` has no fault: everything in it works. Load it once before your mentor's pack arrives, so you know what "working" looks like on port 3002. Your mentor's pack comes as a folder of its own: put it next to `control/`, for example `packs/mentor/`. A pack is private. Git ignores every folder here except `control/` (see `packs/.gitignore`), so `git status` does not list your mentor's pack. Never add it with `git add -f`: your repository is public, and the pack would show the fault to the next learner.

Sign in to the pack's Errand as `pack-owner@example.com` with the password `pack password, throwaway` (a throwaway account that exists only in `errand_pack`).
