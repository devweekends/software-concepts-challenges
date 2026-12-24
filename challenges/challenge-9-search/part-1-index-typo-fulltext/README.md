# Challenge 9, part 1: an index, typos and full text

Goal: Errand gets a search box. You search your tasks for `recieve`, the task says `receive`, and a plain search finds nothing. On 200,004 tasks, even the right spelling takes most of a second (703 and 1,174 ms in two runs on our laptop), because Postgres reads every row. You fix each limit in turn and measure each fix: a trigram index that makes `ILIKE` fast, a typo search with a threshold you choose, and a full-text search that finds `runs` when you type `running` and puts the best match first. Then, in the drill, an index that exists and is not used.

This challenge goes with module 9 of the course, Search that forgives typos.

## Get the files of this challenge

If your copy was made before this challenge was added (the `template` remote is from challenge 2; add it first if `git remote -v` does not list it):

```
git fetch template
git checkout template/challenge-9 -- challenges/challenge-9-search drill-9 src/repositories/search.js src/services/search.js tools/seed-tasks.mjs queries tools/drill.mjs tools/restore.mjs restore
git commit -m "Add the files of challenge 9"
```

`src/controllers/tasks.js` and `src/views/task-list.js` are not in the list: they are yours, and you change them in step 2. Nothing new to install: `pg_trgm` and full-text search come with Postgres.

## Start the challenge

Finish challenge 8 first (or `node tools/restore.mjs 8`), then:

```
node tools/start-challenge.mjs 9
```

It copies the tests `test/search.test.js` and two migrations, `db/migrations/011_trigram.sql` and `db/migrations/012_fulltext.sql`, into place. **Do not run `node tools/migrate.mjs` until step 4**: a migration that has run never runs again, even after you finish it.

## 101: words you need

| Word | Plain meaning |
|---|---|
| Sequential scan (Seq Scan) | Postgres reads every row of the table, one after another, and keeps the ones that match |
| Index | A second structure, kept next to the table, that leads straight to the matching rows |
| Plan | How Postgres will run a query: which table, which index, in which order. `EXPLAIN` prints it; `EXPLAIN ANALYZE` also runs the query and prints the time of each step |
| Bitmap Index Scan | Postgres asks an index which rows match, then reads only those rows (the Bitmap Heap Scan above it) |
| Trigram | Three characters in a row. `cat` gives `"  c"`, `" ca"`, `cat`, `"at "`: each word gets two spaces in front and one behind |
| `pg_trgm` | The Postgres module that splits text into trigrams and compares them. Two words with many trigrams in common are similar |
| Threshold | The score, from 0 to 1, that a title must reach to count as a match |
| Full-text search | Postgres turns a title into its words, reduced to a stem (`runs` becomes `run`), and a search into the same; then it matches words, not characters |
| `tsvector`, `tsquery` | The words of a text, stemmed (`'late':3 'run':2`), and a search made of stemmed words (`'run' & 'late'`) |
| Rank | A number for how well a title matches, so the best match comes first |
| GIN | The kind of index used here for both: it maps each trigram, or each word, to the rows that hold it |

## Three problems, three tools

| The problem | What you see | The tool | What it cannot do |
|---|---|---|---|
| Speed: every row is read | `Seq Scan`, 703 to 1,174 ms on our laptop, for one row out of 200,004 | a GIN trigram index, which `ILIKE '%word%'` can use | find a typo |
| Typos: `recieve` is not `receive` | 0 rows | trigram similarity, `<%`, with a threshold | know that `runs` and `running` are one word |
| Word forms and order: `running late` | `ILIKE` needs the exact characters, and returns rows in no useful order | full-text search, `@@`, ranked with `ts_rank` | find a typo (`recieve` matches nothing) |

They do not replace each other. That is why Errand gets all three, and the search box lets you pick.

## How it fits together

