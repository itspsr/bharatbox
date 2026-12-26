CREATE TABLE IF NOT EXISTS photo_metadata (
  owner_id uuid NOT NULL REFERENCES users(id),
  object_key text PRIMARY KEY REFERENCES drive_file_versions(object_key),
  digest text NOT NULL,
  captured_at timestamptz,
  latitude double precision,
  longitude double precision,
  camera text,
  width integer NOT NULL,
  height integer NOT NULL
);
CREATE INDEX IF NOT EXISTS photos_digest ON photo_metadata(owner_id, digest);
CREATE TABLE IF NOT EXISTS albums (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  share_hash text UNIQUE,
  UNIQUE(owner_id, id)
);
CREATE TABLE IF NOT EXISTS album_photos (
  owner_id uuid NOT NULL,
  album_id uuid NOT NULL,
  item_id uuid NOT NULL,
  PRIMARY KEY(album_id,item_id),
  FOREIGN KEY(owner_id,album_id) REFERENCES albums(owner_id,id) ON DELETE CASCADE,
  FOREIGN KEY(owner_id,item_id) REFERENCES drive_items(owner_id,id)
);

ALTER TABLE albums ADD COLUMN IF NOT EXISTS link_until timestamptz;
CREATE TABLE IF NOT EXISTS album_readers (
  album_id uuid REFERENCES albums(id) ON DELETE CASCADE,
  reader_id uuid REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY(album_id,reader_id)
);
CREATE INDEX IF NOT EXISTS album_reader_lookup ON album_readers(reader_id);

CREATE TABLE IF NOT EXISTS photo_labels (
  owner_id uuid NOT NULL,
  item_id uuid NOT NULL,
  tag text NOT NULL CHECK(tag IN ('favourites','selfies','portraits','documents')),
  PRIMARY KEY(owner_id,item_id,tag),
  FOREIGN KEY(owner_id,item_id) REFERENCES drive_items(owner_id,id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS media_jobs (
  object_key text PRIMARY KEY REFERENCES drive_file_versions(object_key),
  owner_id uuid NOT NULL REFERENCES users(id),
  item_id uuid NOT NULL,
  priority integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','ready','failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  available_at timestamptz NOT NULL DEFAULT now(),
  claim_id uuid,
  lease_until timestamptz,
  FOREIGN KEY (owner_id,item_id) REFERENCES drive_items(owner_id,id)
);
CREATE INDEX IF NOT EXISTS media_jobs_queue ON media_jobs(priority,available_at) WHERE status IN ('queued','running');
CREATE INDEX IF NOT EXISTS media_jobs_owner ON media_jobs(owner_id,status);
CREATE TABLE IF NOT EXISTS media_preferences (
  owner_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  backfill_paused boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS photo_derivatives (
  object_key text PRIMARY KEY REFERENCES drive_file_versions(object_key),
  owner_id uuid NOT NULL REFERENCES users(id),
  small bytea NOT NULL CHECK (octet_length(small) BETWEEN 1 AND 1048576),
  large bytea NOT NULL CHECK (octet_length(large) BETWEEN 1 AND 1048576),
  color text NOT NULL,
  blurhash text
);
ALTER TABLE photo_derivatives ADD COLUMN IF NOT EXISTS blurhash text;
CREATE OR REPLACE FUNCTION enqueue_photo_media() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO media_jobs(object_key,owner_id,item_id)
    SELECT NEW.object_key, NEW.owner_id, NEW.item_id FROM drive_items
    WHERE id=NEW.item_id AND owner_id=NEW.owner_id AND lower(name) ~ '[.](jpg|jpeg|png|webp|gif)$'
      AND NEW.bytes BETWEEN 1 AND 33554432 ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS enqueue_photo_media ON drive_file_versions;
CREATE TRIGGER enqueue_photo_media AFTER INSERT ON drive_file_versions FOR EACH ROW EXECUTE FUNCTION enqueue_photo_media();

-- Additive migration: archived items remain in Drive and explicitly shared albums.
CREATE TABLE IF NOT EXISTS photo_archive (
  owner_id uuid NOT NULL,
  item_id uuid NOT NULL,
  PRIMARY KEY(owner_id,item_id),
  FOREIGN KEY(owner_id,item_id) REFERENCES drive_items(owner_id,id) ON DELETE CASCADE
);

ALTER TABLE albums ADD COLUMN IF NOT EXISTS takeout_path text;
CREATE UNIQUE INDEX IF NOT EXISTS takeout_album_identity ON albums(owner_id,takeout_path)
WHERE takeout_path IS NOT NULL;
