CREATE TABLE IF NOT EXISTS drive_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  item_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  password_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  FOREIGN KEY (owner_id, item_id) REFERENCES drive_items(owner_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS shares_by_item ON drive_shares (owner_id, item_id, created_at DESC);

CREATE TABLE IF NOT EXISTS share_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  share_id uuid NOT NULL REFERENCES drive_shares(id) ON DELETE CASCADE,
  secret_hash text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS grants_by_share ON share_grants (share_id, expires_at);

ALTER TABLE drive_shares ADD COLUMN IF NOT EXISTS download_limit integer CHECK (download_limit BETWEEN 1 AND 10000);
ALTER TABLE drive_shares ADD COLUMN IF NOT EXISTS downloads integer NOT NULL DEFAULT 0;
