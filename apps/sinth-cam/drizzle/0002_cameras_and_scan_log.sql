DROP TABLE entry_details;
--> statement-breakpoint
DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE cameras (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  uf TEXT NOT NULL DEFAULT 'MG',
  lat REAL,
  lng REAL,
  distance_km REAL,
  facing TEXT,
  category TEXT NOT NULL DEFAULT 'clima',
  origin TEXT NOT NULL DEFAULT 'climaaovivo',
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL,
  embed_url TEXT,
  stream_url TEXT,
  stream_kind TEXT,
  status TEXT NOT NULL DEFAULT 'listada',
  favorite INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  last_seen_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE scan_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  checked_at INTEGER NOT NULL,
  total_in_radius INTEGER NOT NULL DEFAULT 0,
  nearest_km REAL,
  found_in_nepomuceno INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  error TEXT
);
