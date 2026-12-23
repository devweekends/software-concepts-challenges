-- Challenge 1: every task has a priority. Old rows get 'normal' from the default.
ALTER TABLE tasks ADD COLUMN priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high'));
