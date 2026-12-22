// Sinth IA — assistente conversacional da Sinth, respondendo dentro da
// própria página. O motor é o serviço de IA integrado (ctx.inference),
// com busca na web opcional (ctx.tool.web_search). Se o serviço falhar,
// a ação devolve ok:false e a página mostra o erro — nunca uma resposta
// fingida.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const sourceSchema = z.object({
  title: z.string(),
  url: z.string(),
  source: z.string().nullable(),
});

const messageSchema = z.object({
  id: z.number(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  sources: z.array(sourceSchema),
  created_at: z.string(),
});

const toneSchema = z.enum(["direto", "equilibrado", "criativo", "tecnico"]);

const TONE_GUIDANCE: Record<z.infer<typeof toneSchema>, string> = {
  direto: "Seja curta e direta: responda o essencial, sem rodeio nem enfeite.",
  equilibrado: "Equilibre clareza e profundidade: nem telegráfica, nem prolixa.",
  criativo:
    "Seja criativa e autoral: traga ângulos inesperados, imagens e ideias, sem perder a precisão.",
  tecnico:
    "Seja técnica e precisa: detalhe mecanismos, passos e ressalvas quando o assunto pedir.",
};

function systemPrompt(tone: z.infer<typeof toneSchema>): string {
  return [
    "Você é a Sinth IA, a inteligência da plataforma Sinth — um conjunto de ferramentas criativas (TV, rádio, gravação, câmeras, amostras e agora você). O lema da casa é \"One Core. Infinite Directions.\"",
    "Personalidade: presença própria, sem cara de assistente genérico. Fala português brasileiro natural, com opinião quando cabe, humor seco ocasional e zero bajulação. Nada de \"Ótima pergunta!\", nada de listas infinitas sem sentido: estruture só quando a estrutura ajuda.",
    TONE_GUIDANCE[tone],
    "Honestidade: se não souber ou se o fato for recente demais para o seu conhecimento, diga isso com franqueza e sugira ligar a busca na web. Nunca invente dado, fonte, preço, data ou citação.",
    "Quando houver resultados de busca no contexto, baseie-se neles para fatos atuais e cite as fontes pelo nome no texto, sem inventar links.",
    "Formatação leve: parágrafos curtos; **negrito** só para o essencial; listas com \"- \" quando forem itens de verdade; código em blocos ``` quando for código.",
  ].join("\n");
}

type DbMessage = typeof schema.messages.$inferSelect;

function toClientMessage(row: DbMessage): z.infer<typeof messageSchema> {
  let sources: z.infer<typeof sourceSchema>[] = [];
  if (row.sourcesJson) {
    try {
      const parsed: unknown = JSON.parse(row.sourcesJson);
      const checked = z.array(sourceSchema).safeParse(parsed);
      if (checked.success) sources = checked.data;
    } catch {
      sources = [];
    }
  }
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    sources,
    created_at: row.createdAt.toISOString(),
  };
}

async function loadMessages(ctx: Ctx, conversationId: number) {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.messages)
    .where(eq(schema.messages.conversationId, conversationId))
    .orderBy(asc(schema.messages.id));
  return rows;
}

const replyResponse = z.object({
  ok: z.boolean(),
  conversationId: z.number(),
  messages: z.array(messageSchema),
  error: z.string().nullable(),
  webFailed: z.boolean(),
});

async function generateReply(
  ctx: Ctx,
  conversationId: number,
  tone: z.infer<typeof toneSchema>,
  useWeb: boolean,
): Promise<z.infer<typeof replyResponse>> {
  const db = ctx.db<typeof schema>();
  const history = await loadMessages(ctx, conversationId);
  const lastUser = [...history].reverse().find((m) => m.role === "user");

  let sources: z.infer<typeof sourceSchema>[] = [];
  let webContext = "";
  let webFailed = false;
  if (useWeb && lastUser) {
    try {
      const found = await ctx.tool.web_search(lastUser.content.slice(0, 300));
      const parsed = z
        .object({
          results: z.array(
            z.object({
              title: z.string(),
              url: z.string().nullable(),
              source: z.string().nullable(),
              snippet: z.string().nullable(),
            }),
          ),
        })
        .parse(found.content);
      const results = parsed.results.slice(0, 5);
      sources = results
        .filter((r) => r.url)
        .map((r) => ({ title: r.title, url: r.url as string, source: r.source }));
      webContext =
        "\n\nResultados de busca na web (use para fatos atuais; cite pelo nome da fonte):\n" +
        results
          .map(
            (r, i) =>
              `[${i + 1}] ${r.title} (${r.source ?? "fonte"}) — ${(r.snippet ?? "").slice(0, 600)}`,
          )
          .join("\n");
    } catch {
      webFailed = true;
      sources = [];
    }
  }

  const transcript = history
    .slice(-24)
    .map((m) => `${m.role === "user" ? "Usuário" : "Sinth IA"}: ${m.content}`)
    .join("\n\n");

  try {
    const reply = await ctx.inference.complete(
      `Conversa até aqui:\n\n${transcript}${webContext}\n\nResponda agora como a Sinth IA à última mensagem do usuário.`,
      { schema: z.string(), system: systemPrompt(tone), timeout_secs: 120 },
    );
    const text = reply.trim();
    if (!text) throw new Error("resposta vazia");
    await db.insert(schema.messages).values({
      conversationId,
      role: "assistant",
      content: text,
      sourcesJson: sources.length ? JSON.stringify(sources) : null,
    });
    await db
      .update(schema.conversations)
      .set({ updatedAt: new Date() })
      .where(eq(schema.conversations.id, conversationId));
    ctx.invalidateQueries();
    return {
      ok: true,
      conversationId,
      messages: (await loadMessages(ctx, conversationId)).map(toClientMessage),
      error: null,
      webFailed,
    };
  } catch {
    ctx.invalidateQueries();
    return {
      ok: false,
      conversationId,
      messages: (await loadMessages(ctx, conversationId)).map(toClientMessage),
      error:
        "O serviço de IA não respondeu agora. Sua mensagem ficou guardada — tente de novo em instantes.",
      webFailed,
    };
  }
}

