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
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS device_label text;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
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


ALTER TABLE drive_items ADD COLUMN IF NOT EXISTS trashed_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS drive_unique_live_siblings
  ON drive_items (owner_id, parent_id, lower(name)) NULLS NOT DISTINCT WHERE trashed_at IS NULL;
DROP INDEX IF EXISTS unique_siblings;
CREATE INDEX IF NOT EXISTS drive_by_parent ON drive_items(owner_id, parent_id);

CREATE TABLE IF NOT EXISTS drive_file_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  item_id uuid NOT NULL,
  object_key text NOT NULL UNIQUE,
  bytes bigint NOT NULL CHECK (bytes >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (owner_id, item_id) REFERENCES drive_items(owner_id, id)
);
CREATE INDEX IF NOT EXISTS drive_versions_by_item ON drive_file_versions(owner_id, item_id, created_at DESC, id DESC);
INSERT INTO drive_file_versions (owner_id, item_id, object_key, bytes)
  SELECT owner_id, id, object_key, bytes FROM drive_items WHERE kind = 'file'
  ON CONFLICT (object_key) DO NOTHING;

ALTER TABLE upload_sessions ADD COLUMN IF NOT EXISTS target_item_id uuid;
ALTER TABLE upload_sessions ADD COLUMN IF NOT EXISTS backup_duplicate boolean NOT NULL DEFAULT false;
ALTER TABLE upload_sessions ADD COLUMN IF NOT EXISTS expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours');
CREATE INDEX IF NOT EXISTS incomplete_upload_expiry ON upload_sessions(expires_at) WHERE completed_item IS NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'upload_owned_target' AND conrelid = 'upload_sessions'::regclass) THEN
    ALTER TABLE upload_sessions ADD CONSTRAINT upload_owned_target
      FOREIGN KEY (owner_id, target_item_id) REFERENCES drive_items(owner_id, id);
  END IF;
END $$;

-- Leave legacy timestamps unknown until the item is edited.
ALTER TABLE drive_items ADD COLUMN IF NOT EXISTS modified_at timestamptz;
ALTER TABLE drive_items ALTER COLUMN modified_at SET DEFAULT now();
ALTER TABLE drive_items ADD COLUMN IF NOT EXISTS starred boolean NOT NULL DEFAULT false;
ALTER TABLE drive_items ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1;
CREATE OR REPLACE FUNCTION bb_touch_item() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.modified_at := now();
  NEW.revision := OLD.revision + 1;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS bb_item_edit ON drive_items;
CREATE TRIGGER bb_item_edit BEFORE UPDATE OF name, parent_id, object_key, trashed_at, starred
ON drive_items FOR EACH ROW EXECUTE FUNCTION bb_touch_item();

ALTER TABLE drive_file_versions ADD COLUMN IF NOT EXISTS part_fingerprint text;
CREATE INDEX IF NOT EXISTS backup_fingerprint ON drive_file_versions(owner_id,part_fingerprint) WHERE part_fingerprint IS NOT NULL;

CREATE TABLE IF NOT EXISTS webdav_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text UNIQUE NOT NULL,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  folder_id uuid NOT NULL,
  label text NOT NULL,
  expires_at timestamptz NOT NULL,
  FOREIGN KEY(owner_id,folder_id) REFERENCES drive_items(owner_id,id)
);
ALTER TABLE webdav_credentials ADD COLUMN IF NOT EXISTS strict_case boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS webdav_owner ON webdav_credentials(owner_id);

-- Namespace-qualified DAV metadata belongs to the account and resource, not its path.
ALTER TABLE drive_items ADD COLUMN IF NOT EXISTS created_at timestamptz;
ALTER TABLE drive_items ALTER COLUMN created_at SET DEFAULT now();
CREATE TABLE IF NOT EXISTS webdav_properties (
  owner_id uuid NOT NULL,
  item_id uuid NOT NULL,
  namespace text NOT NULL CHECK (length(namespace)<=512),
  local_name text NOT NULL CHECK (length(local_name) BETWEEN 1 AND 128),
  value text NOT NULL CHECK (octet_length(value)<=65536),
  PRIMARY KEY(owner_id,item_id,namespace,local_name),
  FOREIGN KEY(owner_id,item_id) REFERENCES drive_items(owner_id,id) ON DELETE CASCADE
);

-- Internal staged collection copies use normal upload expiry/cleanup, but the
-- interactive resume endpoints cannot enumerate or complete these reservations.
ALTER TABLE upload_sessions ADD COLUMN IF NOT EXISTS internal_copy boolean NOT NULL DEFAULT false;
