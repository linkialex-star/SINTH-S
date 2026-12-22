// Actions for the comic-strip timeline.
//
// Conversations Alex sends become comic episodes organized by date. Privacy
// is enforced here, server-side, before anything is stored: real speaker
// names are replaced by generic recurring characters (O ADM, O Confuso,
// A Animada, ...), and phone numbers, e-mails, @handles and links are
// scrubbed from every text field. Panel illustrations live in ctx.blobs;
// generated ones always depict the generic cast, never real people.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, eq, isNull } from "drizzle-orm";
import * as schema from "./schema";

/* ------------------------------- the cast ------------------------------- */

const CAST = [
  {
    name: "O ADM",
    look: "a cheerful chubby cartoon man in a black hoodie with one small teal square patch and round glasses, holding a smartphone like a scepter",
  },
  {
    name: "O Confuso",
    look: "a tall skinny cartoon man in a white beanie with one small blue square patch with a permanently puzzled expression",
  },
  {
    name: "A Animada",
    look: "a cartoon woman with big curly hair and a black jacket with one small teal square patch, huge grin, party energy",
  },
  {
    name: "O Filósofo",
    look: "a calm cartoon man in a white sweater with one small violet square patch holding a coffee mug, thoughtful half-smile",
  },
  {
    name: "A Sarcástica",
    look: "a cartoon woman with a black bob haircut, one eyebrow raised, arms crossed",
  },
  {
    name: "O Empolgado",
    look: "an excitable cartoon man in a black cap with one small blue square patch, arms always in the air, starry eyes",
  },
  {
    name: "O Sumido",
    look: "a sleepy cartoon man in pajamas peeking in from a doorway",
  },
  {
    name: "A Dramática",
    look: "a theatrical cartoon woman with a black scarf with one small violet square patch, hand pressed to her forehead",
  },
] as const;

const CAST_NAMES = new Set<string>(CAST.map((c) => c.name));

function castLook(name: string): string {
  return CAST.find((c) => c.name === name)?.look ?? "a generic cartoon character";
}

/* ----------------------------- anonymization ---------------------------- */

interface Line {
  speaker: string; // "" = narration
  text: string;
}

const SYSTEM_NOISE =
  /(entrou no grupo|entrou neste grupo|entrou usando|saiu do grupo|saiu\.?$|foi adicionado|deseja entrar|fixou uma mensagem|mudou a descrição|mudou a imagem|mudou as configurações|criptografia de ponta a ponta|mensagens temporárias|redefiniu o link|autorização de admins|membros da comunidade|mudou de número)/i;

function scrubPii(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, "[link oculto]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[e-mail oculto]")
    .replace(/@[\w.]{2,}/g, "[@ oculto]")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, (match) =>
      match.replace(/\D/g, "").length >= 8 ? "[número oculto]" : match,
    );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Parses a pasted chat ("Nome: mensagem" per line, WhatsApp exports too)
 *  into anonymized lines with generic character names. */
