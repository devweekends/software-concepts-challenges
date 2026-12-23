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
