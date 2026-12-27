ALTER TABLE media_jobs ADD COLUMN IF NOT EXISTS is_video boolean NOT NULL DEFAULT false;
ALTER TABLE media_jobs ADD COLUMN IF NOT EXISTS progress integer NOT NULL DEFAULT 0;
ALTER TABLE media_jobs ADD COLUMN IF NOT EXISTS failure_code text;
ALTER TABLE media_preferences ADD COLUMN IF NOT EXISTS space_saver boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS video_derivatives (
 object_key text PRIMARY KEY REFERENCES drive_file_versions(object_key),
 owner_id uuid NOT NULL REFERENCES users(id),
 poster bytea NOT NULL CHECK(octet_length(poster) BETWEEN 1 AND 1048576),
 preview bytea NOT NULL CHECK(octet_length(preview) BETWEEN 1 AND 33554432),
 width integer NOT NULL, height integer NOT NULL, duration double precision NOT NULL,
 space_saver boolean NOT NULL
);
CREATE OR REPLACE FUNCTION enqueue_video_media() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO media_jobs(object_key,owner_id,item_id,is_video)
    SELECT NEW.object_key,NEW.owner_id,NEW.item_id,true FROM drive_items
    WHERE id=NEW.item_id AND owner_id=NEW.owner_id AND lower(name) ~ '[.](mp4|m4v|mov|mkv|webm|avi|3gp)$'
      AND NEW.bytes BETWEEN 1 AND 1073741824 ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS enqueue_video_media ON drive_file_versions;
CREATE TRIGGER enqueue_video_media AFTER INSERT ON drive_file_versions FOR EACH ROW EXECUTE FUNCTION enqueue_video_media();
