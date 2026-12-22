DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_name TEXT NOT NULL,
  verdict TEXT NOT NULL,
  score INTEGER NOT NULL,
  cost_type TEXT NOT NULL,
  requirements TEXT NOT NULL,
  how_to TEXT NOT NULL,
  evidence TEXT NOT NULL,
  red_flags TEXT NOT NULL,
  deadline TEXT,
  region TEXT NOT NULL,
  user_state TEXT NOT NULL DEFAULT 'novo',
  origin TEXT NOT NULL DEFAULT 'varredura',
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  checked_at INTEGER NOT NULL
);
