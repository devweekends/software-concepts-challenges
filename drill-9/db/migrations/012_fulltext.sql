-- Challenge 9: full-text search. The words of each title, stemmed, in a column of their own.
-- GENERATED ALWAYS ... STORED: Postgres works the column out from the title and writes it with the
-- row, every time the title is written. Nobody can write it by hand, so it can never be out of date.
ALTER TABLE tasks ADD COLUMN search tsvector
  GENERATED ALWAYS AS (to_tsvector('english', title)) STORED;

-- A GIN index on that column, for search @@ query. Not CONCURRENTLY, for the reason in 011.
CREATE INDEX tasks_search ON tasks USING gin (search);
