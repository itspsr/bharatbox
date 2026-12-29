CREATE TABLE IF NOT EXISTS host_operation_state (
  singleton boolean PRIMARY KEY CHECK(singleton),
  heartbeat_at timestamptz,
  backup_capable boolean NOT NULL DEFAULT false,
  recover_capable boolean NOT NULL DEFAULT false,
  update_capable boolean NOT NULL DEFAULT false,
  alert_capable boolean NOT NULL DEFAULT false,
  scheduled_backup boolean NOT NULL DEFAULT false
);
ALTER TABLE host_operation_state ADD COLUMN IF NOT EXISTS alert_capable boolean NOT NULL DEFAULT false;
INSERT INTO host_operation_state(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS host_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action text NOT NULL CHECK(action IN ('backup','check','snapshots','recover','update','test-alerts')),
  object_ids jsonb,
  snapshot text CHECK(snapshot IS NULL OR snapshot ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','success','failed','rolled_back')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  result jsonb
);
-- At most one pending or running operation, across all administrators.
CREATE UNIQUE INDEX IF NOT EXISTS host_one_active ON host_operations((true)) WHERE status IN ('queued','running');

ALTER TABLE host_operations ADD COLUMN IF NOT EXISTS object_ids jsonb;

ALTER TABLE host_operation_state ADD COLUMN IF NOT EXISTS destinations text[] NOT NULL DEFAULT ARRAY['default'];
ALTER TABLE host_operation_state ADD COLUMN IF NOT EXISTS destination text NOT NULL DEFAULT 'default'
  CHECK (destination IN ('default','usb','s3','rclone'));
ALTER TABLE host_operation_state ADD COLUMN IF NOT EXISTS keep_all boolean NOT NULL DEFAULT false;
ALTER TABLE host_operation_state ADD COLUMN IF NOT EXISTS nightly_hour smallint CHECK (nightly_hour BETWEEN 0 AND 23);
ALTER TABLE host_operations ADD COLUMN IF NOT EXISTS destination text NOT NULL DEFAULT 'default';