function anonymizeScript(body: string): {
  lines: Line[];
  cast: string[];
  scrubNames: (text: string) => string;
} {
  const raw: Line[] = [];
  for (const rawLine of body.split("\n")) {
    const line = rawLine
      .replace(/^\[[^\]]*\]\s*/, "")
      .replace(
        /^\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*[-–]\s*/,
        "",
      )
      .trim();
    if (!line || SYSTEM_NOISE.test(line)) continue;
    const match = line.match(/^([^:]{1,60}):\s*(.*)$/);
    if (match?.[1] && !match[1].includes("http") && match[2] !== undefined) {
      const text = match[2].trim();
      if (!text || /^mensagem apagada$/i.test(text)) continue;
      raw.push({
        speaker: match[1].trim(),
        text: /^<mídia oculta>$/i.test(text) ? "(mídia oculta)" : text,
      });
    } else if (raw.length > 0 && raw[raw.length - 1]?.speaker) {
      const last = raw[raw.length - 1];
      if (last) last.text += `\n${line}`;
    } else {
      raw.push({ speaker: "", text: line });
    }
  }

  // Map each real speaker to a generic character, in order of appearance.
  // Speakers already using a cast name keep it (editing an episode).
  const mapping = new Map<string, string>();
  const used = new Set<string>();
  for (const line of raw) {
    if (!line.speaker || mapping.has(line.speaker)) continue;
    if (CAST_NAMES.has(line.speaker)) {
      mapping.set(line.speaker, line.speaker);
      used.add(line.speaker);
    }
  }
  for (const line of raw) {
    if (!line.speaker || mapping.has(line.speaker)) continue;
    const next = CAST.find((c) => !used.has(c.name)) ?? CAST[CAST.length - 1];
    const name = next?.name ?? "O Confuso";
    mapping.set(line.speaker, name);
    used.add(name);
  }

  const replaceNames = (text: string): string => {
    let out = scrubPii(text);
    for (const [real, generic] of mapping) {
      if (real === generic) continue;
      out = out.replace(new RegExp(escapeRegExp(real), "gi"), generic);
      const first = real.split(/\s+/)[0] ?? "";
      if (first.length >= 3 && !CAST_NAMES.has(first)) {
        out = out.replace(
          new RegExp(`\\b${escapeRegExp(first)}\\b`, "gi"),
          generic,
        );
      }
    }
    return out;
  };

  const lines = raw.map((line) => ({
    speaker: line.speaker ? (mapping.get(line.speaker) ?? "O Confuso") : "",
    text: replaceNames(line.text),
  }));
  const cast: string[] = [];
  for (const line of lines) {
    if (line.speaker && !cast.includes(line.speaker)) cast.push(line.speaker);
  }
  return { lines, cast, scrubNames: replaceNames };
}

function scriptText(lines: Line[]): string {
  return lines
    .map((line) => (line.speaker ? `${line.speaker}: ${line.text}` : line.text))
    .join("\n");
}

/* -------------------------------- panels -------------------------------- */

interface PanelSpec {
  caption: string;
  dialogue: Line[];
  scene: string;
  imageBlobKey?: string | null;
}

/** Splits anonymized lines into comic panels of up to 3 balloons. */
function chunkPanels(lines: Line[]): PanelSpec[] {
  const panels: PanelSpec[] = [];
  let current: Line[] = [];
  let chars = 0;
  const flush = () => {
    if (current.length === 0) return;
    const narration = current.find((l) => !l.speaker);
    panels.push({
      caption: narration && current.length > 1 ? narration.text : "",
      dialogue: current.filter((l) => l !== narration || current.length === 1),
      scene: "",
    });
    current = [];
    chars = 0;
  };
  for (const line of lines) {
    if (
      current.length >= 3 ||
      (current.length > 0 && chars + line.text.length > 260)
    ) {
      flush();
    }
    current.push(line);
    chars += line.text.length;
  }
  flush();
  return panels.length > 0
    ? panels
    : [{ caption: "", dialogue: [], scene: "" }];
}

async function syncPanels(
  ctx: Ctx,
  conversationId: number,
  specs: PanelSpec[],
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const existing = await db
    .select()
    .from(schema.panels)
    .where(eq(schema.panels.conversationId, conversationId))
    .orderBy(asc(schema.panels.position), asc(schema.panels.id));
  for (const [index, spec] of specs.entries()) {
    const prev = existing[index];
    const values = {
      conversationId,
      position: index,
      caption: spec.caption,
      dialogue: JSON.stringify(spec.dialogue),
      scene: spec.scene,
      updatedAt: new Date(),
    };
    if (prev) {
      await db
        .update(schema.panels)
        .set(
          spec.imageBlobKey !== undefined
            ? { ...values, imageBlobKey: spec.imageBlobKey }
            : values,
        )
        .where(eq(schema.panels.id, prev.id));
    } else {
      await db
        .insert(schema.panels)
        .values({ ...values, imageBlobKey: spec.imageBlobKey ?? null });
    }
  }
  for (const extra of existing.slice(specs.length)) {
    await db.delete(schema.panels).where(eq(schema.panels.id, extra.id));
    if (extra.imageBlobKey) await deleteBlobIfUnreferenced(ctx, extra.imageBlobKey);
  }
}

