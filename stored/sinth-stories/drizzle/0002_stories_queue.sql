DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE stories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  author TEXT NOT NULL,
  year INTEGER,
  quote TEXT NOT NULL,
  concept TEXT NOT NULL DEFAULT '',
  motif TEXT NOT NULL DEFAULT '',
  music_artist TEXT NOT NULL DEFAULT '',
  music_track TEXT NOT NULL DEFAULT '',
  justification TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ideia',
  checklist TEXT NOT NULL DEFAULT '[]',
  planned_date TEXT,
  posted_date TEXT,
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
