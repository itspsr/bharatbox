CREATE TABLE IF NOT EXISTS reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  due_at timestamptz NOT NULL,
  repeat_frequency text NOT NULL CHECK (repeat_frequency IN ('none', 'daily', 'weekly')),
  completed_at timestamptz,
  dispatched_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, id)
);
ALTER TABLE reminders ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE reminders ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1;
CREATE INDEX IF NOT EXISTS reminders_deleted ON reminders(deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS reminders_by_owner ON reminders(owner_id, completed_at, due_at);
CREATE INDEX IF NOT EXISTS reminders_due ON reminders(due_at) WHERE completed_at IS NULL AND dispatched_at IS NULL;

CREATE TABLE IF NOT EXISTS reminder_occurrences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  reminder_id uuid NOT NULL,
  title text NOT NULL,
  due_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  push_available_at timestamptz NOT NULL DEFAULT now(),
  push_attempts integer NOT NULL DEFAULT 0 CHECK (push_attempts BETWEEN 0 AND 3),
  push_finished_at timestamptz,
  UNIQUE (reminder_id, due_at),
  FOREIGN KEY (owner_id, reminder_id) REFERENCES reminders(owner_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS reminder_occurrences_owner ON reminder_occurrences(owner_id, due_at DESC);
CREATE INDEX IF NOT EXISTS reminder_occurrences_push ON reminder_occurrences(push_available_at)
  WHERE push_finished_at IS NULL AND push_attempts < 3;