async function deleteBlobIfUnreferenced(ctx: Ctx, key: string): Promise<void> {
  const db = ctx.db<typeof schema>();
  const panelRef = await db
    .select({ id: schema.panels.id })
    .from(schema.panels)
    .where(eq(schema.panels.imageBlobKey, key))
    .limit(1);
  const convRef = await db
    .select({ id: schema.conversations.id })
    .from(schema.conversations)
    .where(eq(schema.conversations.imageBlobKey, key))
    .limit(1);
  if (panelRef.length === 0 && convRef.length === 0) {
    await ctx.blobs.delete(key).catch(() => undefined);
  }
}

/* ------------------------------ image gen ------------------------------- */

/** Keeps image prompts depictable: the dialogue stays as written, but the
 *  scene description sent to the image model swaps phrases it would refuse
 *  or render inappropriately for safe visual equivalents. */
function scrubSceneForImage(text: string): string {
  return text
    .replace(/pró-?suicida|suicida/gi, "gigante e perigoso")
    .replace(/nu artístico/gi, "desenho de modelo em pose clássica de pintura, totalmente vestida")
    .replace(/foto da calcinha|fotos que saíam[^.]*/gi, "mensagens fora do assunto")
    .replace(/cagaram no pote/gi, "fizeram uma nojeira no pote")
    .replace(/fezes de puríssima qualidade/gi, "uma nojeira de puríssima qualidade")
    .replace(/cagaço remunerado/gi, "pausa remunerada no banheiro")
    .replace(/entupindo o vaso|entupimento diário/gi, "entupindo o encanamento");
}

async function generatePanelImage(ctx: Ctx, panelId: number): Promise<void> {
  const db = ctx.db<typeof schema>();
  const [panel] = await db
    .select()
    .from(schema.panels)
    .where(eq(schema.panels.id, panelId))
    .limit(1);
  if (!panel) throw new Error("Quadro não encontrado.");
  const dialogue = JSON.parse(panel.dialogue) as Line[];
  const speakers = [...new Set(dialogue.map((l) => l.speaker).filter(Boolean))];
  const castDescription = speakers
    .map((name) => `${name}: ${castLook(name)}`)
    .join("; ");
  const scene = scrubSceneForImage(
    panel.scene ||
      `the characters acting out this funny exchange as a visual gag, in the setting it implies: ${dialogue
        .map((l) => l.text)
        .join(" / ")
        .slice(0, 300)}`,
  );
  const prompt = [
    "Single comic-strip panel, Brazilian humor comic style in the Sinth editorial system:",
    "bold black ink on white, halftone dot shading, mostly monochrome with only tiny",
    "teal, blue or violet square accents, lots of empty white space.",
    `Characters (generic, invented, recurring cast): ${castDescription || "generic cartoon friends"}.`,
    `Scene: ${scene}`,
    "Exaggerated funny expressions, visual gag, landscape composition.",
    "Absolutely no text, no words, no letters, no speech bubbles, no watermark,",
    "no real or identifiable people.",
  ].join(" ");
  let media;
  try {
    media = await ctx.tool.generate_media(prompt, { orientation: "landscape" });
  } catch {
    throw new Error("Não consegui gerar a ilustração agora. Tente de novo em instantes.");
  }
  const oldKey = panel.imageBlobKey;
  await db
    .update(schema.panels)
    .set({ imageBlobKey: media.blobKey, updatedAt: new Date() })
    .where(eq(schema.panels.id, panelId));
  if (oldKey && oldKey !== media.blobKey) {
    await deleteBlobIfUnreferenced(ctx, oldKey);
  }
}

/* --------------------------- curated episodes --------------------------- */
// The three episodes Alex already had in the timeline, rewritten as comics
// with generic characters. Applied once by prepareComicEpisodes to the
// matching existing rows; nothing new is invented beyond them.

interface CuratedEpisode {
  date: string;
  titleFragment: string;
  title: string;
  tags: string;
  highlight: string;
  panels: PanelSpec[];
  reuseImageAt: number;
}

