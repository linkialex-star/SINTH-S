CREATE TABLE panels (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  conversation_id integer NOT NULL REFERENCES conversations(id),
  position integer NOT NULL,
  caption text NOT NULL DEFAULT '',
  dialogue text NOT NULL DEFAULT '[]',
  scene text NOT NULL DEFAULT '',
  image_blob_key text,
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX panels_conversation_idx ON panels (conversation_id, position);
