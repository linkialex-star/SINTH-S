import {
  TOOL_WEB_SEARCH_RESULT_SCHEMA,
  defineAction,
  refreshData,
  refreshStatus,
  refreshStatusSchema,
  z,
  type ActionsModule,
  type Ctx,
} from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const REFRESH_KEY = "offers";

const offerOut = z.object({
  id: z.number(),
  title: z.string(),
  company: z.string(),
  category: z.enum(schema.CATEGORIES),
  description: z.string(),
  sourceUrl: z.string(),
  sourceName: z.string(),
  verdict: z.enum(schema.VERDICTS),
  score: z.number(),
  costType: z.enum(schema.COST_TYPES),
  requirements: z.string(),
  howTo: z.string(),
  evidence: z.string(),
  redFlags: z.array(z.string()),
  deadline: z.string().nullable(),
  region: z.string(),
  userState: z.enum(schema.USER_STATES),
  origin: z.enum(["varredura", "manual"]),
  firstSeenAt: z.string(),
  lastSeenAt: z.string(),
  checkedAt: z.string(),
});

type OfferRow = typeof schema.offers.$inferSelect;

function toOut(row: OfferRow): z.infer<typeof offerOut> {
  let redFlags: string[] = [];
  try {
    const parsed: unknown = JSON.parse(row.redFlags);
    if (Array.isArray(parsed)) redFlags = parsed.filter((x): x is string => typeof x === "string");
  } catch {
    redFlags = [];
  }
  return {
    id: row.id,
    title: row.title,
    company: row.company,
    category: row.category,
    description: row.description,
    sourceUrl: row.sourceUrl,
    sourceName: row.sourceName,
    verdict: row.verdict,
    score: row.score,
    costType: row.costType,
    requirements: row.requirements,
    howTo: row.howTo,
    evidence: row.evidence,
    redFlags,
    deadline: row.deadline,
    region: row.region,
    userState: row.userState,
    origin: row.origin,
    firstSeenAt: row.firstSeenAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    checkedAt: row.checkedAt.toISOString(),
  };
}

function todaySaoPaulo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function monthYearPt(): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

function urlKey(raw: string): string {
  try {
    const u = new URL(raw);
    u.hash = "";
    const params: string[] = [];
    u.searchParams.forEach((_v, p) => params.push(p));
    for (const p of params) {
      if (p.startsWith("utm_") || p === "fbclid" || p === "gclid") u.searchParams.delete(p);
    }
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    const path = u.pathname.replace(/\/+$/, "") || "/";
    const qs = u.searchParams.toString();
    return `${host}${path}${qs ? `?${qs}` : ""}`;
  } catch {
    return raw.trim().toLowerCase();
  }
}

function normText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOP = new Set(["gratis", "gratuito", "gratuita", "amostra", "amostras", "brinde", "brindes", "como", "pegar", "receber", "brasil", "cadastro", "empresa", "distribui", "de", "do", "da", "para", "com", "sem", "em", "o", "a", "e"]);
function titleTokens(s: string): Set<string> {
  return new Set(normText(s).split(" ").filter((w) => w.length > 2 && !STOP.has(w)));
}
function sameCampaign(a: { company: string; title: string }, b: { company: string; title: string }): boolean {
  const ca = new Set(normText(a.company).split(" ").filter((w) => w.length > 1));
  const cb = new Set(normText(b.company).split(" ").filter((w) => w.length > 1));
  let companyOverlap = 0;
  for (const t of ca) if (cb.has(t)) companyOverlap++;
  if (companyOverlap === 0) return false;
  const ta = titleTokens(a.title);
  const tb = titleTokens(b.title);
  if (ta.size === 0 || tb.size === 0) return false;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / Math.min(ta.size, tb.size) >= 0.5;
}


