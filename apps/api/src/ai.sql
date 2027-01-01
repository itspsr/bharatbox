-- Self-hosted AI (Ollama on the user's own server). Off by default;
-- BharatBox works exactly as before when disabled or unreachable.
CREATE TABLE IF NOT EXISTS ai_settings (
  owner_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  ollama_url text NOT NULL DEFAULT 'http://localhost:11434',
  vision_model text NOT NULL DEFAULT 'moondream',
  chat_model text NOT NULL DEFAULT 'llama3.2:3b',
  tagging_paused boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ai_photo_tags (
  owner_id uuid NOT NULL,
  item_id uuid NOT NULL,
  tag text NOT NULL CHECK (char_length(tag) BETWEEN 1 AND 32),
  description text NOT NULL DEFAULT '',
  model text NOT NULL DEFAULT '',
  tagged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, item_id, tag),
  FOREIGN KEY (owner_id, item_id) REFERENCES drive_items(owner_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ai_photo_tags_search ON ai_photo_tags(owner_id, tag);
CREATE TABLE IF NOT EXISTS ai_tag_jobs (
  owner_id uuid NOT NULL,
  item_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','done','failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 10),
  error text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, item_id),
  FOREIGN KEY (owner_id, item_id) REFERENCES drive_items(owner_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ai_tag_jobs_queue ON ai_tag_jobs(status, updated_at) WHERE status = 'pending';
