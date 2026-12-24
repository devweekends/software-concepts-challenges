-- If 005 ran before the index was added to it, a migration cannot be edited after it has run:
-- a new number adds the index. On a database that already has it, this does nothing.
CREATE INDEX IF NOT EXISTS usage_owner_created_at ON usage (owner_id, created_at);
