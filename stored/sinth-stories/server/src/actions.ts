import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

// Itens do QA técnico (manual de branding v2.0, seção 10). O cliente usa as
// mesmas chaves; "aprovado" só é liberado com todos marcados.
export const QA_KEYS = [
  "dimensoes-duracao",
  "audio-audivel",
  "imagem-olhada",
  "tipografia-ano",
  "capa-real",
  "coracao-assinatura",
  "anti-repeticao",
  "coerencia",
  "tom-masculinidade",
] as const;

const statusEnum = z.enum(["ideia", "rascunho", "aguardando", "aprovado", "postado", "descartado"]);

const storyShape = z.object({
  id: z.number(),
  author: z.string(),
  year: z.number().nullable(),
  quote: z.string(),
  concept: z.string(),
  motif: z.string(),
  musicArtist: z.string(),
  musicTrack: z.string(),
  justification: z.string(),
  status: statusEnum,
  checklist: z.array(z.string()),
  plannedDate: z.string().nullable(),
  postedDate: z.string().nullable(),
  notes: z.string(),
  sortOrder: z.number(),
});

type StoryRow = typeof schema.stories.$inferSelect;

function toStory(row: StoryRow): z.infer<typeof storyShape> {
  let checklist: string[] = [];
  try {
    const parsed: unknown = JSON.parse(row.checklist);
    if (Array.isArray(parsed)) checklist = parsed.filter((k): k is string => typeof k === "string");
  } catch {
    checklist = [];
  }
  return {
    id: row.id,
    author: row.author,
    year: row.year,
    quote: row.quote,
    concept: row.concept,
    motif: row.motif,
    musicArtist: row.musicArtist,
    musicTrack: row.musicTrack,
    justification: row.justification,
    status: row.status,
    checklist,
    plannedDate: row.plannedDate,
    postedDate: row.postedDate,
    notes: row.notes,
    sortOrder: row.sortOrder,
  };
}

const editable = {
  author: z.string().trim().min(1).max(80),
  year: z.number().int().min(1000).max(2100).nullable(),
  quote: z.string().trim().min(1).max(600),
  concept: z.string().trim().max(300),
  motif: z.string().trim().max(400),
  musicArtist: z.string().trim().max(120),
  musicTrack: z.string().trim().max(160),
  justification: z.string().trim().max(800),
  plannedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  notes: z.string().trim().max(1000),
};