const CURATED: CuratedEpisode[] = [
  {
    date: "2024-10-31",
    titleFragment: "nascimento do grupo",
    title: "Não espere muita coisa (ou nada): o nascimento do grupo",
    tags: "grupo, estreia, asneira",
    highlight:
      "— Que grupo é esse?\n— Eu criei, pra jogar conversa fora. Falar asneira.\n— Por mim de boa, sou bom em falar asneira. Mas de onde tirou meu número?\n— Usei uma comunidade desativada, esquecida no limbo. Contamos com seu potencial 🙏✅ Não nos decepcione.",
    reuseImageAt: 1,
    panels: [
      {
        caption: "31 de outubro. Um grupo novo surge do nada…",
        dialogue: [
          { speaker: "O Confuso", text: "Que grupo é esse?" },
          { speaker: "O ADM", text: "Eu criei, pra jogar conversa fora." },
          { speaker: "O ADM", text: "Falar asneira." },
        ],
        scene:
          "O ADM proudly opens a giant smartphone-shaped door like a grand entrance while O Confuso peeks in from outside, scratching his head",
      },
      {
        caption: "",
        dialogue: [
          { speaker: "O Confuso", text: "Por mim de boa, sou bom em falar asneira." },
          { speaker: "O Confuso", text: "Mas de onde tirou meu número?" },
          {
            speaker: "O ADM",
            text: "Eu usei uma comunidade que estava desativada, esquecida no limbo.",
          },
        ],
        scene:
          "a crowd of dizzy cartoon friends being pulled by a rope out of a swirling foggy cloud labeled by emptiness into a glowing smartphone door, one of them holding a phone with a worried face",
      },
      {
        caption: "",
        dialogue: [
          { speaker: "O ADM", text: "Contamos com seu potencial 🙏✅" },
          { speaker: "O ADM", text: "Não nos decepcione." },
          {
            speaker: "O Filósofo",
            text: "Não esperamos muitas coisas, mas muitas coisas nos esperam.",
          },
        ],
        scene:
          "O ADM pointing heroically at the group like a coach before a final, O Filósofo sipping coffee with a knowing smile, everyone else sweating",
      },
      {
        caption: "O ADM tinha outros planos.",
        dialogue: [
          {
            speaker: "O ADM",
            text: "O único ADM sou eu por enquanto, eu vou me ocupar. Enquanto isso, se virem.",
          },
          { speaker: "O Confuso", text: "Tem vaga pro administrativo?" },
          { speaker: "O ADM", text: "Tem, me chama no pv." },
          { speaker: "O Confuso", text: "Era brinks. Moh trampo." },
        ],
        scene:
          "O ADM walking away with sunglasses and a tiny suitcase waving goodbye, O Confuso holding a blank paper sheet like a resume, then shrugging",
      },
      {
        caption: "",
        dialogue: [
          { speaker: "O Empolgado", text: "Wel.come, pessoas!" },
          { speaker: "O Confuso", text: "E esse wel, que come todo mundo?" },
          { speaker: "A Animada", text: "Tenkiu!" },
          { speaker: "O Empolgado", text: "Né. Absurdo. Parece o Majin Boo." },
        ],
        scene:
          "O Empolgado bursting through the door with arms in the air next to a round pink blob monster happily munching a welcome mat, A Animada laughing, O Confuso alarmed",
      },
    ],
  },
  {
    date: "2024-11-01",
    titleFragment: "Sexta-cheira",
    title: "Sexta-cheira: cerveja bonita e mulher gelada",
    tags: "grupo, sexta",
    highlight: "Hoje é sexta-cheira: dia de cerveja bonita e mulher gelada 👹👍",
    reuseImageAt: 1,
    panels: [
      {
        caption: "Sexta-feira no grupo…",
        dialogue: [
          { speaker: "A Animada", text: "Se tá na internet, é verdade sim." },
          { speaker: "O Filósofo", text: "Festa estranha com gente esquisita." },
        ],
        scene:
          "A Animada showing her phone screen triumphantly to the group while O Filósofo watches the chaos around them with a calm coffee sip",
      },
      {
        caption: "",
        dialogue: [
          { speaker: "O Empolgado", text: "Hoje é sexta-cheira!" },
          { speaker: "O Empolgado", text: "Dia de cerveja bonita e mulher gelada 👹👍" },
        ],
        scene:
          "O Empolgado celebrating next to a giant smiling beer bottle wearing sunglasses and a shivering frozen glass character covered in ice",
      },
      {
        caption: "Enquanto isso, na casa do vizinho…",
        dialogue: [
          { speaker: "O Confuso", text: "Melhor dia da semana!" },
          {
            speaker: "O Confuso",
            text: "🎶 “Não tenho namorada ainda não, por isso nasce cabelo na minha mão” 🕺🏾",
          },
          { speaker: "O Confuso", text: "A música que o vizinho tá ouvindo kkkkkkk" },
        ],
        scene:
          "musical notes and sound waves blasting through a wall, O Confuso dancing and singing along with a broom as microphone, a hairy cartoon hand as visual gag",
      },
      {
        caption: "",
        dialogue: [
          { speaker: "A Animada", text: "Não aguento mais birita." },
          { speaker: "O Confuso", text: "O que é isso?" },
          { speaker: "A Animada", text: "A música do Legião, uai." },
          { speaker: "O Confuso", text: "Aaaaa." },
          { speaker: "A Animada", text: "KKKKKKKKKKKKK" },
        ],
        scene:
          "A Animada collapsed laughing on a couch next to a vinyl record player, O Confuso with a sudden realization lightbulb over his head",
      },
    ],
  },
  {
    date: "2025-05-14",
    titleFragment: "Pesquisei uns sintomas",
    title: "Pesquisei uns sintomas…",
    tags: "grupo, pérola",
    highlight:
      "Uma vez pesquisei uns sintomas e podia ser apenas um mal-estar, uma gravidez ou um câncer.",
    reuseImageAt: 2,
    panels: [
      {
        caption: "Um mal-estar qualquer, num dia qualquer…",
        dialogue: [
          { speaker: "O Empolgado", text: "Uma vez pesquisei uns sintomas…" },
        ],
        scene:
          "O Empolgado with a tiny headache bandage on his forehead sitting at a desk, about to type on a laptop, innocent and calm",
      },
      {
        caption: "A internet respondeu.",
        dialogue: [
          { speaker: "O Empolgado", text: "Podia ser apenas um mal-estar…" },
        ],
        scene:
          "three escalating thought bubbles over a worried cartoon man at a computer: a small band-aid, a baby rattle, and a dramatic skull with viruses",
      },
      {
        caption: "Nunca pesquise sintomas.",
        dialogue: [
          { speaker: "O Empolgado", text: "…uma gravidez ou um câncer." },
        ],
        scene:
          "a panicking cartoon man sweating buckets in front of a computer, surrounded by huge thought clouds with a skull, a flaming thermometer and bandages",
      },
    ],
  },
];

