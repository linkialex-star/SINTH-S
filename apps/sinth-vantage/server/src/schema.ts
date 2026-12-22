import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const CATEGORIES = [
  "beleza",
  "alimentos",
  "livros",
  "pet",
  "casa",
  "saude",
  "equipamentos",
  "outros",
] as const;

export const VERDICTS = ["real", "condicional", "clickbait", "expirado", "nao_verificado"] as const;
export const COST_TYPES = ["gratis_total", "frete", "compra", "selecao", "sorteio", "desconhecido"] as const;
export const USER_STATES = ["novo", "salvo", "peguei", "descartado"] as const;

export const offers = sqliteTable("offers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  urlKey: text("url_key").notNull().unique(),
  title: text("title").notNull(),
  company: text("company").notNull(),
  category: text("category", { enum: CATEGORIES }).notNull(),
  description: text("description").notNull(),
  sourceUrl: text("source_url").notNull(),
  sourceName: text("source_name").notNull(),
  verdict: text("verdict", { enum: VERDICTS }).notNull(),
  score: integer("score").notNull(),
  costType: text("cost_type", { enum: COST_TYPES }).notNull(),
  requirements: text("requirements").notNull(),
  howTo: text("how_to").notNull(),
  evidence: text("evidence").notNull(),
  redFlags: text("red_flags").notNull(),
  deadline: text("deadline"),
  region: text("region").notNull(),
  userState: text("user_state", { enum: USER_STATES }).notNull().default("novo"),
  origin: text("origin", { enum: ["varredura", "manual"] }).notNull().default("varredura"),
  firstSeenAt: integer("first_seen_at", { mode: "timestamp_ms" }).notNull(),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }).notNull(),
  checkedAt: integer("checked_at", { mode: "timestamp_ms" }).notNull(),
});
