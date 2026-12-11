CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  quota_bytes bigint NOT NULL DEFAULT 1073741824 CHECK (quota_bytes >= 0),
  used_bytes bigint NOT NULL DEFAULT 0 CHECK (used_bytes >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS drive_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id),
  parent_id uuid,
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'folder' CHECK (kind IN ('folder', 'file')),
  object_key text UNIQUE,
  bytes bigint NOT NULL DEFAULT 0 CHECK (bytes >= 0),
  UNIQUE (owner_id, id),
  FOREIGN KEY (owner_id, parent_id) REFERENCES drive_items(owner_id, id),
  CHECK ((kind = 'file') = (object_key IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS unique_siblings
  ON drive_items (owner_id, parent_id, lower(name)) NULLS NOT DISTINCT;
CREATE TABLE IF NOT EXISTS upload_sessions (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id),
  parent_id uuid,
  name text NOT NULL,
  bytes bigint NOT NULL CHECK (bytes >= 0),
  multipart_id text,
  completed_item uuid REFERENCES drive_items(id),
  FOREIGN KEY (owner_id, parent_id) REFERENCES drive_items(owner_id, id)
);
CREATE INDEX IF NOT EXISTS uploads_by_owner ON upload_sessions(owner_id);
CREATE TABLE IF NOT EXISTS upload_parts (
  upload_id uuid NOT NULL REFERENCES upload_sessions(id) ON DELETE CASCADE,
  number integer NOT NULL CHECK (number BETWEEN 1 AND 10000),
  etag text NOT NULL,
  sha256 text NOT NULL,
  PRIMARY KEY (upload_id, number)
);

ALTER TABLE sessions ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS sessions_public_id ON sessions(id);
CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS account_totp (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  encrypted_secret text NOT NULL,
  pending_until timestamptz,
  last_used_step bigint,
  CHECK ((pending_until IS NULL) = (last_used_step IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS totp_recovery_codes (
  user_id uuid NOT NULL REFERENCES account_totp(user_id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  PRIMARY KEY (user_id, code_hash)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;
