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