| # | Who | What happens | Code |
|---|---|---|---|
| 1 | The page | A search form: `/?q=recieve&mode=typo` (a GET form: the search is in the address) | [views/task-list.js](../../../src/views/task-list.js), yours, step 2 |
| 2 | Any program, signed in | `GET /tasks?q=recieve&mode=typo` answers the tasks found, as `GET /tasks` answers all of them | [controllers/tasks.js](../../../src/controllers/tasks.js), yours, step 2 |
| 3 | The service | Checks the mode (`plain`, `typo` or `words`) and the text, picks the search, and holds your threshold | [services/search.js](../../../src/services/search.js) |
| 4 | The repository | The SQL of the three searches. Every query starts with `owner_id = $1`: the owner is the signed-in user, never a value from the address | [repositories/search.js](../../../src/repositories/search.js) |
| 5 | The database | The trigram index (011), the full-text column and its index (012) | `db/migrations/011_trigram.sql`, `012_fulltext.sql` |

`src/repositories/search.js` and `src/services/search.js` are provided with gaps: read them. The plain search is written. Its one subtle line: a `%` or `_` that someone types is escaped, so it is matched as itself and not as a wildcard.

## Steps

Each place to change has a comment that starts with `TODO(search)`. Run the commands in PowerShell, in your copy, with the database running. They are the same on macOS and Linux unless a step says so.

| # | Do this | What you should see |
|---|---|---|
| 1 | `node --env-file=.env --test test/search.test.js` | 8 tests, 0 pass. The first failure is `200 !== 400`: Errand still ignores `?q=` and answers the whole list |
| 2 | Wire the search into the list and the page (code below) | 2 pass, 6 fail: no trigram index yet, no `search` column yet, and the typo and words searches answer `500 !== 200` (the test output says why: `TODO(search): choose TYPO_THRESHOLD`, `TODO(search): SEARCH_SQL.words is not written yet`) |
| 3 | Seed 200,004 tasks, save the plans before any index (below) | `results/before.txt` with three `Seq Scan` plans |
| 4 | Write the index in `011_trigram.sql` and the column and its index in `012_fulltext.sql`, then `node tools/migrate.mjs` | `applied 011_trigram.sql`, `applied 012_fulltext.sql`. Adding the stored column rewrites the whole table, and reads and writes wait while it runs (7.9 s when that statement was timed on its own on 200,004 rows). Then 5 pass, 3 fail: the typo and words searches, and the test that runs all three |
| 5 | The typo search: choose your threshold (try `SELECT word_similarity('recieve', 'Pay the receipt');` and decide whether that title should match), put it in `src/services/search.js` and in `queries/after.sql`, and write the SQL in `src/repositories/search.js` | 6 pass, 2 fail: the words search, and the test that runs all three |
| 6 | The words search: the SQL in `src/repositories/search.js` | All 8 pass |
| 7 | Save the plans after (below) | `results/after.txt` with `Bitmap Index Scan` on each search |
| 8 | `npm test` (stop the worker of challenge 7 first if it runs) | Every test passes: `tests 120`, `pass 112`, `skipped 8` without the provider of challenge 6 running (its eight tests are skipped) |
| 9 | Try it: `npm start`, open http://127.0.0.1:3000, add a task "please receive the file from Sara", search `recieve` in each mode | Plain finds nothing, typos finds it, words finds nothing |
| 10 | The drill (below) | |
| 11 | `node --test challenges/challenge-9-search/part-1-index-typo-fulltext/verify.mjs` | After step 7 the five code checks pass; the two for `results.md` and `drill-9.md` pass once you write them |

### Step 2: the search in the list and the page

In `src/controllers/tasks.js`, next to the other imports:

```js
import { searchTasks } from '../services/search.js';
```

and above `allowedTask`, a function that reads the search from the address (the router gives a handler only the `:id` parts of the path, so it reads `?q=` itself):

```js
/**
 * Challenge 9: the search in the address, /tasks?q=recieve&mode=typo, or null when there is none.
 * @param {import('node:http').IncomingMessage} req
 */
function searchIn(req) {
  const params = new URL(req.url ?? '/', 'http://127.0.0.1').searchParams;
  const q = params.get('q');
  if (q === null || q.trim() === '') return null;
  return { q, mode: params.get('mode') };
}
```