// Regra do Alex (23/12/2026): link de resgate tem que ir DIRETO para a
// página oficial da marca/campanha. Blog, agregador, cuponeiro e afiliado
// nunca entram na lista — sem página oficial verificada, a oferta sai.
const BLOCKED_HOSTS = [
  "portalg.com.br","clubeag.com","ellasmagazine.com.br","querobolsa.com.br",
  "cadastrarnapromocao.com.br","ganhandopromocoes.com.br","pegapromocao.com.br",
  "promocoesnainternet.com.br","participarpromocao.com.br","amostrasgratisepromocoes.com.br",
  "amostrasepromocoes.com.br","clubeamostrasgratis.com","blogspot.com","home.blog",
  "panoramamt.com.br","auroracultural.com","antenadigital.com.br","ncnews.com.br",
  "livemarketing.com.br","justmi.jor.br","adotar.com.br","pelando.com.br",
];
function isAggregatorUrl(raw: string): boolean {
  try {
    const host = new URL(raw).hostname.replace(/^www\./, "").toLowerCase();
    return BLOCKED_HOSTS.some((b) => host === b || host.endsWith(`.${b}`));
  } catch { return true; }
}

const classifiedSchema = z.object({
  items: z.array(
    z.object({
      sourceIndex: z.number().int(),
      isOffer: z.boolean(),
      title: z.string(),
      company: z.string(),
      category: z.enum(schema.CATEGORIES),
      description: z.string(),
      verdict: z.enum(["real", "condicional", "clickbait", "expirado"]),
      score: z.number().int().min(0).max(100),
      costType: z.enum(schema.COST_TYPES),
      requirements: z.string(),
      howTo: z.string(),
      evidence: z.string(),
      redFlags: z.array(z.string()),
      deadline: z.string().nullable(),
      region: z.string(),
    }),
  ),
});

type Classified = z.infer<typeof classifiedSchema>["items"][number];
type Candidate = { title: string; url: string; source: string; snippet: string };

const QUERIES = (mesAno: string, ano: string): string[] => [
  `amostras grátis beleza Brasil cadastro sem compra ${mesAno}`,
  `kit grátis alimentos amostra grátis Brasil entrega gratuita ${mesAno}`,
  `livros grátis editora Brasil exemplares gratuitos inscrição ${ano}`,
  `amostra grátis pet ração Brasil cadastro ${mesAno}`,
  `amostras grátis limpeza casa produtos grátis Brasil cadastro ${mesAno}`,
  `amostra grátis saúde suplemento farmácia Brasil cadastro ${mesAno}`,
  `teste grátis equipamento tecnologia Brasil empresa cadastro ${mesAno}`,
  `empresas distribuindo brindes grátis Brasil sem compra ${mesAno}`,
];

