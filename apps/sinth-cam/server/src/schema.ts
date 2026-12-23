// Drizzle schema for Sinth Cam.
//
// cameras: public live cameras associated with Nepomuceno-MG and region.
// Rows come from three origins, kept distinct in `origin`:
//   - "climaaovivo": catalog fetched from the Clima ao Vivo public API
//   - "curada":      hand-verified regional cameras (link-out to source)
//   - "usuario":     cameras the user added by URL (their own records)
// scan_log: one row per refresh sweep, so the page can show when the
// region was last checked and whether a Nepomuceno camera was found.

import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const cameras = sqliteTable("cameras", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Stable identity for upserts: source code (e.g. "oliveira1.mg") or
  // "curada:<slug>" / "usuario:<id-ish slug>".
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  uf: text("uf").notNull().default("MG"),
  country: text("country").notNull().default("Brasil"),
  continent: text("continent", {
    enum: [
      "america-do-sul",
      "america-do-norte",
      "europa",
      "africa",
      "asia",
      "oceania",
    ],
  })
    .notNull()
    .default("america-do-sul"),
  lat: real("lat"),
  lng: real("lng"),
  // Straight-line distance from Nepomuceno center, km. Null when no coords.
  distanceKm: real("distance_km"),
  // Compass direction the camera faces, when the source reports it.
  facing: text("facing"),
  category: text("category", {
    enum: [
      "clima",
      "cidade",
      "aeroporto",
      "montanha",
      "rodovia",
      "radio",
      "natureza",
      "praia",
      "animal",
      "hotel",
      "rua",
      "empresa",
      "posto",
      "outra",
    ],
  })
    .notNull()
    .default("clima"),
  origin: text("origin", { enum: ["climaaovivo", "curada", "usuario"] })
    .notNull()
    .default("climaaovivo"),
  sourceName: text("source_name").notNull(),
  // Official page where the camera can be watched.
  sourceUrl: text("source_url").notNull(),
  // Embeddable player URL (iframe) when the source offers one.
  embedUrl: text("embed_url"),
  // Direct stream URL (HLS .m3u8 / snapshot image) for user-added cameras.
  streamUrl: text("stream_url"),
  streamKind: text("stream_kind", {
    enum: ["hls", "youtube", "imagem", "pagina"],
  }),
  // "listada": source lists it as active; "inativa": vanished from catalog;
  // "usuario": user-added, not checked by the sweep.
  status: text("status", { enum: ["listada", "inativa", "usuario"] })
    .notNull()
    .default("listada"),
  favorite: integer("favorite", { mode: "boolean" }).notNull().default(false),
  note: text("note"),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const scanLog = sqliteTable("scan_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  checkedAt: integer("checked_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  // Cameras within radius after the sweep; nearest distance; whether any
  // camera sits inside Nepomuceno itself (<= 12 km from center).
  totalInRadius: integer("total_in_radius").notNull().default(0),
  nearestKm: real("nearest_km"),
  foundInNepomuceno: integer("found_in_nepomuceno", { mode: "boolean" })
    .notNull()
    .default(false),
  summary: text("summary").notNull().default(""),
  error: text("error"),
});
