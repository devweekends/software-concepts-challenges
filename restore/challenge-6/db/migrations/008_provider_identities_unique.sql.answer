-- If 007 ran before its unique index was added, a migration cannot be edited after it has run:
-- a new number adds the index. On a database that already has it, this does nothing.
CREATE UNIQUE INDEX IF NOT EXISTS provider_identities_issuer_subject ON provider_identities (issuer, subject);