async function classifyChunk(ctx: Ctx, chunk: Candidate[], offset: number, today: string): Promise<Classified[]> {
  const listing = chunk
    .map(
      (c, i) =>
        `[${offset + i}] Título: ${c.title}\nFonte: ${c.source}\nTrecho: ${c.snippet.slice(0, 750)}`,
    )
    .join("\n\n");
  const result = await ctx.inference.complete(
    `Você é o filtro anti-click-bait do Sinth Vantage. Hoje é ${today} (Brasil). Analise cada resultado de busca abaixo e classifique a oferta de amostra/brinde grátis, em português.

Regras de veredito:
- "real": empresa identificável distribui o produto de graça para quem cumpre requisitos simples (cadastro, app da marca, retirada em loja, formulário). Sem compra, sem sorteio, prazo vigente ou campanha ativa recente. Entrega garantida a quem se cadastra (enquanto houver estoque conta como real).
- "condicional": o brinde existe, mas exige compra mínima, frete pago, assinatura, ou seleção de testadores/parceiros/influenciadores. Também é condicional quando é restrito a público fechado que o leitor comum não pode simplesmente se cadastrar para pegar (alunos de rede municipal, famílias em vulnerabilidade cadastradas, médicos, funcionários): programa assistencial de prefeitura não é "brinde real" para o público geral.
- "clickbait": sorteio vendido como "grátis" (concorra, participe e concorra), sem empresa ou sem mecânica clara, aplicativo de tarefas/pontos, "grátis" que é só desconto/cupom, lista genérica de "como pedir amostras" sem campanha concreta, ou promessa vaga de agregador.
- "expirado": o prazo de inscrição/resgate já passou em relação a hoje.
- isOffer=false: não é uma oferta concreta de produto (notícia sem resgate, curso, vaga, página-índice, tutorial genérico, trial/teste grátis de software, aplicativo ou serviço digital — isso não é brinde). Mesmo assim preencha os campos com o melhor esforço.

Score de confiança 0-100: 90-100 empresa conhecida, sem compra, mecânica e prazo claros; 70-89 real com cadastro/app/retirada; 45-69 condicional; 20-44 suspeito; 0-19 clickbait ou expirado.
- title: nome curto e claro da oferta (produto + empresa), sem sensacionalismo.
- description: 1-2 frases do que se ganha.
- requirements: quem pode e o que exige (idade, CPF, programa de fidelidade, compra mínima...). Se não souber, "Não informado na fonte".
- howTo: passo a passo curto de resgate segundo a fonte.
- evidence: os sinais concretos que sustentam o veredito (prazo, mecânica, empresa, quantidade).
- redFlags: bandeiras vermelhas concretas (exige compra, é sorteio, prazo vencido, só agregador sem página oficial...). Vazio se nenhuma.
- deadline: data final de inscrição/resgate em AAAA-MM-DD, ou null se a fonte não informa. Nunca invente.
- region: abrangência (ex.: "Todo o Brasil", "Lojas participantes", "São Paulo").
- Nunca invente empresa, prazo ou mecânica que não estejam no trecho.
- Se a fonte for blog, agregador, cuponeiro ou afiliado (não a página oficial da marca/campanha), marque isOffer=false: o link de resgate precisa ser direto da marca.

Resultados:
${listing}`,
    { schema: classifiedSchema, timeout_secs: 120 },
  );
  return result.items;
}

function applyGuardrails(item: Classified, today: string): Classified {
  const out = { ...item, redFlags: [...item.redFlags] };
  const text = normText(`${out.title} ${out.description} ${out.requirements}`);
  if (out.deadline && out.deadline < today) {
    out.verdict = "expirado";
    out.score = Math.min(out.score, 15);
    if (!out.redFlags.some((f) => normText(f).includes("prazo"))) {
      out.redFlags.push(`Prazo encerrado em ${out.deadline.split("-").reverse().join("/")}`);
    }
  }
  if (out.verdict === "real" && (out.costType === "compra" || out.costType === "selecao" || out.costType === "sorteio")) {
    out.verdict = out.costType === "sorteio" ? "clickbait" : "condicional";
    out.score = Math.min(out.score, out.costType === "sorteio" ? 35 : 65);
  }
  if (out.verdict === "real" && /\b(sorteio|concorra|concorrer)\b/.test(text) && !/sem sorteio|nao ha sorteio|não há sorteio/.test(normText(out.evidence))) {
    out.verdict = "clickbait";
    out.score = Math.min(out.score, 35);
    out.redFlags.push("Mecânica de sorteio, não é entrega garantida");
  }
  if (out.verdict === "real" && /\b(assinatura|assinantes|assina|assinar)\b/.test(text)) {
    out.verdict = "condicional";
    out.score = Math.min(out.score, 60);
    out.redFlags.push("Exige assinatura");
  }
  if (
    out.verdict === "real" &&
    /(rede municipal|vulnerabilidade social|restrito a|somente para (alunos|estudantes|medicos|profissionais)|apenas para (alunos|estudantes|medicos))/.test(
      normText(`${out.requirements} ${out.description}`),
    )
  ) {
    out.verdict = "condicional";
    out.score = Math.min(out.score, 55);
    out.redFlags.push("Restrito a público fechado, não é para o público geral");
  }
  if (
    out.verdict === "real" &&
    /teste gratis/.test(text) &&
    /\b(app|aplicativo|plataforma|software|sistema)\b/.test(text)
  ) {
    out.verdict = "clickbait";
    out.score = Math.min(out.score, 30);
    out.redFlags.push("Trial de software, não é brinde");
  }
  if (out.verdict === "real" && out.score < 50) out.verdict = "condicional";
  out.score = Math.max(0, Math.min(100, out.score));
  return out;
}

