-- queries/before.sql (provided in challenge 9)
-- The three searches on the seeded tasks, BEFORE the indexes of migrations 011 and 012.
-- Seed first (node tools/seed-tasks.mjs), then run it from the project folder:
--   Get-Content queries/before.sql | docker compose exec -T db psql -U errand -d errand
-- (macOS and Linux: docker compose exec -T db psql -U errand -d errand < queries/before.sql)
-- EXPLAIN (ANALYZE, BUFFERS) runs a query for real and prints its plan, with the time each step took.
-- Everything here runs between BEGIN and ROLLBACK, so nothing it does is kept.

-- The throwaway user that owns the seeded tasks. \gset keeps its id in the psql variable seed_owner.
SELECT id AS seed_owner FROM users WHERE email = 'search-seed@example.com' \gset

-- On a big table Postgres may split a scan between helper processes (Gather, Parallel Seq Scan), and
-- the plan then counts rows per process. This turns that off for this psql session, so each plan
-- reads as one scan of the whole table. Errand itself runs with the default.
SET max_parallel_workers_per_gather = 0;

BEGIN;
-- The typo search needs pg_trgm, and migration 011 is what installs it. So it is installed here, inside
-- this transaction only: the ROLLBACK at the end takes it away again.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- The "before" plans use the default 0.3; you run this file once, before you choose your own threshold
-- (README step 5). SET LOCAL lasts until the end of the transaction.
SET LOCAL pg_trgm.word_similarity_threshold = 0.3;

-- 1. Plain search, with a typo and without.
SELECT id, title FROM tasks WHERE owner_id = :seed_owner AND title ILIKE '%recieve%' ORDER BY id;
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title FROM tasks WHERE owner_id = :seed_owner AND title ILIKE '%receive%' ORDER BY id;

-- 2. Typo search: a word of the title is close enough to 'recieve'.
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title FROM tasks WHERE owner_id = :seed_owner AND 'recieve' <% title
ORDER BY word_similarity('recieve', title) DESC, id;

-- 3. Words search (full text). There is no search column yet, so each title is turned into
-- its words here, row by row.
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title FROM tasks, websearch_to_tsquery('english', 'running late') AS query
WHERE owner_id = :seed_owner AND to_tsvector('english', title) @@ query
ORDER BY ts_rank(to_tsvector('english', title), query) DESC, id;

ROLLBACK;
