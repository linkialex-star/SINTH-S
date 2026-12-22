ALTER TABLE songs ADD COLUMN extra TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
CREATE TABLE voices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  pitch_hz REAL NOT NULL DEFAULT 0,
  pitch_low REAL NOT NULL DEFAULT 0,
  pitch_high REAL NOT NULL DEFAULT 0,
  brightness REAL NOT NULL DEFAULT 0.5,
  duration_sec REAL NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE custom_styles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  base_style TEXT NOT NULL DEFAULT 'pop',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE audio_refs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  bpm INTEGER NOT NULL DEFAULT 0,
  key_root INTEGER NOT NULL DEFAULT 0,
  energy INTEGER NOT NULL DEFAULT 5,
  duration_sec REAL NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE engine_settings (
  id INTEGER PRIMARY KEY,
  url TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 0,
  last_status TEXT NOT NULL DEFAULT 'nao-configurado',
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE ai_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  prompt TEXT NOT NULL DEFAULT '',
  lyrics TEXT NOT NULL DEFAULT '',
  style_text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'aguardando-conexao',
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