async function sweep(ctx: Ctx): Promise<{ offers: (Classified & { candidate: Candidate })[]; searched: number }> {
  const today = todaySaoPaulo();
  const mesAno = monthYearPt();
  const ano = today.slice(0, 4);
  const settled = await Promise.allSettled(
    QUERIES(mesAno, ano).map((q) => ctx.tool.web_search(q, { language_code: "pt" })),
  );
  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  let searched = 0;
  for (const s of settled) {
    if (s.status !== "fulfilled") continue;
    const parsed = TOOL_WEB_SEARCH_RESULT_SCHEMA.safeParse(s.value.content);
    if (!parsed.success) continue;
    searched++;
    for (const r of parsed.data.results) {
      if (!r.url) continue;
      const key = urlKey(r.url);
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push({
        title: r.title,
        url: r.url,
        source: r.source ?? new URL(r.url).hostname,
        snippet: r.snippet ?? "",
      });
    }
  }
  if (searched === 0) throw new Error("A busca de ofertas falhou agora. Tente varrer de novo em instantes.");
  const capped = candidates.slice(0, 48);
  const chunks: { chunk: Candidate[]; offset: number }[] = [];
  for (let i = 0; i < capped.length; i += 12) chunks.push({ chunk: capped.slice(i, i + 12), offset: i });
  const classifiedArrays = await Promise.all(chunks.map((c) => classifyChunk(ctx, c.chunk, c.offset, today)));
  const offers: (Classified & { candidate: Candidate })[] = [];
  for (const item of classifiedArrays.flat()) {
    if (!item.isOffer) continue;
    // Sem link direto oficial da marca, não entra (blog/agregador fora).
    if (isAggregatorUrl(capped[item.sourceIndex]?.url ?? "")) continue;
    const candidate = capped[item.sourceIndex];
    if (!candidate) continue;
    offers.push({ ...applyGuardrails(item, today), candidate });
  }
  // Mesma campanha em vários agregadores: fica a fonte de maior score —
  // exceto expirado, que vence um "real" sem prazo (evidência mais específica).
  offers.sort((a, b) => {
    const ea = a.verdict === "expirado" ? 0 : 1;
    const eb = b.verdict === "expirado" ? 0 : 1;
    return ea - eb || b.score - a.score;
  });
  const deduped: typeof offers = [];
  for (const o of offers) {
    if (deduped.some((d) => sameCampaign(d, o))) continue;
    deduped.push(o);
  }
  return { offers: deduped, searched };
}

