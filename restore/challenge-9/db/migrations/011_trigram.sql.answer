-- Challenge 9: trigram matching, for the plain search (ILIKE) and the typo search (<%).
-- pg_trgm comes with Postgres. It is a trusted module: a user who may create objects in this
-- database may install it, no superuser needed.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- A GIN index on the trigrams of every title. It serves title ILIKE '%word%' and 'word' <% title.
-- Not CONCURRENTLY: tools/migrate.mjs runs each file inside one transaction, and CREATE INDEX
-- CONCURRENTLY cannot run inside one. So this CREATE INDEX blocks writes to tasks until it is done.
CREATE INDEX tasks_title_trgm ON tasks USING gin (title gin_trgm_ops);