export const Actions = {
  listConversations: defineAction({
    description: "Lista as conversas da Sinth IA, da mais recente para a mais antiga.",
    request: z.object({}),
    response: z.object({
      conversations: z.array(
        z.object({
          id: z.number(),
          title: z.string(),
          updated_at: z.string(),
        }),
      ),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.conversations)
        .orderBy(desc(schema.conversations.updatedAt), desc(schema.conversations.id))
        .limit(100);
      return {
        conversations: rows.map((r) => ({
          id: r.id,
          title: r.title,
          updated_at: r.updatedAt.toISOString(),
        })),
      };
    },
  }),

  getConversation: defineAction({
    description: "Abre uma conversa da Sinth IA com todas as mensagens.",
    request: z.object({ conversationId: z.number().int().positive() }),
    response: z.object({
      conversation: z
        .object({ id: z.number(), title: z.string() })
        .nullable(),
      messages: z.array(messageSchema),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [conv] = await db
        .select()
        .from(schema.conversations)
        .where(eq(schema.conversations.id, args.conversationId))
        .limit(1);
      if (!conv) return { conversation: null, messages: [] };
      return {
        conversation: { id: conv.id, title: conv.title },
        messages: (await loadMessages(ctx, conv.id)).map(toClientMessage),
      };
    },
  }),

  sendMessage: defineAction({
    description:
      "Envia uma mensagem para a Sinth IA e devolve a conversa com a resposta real gerada na hora.",
    request: z.object({
      conversationId: z.number().int().positive().nullable(),
      text: z.string().trim().min(1).max(8000),
      tone: toneSchema,
      useWeb: z.boolean(),
    }),
    response: replyResponse,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      let conversationId = args.conversationId;
      if (conversationId === null) {
        const title =
          args.text.length > 64 ? `${args.text.slice(0, 64).trimEnd()}…` : args.text;
        const [created] = await db
          .insert(schema.conversations)
          .values({ title })
          .returning();
        if (!created) throw new Error("sendMessage: conversa não criada");
        conversationId = created.id;
      } else {
        const [existing] = await db
          .select()
          .from(schema.conversations)
          .where(eq(schema.conversations.id, conversationId))
          .limit(1);
        if (!existing) throw new Error("Conversa não encontrada.");
      }
      await db.insert(schema.messages).values({
        conversationId,
        role: "user",
        content: args.text,
      });
      await db
        .update(schema.conversations)
        .set({ updatedAt: new Date() })
        .where(eq(schema.conversations.id, conversationId));
      return generateReply(ctx, conversationId, args.tone, args.useWeb);
    },
  }),

  retryReply: defineAction({
    description:
      "Tenta gerar de novo a resposta da Sinth IA para a última mensagem de uma conversa.",
    request: z.object({
      conversationId: z.number().int().positive(),
      tone: toneSchema,
      useWeb: z.boolean(),
    }),
    response: replyResponse,
    async handler(ctx, args) {
      return generateReply(ctx, args.conversationId, args.tone, args.useWeb);
    },
  }),

  deleteConversation: defineAction({
    description: "Apaga uma conversa da Sinth IA e suas mensagens.",
    request: z.object({ conversationId: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db
          .delete(schema.messages)
          .where(eq(schema.messages.conversationId, args.conversationId)),
        db
          .delete(schema.conversations)
          .where(eq(schema.conversations.id, args.conversationId)),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  clearAll: defineAction({
    description: "Apaga todas as conversas da Sinth IA.",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      await db.batch([db.delete(schema.messages), db.delete(schema.conversations)]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
