import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Last verification of each curated channel: HLS playlist reachable or
// YouTube live resolved. Written only by refreshChannels / resolveChannel.
export const channelStatus = sqliteTable("channel_status", {
  slug: text("slug").primaryKey(),
  status: text("status", { enum: ["on_air", "off_air", "unknown", "error"] })
    .notNull()
    .default("unknown"),
  streamUrl: text("stream_url"),
  youtubeVideoId: text("youtube_video_id"),
  liveTitle: text("live_title"),
  checkedAt: integer("checked_at", { mode: "timestamp_ms" }),
});

export const favorites = sqliteTable("favorites", {
  slug: text("slug").primaryKey(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Single-row viewer preferences: last channel, volume, mute.
export const prefs = sqliteTable("prefs", {
  id: integer("id").primaryKey(),
  lastSlug: text("last_slug"),
  volume: real("volume").notNull().default(0.8),
  muted: integer("muted").notNull().default(0),
});