/* --------------------------- collection refine -------------------------- */
// Idempotent repair pass over the whole collection: episodes without panels
// get them (curated script when one matches, anonymized chunking otherwise),
// any real name left in body/participants/highlight is anonymized away,
// date-led captions lose the date (the interface is narrative-only now), and
// every panel still missing art gets illustrated, a few at a time.

async function generateMissingArt(
  ctx: Ctx,
  panelIds: number[],
): Promise<{ generated: number; failed: number }> {
  let generated = 0;
  let failed = 0;
  let cursor = 0;
  async function worker() {
    while (cursor < panelIds.length) {
      const panelId = panelIds[cursor++];
      if (panelId === undefined) return;
      try {
        await generatePanelImage(ctx, panelId);
        generated++;
      } catch {
        failed++;
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(4, panelIds.length) }, () => worker()),
  );
  return { generated, failed };
}

function bodySpeakers(body: string): string[] {
  const speakers: string[] = [];
  for (const line of body.split("\n")) {
    const match = line.match(/^([^:]{1,60}):\s/);
    if (match?.[1] && !match[1].includes("http")) speakers.push(match[1].trim());
  }
  return speakers;
}

async function refineCollection(
  ctx: Ctx,
): Promise<{ prepared: number; generated: number; remaining: number }> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.conversations)
    .orderBy(asc(schema.conversations.id));
  let prepared = 0;

  for (const row of rows) {
    let panelRows = await db
      .select()
      .from(schema.panels)
      .where(eq(schema.panels.conversationId, row.id))
      .orderBy(asc(schema.panels.position), asc(schema.panels.id));

    const participants = row.participants
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean);
    const hasRealNames =
      bodySpeakers(row.body).some((name) => !CAST_NAMES.has(name)) ||
      participants.some((name) => !CAST_NAMES.has(name));

    if (panelRows.length === 0) {
      const curated = CURATED.find(
        (episode) =>
          episode.date === row.date && row.title.includes(episode.titleFragment),
      );
      if (curated) {
        const lines = curated.panels.flatMap((panel) => panel.dialogue);
        const cast: string[] = [];
        for (const line of lines) {
          if (line.speaker && !cast.includes(line.speaker)) cast.push(line.speaker);
        }
        await db
          .update(schema.conversations)
          .set({
            title: curated.title,
            participants: cast.join(", "),
            tags: curated.tags,
            body: scriptText(lines),
            highlight: curated.highlight,
            updatedAt: new Date(),
          })
          .where(eq(schema.conversations.id, row.id));
        await syncPanels(
          ctx,
          row.id,
          curated.panels.map((panel, index) => ({
            ...panel,
            imageBlobKey: index === curated.reuseImageAt ? row.imageBlobKey : null,
          })),
        );
      } else {
        const { lines, cast, scrubNames } = anonymizeScript(row.body);
        await db
          .update(schema.conversations)
          .set({
            title: scrubNames(row.title),
            participants: cast.join(", "),
            body: scriptText(lines),
            highlight: scrubNames(row.highlight),
            updatedAt: new Date(),
          })
          .where(eq(schema.conversations.id, row.id));
        const specs = chunkPanels(lines);
        const last = specs[specs.length - 1];
        if (row.imageBlobKey && last) last.imageBlobKey = row.imageBlobKey;
        await syncPanels(ctx, row.id, specs);
      }
      prepared++;
      panelRows = await db
        .select()
        .from(schema.panels)
        .where(eq(schema.panels.conversationId, row.id))
        .orderBy(asc(schema.panels.position), asc(schema.panels.id));
    } else if (hasRealNames) {
      const { lines, cast, scrubNames } = anonymizeScript(row.body);
      await db
        .update(schema.conversations)
        .set({
          title: scrubNames(row.title),
          participants: cast.join(", "),
          body: scriptText(lines),
          highlight: scrubNames(row.highlight),
          updatedAt: new Date(),
        })
        .where(eq(schema.conversations.id, row.id));
      await syncPanels(ctx, row.id, chunkPanels(lines));
      prepared++;
      panelRows = await db
        .select()
        .from(schema.panels)
        .where(eq(schema.panels.conversationId, row.id))
        .orderBy(asc(schema.panels.position), asc(schema.panels.id));
    }

    for (const panel of panelRows) {
      const caption = panel.caption
        .replace(/^\d{1,2} de [a-zà-ÿ]+\.\s*/i, "")
        .replace(/^\d{1,2}\/\d{1,2}(\/\d{2,4})?[.:]?\s*/, "");
      const dialogue = JSON.parse(panel.dialogue) as Line[];
      const dialogueHasRealNames = dialogue.some(
        (line) => line.speaker && !CAST_NAMES.has(line.speaker),
      );
      if (caption !== panel.caption || dialogueHasRealNames) {
        const { lines } = anonymizeScript(scriptText(dialogue));
        await db
          .update(schema.panels)
          .set({
            caption,
            dialogue: JSON.stringify(dialogueHasRealNames ? lines : dialogue),
            updatedAt: new Date(),
          })
          .where(eq(schema.panels.id, panel.id));
      }
    }
  }

  const missing = await db
    .select({ id: schema.panels.id })
    .from(schema.panels)
    .where(isNull(schema.panels.imageBlobKey))
    .orderBy(asc(schema.panels.conversationId), asc(schema.panels.position));
  const { generated, failed } = await generateMissingArt(
    ctx,
    missing.map((panel) => panel.id),
  );
  ctx.invalidateQueries();
  return { prepared, generated, remaining: failed };
}

