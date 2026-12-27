CREATE TABLE IF NOT EXISTS account_activity (
  sequence bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category text NOT NULL,
  operation text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS recent_activity ON account_activity(owner_id, sequence DESC);

CREATE OR REPLACE FUNCTION record_activity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  subject uuid;
BEGIN
  -- Session heartbeat updates are not new login or revocation events.
  IF TG_TABLE_NAME='sessions' AND TG_OP='UPDATE' THEN RETURN NULL; END IF;
  IF TG_TABLE_NAME IN ('sessions','account_totp') THEN
    subject := CASE WHEN TG_OP='DELETE' THEN OLD.user_id ELSE NEW.user_id END;
  ELSE
    subject := CASE WHEN TG_OP='DELETE' THEN OLD.owner_id ELSE NEW.owner_id END;
  END IF;
  INSERT INTO account_activity(owner_id,category,operation)
    SELECT id,TG_TABLE_NAME,TG_OP FROM users WHERE id=subject;
  RETURN NULL;
END;
$$;
DO $$
DECLARE target text;
BEGIN
  FOREACH target IN ARRAY ARRAY['sessions','account_totp','drive_items','drive_shares','notes','reminders','workbooks','albums']
  LOOP
    EXECUTE format('CREATE OR REPLACE TRIGGER record_activity AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION record_activity()',target);
  END LOOP;
END;
$$;

-- Disabled until the administrator chooses limits. Move only complete batches.
CREATE TABLE IF NOT EXISTS activity_policy (
  singleton boolean PRIMARY KEY CHECK (singleton),
  days integer NOT NULL CHECK (days BETWEEN 1 AND 3650),
  keep_count integer NOT NULL CHECK (keep_count BETWEEN 100 AND 10000000)
);
CREATE TABLE IF NOT EXISTS activity_archive (
  sequence bigint PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry jsonb NOT NULL
);