In `list`, before the line that lists the tasks:

```js
  // Challenge 9: GET /tasks?q=...&mode=plain|typo|words searches the signed-in user's own tasks.
  const asked = searchIn(req);
  if (asked) {
    const found = await searchTasks(ctx.user.id, asked);
    if (!found.ok) return res.status(400).json({ errors: found.errors });
    return res.json(found.tasks.map((task) => toTaskResponse(task, now())));
  }
```

In `listPage`, replace the last two lines (the list, and `res.html(...)`) with:

```js
  // Challenge 9: with ?q= in the address the page shows what the search found, in the same list.
  const asked = searchIn(req);
  const found = asked ? await searchTasks(user.id, asked) : { ok: true, tasks: await service.listTasks(user.id) };
  const tasks = found.ok ? found.tasks : [];
  const search = { q: asked?.q ?? '', mode: asked?.mode ?? 'plain', error: found.ok ? '' : found.errors.join(', ') };
  res.html(renderTaskList(tasks.map((task) => toTaskResponse(task, now())), { email: user.email }, search));
```

In `src/views/task-list.js`, above `renderTaskList`, the form:

```js
/**
 * Challenge 9: the search form. A GET form: the search goes in the address, /?q=...&mode=...
 * @param {{ q: string, mode: string, error: string }} search
 */
function renderSearch(search) {
  const option = (value, label) => `<option value="${value}"${search.mode === value ? ' selected' : ''}>${label}</option>`;
  const showAll = search.q ? ' <a href="/">Show all tasks</a>' : '';
  return `<form id="search" method="get" action="/">
  <label>Search <input name="q" value="${escapeHtml(search.q)}"></label>
  <select name="mode">${option('plain', 'plain (ILIKE)')}${option('typo', 'typos (trigrams)')}${option('words', 'words (full text)')}</select>
  <button type="submit">Search</button>${showAll}
  <span class="error">${escapeHtml(search.error)}</span>
</form>`;
}
```

Then give `renderTaskList` a third parameter and a message for an empty search, so its first lines read:

```js
export function renderTaskList(tasks, who = {}, search = { q: '', mode: 'plain', error: '' }) {
  const empty = search.q ? '<li>No task matches.</li>' : '<li>No tasks yet.</li>';
  const items = tasks.length > 0 ? tasks.map(renderTask).join('\n') : empty;
```

and put `${renderSearch(search)}` in the page, on its own line between the new-task form's `</form>` and `<ul id="tasks">`. The text you typed goes back into the page through `escapeHtml`, like every title: a search is input from a person.

### Step 3: 200,004 tasks, and the plans before

```
node tools/seed-tasks.mjs
```

It adds 200,000 made-up tasks and four known ones (`please receive the file from Sara`, `running late, tell the team I am running late`, `he runs late again`, `ran late to the dentist`) for a throwaway user, `search-seed@example.com`, in one `INSERT`. Nobody can sign in as that user, and your own tasks are not touched. It prints the time and the size of the table. Read the code: the titles come from word lists and a generator with a fixed seed, so every copy gets the same 200,000 titles. Running it twice adds nothing.

Now the three searches, as `queries/before.sql` writes them, on the seeded user's tasks:

```
Get-Content queries/before.sql | docker compose exec -T db psql -U errand -d errand | Set-Content challenges/challenge-9-search/part-1-index-typo-fulltext/results/before.txt
```

(macOS and Linux: `docker compose exec -T db psql -U errand -d errand < queries/before.sql > challenges/challenge-9-search/part-1-index-typo-fulltext/results/before.txt`.) Open `results/before.txt`. The first query, `ILIKE '%recieve%'`, finds `(0 rows)`. Each plan below it ends in a `Seq Scan on tasks`, with `Rows Removed by Filter` near 200,004 and an `Execution Time` at the bottom. `EXPLAIN ANALYZE` really runs the query: for a query that changes rows, wrap it in `BEGIN;` and `ROLLBACK;`. `queries/before.sql` does that anyway, because it installs `pg_trgm` for the typo search before migration 011 does; the `ROLLBACK` takes it away again.

