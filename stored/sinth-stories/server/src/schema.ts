import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const stories = sqliteTable("stories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  author: text("author").notNull(),
  year: integer("year"),
  quote: text("quote").notNull(),
  concept: text("concept").notNull().default(""),
  motif: text("motif").notNull().default(""),
  musicArtist: text("music_artist").notNull().default(""),
  musicTrack: text("music_track").notNull().default(""),
  justification: text("justification").notNull().default(""),
  status: text("status", {
    enum: ["ideia", "rascunho", "aguardando", "aprovado", "postado", "descartado"],
  })
    .notNull()
    .default("ideia"),
  // JSON array of checked QA item keys.
  checklist: text("checklist").notNull().default("[]"),
  plannedDate: text("planned_date"),
  postedDate: text("posted_date"),
  notes: text("notes").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