async function saveSweep(ctx: Ctx, found: (Classified & { candidate: Candidate })[]): Promise<void> {
  const db = ctx.db<typeof schema>();
  const now = new Date();
  const today = todaySaoPaulo();
  const existing = await db.select().from(schema.offers);
  for (const o of found) {
    const key = urlKey(o.candidate.url);
    const match =
      existing.find((e) => e.urlKey === key) ??
      existing.find((e) => e.origin === "varredura" && sameCampaign(e, o));
    const values = {
      urlKey: key,
      title: o.title.slice(0, 200),
      company: o.company.slice(0, 120),
      category: o.category,
      description: o.description.slice(0, 600),
      sourceUrl: o.candidate.url,
      sourceName: o.candidate.source.slice(0, 120),
      verdict: o.verdict,
      score: o.score,
      costType: o.costType,
      requirements: o.requirements.slice(0, 600),
      howTo: o.howTo.slice(0, 800),
      evidence: o.evidence.slice(0, 800),
      redFlags: JSON.stringify(o.redFlags.slice(0, 6)),
      deadline: o.deadline,
      region: o.region.slice(0, 120),
      lastSeenAt: now,
      checkedAt: now,
    };
    if (match && match.verdict === "expirado" && o.verdict === "real" && !o.deadline) {
      // Fonte nova sem prazo não ressuscita campanha já encerrada.
      await db
        .update(schema.offers)
        .set({ lastSeenAt: now, checkedAt: now })
        .where(eq(schema.offers.id, match.id));
    } else if (match) {
      await db.update(schema.offers).set(values).where(eq(schema.offers.id, match.id));
      Object.assign(match, values);
    } else {
      const [inserted] = await db
        .insert(schema.offers)
        .values({ ...values, userState: "novo", origin: "varredura", firstSeenAt: now })
        .returning();
      if (inserted) existing.push(inserted);
    }
  }
  // Rechecagem das linhas já salvas: prazo vencido sai da fila, e os
  // guardrails valem também para o que esta varredura não reencontrou.
  const all = await db.select().from(schema.offers);
  for (const row of all) {
    if (row.origin !== "varredura") continue;
    if (row.deadline && row.deadline < today && row.verdict !== "expirado") {
      row.verdict = "expirado";
      row.score = Math.min(row.score, 15);
      await db
        .update(schema.offers)
        .set({ verdict: row.verdict, score: row.score })
        .where(eq(schema.offers.id, row.id));
    } else if (
      row.verdict === "real" &&
      /teste gratis/.test(normText(`${row.title} ${row.description}`)) &&
      /\b(app|aplicativo|plataforma|software|sistema)\b/.test(normText(`${row.title} ${row.description}`))
    ) {
      row.verdict = "clickbait";
      row.score = Math.min(row.score, 30);
      await db
        .update(schema.offers)
        .set({ verdict: row.verdict, score: row.score })
        .where(eq(schema.offers.id, row.id));
    } else if (
      row.verdict === "real" &&
      (/\b(assinatura|assinantes|assina|assinar)\b/.test(normText(`${row.title} ${row.description} ${row.requirements}`)) ||
        /(rede municipal|vulnerabilidade social|restrito a|somente para (alunos|estudantes|medicos|profissionais)|apenas para (alunos|estudantes|medicos))/.test(
          normText(`${row.requirements} ${row.description}`),
        ))
    ) {
      row.verdict = "condicional";
      row.score = Math.min(row.score, 55);
      await db
        .update(schema.offers)
        .set({ verdict: row.verdict, score: row.score })
        .where(eq(schema.offers.id, row.id));
    }
  }
  // Fusão: mesma campanha salva por fontes diferentes vira uma linha só
  // (fica a de maior score, ou a que o usuário já marcou).
  const varredura = all.filter((r) => r.origin === "varredura");
  const removed = new Set<number>();
  for (let i = 0; i < varredura.length; i++) {
    const a = varredura[i];
    if (!a || removed.has(a.id)) continue;
    for (let j = i + 1; j < varredura.length; j++) {
      const b = varredura[j];
      if (!b || removed.has(b.id) || !sameCampaign(a, b)) continue;
      const keepA =
        a.userState !== "novo" ||
        (b.userState === "novo" &&
          ((a.verdict === "expirado" && b.verdict !== "expirado") ||
            (a.verdict === b.verdict && a.score >= b.score) ||
            (b.verdict !== "expirado" && a.score >= b.score)));
      const drop = keepA ? b : a;
      removed.add(drop.id);
      await db.delete(schema.offers).where(eq(schema.offers.id, drop.id));
      if (!keepA) break;
    }
  }
  // Poda: filtradas antigas e não tocadas pelo usuário.
  const cutoff = new Date(now.getTime() - 60 * 24 * 3600 * 1000);
  const stale = all.filter(
    (r) => r.lastSeenAt < cutoff && r.userState === "novo" && (r.verdict === "expirado" || r.verdict === "clickbait"),
  );
  for (const row of stale) {
    await db.delete(schema.offers).where(eq(schema.offers.id, row.id));
  }
}