Why can an ordinary index not help? A B-tree index on `title` keeps the titles in order, like a phone book. It can find titles that **start** with `receive` (`'receive%'`), but `'%receive%'` can start anywhere, and a phone book sorted by first letter does not help you find every name with `son` in the middle.

### Step 4: the indexes

`011_trigram.sql` installs `pg_trgm` and needs one more statement, an index:

```sql
CREATE INDEX tasks_title_trgm ON tasks USING gin (title gin_trgm_ops);
```

`gin_trgm_ops` tells the GIN index to store the trigrams of each title. For `ILIKE '%receive%'` Postgres takes the trigrams of `receive`, asks the index which rows have all of them, and then checks only those rows.

`012_fulltext.sql` needs a column and its index (its comments say how). The column is `GENERATED ALWAYS AS (to_tsvector('english', title)) STORED`: Postgres works out the words of the title and writes them with the row, so you never write them yourself and they are never out of date. `'english'` names the rules for stems and for stop words (`the`, `a`, `to` are left out).

Then:

```
node tools/migrate.mjs
```

On 200,004 rows this takes a few seconds (about 12 s on our laptop: 3.4 s for the trigram index, 7.9 s for the column, 0.5 s for its index). While a `CREATE INDEX` runs, it blocks every write to `tasks`: nobody can add a task until it is done. `CREATE INDEX CONCURRENTLY` does not block writes. It reads the table twice and waits for running transactions, so it takes longer, and it cannot run inside a transaction. `tools/migrate.mjs` runs each file inside one, so these migrations use the plain form. On a big table in production you would run a `CONCURRENTLY` index on its own, outside the migration tool. `CONCURRENTLY` only helps the indexes: adding the stored column still rewrites the table under a lock that blocks reads and writes, so on a big table that step needs its own plan (a quiet hour, or a column filled in batches).

If you ran `node tools/migrate.mjs` before you wrote these statements, 011 and 012 count as done and will not run again. Write the missing statements in a new file, `db/migrations/013_search_if_missing.sql` (with `IF NOT EXISTS`, as `restore/challenge-9/` shows), and migrate again.

### Step 5: typos, and your threshold

First, look at the scores yourself:

```
docker compose exec db psql -U errand -d errand
```

```sql
SELECT show_trgm('recieve'), show_trgm('receive');
SELECT similarity('recieve', 'receive'), word_similarity('recieve', 'please receive the file from Sara');
SHOW pg_trgm.word_similarity_threshold;
SET pg_trgm.word_similarity_threshold = 0.2;
SELECT count(*) FROM tasks WHERE 'recieve' <% title;
```

`similarity` compares two whole strings. `word_similarity` compares your text with the best-matching part of the title, which is what a search needs: `recieve` scores 0.375 inside the receive task. pg_trgm's default threshold for `<%` is 0.6, so by default the typo search finds nothing. Try a few thresholds with the `SET` and `count(*)` lines: the lower the number, the more typos it forgives and the more wrong titles it lets in. Choose yours, put it in `TYPO_THRESHOLD` in `src/services/search.js`, and write the number and your reason in `results.md`.

Then the SQL, `SEARCH_SQL.typo` in `src/repositories/search.js` (its comment says what it needs). `searchTypo` is provided: it sets the threshold with `set_config(..., true)` inside a transaction, so the setting ends with the transaction and never stays on a pooled connection for the next request.

### Step 6: whole words

`SEARCH_SQL.words` in `src/repositories/search.js`. Try the pieces in psql first:

```sql
SELECT to_tsvector('english', 'he runs late again'), to_tsvector('english', 'ran late to the dentist');
SELECT websearch_to_tsquery('english', 'running late');
```

