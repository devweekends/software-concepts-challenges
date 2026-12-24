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
