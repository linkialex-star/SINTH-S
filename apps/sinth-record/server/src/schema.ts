import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const songs = sqliteTable("songs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull().default(1),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  lyrics: text("lyrics").notNull().default(""),
  style: text("style").notNull(),
  mood: text("mood").notNull(),
  bpm: integer("bpm").notNull(),
  keyRoot: integer("key_root").notNull(),
  scale: text("scale").notNull(),
  durationSec: integer("duration_sec").notNull(),
  energy: integer("energy").notNull(),
  seed: integer("seed").notNull(),
  extra: text("extra").notNull().default("{}"),
  audioBlobKey: text("audio_blob_key").notNull().default(""),
  audioContentType: text("audio_content_type").notNull().default(""),
  audioFileName: text("audio_file_name").notNull().default(""),
  source: text("source").notNull().default("procedural"),
  inLibrary: integer("in_library").notNull().default(0),
  favorite: integer("favorite").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const voices = sqliteTable("voices", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull().default(1),
  name: text("name").notNull(),
  pitchHz: real("pitch_hz").notNull().default(0),
  pitchLow: real("pitch_low").notNull().default(0),
  pitchHigh: real("pitch_high").notNull().default(0),
  brightness: real("brightness").notNull().default(0.5),
  durationSec: real("duration_sec").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const voiceTakes = sqliteTable("voice_takes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull().default(1),
  voiceId: integer("voice_id").notNull(),
  name: text("name").notNull().default(""),
  blobKey: text("blob_key").notNull().default(""),
  contentType: text("content_type").notNull().default(""),
  fileName: text("file_name").notNull().default(""),
  durationSec: real("duration_sec").notNull().default(0),
  pitchHz: real("pitch_hz").notNull().default(0),
  brightness: real("brightness").notNull().default(0.5),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const customStyles = sqliteTable("custom_styles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull().default(1),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  baseStyle: text("base_style").notNull().default("pop"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const audioRefs = sqliteTable("audio_refs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull().default(1),
  name: text("name").notNull(),
  bpm: integer("bpm").notNull().default(0),
  keyRoot: integer("key_root").notNull().default(0),
  energy: integer("energy").notNull().default(5),
  durationSec: real("duration_sec").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const engineSettings = sqliteTable("engine_settings", {
  id: integer("id").primaryKey(),
  accountId: integer("account_id").notNull().default(1),
  url: text("url").notNull().default(""),
  enabled: integer("enabled").notNull().default(0),
  lastStatus: text("last_status").notNull().default("nao-configurado"),
  hfToken: text("hf_token").notNull().default(""),
  hfUsername: text("hf_username").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const aiJobs = sqliteTable("ai_jobs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull().default(1),
  title: text("title").notNull(),
  prompt: text("prompt").notNull().default(""),
  lyrics: text("lyrics").notNull().default(""),
  styleText: text("style_text").notNull().default(""),
  status: text("status").notNull().default("aguardando-conexao"),
  note: text("note").notNull().default(""),
  eventId: text("event_id").notNull().default(""),
  paramsJson: text("params_json").notNull().default("{}"),
  resultSongIds: text("result_song_ids").notNull().default("[]"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const accounts = sqliteTable("accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  googleSub: text("google_sub").notNull().default(""),
  email: text("email").notNull().default(""),
  name: text("name").notNull().default(""),
  picture: text("picture").notNull().default(""),
  isDefault: integer("is_default").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
});

export const accountSessions = sqliteTable("account_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  accountId: integer("account_id").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
