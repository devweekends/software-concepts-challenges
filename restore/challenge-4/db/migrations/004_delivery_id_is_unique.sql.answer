-- If 003 ran before delivery_id became the primary key, a migration cannot be edited after it has
-- run: a new number adds the key. On a database that already has it, this does nothing.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'webhook_deliveries'::regclass AND contype = 'p') THEN
    ALTER TABLE webhook_deliveries ADD PRIMARY KEY (delivery_id);
  END IF;
END $$;
