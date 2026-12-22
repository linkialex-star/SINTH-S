CREATE TABLE voice_takes (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  voice_id integer NOT NULL,
  name text DEFAULT '' NOT NULL,
  blob_key text DEFAULT '' NOT NULL,
  content_type text DEFAULT '' NOT NULL,
  file_name text DEFAULT '' NOT NULL,
  duration_sec real DEFAULT 0 NOT NULL,
  pitch_hz real DEFAULT 0 NOT NULL,
  brightness real DEFAULT 0.5 NOT NULL,
  created_at integer NOT NULL
);