export const Actions = {
  listOffers: defineAction({
    description: "Lista as ofertas de amostras e brindes encontradas, com veredito anti-click-bait, score e estado do usuário.",
    request: z.object({}),
    response: z.object({ offers: z.array(offerOut), status: refreshStatusSchema }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.offers)
        .orderBy(desc(schema.offers.score), asc(schema.offers.deadline));
      return { offers: rows.map(toOut), status: await refreshStatus(ctx, REFRESH_KEY) };
    },
  }),

  refreshOffers: defineAction({
    description:
      "Varre a web por empresas distribuindo amostras e brindes grátis no Brasil, classifica cada oferta (real, condicional, click-bait ou expirada) e atualiza a lista.",
    request: z.object({}),
    response: z.object({
      status: refreshStatusSchema,
      found: z.number(),
      real: z.number(),
      filtered: z.number(),
    }),
    async handler(ctx) {
      let found = 0;
      let real = 0;
      let filtered = 0;
      const status = await refreshData(ctx, REFRESH_KEY, {
        label: "ofertas",
        timeoutMs: 300_000,
        isEmpty: () => false,
        fetch: async () => {
          const result = await sweep(ctx);
          found = result.offers.length;
          real = result.offers.filter((o) => o.verdict === "real").length;
          filtered = result.offers.filter((o) => o.verdict === "clickbait" || o.verdict === "expirado").length;
          return result.offers;
        },
        save: async (offers) => {
          await saveSweep(ctx, offers);
        },
      });
      ctx.invalidateQueries();
      return { status, found, real, filtered };
    },
  }),

  setUserState: defineAction({
    description: "Marca uma oferta como salva, já pega, descartada ou volta para nova.",
    request: z.object({
      id: z.number().int().positive(),
      state: z.enum(schema.USER_STATES),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.update(schema.offers).set({ userState: args.state }).where(eq(schema.offers.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addOffer: defineAction({
    description: "Adiciona manualmente uma oferta que o usuário encontrou, marcada como não verificada.",
    request: z.object({
      title: z.string().trim().min(3, "Dê um nome para a oferta.").max(200),
      company: z.string().trim().min(2, "Informe a empresa.").max(120),
      url: z
        .string()
        .trim()
        .max(1000)
        .refine((u) => /^https?:\/\/\S+$/.test(u), "Cole um link válido, começando com http."),
      category: z.enum(schema.CATEGORIES),
      note: z.string().trim().max(600).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const key = urlKey(args.url);
      const existing = await db.select().from(schema.offers).where(eq(schema.offers.urlKey, key));
      if (existing[0]) return { id: existing[0].id };
      let host = args.url;
      try {
        host = new URL(args.url).hostname;
      } catch {
        host = args.url;
      }
      const [inserted] = await db
        .insert(schema.offers)
        .values({
          urlKey: key,
          title: args.title,
          company: args.company,
          category: args.category,
          description: args.note || "Oferta adicionada manualmente.",
          sourceUrl: args.url,
          sourceName: host,
          verdict: "nao_verificado",
          score: 0,
          costType: "desconhecido",
          requirements: "Não informado",
          howTo: "Confira as regras no link da oferta antes de informar seus dados.",
          evidence: "Adicionada por você; ainda não passou pela verificação da varredura.",
          redFlags: JSON.stringify([]),
          deadline: null,
          region: "Não informado",
          userState: "salvo",
          origin: "manual",
          firstSeenAt: now,
          lastSeenAt: now,
          checkedAt: now,
        })
        .returning();
      if (!inserted) throw new Error("Não consegui salvar a oferta.");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  deleteOffer: defineAction({
    description: "Remove uma oferta adicionada manualmente.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.offers).where(eq(schema.offers.id, args.id));
      if (rows[0]?.origin === "manual") {
        await db.delete(schema.offers).where(eq(schema.offers.id, args.id));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
