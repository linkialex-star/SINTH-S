// Drizzle schema for this space: Alex's private conversation timeline.
//
// One row per conversation he sends. `date` is the plain calendar date of the
// conversation (YYYY-MM-DD, chosen by him — no timezone conversion).
// `participants` and `tags` are stored exactly as typed (comma-separated) and
// parsed for display/search on the client. `body` is the pasted conversation
// text ("Nome: mensagem" per line) rendered as chat bubbles. `highlight` is
// the best joke / funniest excerpt. `imageBlobKey` points at the illustration
// in ctx.blobs (uploaded or generated on demand), or null when there is none.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const conversations = sqliteTable("conversations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(),
  title: text("title").notNull(),
  participants: text("participants").notNull().default(""),
  tags: text("tags").notNull().default(""),
  body: text("body").notNull().default(""),
  highlight: text("highlight").notNull().default(""),
  imageBlobKey: text("image_blob_key"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// One comic panel of an episode. Everything stored is already anonymized:
// speakers are generic recurring characters ("O ADM", "O Confuso", ...),
// never real names; phones/e-mails/handles are scrubbed before saving.
// `dialogue` is JSON [{speaker, text}]; `scene` hints image generation.
export const panels = sqliteTable("panels", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  conversationId: integer("conversation_id")
    .notNull()
    .references(() => conversations.id),
  position: integer("position").notNull(),
  caption: text("caption").notNull().default(""),
  dialogue: text("dialogue").notNull().default("[]"),
  scene: text("scene").notNull().default(""),
  imageBlobKey: text("image_blob_key"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
