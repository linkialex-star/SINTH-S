DROP TABLE IF EXISTS entries;
--> statement-breakpoint
DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
CREATE TABLE channel_status (
  slug TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'unknown',
  stream_url TEXT,
  youtube_video_id TEXT,
  live_title TEXT,
  checked_at INTEGER
);
--> statement-breakpoint
CREATE TABLE favorites (
  slug TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE prefs (
  id INTEGER PRIMARY KEY,
  last_slug TEXT,
  volume REAL NOT NULL DEFAULT 0.8,
  muted INTEGER NOT NULL DEFAULT 0
);
