CREATE TABLE IF NOT EXISTS notes (
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  title text NOT NULL,
  blocks jsonb NOT NULL CHECK (jsonb_typeof(blocks) = 'array'),
  tags text[] NOT NULL,
  pinned boolean NOT NULL,
  search_text text NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  PRIMARY KEY (owner_id, id)
);

CREATE INDEX IF NOT EXISTS notes_active_sort ON notes (owner_id, pinned DESC, updated_at DESC, id)
  WHERE deleted_at IS NULL;
