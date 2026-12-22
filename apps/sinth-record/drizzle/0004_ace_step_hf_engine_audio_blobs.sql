ALTER TABLE songs ADD COLUMN audio_blob_key TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE songs ADD COLUMN audio_content_type TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE songs ADD COLUMN audio_file_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE songs ADD COLUMN source TEXT NOT NULL DEFAULT 'procedural';
--> statement-breakpoint
ALTER TABLE engine_settings ADD COLUMN hf_token TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE engine_settings ADD COLUMN hf_username TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE ai_jobs ADD COLUMN event_id TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE ai_jobs ADD COLUMN params_json TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
ALTER TABLE ai_jobs ADD COLUMN result_song_ids TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE ai_jobs ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
