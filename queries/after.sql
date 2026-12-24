-- queries/after.sql (provided in challenge 9)
-- The three searches on the seeded tasks, AFTER the indexes of migrations 011 and 012, written the way
-- Errand's search runs them (src/repositories/search.js). Run it from the project folder:
--   Get-Content queries/after.sql | docker compose exec -T db psql -U errand -d errand
-- (macOS and Linux: docker compose exec -T db psql -U errand -d errand < queries/after.sql)

-- The throwaway user that owns the seeded tasks. \gset keeps its id in the psql variable seed_owner.
SELECT id AS seed_owner FROM users WHERE email = 'search-seed@example.com' \gset

-- On a big table Postgres may split a scan between helper processes (Gather, Parallel Seq Scan), and
-- the plan then counts rows per process. This turns that off for this psql session, so each plan
-- reads as one scan of the whole table. Errand itself runs with the default.
SET max_parallel_workers_per_gather = 0;

-- Your threshold for the typo search (README step 5), for this psql session: change 0.3 to the one you chose.
SET pg_trgm.word_similarity_threshold = 0.3;

-- 1. Plain search.
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title FROM tasks WHERE owner_id = :seed_owner AND title ILIKE '%receive%' ORDER BY id;

-- 2. Typo search, then what it finds, with each title's score.
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title FROM tasks WHERE owner_id = :seed_owner AND 'recieve' <% title
ORDER BY word_similarity('recieve', title) DESC, id;
SELECT title, word_similarity('recieve', title) FROM tasks
WHERE owner_id = :seed_owner AND 'recieve' <% title
ORDER BY word_similarity('recieve', title) DESC, id;

-- 3. Words search (full text) on the search column, then what it finds, with each title's rank.
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title FROM tasks, websearch_to_tsquery('english', 'running late') AS query
WHERE owner_id = :seed_owner AND search @@ query
ORDER BY ts_rank(search, query) DESC, id;
SELECT title, search, ts_rank(search, query) FROM tasks, websearch_to_tsquery('english', 'running late') AS query
WHERE owner_id = :seed_owner AND search @@ query
ORDER BY ts_rank(search, query) DESC, id;
