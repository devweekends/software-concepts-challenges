-- A drill pack's data: Errand at the end of challenge 9, and the pack's rows.
-- Loaded by node tools/drill.mjs --pack into the database errand_pack, never into yours.

-- 001_create_tasks.sql
CREATE TABLE users (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tasks (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id   integer NOT NULL REFERENCES users (id),
  title      text NOT NULL,
  due_at     timestamptz,
  status     text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- The one local user for module 1. Nobody signs in yet, so the password is a throwaway
-- that nobody knows. The hash is a real scrypt hash (N=16384, r=8, p=1) so the
-- leaked field in challenge 1 looks like a real one. Module 5 adds sign-in.
INSERT INTO users (email, password_hash) VALUES ('lina@example.com', '$scrypt$N=16384,r=8,p=1$20ThVvN+DVWER+RVs5716g==$4UhD+BmtY5wmmSNHSu3FWpMZOcjYP+PGC869ROoGClK/MpubhC+8xAfp/tZRHH8tsUKaA8UlqMz6Sgah7dJQAA==');

-- 002_add_priority.sql
-- Challenge 1: every task has a priority. Old rows get 'normal' from the default.
ALTER TABLE tasks ADD COLUMN priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high'));

-- 003_generations_deliveries_usage.sql
-- Challenge 4: Generate runs in the background. One row per press of Generate, one row per
-- webhook delivery Errand has handled, and one row per call that spent credits.
CREATE TABLE generations (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id     integer NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  owner_id    integer NOT NULL REFERENCES users (id),
  status      text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'done', 'failed')),
  job_id      text UNIQUE,
  text        text,
  error       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

-- A delivery id may appear here only once. A repeated delivery of the same webhook then
-- fails to insert, and Errand knows it has seen it.
CREATE TABLE webhook_deliveries (
  delivery_id text PRIMARY KEY,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE usage (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id      integer NOT NULL REFERENCES users (id),
  generation_id integer REFERENCES generations (id) ON DELETE SET NULL,
  credits       integer NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- 004_delivery_id_is_unique.sql
-- If 003 ran before delivery_id became the primary key, a migration cannot be edited after it has
-- run: a new number adds the key. On a database that already has it, this does nothing.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'webhook_deliveries'::regclass AND contype = 'p') THEN
    ALTER TABLE webhook_deliveries ADD PRIMARY KEY (delivery_id);
  END IF;
END $$;

-- 005_sessions_and_limits.sql
-- Challenge 5: sign-in. One row per signed-in browser. The id is the SHA-256 (hex) of the token in
-- the sid cookie, never the token itself: someone who copies this table still cannot sign in as
-- anyone, because a cookie must carry the token, and the hash cannot be turned back into it.
CREATE TABLE sessions (
  id         text PRIMARY KEY,
  user_id    integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

-- The daily credit limit adds up one user's usage rows since 00:00 UTC, on every press of Generate.
-- This index keeps the rows in order of owner, then time, so Postgres reads only that user's rows
-- for today instead of the whole usage table, which grows with every call anyone makes.
CREATE INDEX usage_owner_created_at ON usage (owner_id, created_at);

-- 006_usage_owner_created_at_index.sql
-- If 005 ran before the index was added to it, a migration cannot be edited after it has run:
-- a new number adds the index. On a database that already has it, this does nothing.
CREATE INDEX IF NOT EXISTS usage_owner_created_at ON usage (owner_id, created_at);

-- 007_provider_sign_in.sql
-- Challenge 6: "Sign in with" a provider.
--
-- 1. A browser that starts a sign-in with the provider has no Errand user yet, but Errand must remember
--    the state, nonce and code verifier it made for that browser until the provider sends it back.
--    So a session may now have no user: a pre-sign-in session. signedIn() joins sessions to users,
--    so a session with no user never counts as signed in.
ALTER TABLE sessions ALTER COLUMN user_id DROP NOT NULL;

-- One row per sign-in that has started and not come back yet, kept with the browser's session.
-- The callback deletes the row as it reads it, so a state works once.
CREATE TABLE provider_sign_ins (
  session_id    text PRIMARY KEY REFERENCES sessions (id) ON DELETE CASCADE,
  state         text NOT NULL,
  nonce         text NOT NULL,
  code_verifier text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- 2. A user who signs in with a provider has no password in Errand.
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

-- 3. Which provider account belongs to which Errand user. The provider names a person with two
--    values: its issuer (who says it) and sub (the person's id at that issuer, which never changes).
--    The email can change at the provider, so it is only profile data, never the key.
CREATE TABLE provider_identities (
  issuer     text NOT NULL,
  subject    text NOT NULL,
  user_id    integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- One issuer and subject is one person, so it may map to one Errand user only. Errand adds the
-- identity with INSERT ... ON CONFLICT (issuer, subject) DO NOTHING: when two callbacks for a new
-- person arrive at the same moment, only one row goes in. ON CONFLICT needs this index to exist.
CREATE UNIQUE INDEX provider_identities_issuer_subject ON provider_identities (issuer, subject);

-- 4. The provider's tokens, on the server only (never in the browser, never in localStorage).
--    One row per user: a new sign-in or a refresh replaces it.
CREATE TABLE provider_tokens (
  user_id       integer PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  issuer        text NOT NULL,
  access_token  text NOT NULL,
  refresh_token text,
  id_token      text NOT NULL,
  expires_at    timestamptz NOT NULL,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- 008_provider_identities_unique.sql
-- If 007 ran before its unique index was added, a migration cannot be edited after it has run:
-- a new number adds the index. On a database that already has it, this does nothing.
CREATE UNIQUE INDEX IF NOT EXISTS provider_identities_issuer_subject ON provider_identities (issuer, subject);

-- 009_worker_jobs.sql
-- Challenge 7: a worker, a separate program, does the work of Generate.
--
-- 1. One row per piece of work the worker must do. Generate writes it as 'queued' and answers 202.
--    The worker claims it ('running', with a lease), and ends it as 'done', 'failed' or 'cancelled'.
--    lease_expires_at: until when the worker that claimed it owns it. A running job whose lease has
--    run out belongs to nobody: the worker died, so the job can be claimed again.
--    attempts: how many times it has been claimed. The prompt is kept with the job, so a retry after a
--    crash sends exactly the same text with the same idempotency key.
CREATE TABLE jobs (
  id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  generation_id    integer NOT NULL UNIQUE REFERENCES generations (id) ON DELETE CASCADE,
  owner_id         integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  task_id          integer NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  prompt           text NOT NULL,
  status           text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed', 'cancelled')),
  lease_expires_at timestamptz,
  attempts         integer NOT NULL DEFAULT 0,
  reason           text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  finished_at      timestamptz
);

-- 2. The checkpoints: one row per finished step of a job, with what the step got back. After a crash
--    the worker reads them and skips every step that is already here.
--    A step may be here only once. The worker saves a step with INSERT ... ON CONFLICT DO NOTHING, so a
--    second save of the same step (a job claimed twice) changes nothing, and its usage row is not added.
CREATE TABLE job_steps (
  job_id      integer NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
  step        text NOT NULL,
  result      jsonb NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (job_id, step)
);

-- 3. The stop request: node worker.js stop writes the time here, and the worker reads it when it
--    looks for new work: when it starts, every 10 seconds and when a job ends. A row in the database works on every system, with no signals.
--    The CHECK keeps it to one row.
CREATE TABLE worker_control (
  id                boolean PRIMARY KEY DEFAULT true CHECK (id),
  stop_requested_at timestamptz
);
INSERT INTO worker_control DEFAULT VALUES;

-- 010_job_steps_primary_key.sql
-- If 009 ran before its primary key was added, a migration cannot be edited after it has run:
-- a new number adds the key. On a database that already has it, this does nothing.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'job_steps'::regclass AND contype = 'p') THEN
    ALTER TABLE job_steps ADD PRIMARY KEY (job_id, step);
  END IF;
END $$;

-- 011_trigram.sql
-- Challenge 9: trigram matching, for the plain search (ILIKE) and the typo search (<%).
-- pg_trgm comes with Postgres. It is a trusted module: a user who may create objects in this
-- database may install it, no superuser needed.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- A GIN index on the trigrams of every title. It serves title ILIKE '%word%' and 'word' <% title.
-- Not CONCURRENTLY: tools/migrate.mjs runs each file inside one transaction, and CREATE INDEX
-- CONCURRENTLY cannot run inside one. So this CREATE INDEX blocks writes to tasks until it is done.
CREATE INDEX tasks_title_trgm ON tasks USING gin (title gin_trgm_ops);

-- 012_fulltext.sql
-- Challenge 9: full-text search. The words of each title, stemmed, in a column of their own.
-- GENERATED ALWAYS ... STORED: Postgres works the column out from the title and writes it with the
-- row, every time the title is written. Nobody can write it by hand, so it can never be out of date.
ALTER TABLE tasks ADD COLUMN search tsvector
  GENERATED ALWAYS AS (to_tsvector('english', title)) STORED;

-- A GIN index on that column, for search @@ query. Not CONCURRENTLY, for the reason in 011.
CREATE INDEX tasks_search ON tasks USING gin (search);

-- 013_search_if_missing.sql
-- Challenge 9, for a copy where 011 or 012 ran before its TODO(search) was written: a migration that
-- has run never runs again, so its missing lines go in a new file. Each line does nothing when what it
-- makes is there already (IF NOT EXISTS), so this is safe on every copy.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS tasks_title_trgm ON tasks USING gin (title gin_trgm_ops);
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS search tsvector
  GENERATED ALWAYS AS (to_tsvector('english', title)) STORED;
CREATE INDEX IF NOT EXISTS tasks_search ON tasks USING gin (search);

-- The migrations above count as done, so tools/migrate.mjs runs only the ones that are not here.
CREATE TABLE schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO schema_migrations (name) VALUES
  ('001_create_tasks.sql'),
  ('002_add_priority.sql'),
  ('003_generations_deliveries_usage.sql'),
  ('004_delivery_id_is_unique.sql'),
  ('005_sessions_and_limits.sql'),
  ('006_usage_owner_created_at_index.sql'),
  ('007_provider_sign_in.sql'),
  ('008_provider_identities_unique.sql'),
  ('009_worker_jobs.sql'),
  ('010_job_steps_primary_key.sql'),
  ('011_trigram.sql'),
  ('012_fulltext.sql'),
  ('013_search_if_missing.sql');

-- The pack's data.
INSERT INTO users (email, password_hash) VALUES ('pack-owner@example.com', '$scrypt$N=16384,r=8,p=1$F5u94seA8wAJu7tI4vbnQw==$JJBb3pY+MQK+qekm/yeGXCk33xZk6LpYR+7JgcfBlbvRzerqG+Jxs0unCwHeEpET4ac4bIQIAz27ddv9nOP8Mg=='), ('pack-friend@example.com', '$scrypt$N=16384,r=8,p=1$k5MDFSNtluQdvksZtaFUNA==$NHamwgkwbJGQpSg9/pRUwsmHpGmbctBgAC6mtgQu3GG+M4JWBxypkO3DUNwNm2bhFIKDQ106+71cN7eLuJR4Rw==');
INSERT INTO tasks (owner_id, title, due_at, status, priority, created_at)
SELECT u.id, t.title, now() + t.due, t.status, t.priority, now() - interval '2 days'
FROM users u, (VALUES
  ('please receive the file from Sara', interval '1 day', 'open', 'high'),
  ('pay the gas bill', interval '3 days', 'open', 'normal'),
  ('book the dentist', interval '7 days', 'open', 'low'),
  ('send the invoice to Omar', interval '-1 day', 'done', 'normal')
) AS t(title, due, status, priority)
WHERE u.email = 'pack-owner@example.com';
INSERT INTO tasks (owner_id, title, status, priority)
SELECT id, 'water the plants', 'open', 'normal' FROM users WHERE email = 'pack-friend@example.com';
-- One Generate that finished yesterday, through the worker, with its usage record (40 credits).
WITH t AS (SELECT id, owner_id FROM tasks WHERE title = 'send the invoice to Omar'),
g AS (
  INSERT INTO generations (task_id, owner_id, status, job_id, text, created_at, finished_at)
  SELECT id, owner_id, 'done', 'job-pack-1', 'Attach the invoice as a PDF and say when it is due.', now() - interval '1 day', now() - interval '1 day' + interval '20 seconds' FROM t
  RETURNING id, owner_id, task_id
),
j AS (
  INSERT INTO jobs (generation_id, owner_id, task_id, prompt, status, attempts, created_at, finished_at)
  SELECT g.id, g.owner_id, g.task_id, 'send the invoice to Omar', 'done', 1, now() - interval '1 day', now() - interval '1 day' + interval '20 seconds' FROM g
  RETURNING id
)
INSERT INTO usage (owner_id, generation_id, credits, created_at)
SELECT g.owner_id, g.id, 40, now() - interval '1 day' + interval '20 seconds' FROM g;
