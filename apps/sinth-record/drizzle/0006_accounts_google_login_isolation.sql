CREATE TABLE accounts (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  google_sub text DEFAULT '' NOT NULL,
  email text DEFAULT '' NOT NULL,
  name text DEFAULT '' NOT NULL,
  picture text DEFAULT '' NOT NULL,
  is_default integer DEFAULT 0 NOT NULL,
  created_at integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX accounts_google_sub_idx ON accounts (google_sub) WHERE google_sub <> '';
--> statement-breakpoint
CREATE TABLE app_settings (
  key text PRIMARY KEY NOT NULL,
  value text DEFAULT '' NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO accounts (id, google_sub, email, name, picture, is_default, created_at)
VALUES (1, '', '', 'Conta principal', '', 1, 1797857073000);
--> statement-breakpoint
ALTER TABLE songs ADD COLUMN account_id integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE voices ADD COLUMN account_id integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE voice_takes ADD COLUMN account_id integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE custom_styles ADD COLUMN account_id integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE audio_refs ADD COLUMN account_id integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE ai_jobs ADD COLUMN account_id integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE engine_settings ADD COLUMN account_id integer DEFAULT 1 NOT NULL;