The English rules cut endings: `running` and `runs` both become `run`. They do not know irregular verbs, so `ran` stays `ran`, and `running late` does not find `ran late to the dentist`. `websearch_to_tsquery` reads what a person typed, as a web search box would (quotes for a phrase, `or`, a `-` before a word to leave it out), and it never fails on odd input. That is why it, and not `to_tsquery`, takes the text from the search box. `ts_rank` puts the best match first: a title that has both words, or has them more often, ranks higher.

Full-text search does not forgive typos: `recieve` is not a word it knows. That is the typo search's job.

### Step 7: the plans after

```
Get-Content queries/after.sql | docker compose exec -T db psql -U errand -d errand | Set-Content challenges/challenge-9-search/part-1-index-typo-fulltext/results/after.txt
```

(macOS and Linux: `... < queries/after.sql > challenges/.../results/after.txt`, as in step 3.) Each plan now has a `Bitmap Index Scan on tasks_title_trgm` or `on tasks_search`. Fill in the table in `results.md` from the two files. When you are done with the seeded tasks:

```
node tools/seed-tasks.mjs --remove
```

It deletes them and runs `VACUUM FULL` on the table, so the space goes back to your disk.

## The tests

`test/search.test.js` checks results and plans, never times: a time depends on the laptop and on what else it is doing, a plan does not. Its own test data is a few tasks, and whether your 200,004 seeded rows are still there depends on whether you ran `--remove`, so the planner's choice would change from one laptop to the next. So the plan test turns off the plans that need no trigram index (a `Seq Scan`, an `Index Scan`), inside a transaction that it rolls back, and asks for the plan of the very SQL Errand runs (`SEARCH_SQL.plain`). If that SQL can use the trigram index, the plan says `Bitmap Index Scan`. If it cannot (the drill), it is still a `Seq Scan`. The real proof on 200,004 rows is your `results/after.txt`.

## Tools you will meet elsewhere

Postgres is enough for Errand's search. Bigger needs (many languages, spelling suggestions, millions of long documents, search as a separate service) are where **Elasticsearch** or **OpenSearch**, **Meilisearch** or **Typesense** come in, and **pgvector** for search by meaning. They are named here only; this course does not use them.

## The drill (15 minutes)

```
node tools/drill.mjs 9
```

The first time, it makes a database of its own, `errand_drill_9`, with the copy's migrations and the 200,004 seeded tasks (about 40 s on our laptop). Then it starts a copy of Errand on port 3002, its code in `drill-9/src/`, signs in as the copy's user and times a few searches from the outside. Then it stops the copy. Your own Errand and your own database are not touched. The database stays, so you can look at it:

```
docker compose exec db psql -U errand -d errand_drill_9
```

The copy's team says the trigram index is there. Your tool is `EXPLAIN`. Write a hypothesis and a prediction before you look for the cause, then write it up in `drill-9.md` in this folder, from the challenge 2 template. When you have fixed the copy's code, run `node tools/drill.mjs 9` again. When you are done: `node tools/drill.mjs 9 --remove` deletes the database.

This drill gives no prompt: start from the symptom, the timings the drill prints. Open the hints below only after 15 minutes.

<details><summary>Hint 1 (after 15 minutes)</summary>

Run `EXPLAIN ANALYZE` on the copy's plain search, in its database. Which scan type do you see?

</details>
<details><summary>Hint 2</summary>

Compare the expression in the query's `WHERE` with the one in the index definition (`SELECT indexdef FROM pg_indexes WHERE tablename = 'tasks';`).

</details>
<details><summary>Hint 3</summary>

The column is wrapped in a function that the index does not cover.

</details>

## Results

Fill in [results.md](results.md), and save the two plans in [results/](results/).

## If you are stuck

`node tools/restore.mjs 9` puts in the whole of challenge 9: both migrations, a third one (`013_search_if_missing.sql`, for a copy where 011 or 012 ran too early), the threshold, the two searches, the controller and the page, and the tests. Read the answers only after you have tried.