/* -------------------------------- shapes -------------------------------- */

const panelShape = z.object({
  id: z.number(),
  position: z.number(),
  caption: z.string(),
  dialogue: z.array(z.object({ speaker: z.string(), text: z.string() })),
  imageUrl: z.string().nullable(),
});

const conversationShape = z.object({
  id: z.number(),
  date: z.string(),
  title: z.string(),
  participants: z.string(),
  tags: z.string(),
  body: z.string(),
  highlight: z.string(),
  panels: z.array(panelShape),
});

type ConversationShape = z.infer<typeof conversationShape>;

async function toShape(
  ctx: Ctx,
  row: typeof schema.conversations.$inferSelect,
): Promise<ConversationShape> {
  const db = ctx.db<typeof schema>();
  const panelRows = await db
    .select()
    .from(schema.panels)
    .where(eq(schema.panels.conversationId, row.id))
    .orderBy(asc(schema.panels.position), asc(schema.panels.id));
  return {
    id: row.id,
    date: row.date,
    title: row.title,
    participants: row.participants,
    tags: row.tags,
    body: row.body,
    highlight: row.highlight,
    panels: await Promise.all(
      panelRows.map(async (panel) => ({
        id: panel.id,
        position: panel.position,
        caption: panel.caption,
        dialogue: JSON.parse(panel.dialogue) as Line[],
        imageUrl: panel.imageBlobKey
          ? await ctx.blobs.getUrl(panel.imageBlobKey)
          : null,
      })),
    ),
  };
}

