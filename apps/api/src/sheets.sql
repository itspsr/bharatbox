CREATE TABLE IF NOT EXISTS workbooks (
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  title text NOT NULL,
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, id)
);
CREATE INDEX IF NOT EXISTS workbook_recent ON workbooks (owner_id, updated_at DESC, id);

ALTER TABLE workbooks ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
CREATE INDEX IF NOT EXISTS workbook_deleted ON workbooks(deleted_at) WHERE deleted_at IS NOT NULL;