export const Actions = {
  listStories: defineAction({
    description: "Lista todos os Stories da fila de produção, na ordem de trabalho.",
    request: z.object({}),
    response: z.object({ stories: z.array(storyShape) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.stories)
        .orderBy(asc(schema.stories.sortOrder), asc(schema.stories.id));
      return { stories: rows.map(toStory) };
    },
  }),

  createStory: defineAction({
    description: "Adiciona um novo Story à fila com status inicial ideia ou rascunho.",
    request: z.object({ ...editable, status: z.enum(["ideia", "rascunho"]).default("ideia") }),
    response: z.object({ story: storyShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select({ id: schema.stories.id }).from(schema.stories);
      const [row] = await db
        .insert(schema.stories)
        .values({ ...args, sortOrder: existing.length })
        .returning();
      if (!row) throw new Error("Não foi possível criar o Story.");
      ctx.invalidateQueries();
      return { story: toStory(row) };
    },
  }),

  updateStory: defineAction({
    description: "Edita os campos de um Story da fila (autor, citação, conceito, fundo, música, justificativa, data planejada, notas).",
    request: z.object({ id: z.number().int().positive(), ...editable }),
    response: z.object({ story: storyShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      const [row] = await db
        .update(schema.stories)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(schema.stories.id, id))
        .returning();
      if (!row) throw new Error("Story não encontrado.");
      ctx.invalidateQueries();
      return { story: toStory(row) };
    },
  }),

  setChecklist: defineAction({
    description: "Salva os itens marcados do checklist de QA de um Story.",
    request: z.object({
      id: z.number().int().positive(),
      checklist: z.array(z.enum(QA_KEYS)).max(QA_KEYS.length),
    }),
    response: z.object({ story: storyShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .update(schema.stories)
        .set({ checklist: JSON.stringify(args.checklist), updatedAt: new Date() })
        .where(eq(schema.stories.id, args.id))
        .returning();
      if (!row) throw new Error("Story não encontrado.");
      ctx.invalidateQueries();
      return { story: toStory(row) };
    },
  }),

  setStatus: defineAction({
    description:
      "Muda o status de um Story. Aprovar exige checklist de QA completo; postar exige status aprovado.",
    request: z.object({ id: z.number().int().positive(), status: statusEnum }),
    response: z.object({ story: storyShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [current] = await db
        .select()
        .from(schema.stories)
        .where(eq(schema.stories.id, args.id));
      if (!current) throw new Error("Story não encontrado.");
      if (args.status === "aprovado") {
        const checked = toStory(current).checklist;
        const missing = QA_KEYS.filter((k) => !checked.includes(k));
        if (missing.length > 0) {
          throw new Error(
            `Checklist de QA incompleto: faltam ${missing.length} ${missing.length === 1 ? "item" : "itens"}. A aprovação só é liberada com o QA completo.`,
          );
        }
      }
      if (args.status === "postado" && current.status !== "aprovado") {
        throw new Error("Só um Story aprovado pode ser marcado como postado. Nunca publicar sem aprovação da peça exata.");
      }
      const postedDate =
        args.status === "postado"
          ? (current.postedDate ?? new Date().toISOString().slice(0, 10))
          : current.postedDate;
      const [row] = await db
        .update(schema.stories)
        .set({ status: args.status, postedDate, updatedAt: new Date() })
        .where(eq(schema.stories.id, args.id))
        .returning();
      if (!row) throw new Error("Story não encontrado.");
      ctx.invalidateQueries();
      return { story: toStory(row) };
    },
  }),

  deleteStory: defineAction({
    description: "Exclui um Story da fila definitivamente.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.stories).where(eq(schema.stories.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  seedQueue: defineAction({
    description:
      "Importa uma única vez a fila real atual do projeto (Winnicott aprovado, Bauman em rascunho, Foucault postado, Lacan aguardando aprovação) se a fila estiver vazia.",
    request: z.object({}),
    response: z.object({ seeded: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select({ id: schema.stories.id }).from(schema.stories);
      if (existing.length > 0) return { seeded: 0 };
      const full = JSON.stringify([...QA_KEYS]);
      const seed: (typeof schema.stories.$inferInsert)[] = [
        {
          author: "Winnicott",
          year: 1963,
          quote: "É uma alegria estar escondido, mas um desastre não ser encontrado.",
          concept: "O alívio de se esconder e o desejo de ser encontrado — solidão acompanhada.",
          motif: "Homem de costas sentado em colina à noite, violão ao lado, sombra de árvore, céu estrelado e luzes de cidade pequena no vale.",
          musicArtist: "Don McLean",
          musicTrack: "Vincent",
          justification:
            "Fundo noturno e solitário conversa com o esconder-se; Vincent traz a melancolia de quem não foi compreendido em vida — emoção da citação, sem drama exagerado.",
          status: "aprovado",
          checklist: full,
          notes: "Aprovado pelo Alex em 17/12/2026. Aguardando postagem. Conferido contra os 111 do registro: citação, música e fundo inéditos.",
          sortOrder: 0,
        },
        {
          author: "Lacan",
          year: 1961,
          quote: "Amar é dar o que não se tem.",
          concept: "O amor como oferta da própria falta, não de uma completude.",
          motif: "",
          musicArtist: "Salvador Sobral",
          musicTrack: "Amar pelos Dois",
          justification: "Música sugerida; justificativa das ligações citação↔fundo↔música ainda a fechar na produção.",
          status: "aguardando",
          checklist: "[]",
          notes: "Aguardando aprovação. Não publicado.",
          sortOrder: 1,
        },
        {
          author: "Bauman",
          year: 2010,
          quote: "Vivemos em tempos líquidos. Nada é para durar.",
          concept: "A fluidez dos vínculos e das coisas que não permanecem.",
          motif: "Homem de costas em píer de madeira sobre rio calmo ao anoitecer, barquinho de papel se afastando, lanterna quente e cidade pequena na outra margem.",
          musicArtist: "Elis Regina & Tom Jobim",
          musicTrack: "Águas de Março",
          justification:
            "Rio e barquinho de papel figuram o líquido que passa; Águas de Março é o fluxo que leva tudo, com suavidade.",
          status: "rascunho",
          checklist: "[]",
          notes:
            "Rascunho de 17/12/2026, NÃO aprovado. Ressalva do debug: a composição repete o esquema do Story anterior (homem de costas sentado + cidadezinha com luzes quentes). Aguardando decisão do Alex sobre refazer o fundo com outro motivo antes de aprovar.",
          sortOrder: 2,
        },
        {
          author: "Foucault",
          year: 1976,
          quote: "Onde há poder, há resistência.",
          concept: "A resistência nasce dentro da própria relação de poder, como um broto na rachadura.",
          motif: "Broto verde na rachadura de calçada de pedra ao amanhecer, botas de homem parado ao lado, parede azul escura.",
          musicArtist: "Fleetwood Mac",
          musicTrack: "The Chain",
          justification:
            "O broto na calçada é a resistência mínima e viva; The Chain liga pela metáfora relacional da corrente/vínculo e pela tensão emocional — calibragem do Alex, que trocou a proposta literal (Chico Buarque · Apesar de Você, que continua disponível) por esta.",
          status: "postado",
          checklist: full,
          postedDate: "2026-12-17",
          notes: "Aprovado e postado em 17/12/2026 às 22:56. Fleetwood Mac · The Chain é música usada — não repetir.",
          sortOrder: 3,
        },
      ];
      await db.insert(schema.stories).values(seed);
      ctx.invalidateQueries();
      return { seeded: seed.length };
    },
  }),
} satisfies ActionsModule;