async function getRow(ctx: Ctx, id: number) {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.conversations)
    .where(eq(schema.conversations.id, id))
    .limit(1);
  if (!row) throw new Error("Episódio não encontrado — ele pode já ter sido excluído.");
  return row;
}

const fieldsShape = {
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data da conversa."),
  title: z.string().trim().min(1, "Dê um título pro episódio.").max(160),
  tags: z.string().trim().max(300).default(""),
  body: z.string().max(20000).default(""),
  highlight: z.string().trim().max(1000).default(""),
};

const okResponse = z.object({ ok: z.literal(true) });

export const Actions = {
  listConversations: defineAction({
    description:
      "Lists every comic episode in reading order, with its panels, anonymized dialogue and illustration URLs.",
    request: z.object({}),
    response: z.object({ conversations: z.array(conversationShape) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.conversations)
        .orderBy(asc(schema.conversations.date), asc(schema.conversations.id));
      return {
        conversations: await Promise.all(rows.map((row) => toShape(ctx, row))),
      };
    },
  }),

  addConversation: defineAction({
    description:
      "Turns a pasted conversation into an anonymized comic episode: real names become generic characters, personal data is scrubbed, and the dialogue is split into panels.",
    request: z.object(fieldsShape),
    response: z.object({ conversation: conversationShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { lines, cast, scrubNames } = anonymizeScript(args.body);
      const [inserted] = await db
        .insert(schema.conversations)
        .values({
          date: args.date,
          title: scrubNames(args.title),
          participants: cast.join(", "),
          tags: scrubNames(args.tags),
          body: scriptText(lines),
          highlight: scrubNames(args.highlight),
          updatedAt: new Date(),
        })
        .returning();
      if (!inserted) throw new Error("Não consegui salvar o episódio. Tente de novo.");
      await syncPanels(ctx, inserted.id, chunkPanels(lines));
      ctx.invalidateQueries();
      return { conversation: await toShape(ctx, inserted) };
    },
  }),

  updateConversation: defineAction({
    description:
      "Edits an episode's date, title, tags, dialogue and highlight, re-anonymizing and re-splitting panels while keeping panel illustrations by position.",
    request: z.object({ id: z.number().int().positive(), ...fieldsShape }),
    response: z.object({ conversation: conversationShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await getRow(ctx, args.id);
      const { lines, cast, scrubNames } = anonymizeScript(args.body);
      const [updated] = await db
        .update(schema.conversations)
        .set({
          date: args.date,
          title: scrubNames(args.title),
          participants: cast.join(", "),
          tags: scrubNames(args.tags),
          body: scriptText(lines),
          highlight: scrubNames(args.highlight),
          updatedAt: new Date(),
        })
        .where(eq(schema.conversations.id, args.id))
        .returning();
      if (!updated) throw new Error("Não consegui salvar as alterações. Tente de novo.");
      await syncPanels(ctx, args.id, chunkPanels(lines));
      ctx.invalidateQueries();
      return { conversation: await toShape(ctx, updated) };
    },
  }),

  deleteConversation: defineAction({
    description: "Permanently deletes one comic episode, its panels and their illustrations.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const row = await getRow(ctx, args.id);
      const panelRows = await db
        .select()
        .from(schema.panels)
        .where(eq(schema.panels.conversationId, args.id));
      await db.delete(schema.panels).where(eq(schema.panels.conversationId, args.id));
      await db.delete(schema.conversations).where(eq(schema.conversations.id, args.id));
      const keys = new Set(
        [...panelRows.map((p) => p.imageBlobKey), row.imageBlobKey].filter(
          (key): key is string => Boolean(key),
        ),
      );
      for (const key of keys) await deleteBlobIfUnreferenced(ctx, key);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  generatePanelImage: defineAction({
    description:
      "Generates a comic illustration for one panel, depicting the generic cast in that panel's scene.",
    request: z.object({ panelId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await generatePanelImage(ctx, args.panelId);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  generateEpisodeImages: defineAction({
    description:
      "Generates illustrations for every panel of an episode that doesn't have one yet (up to 8 per call).",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ generated: z.number(), remaining: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await getRow(ctx, args.id);
      const missing = await db
        .select()
        .from(schema.panels)
        .where(eq(schema.panels.conversationId, args.id))
        .orderBy(asc(schema.panels.position));
      const todo = missing.filter((p) => !p.imageBlobKey);
      const { generated, failed } = await generateMissingArt(
        ctx,
        todo.slice(0, 12).map((panel) => panel.id),
      );
      ctx.invalidateQueries();
      return { generated, remaining: todo.length - generated + failed };
    },
  }),

  uploadPanelImage: defineAction({
    description: "Attaches an image file Alex picked as one panel's illustration.",
    request: z.object({
      panelId: z.number().int().positive(),
      dataBase64: z.string().min(1).max(12_000_000),
      mimeType: z.string().max(64),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const allowed = ["image/png", "image/jpeg", "image/webp", "image/gif"];
      if (!allowed.includes(args.mimeType)) {
        throw new Error("Esse arquivo não é uma imagem que eu consigo guardar (use PNG, JPG, WEBP ou GIF).");
      }
      const db = ctx.db<typeof schema>();
      const [panel] = await db
        .select()
        .from(schema.panels)
        .where(eq(schema.panels.id, args.panelId))
        .limit(1);
      if (!panel) throw new Error("Quadro não encontrado.");
      const binary = atob(args.dataBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const key = `panels/${args.panelId}-${Date.now()}`;
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });
      const oldKey = panel.imageBlobKey;
      await db
        .update(schema.panels)
        .set({ imageBlobKey: key, updatedAt: new Date() })
        .where(eq(schema.panels.id, args.panelId));
      if (oldKey && oldKey !== key) await deleteBlobIfUnreferenced(ctx, oldKey);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  removePanelImage: defineAction({
    description: "Removes the illustration from one panel, keeping the panel itself.",
    request: z.object({ panelId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [panel] = await db
        .select()
        .from(schema.panels)
        .where(eq(schema.panels.id, args.panelId))
        .limit(1);
      if (!panel) throw new Error("Quadro não encontrado.");
      await db
        .update(schema.panels)
        .set({ imageBlobKey: null, updatedAt: new Date() })
        .where(eq(schema.panels.id, args.panelId));
      if (panel.imageBlobKey) {
        await deleteBlobIfUnreferenced(ctx, panel.imageBlobKey);
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  refineComicCollection: defineAction({
    description:
      "Repair pass over the whole collection: anonymizes any real name left, creates missing panels, strips dates from captions and illustrates every panel still missing art. Idempotent and resumable.",
    request: z.object({}),
    response: z.object({
      prepared: z.number(),
      generated: z.number(),
      remaining: z.number(),
    }),
    async handler(ctx) {
      return refineCollection(ctx);
    },
  }),

  prepareComicEpisodes: defineAction({
    description:
      "Legacy alias of refineComicCollection: converts stored conversations into anonymized illustrated comic episodes.",
    request: z.object({}),
    response: z.object({ prepared: z.number(), generated: z.number() }),
    async handler(ctx) {
      const { prepared, generated } = await refineCollection(ctx);
      return { prepared, generated };
    },
  }),
} satisfies ActionsModule;
