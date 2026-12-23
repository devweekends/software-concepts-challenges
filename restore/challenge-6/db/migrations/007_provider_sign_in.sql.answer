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
