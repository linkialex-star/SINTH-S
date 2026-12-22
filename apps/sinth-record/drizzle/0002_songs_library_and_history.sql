DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE songs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  lyrics TEXT NOT NULL DEFAULT '',
  style TEXT NOT NULL,
  mood TEXT NOT NULL,
  bpm INTEGER NOT NULL,
  key_root INTEGER NOT NULL,
  scale TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  energy INTEGER NOT NULL,
  seed INTEGER NOT NULL,
  in_library INTEGER NOT NULL DEFAULT 0,
  favorite INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
