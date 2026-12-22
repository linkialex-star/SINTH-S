import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const songParams = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().max(1000).default(""),
  lyrics: z.string().max(8000).default(""),
  style: z.string().min(1).max(40),
  mood: z.string().min(1).max(40),
  bpm: z.number().int().min(60).max(160),
  keyRoot: z.number().int().min(0).max(11),
  scale: z.string().min(1).max(40),
  durationSec: z.number().int().min(15).max(300),
  energy: z.number().int().min(1).max(10),
  seed: z.number().int(),
  extra: z.string().max(6000).default("{}"),
  sessionToken: z.string().max(200).default(""),
});

const songOut = z.object({
  id: z.number(),
  title: z.string(),
  description: z.string(),
  lyrics: z.string(),
  style: z.string(),
  mood: z.string(),
  bpm: z.number(),
  keyRoot: z.number(),
  scale: z.string(),
  durationSec: z.number(),
  energy: z.number(),
  seed: z.number(),
  extra: z.string(),
  audioUrl: z.string(),
  audioFileName: z.string(),
  audioContentType: z.string(),
  source: z.string(),
  inLibrary: z.boolean(),
  favorite: z.boolean(),
  createdAt: z.string(),
});

const voiceOut = z.object({
  id: z.number(), name: z.string(), pitchHz: z.number(), pitchLow: z.number(),
  pitchHigh: z.number(), brightness: z.number(), durationSec: z.number(), createdAt: z.string(),
});
const accountOut = z.object({
  id: z.number(), email: z.string(), name: z.string(), picture: z.string(),
  isDefault: z.boolean(), hasGoogle: z.boolean(),
});
const voiceTakeOut = z.object({
  id: z.number(), voiceId: z.number(), name: z.string(), audioUrl: z.string(),
  fileName: z.string(), contentType: z.string(), durationSec: z.number(),
  pitchHz: z.number(), brightness: z.number(), createdAt: z.string(),
});
const styleOut = z.object({
  id: z.number(), name: z.string(), description: z.string(), baseStyle: z.string(), createdAt: z.string(),
});
const refOut = z.object({
  id: z.number(), name: z.string(), bpm: z.number(), keyRoot: z.number(),
  energy: z.number(), durationSec: z.number(), createdAt: z.string(),
});
const engineOut = z.object({ url: z.string(), enabled: z.boolean(), lastStatus: z.string(), hasToken: z.boolean(), username: z.string() });
const jobOut = z.object({
  id: z.number(), title: z.string(), prompt: z.string(), lyrics: z.string(),
  styleText: z.string(), status: z.string(), note: z.string(), createdAt: z.string(),
  resultSongIds: z.array(z.number()), updatedAt: z.string(),
  voiceTakeId: z.number().nullable(), engine: z.string(),
});

type SongRow = typeof schema.songs.$inferSelect;

function toOut(row: SongRow, audioUrl = ""): z.infer<typeof songOut> {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    lyrics: row.lyrics,
    style: row.style,
    mood: row.mood,
    bpm: row.bpm,
    keyRoot: row.keyRoot,
    scale: row.scale,
    durationSec: row.durationSec,
    energy: row.energy,
    seed: row.seed,
    extra: row.extra,
    audioUrl,
    audioFileName: row.audioFileName,
    audioContentType: row.audioContentType,
    source: row.source,
    inLibrary: row.inLibrary === 1,
    favorite: row.favorite === 1,
    createdAt: row.createdAt.toISOString(),
  };
}


// ---------- ACE-Step 1.5 via Hugging Face (ZeroGPU, token do usuário) ----------
// Protocolo de fila do Gradio 6 (verificado ao vivo em 2026-12-21): o caminho
// antigo POST /gradio_api/call/generate responde 404 neste Space. O fluxo
// atual é POST /gradio_api/queue/join com {data, fn_index, session_hash} e
// Authorization, depois GET /gradio_api/queue/data?session_hash=… (SSE, uma
// linha `data: {json}` por mensagem) até msg=process_completed, cujo
// output.data traz 4 áudios + texto de status. fn_index é o id da dependência
// com api_name="generate" em GET /config (hoje 1), resolvido a cada envio.
// data = [caption, lyrics, instrumental, duration, batch_size (número 1..4;
// string é recusada no process_completed), seed, thinking, bpm, keyscale,
// timesignature].
// Sem rotação de identidade/contas: uma conta, um token, cota dela — quando
// esgota, a plataforma avisa e espera a renovação ou nova tentativa manual.
const HF_SPACE = "https://yfc-daniel-ace-step-1-5-demo.hf.space";
// Space oficial (ACE-Music/Ace-Step-v1.5, zero-a10g): /generation_wrapper com
// reference_audio, src_audio, task_type cover/repaint e audio_cover_strength.
// É o motor principal; o demo simples acima fica como reserva sem referência.
const HF_SPACE_OFFICIAL = "https://ace-music-ace-step-v1-5.hf.space";
type AceEngine = "oficial" | "simples";
function engineHost(engine: AceEngine): string {
  return engine === "oficial" ? HF_SPACE_OFFICIAL : HF_SPACE;
}
function engineApiName(engine: AceEngine): string {
  return engine === "oficial" ? "generation_wrapper" : "generate";
}
const HF_WHOAMI = "https://huggingface.co/api/whoami-v2";

type EngineRow = typeof schema.engineSettings.$inferSelect;
type JobRow = typeof schema.aiJobs.$inferSelect;

function engineToOut(row: EngineRow | undefined): z.infer<typeof engineOut> {
  return {
    url: row?.url ?? "",
    enabled: row?.enabled === 1,
    lastStatus: row?.lastStatus ?? "nao-configurado",
    hasToken: Boolean(row?.hfToken),
    username: row?.hfUsername ?? "",
  };
}

function jobToOut(row: JobRow): z.infer<typeof jobOut> {
  let ids: number[] = [];
  try {
    const parsed = JSON.parse(row.resultSongIds || "[]") as unknown;
    if (Array.isArray(parsed)) ids = parsed.filter((n): n is number => typeof n === "number");
  } catch { ids = []; }
  let voiceTakeId: number | null = null;
  let engine = "oficial";
  try {
    const params = JSON.parse(row.paramsJson || "{}") as { voiceTakeId?: number | null; engine?: string };
    voiceTakeId = typeof params.voiceTakeId === "number" ? params.voiceTakeId : null;
    if (params.engine === "simples" || params.engine === "oficial") engine = params.engine;
  } catch { /* parâmetros antigos */ }
  return {
    id: row.id, title: row.title, prompt: row.prompt, lyrics: row.lyrics,
    styleText: row.styleText, status: row.status, note: row.note,
    createdAt: row.createdAt.toISOString(), resultSongIds: ids,
    updatedAt: (row.updatedAt ?? row.createdAt).toISOString(),
    voiceTakeId, engine,
  };
}

async function songWithUrl(ctx: Ctx, row: SongRow): Promise<z.infer<typeof songOut>> {
  let url = "";
  if (row.audioBlobKey) {
    try { url = await ctx.blobs.getUrl(row.audioBlobKey); } catch { url = ""; }
  }
  return toOut(row, url);
}

const aiParams = z.object({
  title: z.string().trim().min(1).max(120),
  caption: z.string().trim().min(3).max(2000),
  description: z.string().max(1000).default(""),
  lyrics: z.string().max(8000).default(""),
  styleText: z.string().max(500).default(""),
  style: z.string().min(1).max(40),
  mood: z.string().min(1).max(40),
  bpm: z.number().int().min(0).max(220).default(0),
  displayBpm: z.number().int().min(60).max(160).default(96),
  keyscale: z.string().max(40).default(""),
  timesignature: z.enum(["auto", "2/4", "3/4", "4/4", "6/8"]).default("auto"),
  keyRoot: z.number().int().min(0).max(11).default(0),
  scale: z.string().min(1).max(40).default("maior"),
  durationSec: z.number().int().min(10).max(300).default(60),
  energy: z.number().int().min(1).max(10).default(6),
  seed: z.number().int().default(-1),
  batchSize: z.number().int().min(1).max(4).default(2),
  instrumental: z.boolean().default(false),
  thinking: z.boolean().default(true),
  engine: z.enum(["oficial", "simples"]).default("oficial"),
  sessionToken: z.string().max(200).default(""),
  vocalLanguage: z.string().max(10).default("pt"),
  voiceTakeId: z.number().int().nullable().default(null),
  voiceMode: z.enum(["nenhum", "referencia", "cover"]).default("nenhum"),
  coverStrength: z.number().min(0).max(1).default(0.7),
  extra: z.string().max(6000).default("{}"),
});
type AiParams = z.infer<typeof aiParams> & { accountId: number };

async function ensureDefaultAccount(ctx: Ctx): Promise<void> {
  const db = ctx.db<typeof schema>();
  const [existing] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, 1));
  if (!existing) {
    await db.insert(schema.accounts).values({ id: 1, name: "Conta principal", isDefault: 1 });
  }
}

async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function issueSession(ctx: Ctx, accountId: number): Promise<string> {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const token = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  const db = ctx.db<typeof schema>();
  await db.insert(schema.accountSessions).values({ tokenHash: await hashSessionToken(token), accountId });
  return token;
}

async function sessionAccountId(ctx: Ctx, sessionToken: string | undefined): Promise<number | null> {
  if (!sessionToken) return null;
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.accountSessions)
    .where(eq(schema.accountSessions.tokenHash, await hashSessionToken(sessionToken)));
  return row?.accountId ?? null;
}

function isOwnerViewer(ctx: Ctx): boolean {
  // Identidade verificada pela plataforma: só o dono do Space é dono.
  // Peer compartilhado e invocação sem viewer nunca acessam a conta principal.
  return ctx.viewer?.isOwner === true;
}

// A conta principal (1) nunca é acessível por sessão solta: exige o viewer
// dono autenticado pela plataforma ou uma conta já vinculada ao Google
// (sessão emitida só após login Google verificado). Visitante sem identidade
// verificada recebe conta própria vazia — nunca a principal, seu token HF
// ou seus dados.
async function canUseAccount(ctx: Ctx, accountId: number): Promise<boolean> {
  if (accountId !== 1) return true;
  if (isOwnerViewer(ctx)) return true;
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, 1));
  return Boolean(row?.googleSub);
}

async function resolveAccountId(ctx: Ctx, sessionToken: string | undefined): Promise<number> {
  await ensureDefaultAccount(ctx);
  const fromSession = await sessionAccountId(ctx, sessionToken);
  if (fromSession != null && (await canUseAccount(ctx, fromSession))) return fromSession;
  throw new Error("Sessão de conta inválida ou expirada. Recarregue a página ou entre com o Google.");
}

function accountToOut(row: typeof schema.accounts.$inferSelect): z.infer<typeof accountOut> {
  return {
    id: row.id, email: row.email, name: row.name, picture: row.picture,
    isDefault: row.isDefault === 1, hasGoogle: Boolean(row.googleSub),
  };
}

async function getEngineRow(ctx: Ctx, accountId = 1): Promise<EngineRow | undefined> {
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.engineSettings)
    .where(eq(schema.engineSettings.accountId, accountId));
  return row;
}

async function setEngineStatus(ctx: Ctx, status: string, username?: string, accountId = 1) {
  const db = ctx.db<typeof schema>();
  const existing = await getEngineRow(ctx, accountId);
  const values = {
    id: accountId,
    accountId,
    url: existing?.url ?? "",
    enabled: existing?.enabled ?? 1,
    lastStatus: status,
    hfToken: existing?.hfToken ?? "",
    hfUsername: username ?? existing?.hfUsername ?? "",
    updatedAt: new Date(),
  };
  if (existing) await db.update(schema.engineSettings).set(values).where(eq(schema.engineSettings.accountId, accountId));
  else await db.insert(schema.engineSettings).values(values);
}

async function updateJobRow(ctx: Ctx, id: number, patch: Partial<JobRow>): Promise<JobRow> {
  const db = ctx.db<typeof schema>();
  const [row] = await db.update(schema.aiJobs)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(schema.aiJobs.id, id))
    .returning();
  if (!row) throw new Error("Trabalho não encontrado.");
  ctx.invalidateQueries();
  return row;
}

function classifyHfError(status: number, body: string): { jobStatus: string; engineStatus: string; message: string } {
  const text = body.toLowerCase();
  if (status === 401 || status === 403 || text.includes("invalid token") || text.includes("unauthorized")) {
    return {
      jobStatus: "erro-token", engineStatus: "token-invalido",
      message: "O Hugging Face recusou o token. Confira se ele foi copiado inteiro e se tem permissão de leitura (Read), depois tente de novo manualmente.",
    };
  }
  if (status === 429 || text.includes("quota") || text.includes("zerogpu") && text.includes("exceed") || text.includes("rate limit") || text.includes("too many requests")) {
    return {
      jobStatus: "erro-cota", engineStatus: "cota-esgotada",
      message: "A cota gratuita de GPU (ZeroGPU) da sua conta Hugging Face acabou por enquanto. O projeto ficou salvo na fila — tente de novo manualmente mais tarde, quando a cota renovar.",
    };
  }
  if (status === 503 || text.includes("queue is full") || text.includes("queue full") || text.includes("too many people")) {
    return {
      jobStatus: "erro-fila", engineStatus: "fila-cheia",
      message: "A fila do servidor ACE-Step está cheia agora. O projeto ficou salvo — toque em tentar de novo daqui a alguns minutos.",
    };
  }
  return {
    jobStatus: "erro", engineStatus: "erro",
    message: `O servidor ACE-Step respondeu com erro (${status}). O projeto ficou salvo na fila para nova tentativa manual.`,
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function lyricsForAce(lyrics: string): string {
  // A letra exibida/salva é a do usuário; só no envio [Final] vira [Outro],
  // que é o marcador que o ACE-Step entende.
  return lyrics.replace(/\[Final\]/gi, "[Outro]");
}

// O event_id da fila e o session_hash precisam viajar juntos: o SSE de
// resultados é por session_hash e as mensagens são filtradas por event_id.
// Guardamos os dois na coluna event_id como "eventId:sessionHash". Pedidos
// antigos (só event_id, do caminho /call que dava 404) não têm ":" e são
// tratados como expirados, para reenvio manual.
function parseQueueRef(stored: string): { eventId: string; sessionHash: string; engine: AceEngine } | null {
  const parts = stored.split(":");
  if (parts.length === 3 && parts[0] && parts[1] && (parts[2] === "oficial" || parts[2] === "simples")) {
    return { eventId: parts[0], sessionHash: parts[1], engine: parts[2] };
  }
  if (parts.length === 2 && parts[0] && parts[1]) {
    return { eventId: parts[0], sessionHash: parts[1], engine: "simples" };
  }
  return null;
}

async function resolveGenerateFnIndex(token: string, engine: AceEngine): Promise<number> {
  const apiName = engineApiName(engine);
  try {
    const response = await fetchWithTimeout(`${engineHost(engine)}/config`, {
      headers: { Authorization: `Bearer ${token}` },
    }, 30000);
    if (response.ok) {
      const cfg = await response.json().catch(() => ({})) as {
        dependencies?: Array<{ id?: number; api_name?: string }>;
      };
      const dep = (cfg.dependencies ?? []).find((d) => d.api_name === apiName);
      if (dep && typeof dep.id === "number") return dep.id;
    }
  } catch { /* usa o fallback abaixo */ }
  // ids atuais verificados em /config (2026-12-21): oficial 77, simples 1
  return engine === "oficial" ? 77 : 1;
}

// Sobe a gravação de voz para o Space oficial e devolve o FileData que o
// /generation_wrapper aceita em reference_audio / src_audio.
interface VoiceAudioPayload { base64: string; contentType: string; fileName: string }

async function uploadVoiceTakeToSpace(
  ctx: Ctx, token: string, takeId: number, payload?: VoiceAudioPayload,
): Promise<{ path: string; meta: { _type: string } } | null> {
  const db = ctx.db<typeof schema>();
  const [take] = await db.select().from(schema.voiceTakes).where(eq(schema.voiceTakes.id, takeId));
  if (!take || !take.blobKey) return null;
  // ctx.blobs não expõe leitura de bytes e a URL é relativa ao app, então o
  // cliente manda os bytes da gravação junto da criação (busca a URL no
  // navegador, onde ela resolve). Sem payload, tenta a URL pública.
  let bytes: ArrayBuffer;
  if (payload?.base64) {
    bytes = Buffer.from(payload.base64, "base64").buffer as ArrayBuffer;
  } else {
    const url = await ctx.blobs.getUrl(take.blobKey, { public: true });
    if (!/^https?:\/\//.test(url)) throw new Error("a gravação precisa ser enviada junto da criação pelo app");
    const audioResponse = await fetchWithTimeout(url, {}, 60000);
    if (!audioResponse.ok) throw new Error(`baixar a gravação da plataforma respondeu ${audioResponse.status}`);
    bytes = await audioResponse.arrayBuffer();
  }
  const form = new FormData();
  form.append("files", new Blob([bytes], { type: payload?.contentType || take.contentType || "audio/wav" }), payload?.fileName || take.fileName || "voz.wav");
  const uploadId = crypto.randomUUID().replace(/-/g, "");
  const response = await fetchWithTimeout(
    `${HF_SPACE_OFFICIAL}/gradio_api/upload?upload_id=${uploadId}`,
    { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form },
    120000,
  );
  if (!response.ok) {
    const body = (await response.text().catch(() => "")).slice(0, 200);
    throw new Error(`upload ao ACE-Step respondeu ${response.status}${body ? `: ${body}` : ""}`);
  }
  const paths = await response.json().catch(() => []) as unknown;
  const path = Array.isArray(paths) && typeof paths[0] === "string" ? paths[0] : "";
  if (!path) throw new Error("upload ao ACE-Step não devolveu o caminho do arquivo");
  return { path, meta: { _type: "gradio.FileData" } };
}

// Monta o array posicional de 49 parâmetros do /generation_wrapper oficial
// (schema verificado em /gradio_api/info em 2026-12-21), com os defaults do
// próprio Space nos campos que não controlamos.
function officialWrapperData(
  params: AiParams, seed: number,
  voiceFile: { path: string; meta: { _type: string } } | null,
): unknown[] {
  const cover = params.voiceMode === "cover" && voiceFile != null;
  const reference = params.voiceMode === "referencia" ? voiceFile : null;
  return [
    "acestep-v15-xl-turbo",                 // 0 selected_model
    cover ? "cover" : "custom",             // 1 generation_mode
    "",                                     // 2 simple_query_input
    params.vocalLanguage || "unknown",      // 3 simple_vocal_language
    params.caption,                         // 4 prompt/caption
    params.instrumental ? "" : lyricsForAce(params.lyrics), // 5 lyrics
    params.bpm,                             // 6 bpm (0 = auto)
    params.keyscale,                        // 7 key signature
    params.timesignature === "4/4" ? "4" : params.timesignature === "3/4" ? "3" : params.timesignature === "2/4" ? "2" : "", // 8
    params.vocalLanguage || "unknown",      // 9 vocal language
    8,                                      // 10 DiT steps
    7.0,                                    // 11 guidance
    false,                                  // 12 random seed
    String(seed),                           // 13 seed
    reference,                              // 14 reference_audio
    params.durationSec,                     // 15 duration
    params.batchSize,                       // 16 batch size
    cover ? voiceFile : null,               // 17 src_audio
    "",                                     // 18 audio codes
    0.0,                                    // 19 repaint start
    -1,                                     // 20 repaint end
    "Fill the audio semantic mask based on the given conditions:", // 21
    params.coverStrength,                   // 22 audio_cover_strength
    cover ? "cover" : "text2music",         // 23 task_type
    false, 0.0, 1.0,                        // 24-26
    3.0,                                    // 27 shift
    "ode",                                  // 28 inference method
    "",                                     // 29 custom timesteps
    "mp3",                                  // 30 audio format
    0.85,                                   // 31 LM temperature
    params.thinking,                        // 32 thinking
    2.0, 0, 0.9,                            // 33-35 LM cfg/top-k/top-p
    "NO USER INPUT",                        // 36 LM negative prompt
    true, true, true, false, true,          // 37-41
    false, false,                           // 42-43 scores/LRC
    0.5, 8, null, [], false,                // 44-48
  ];
}

async function submitAiJob(ctx: Ctx, jobId: number, params: AiParams, voiceAudio?: VoiceAudioPayload): Promise<{ job: JobRow; message: string }> {
  const engine = await getEngineRow(ctx, params.accountId);
  const token = engine?.hfToken ?? "";
  if (!token) {
    const job = await updateJobRow(ctx, jobId, {
      status: "sem-token", eventId: "",
      note: "Falta o token gratuito do Hugging Face. Cole o token na aba Motor IA (passo a passo lá) e toque em gerar de novo — o projeto já está salvo e pronto.",
    });
    await setEngineStatus(ctx, "sem-token", undefined, params.accountId);
    return { job, message: "Projeto salvo e pronto. Falta só colar seu token gratuito do Hugging Face na aba Motor IA para gerar com voz cantada de verdade." };
  }
  const seed = params.seed >= 0 ? params.seed : Math.floor(Math.random() * 2000000000);
  const finalParams: AiParams = { ...params, seed };
  await updateJobRow(ctx, jobId, { paramsJson: JSON.stringify(finalParams), status: "enviando", note: "Enviando para o ACE-Step no Hugging Face…" });
  const sessionHash = crypto.randomUUID().replace(/-/g, "");
  const engineKind: AceEngine = finalParams.engine;
  const fnIndex = await resolveGenerateFnIndex(token, engineKind);
  // Gravação de voz de verdade no fluxo: no motor oficial ela sobe como
  // reference_audio (timbre) ou src_audio (cover). No demo simples não há
  // esse campo — aí o perfil só guia a caption, sem fingir clone.
  let voiceFile: { path: string; meta: { _type: string } } | null = null;
  if (engineKind === "oficial" && finalParams.voiceMode !== "nenhum" && finalParams.voiceTakeId != null) {
    let uploadError = "";
    voiceFile = await uploadVoiceTakeToSpace(ctx, token, finalParams.voiceTakeId, voiceAudio).catch((err: unknown) => {
      uploadError = err instanceof Error ? err.message.slice(0, 250) : "";
      return null;
    });
    if (!voiceFile) {
      const job = await updateJobRow(ctx, jobId, {
        status: "erro", eventId: "",
        note: `Não consegui enviar sua gravação de voz ao servidor ACE-Step oficial agora${uploadError ? ` (${uploadError})` : ""}. O projeto ficou salvo — tente de novo manualmente.`,
      });
      return { job, message: job.note };
    }
  }
  const data: unknown[] = engineKind === "oficial"
    ? officialWrapperData(finalParams, seed, voiceFile)
    : [
        finalParams.caption,
        finalParams.instrumental ? "" : lyricsForAce(finalParams.lyrics),
        finalParams.instrumental,
        finalParams.durationSec,
        finalParams.batchSize,
        seed,
        finalParams.thinking,
        finalParams.bpm,
        finalParams.keyscale,
        finalParams.timesignature,
      ];
  const joinStartedAt = Date.now();
  let response: Response;
  try {
    response = await fetchWithTimeout(`${engineHost(engineKind)}/gradio_api/queue/join`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "SinthRecord/1.0 (Gradio queue client)",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        data,
        event_data: null,
        fn_index: fnIndex,
        trigger_id: null,
        session_hash: sessionHash,
      }),
    }, 180000);
  } catch (err) {
    const detail = err instanceof Error ? `${err.name}: ${err.message}`.slice(0, 200) : "";
    const elapsedSec = Math.round((Date.now() - joinStartedAt) / 1000);
    // Reset imediato ao entrar na fila da GPU é a assinatura da cota
    // gratuita ZeroGPU esgotada neste Space (verificado em 2026-12-21:
    // pedidos curtos enfileiravam, os longos resetavam em 0s).
    const quotaLike = detail.includes("ECONNRESET") && elapsedSec <= 5;
    const job = await updateJobRow(ctx, jobId, {
      status: quotaLike ? "erro-cota" : "erro", eventId: "",
      note: quotaLike
        ? "O servidor ACE-Step encerrou a conexão ao alocar a GPU — sinal de cota gratuita ZeroGPU esgotada por enquanto. O projeto ficou salvo: tente de novo mais tarde, ou gere uma versão mais curta/com menos variações para caber na cota restante."
        : `Não consegui alcançar o servidor ACE-Step agora (rede ou servidor acordando)${detail ? ` — ${detail}` : ""} [motor=${engineKind}, fn_index=${fnIndex}, ${elapsedSec}s]. O projeto ficou salvo — tente de novo manualmente.`,
    });
    if (quotaLike) await setEngineStatus(ctx, "cota-esgotada", undefined, params.accountId);
    return { job, message: job.note };
  }
  const bodyText = await response.text().catch(() => "");
  if (!response.ok) {
    const c = classifyHfError(response.status, bodyText);
    const job = await updateJobRow(ctx, jobId, { status: c.jobStatus, eventId: "", note: c.message });
    await setEngineStatus(ctx, c.engineStatus, undefined, params.accountId);
    return { job, message: c.message };
  }
  let eventId = "";
  try {
    const parsed = JSON.parse(bodyText) as { event_id?: string };
    eventId = parsed.event_id ?? "";
  } catch { eventId = ""; }
  if (!eventId) {
    const job = await updateJobRow(ctx, jobId, {
      status: "erro", eventId: "",
      note: "O servidor ACE-Step aceitou o pedido mas não devolveu o identificador da fila. Tente de novo manualmente.",
    });
    return { job, message: job.note };
  }
  const job = await updateJobRow(ctx, jobId, {
    status: "na-fila", eventId: `${eventId}:${sessionHash}:${engineKind}`,
    note: "Na fila da GPU gratuita do Hugging Face. A primeira geração pode demorar enquanto o modelo carrega.",
  });
  await setEngineStatus(ctx, "gerando", undefined, params.accountId);
  return { job, message: "Pedido enviado ao ACE-Step. Gerando com voz cantada — acompanhe o status aqui." };
}

interface AceFile { path?: string; url?: string; mime_type?: string; orig_name?: string }

async function finishAiJob(ctx: Ctx, job: JobRow, params: AiParams, data: unknown[], engineKind: AceEngine = "oficial"): Promise<{ job: JobRow; songs: z.infer<typeof songOut>[]; message: string }> {
  const db = ctx.db<typeof schema>();
  const engine = await getEngineRow(ctx, job.accountId);
  const token = engine?.hfToken ?? "";
  // Simples: 4 áudios + status no índice 4. Oficial: 8 áudios, detalhes no
  // índice 9 e status no 10. Só as primeiras batchSize variações interessam.
  const audioSlots = engineKind === "oficial" ? 8 : 4;
  const files = data.slice(0, audioSlots)
    .filter((f): f is AceFile =>
      Boolean(f) && typeof f === "object" && (typeof (f as AceFile).url === "string" || typeof (f as AceFile).path === "string"))
    .slice(0, Math.max(1, params.batchSize));
  const statusRaw = engineKind === "oficial" ? data[10] : data[4];
  const statusText = typeof statusRaw === "string" ? statusRaw.slice(0, 500) : "";
  if (files.length === 0) {
    const c = classifyHfError(200, statusText);
    const isQuota = c.jobStatus === "erro-cota";
    const updated = await updateJobRow(ctx, job.id, {
      status: isQuota ? "erro-cota" : "erro",
      note: statusText
        ? `O ACE-Step terminou sem áudio: ${statusText}`
        : "O ACE-Step terminou sem devolver áudio. Tente de novo manualmente.",
    });
    if (isQuota) await setEngineStatus(ctx, "cota-esgotada", undefined, job.accountId);
    return { job: updated, songs: [], message: updated.note };
  }
  const letters = ["A", "B", "C", "D"];
  const created: SongRow[] = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (!file) continue;
    const host = engineHost(engineKind);
    const rawUrl = file.url ?? `${host}/gradio_api/file=${file.path ?? ""}`;
    const fileUrl = rawUrl.startsWith("http") ? rawUrl : `${host}${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`;
    // O token só vai para o host do próprio Space, nunca para outra origem.
    const sameSpace = fileUrl.startsWith(`${host}/`);
    let audioResponse: Response;
    try {
      audioResponse = await fetchWithTimeout(fileUrl, {
        headers: token && sameSpace ? { Authorization: `Bearer ${token}` } : {},
      }, 90000);
    } catch { continue; }
    if (!audioResponse.ok) continue;
    const bytes = await audioResponse.arrayBuffer();
    const contentType = file.mime_type || audioResponse.headers.get("content-type") || "audio/wav";
    const nameSource = file.orig_name || file.path || "musica.wav";
    const extMatch = /\.([a-z0-9]{2,5})$/i.exec(nameSource);
    const ext = (extMatch?.[1] ?? (contentType.includes("mpeg") ? "mp3" : "wav")).toLowerCase();
    const title = files.length > 1 && i > 0 ? `${params.title} — versão ${letters[i]}` : params.title;
    const fileName = `${title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase() || "musica"}.${ext}`;
    const blobKey = `ai-audio/job-${job.id}-${i}-${Date.now()}.${ext}`;
    await ctx.blobs.put(blobKey, bytes, { contentType });
    let extraObj: Record<string, unknown> = {};
    try { extraObj = JSON.parse(params.extra || "{}") as Record<string, unknown>; } catch { extraObj = {}; }
    extraObj.caption = params.caption;
    extraObj.source = "ace-step";
    extraObj.kindLabel = engineKind === "oficial"
      ? "ACE-Step 1.5 oficial · IA cantada"
      : "ACE-Step 1.5 · IA cantada";
    extraObj.engine = engineKind;
    if (params.voiceMode !== "nenhum") extraObj.voiceMode = params.voiceMode;
    extraObj.aiJobId = job.id;
    if (statusText) extraObj.aceStatus = statusText;
    const now = new Date();
    const [row] = await db.insert(schema.songs).values({
      title,
      description: params.description || params.caption,
      lyrics: params.lyrics,
      style: params.style,
      mood: params.mood,
      bpm: params.displayBpm,
      keyRoot: params.keyRoot,
      scale: params.scale,
      durationSec: params.durationSec,
      energy: params.energy,
      seed: params.seed + i * 7919,
      extra: JSON.stringify(extraObj),
      audioBlobKey: blobKey,
      audioContentType: contentType,
      audioFileName: fileName,
      source: "ace-step",
      inLibrary: 1,
      favorite: 0,
      createdAt: now,
      updatedAt: now,
    }).returning();
    if (row) created.push(row);
  }
  if (created.length === 0) {
    const updated = await updateJobRow(ctx, job.id, {
      status: "erro",
      note: "O ACE-Step gerou, mas não consegui baixar o áudio do servidor. Toque em tentar de novo para gerar outra vez.",
    });
    return { job: updated, songs: [], message: updated.note };
  }
  const updated = await updateJobRow(ctx, job.id, {
    status: "concluido",
    resultSongIds: JSON.stringify(created.map((r) => r.id)),
    note: statusText || `${created.length} ${created.length === 1 ? "versão gerada" : "versões geradas"} pelo ACE-Step e salvas na biblioteca.`,
  });
  await setEngineStatus(ctx, "conectado", undefined, job.accountId);
  ctx.invalidateQueries();
  return {
    job: updated,
    songs: await Promise.all(created.map((row) => songWithUrl(ctx, row))),
    message: `${created.length} ${created.length === 1 ? "versão cantada pronta" : "versões cantadas prontas"} e salvas na biblioteca. Toque para ouvir.`,
  };
}

interface QueueMessage {
  msg?: string;
  event_id?: string;
  success?: boolean;
  message?: string;
  rank?: number;
  queue_size?: number;
  output?: { data?: unknown[]; error?: string | null };
  progress_data?: Array<{ progress?: number | null; desc?: string }>;
}

async function pollAiJobOnce(ctx: Ctx, jobId: number, waitMs: number): Promise<{ job: JobRow; songs: z.infer<typeof songOut>[]; message: string }> {
  const db = ctx.db<typeof schema>();
  const [job] = await db.select().from(schema.aiJobs).where(eq(schema.aiJobs.id, jobId));
  if (!job) throw new Error("Trabalho não encontrado.");
  if (job.status === "concluido") {
    const ids = jobToOut(job).resultSongIds;
    const rows: SongRow[] = [];
    for (const id of ids) {
      const [row] = await db.select().from(schema.songs).where(eq(schema.songs.id, id));
      if (row) rows.push(row);
    }
    return { job, songs: await Promise.all(rows.map((r) => songWithUrl(ctx, r))), message: "Música já gerada e salva na biblioteca." };
  }
  if (!job.eventId) {
    return { job, songs: [], message: job.note || "Este projeto ainda não foi enviado ao motor de IA." };
  }
  const queueRef = parseQueueRef(job.eventId);
  if (!queueRef) {
    const updated = await updateJobRow(ctx, job.id, {
      status: "erro", eventId: "",
      note: "Este pedido foi feito pelo caminho antigo do servidor, que não existe mais. Toque em tentar de novo para reenviar pelo caminho corrigido.",
    });
    return { job: updated, songs: [], message: updated.note };
  }
  let params: AiParams;
  try {
    params = { ...aiParams.parse(JSON.parse(job.paramsJson || "{}")), accountId: job.accountId };
  } catch {
    const updated = await updateJobRow(ctx, job.id, { status: "erro", note: "Os parâmetros deste projeto se perderam. Abra o projeto e gere de novo." });
    return { job: updated, songs: [], message: updated.note };
  }
  const engine = await getEngineRow(ctx, job.accountId);
  const token = engine?.hfToken ?? "";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), waitMs);
  let sawGenerating = false;
  let lastProgressNote = "";
  try {
    const response = await fetch(
      `${engineHost(queueRef.engine)}/gradio_api/queue/data?session_hash=${encodeURIComponent(queueRef.sessionHash)}&event_id=${encodeURIComponent(queueRef.eventId)}`,
      {
        headers: {
          Accept: "text/event-stream",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        signal: controller.signal,
      },
    );
    if (!response.ok || !response.body) {
      const bodyText = await response.text().catch(() => "");
      const c = classifyHfError(response.status, bodyText);
      const updated = await updateJobRow(ctx, job.id, {
        status: response.status === 404 ? "erro" : c.jobStatus,
        note: response.status === 404
          ? "A fila do servidor não reconhece mais este pedido (pode ter expirado). Toque em tentar de novo para reenviar manualmente."
          : c.message,
      });
      if (c.engineStatus === "cota-esgotada" || c.engineStatus === "token-invalido") await setEngineStatus(ctx, c.engineStatus, undefined, job.accountId);
      return { job: updated, songs: [], message: updated.note };
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        let message: QueueMessage;
        try {
          message = JSON.parse(trimmed.slice(5).trim()) as QueueMessage;
        } catch { continue; }
        if (message.event_id && message.event_id !== queueRef.eventId) continue;
        if (message.msg === "process_starts" || message.msg === "progress") {
          sawGenerating = true;
          const desc = message.progress_data?.at(-1)?.desc;
          if (desc && desc !== lastProgressNote) {
            lastProgressNote = desc;
            await updateJobRow(ctx, job.id, { status: "gerando", note: `Gerando no ACE-Step… ${desc}` });
          }
          continue;
        }
        if (message.msg === "estimation") {
          const rank = typeof message.rank === "number" ? message.rank : null;
          const note = rank != null && rank > 0
            ? `Na fila da GPU gratuita do Hugging Face (posição ${rank + 1})…`
            : "Na fila da GPU gratuita do Hugging Face, aguardando a vez de gerar…";
          if (note !== lastProgressNote) {
            lastProgressNote = note;
            await updateJobRow(ctx, job.id, { status: "na-fila", note });
          }
          continue;
        }
        if (message.msg === "process_completed") {
          clearTimeout(timer);
          try { await reader.cancel(); } catch { /* já fechou */ }
          const data = Array.isArray(message.output?.data) ? message.output.data : [];
          const outputError = typeof message.output?.error === "string" ? message.output.error : "";
          if (message.success === false || (outputError && data.length === 0)) {
            const detail = outputError || message.message || "";
            const c = classifyHfError(500, detail);
            const updated = await updateJobRow(ctx, job.id, {
              status: c.jobStatus,
              note: c.jobStatus === "erro"
                ? `O ACE-Step falhou nesta geração${detail ? `: ${detail.slice(0, 300)}` : "."} Tente de novo manualmente.`
                : c.message,
            });
            if (c.engineStatus === "cota-esgotada" || c.engineStatus === "token-invalido") await setEngineStatus(ctx, c.engineStatus, undefined, job.accountId);
            return { job: updated, songs: [], message: updated.note };
          }
          return await finishAiJob(ctx, job, params, data, queueRef.engine);
        }
        if (message.msg === "queue_full") {
          clearTimeout(timer);
          const c = classifyHfError(503, "queue is full");
          const updated = await updateJobRow(ctx, job.id, { status: c.jobStatus, note: c.message });
          await setEngineStatus(ctx, c.engineStatus, undefined, job.accountId);
          return { job: updated, songs: [], message: updated.note };
        }
        if (message.msg === "unexpected_error") {
          clearTimeout(timer);
          const detail = message.message ?? "";
          const c = classifyHfError(500, detail);
          const updated = await updateJobRow(ctx, job.id, {
            status: c.jobStatus,
            note: c.jobStatus === "erro"
              ? `O ACE-Step falhou nesta geração${detail ? `: ${detail.slice(0, 300)}` : "."} Tente de novo manualmente.`
              : c.message,
          });
          if (c.engineStatus === "cota-esgotada") await setEngineStatus(ctx, "cota-esgotada", undefined, job.accountId);
          return { job: updated, songs: [], message: updated.note };
        }
        if (message.msg === "close_stream") {
          clearTimeout(timer);
          const updated = await updateJobRow(ctx, job.id, {
            status: "erro",
            note: "O servidor ACE-Step encerrou a conexão de status sem devolver a música. Toque em tentar de novo para reenviar manualmente.",
          });
          return { job: updated, songs: [], message: updated.note };
        }
        // heartbeat e demais mensagens: só mantêm a conexão viva
      }
    }
    const updated = await updateJobRow(ctx, job.id, {
      status: "gerando",
      note: "Gerando no ACE-Step… a conexão de status fechou, mas o pedido segue na fila do servidor.",
    });
    return { job: updated, songs: [], message: updated.note };
  } catch (err) {
    const aborted = err instanceof Error && (err.name === "AbortError" || err.message.toLowerCase().includes("abort"));
    if (aborted) {
      const updated = await updateJobRow(ctx, job.id, {
        status: "gerando",
        note: lastProgressNote
          ? `Gerando no ACE-Step… ${lastProgressNote}`
          : sawGenerating
            ? "Gerando no ACE-Step (GPU gratuita)… isso pode levar alguns minutos na primeira vez."
            : "Na fila da GPU gratuita do Hugging Face, aguardando a vez de gerar…",
      });
      return { job: updated, songs: [], message: updated.note };
    }
    const updated = await updateJobRow(ctx, job.id, {
      status: "gerando",
      note: "Perdi a conexão de status por um instante; o pedido continua na fila do servidor e vou consultar de novo.",
    });
    return { job: updated, songs: [], message: updated.note };
  } finally {
    clearTimeout(timer);
  }
}

const MUNDO_CHEIO_LYRICS = `[Intro]

É tanta gente no mundo
Mais de oito bilhões a vagar
E nessa imensidão de corpos
Não encontro onde me encontrar

[Verse]

É tanta gente falando
Movimento sem direção
Tráfego, trânsito, ruído
E um grito preso no coração

Meu coração dói quando lembra
Você existiu na minha vida
Hoje é somente uma sombra
Fria, imóvel, esquecida

[Pre-Chorus]

Às vezes penso no sentido
Tomar café, trabalhar, resolver
Mas minha alma anda perdida
Dentro de si, sem se entender

[Chorus]

Eu vivo num mundo cheio
De vidas vazias
Tanta gente ao meu redor
E tão poucas companhias

Eu vivo num mundo cheio
De almas vazias
E o que restou de mim
Se perdeu naquele dia

[Verse]

Eu queria sentir menos
Esse sopro frio do mundo
Que congela o coração
E me afunda mais no fundo

Eu não posso voltar
Não há pra onde ir
Ficar também machuca
E partir não vai me redimir

Quando você se foi
Levou uma parte de mim
Nunca mais fui o mesmo
E não sei viver assim

Não sei se queria de novo
Não sei se quero reviver
Eu só queria, de algum modo
Não sofrer por não te ter

[Final]

Minha alma parou em 2020
E ninguém veio avisar
Não houve velório, nem lágrimas
Nem tempo para enterrar

Minha alma parou em 2020
O mundo continuou
Mais de oito bilhões de pessoas
E algo em mim não despertou

Resta dor.`;

export const Actions = {
  listLibrary: defineAction({
    description: "Lista as músicas salvas na biblioteca, com busca opcional por título, o histórico recente de criações e o total de músicas criadas.",
    request: z.object({
      search: z.string().max(120).default(""),
      favoritesOnly: z.boolean().default(false),
      sessionToken: z.string().max(200).default(""),
    }),
    response: z.object({
      songs: z.array(songOut),
      history: z.array(songOut),
      totalCreated: z.number(),
      voices: z.array(voiceOut),
      voiceTakes: z.array(voiceTakeOut),
      customStyles: z.array(styleOut),
      audioRefs: z.array(refOut),
      engine: engineOut,
      jobs: z.array(jobOut),
      accounts: z.array(accountOut),
      activeAccountId: z.number(),
      googleClientId: z.string(),
      sessionToken: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await ensureDefaultAccount(ctx);
      let accountId = await sessionAccountId(ctx, args.sessionToken);
      if (accountId != null && !(await canUseAccount(ctx, accountId))) accountId = null;
      // Sessão da conta principal só nasce para o viewer dono autenticado
      // pela plataforma (ctx.viewer.isOwner); qualquer outro viewer ganha
      // uma conta visitante própria e vazia, nunca a principal.
      let issuedSession = "";
      if (accountId == null) {
        if (isOwnerViewer(ctx)) {
          accountId = 1;
        } else {
          const [created] = await db.insert(schema.accounts).values({ name: "Conta visitante" }).returning();
          if (!created) throw new Error("Não foi possível abrir uma conta visitante. Recarregue a página.");
          accountId = created.id;
        }
        issuedSession = await issueSession(ctx, accountId);
      }
      const all = await db.select().from(schema.songs)
        .where(eq(schema.songs.accountId, accountId)).orderBy(desc(schema.songs.id));
      const term = args.search.trim().toLowerCase();
      const songRows = all
        .filter((s) => s.inLibrary === 1)
        .filter((s) => !args.favoritesOnly || s.favorite === 1)
        .filter((s) => !term || s.title.toLowerCase().includes(term));
      const voiceRows = await db.select().from(schema.voices).where(eq(schema.voices.accountId, accountId)).orderBy(desc(schema.voices.id));
      const takeRows = await db.select().from(schema.voiceTakes).where(eq(schema.voiceTakes.accountId, accountId)).orderBy(desc(schema.voiceTakes.id));
      const styleRows = await db.select().from(schema.customStyles).where(eq(schema.customStyles.accountId, accountId)).orderBy(desc(schema.customStyles.id));
      const refRows = await db.select().from(schema.audioRefs).where(eq(schema.audioRefs.accountId, accountId)).orderBy(desc(schema.audioRefs.id));
      const engineRow = await getEngineRow(ctx, accountId);
      const jobRows = await db.select().from(schema.aiJobs).where(eq(schema.aiJobs.accountId, accountId)).orderBy(desc(schema.aiJobs.id)).limit(30);
      const accountRows = isOwnerViewer(ctx)
        ? await db.select().from(schema.accounts).orderBy(schema.accounts.id)
        : await db.select().from(schema.accounts).where(eq(schema.accounts.id, accountId));
      const [googleSetting] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "google_client_id"));
      return {
        songs: await Promise.all(songRows.map((row) => songWithUrl(ctx, row))),
        history: await Promise.all(all.slice(0, 12).map((row) => songWithUrl(ctx, row))),
        totalCreated: all.length,
        voices: voiceRows.map((v) => ({
          id: v.id, name: v.name, pitchHz: v.pitchHz, pitchLow: v.pitchLow,
          pitchHigh: v.pitchHigh, brightness: v.brightness, durationSec: v.durationSec,
          createdAt: v.createdAt.toISOString(),
        })),
        voiceTakes: await Promise.all(takeRows.map(async (t) => ({
          id: t.id, voiceId: t.voiceId, name: t.name,
          audioUrl: t.blobKey ? await ctx.blobs.getUrl(t.blobKey).catch(() => "") : "",
          fileName: t.fileName, contentType: t.contentType, durationSec: t.durationSec,
          pitchHz: t.pitchHz, brightness: t.brightness, createdAt: t.createdAt.toISOString(),
        }))),
        customStyles: styleRows.map((s) => ({
          id: s.id, name: s.name, description: s.description, baseStyle: s.baseStyle,
          createdAt: s.createdAt.toISOString(),
        })),
        audioRefs: refRows.map((r) => ({
          id: r.id, name: r.name, bpm: r.bpm, keyRoot: r.keyRoot, energy: r.energy,
          durationSec: r.durationSec, createdAt: r.createdAt.toISOString(),
        })),
engine: engineToOut(engineRow),
        jobs: jobRows.map(jobToOut),
        accounts: accountRows.map(accountToOut),
        activeAccountId: accountId,
        googleClientId: googleSetting?.value ?? "",
        sessionToken: issuedSession,
      };
    },
  }),

  recordCreations: defineAction({
    description: "Registra músicas recém-geradas no histórico de criações e devolve os registros com id.",
    request: z.object({ items: z.array(songParams).min(1).max(4) }),
    response: z.object({ songs: z.array(songOut), totalCreated: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const inserted: SongRow[] = [];
      for (const item of args.items) {
        const { sessionToken, ...rest } = item;
        const [row] = await db
          .insert(schema.songs)
          .values({ ...rest, accountId: await resolveAccountId(ctx, sessionToken), inLibrary: 0, favorite: 0, createdAt: now, updatedAt: now })
          .returning();
        if (row) inserted.push(row);
      }
      const all = await db.select({ id: schema.songs.id }).from(schema.songs).where(eq(schema.songs.accountId, await resolveAccountId(ctx, args.items[0]?.sessionToken)));
      ctx.invalidateQueries();
      return { songs: await Promise.all(inserted.map((row) => songWithUrl(ctx, row))), totalCreated: all.length };
    },
  }),

  saveToLibrary: defineAction({
    description: "Salva uma música gerada na biblioteca; se ela ainda não tiver registro, cria um já salvo.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      song: songParams,
    }),
    response: z.object({ song: songOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const { sessionToken: songSession, ...songRest } = args.song;
      const songAccountId = await resolveAccountId(ctx, songSession);
      if (args.id != null) {
        const [row] = await db
          .update(schema.songs)
          .set({ ...songRest, accountId: songAccountId, inLibrary: 1, updatedAt: now })
          .where(and(eq(schema.songs.id, args.id), eq(schema.songs.accountId, songAccountId)))
          .returning();
        if (row) {
          ctx.invalidateQueries();
          return { song: await songWithUrl(ctx, row) };
        }
      }
      const [row] = await db
        .insert(schema.songs)
        .values({ ...songRest, accountId: songAccountId, inLibrary: 1, favorite: 0, createdAt: now, updatedAt: now })
        .returning();
      if (!row) throw new Error("Não foi possível salvar a música.");
      ctx.invalidateQueries();
      return { song: await songWithUrl(ctx, row) };
    },
  }),

  renameSong: defineAction({
    description: "Renomeia uma música da biblioteca.",
    request: z.object({ id: z.number().int(), title: z.string().trim().min(1).max(120), sessionToken: z.string().max(200).default("") }),
    response: z.object({ song: songOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .update(schema.songs)
        .set({ title: args.title, updatedAt: new Date() })
        .where(and(eq(schema.songs.id, args.id), eq(schema.songs.accountId, await resolveAccountId(ctx, args.sessionToken))))
        .returning();
      if (!row) throw new Error("Música não encontrada.");
      ctx.invalidateQueries();
      return { song: await songWithUrl(ctx, row) };
    },
  }),

  toggleFavorite: defineAction({
    description: "Marca ou desmarca uma música como favorita.",
    request: z.object({ id: z.number().int(), favorite: z.boolean(), sessionToken: z.string().max(200).default("") }),
    response: z.object({ song: songOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .update(schema.songs)
        .set({ favorite: args.favorite ? 1 : 0, updatedAt: new Date() })
        .where(and(eq(schema.songs.id, args.id), eq(schema.songs.accountId, await resolveAccountId(ctx, args.sessionToken))))
        .returning();
      if (!row) throw new Error("Música não encontrada.");
      ctx.invalidateQueries();
      return { song: await songWithUrl(ctx, row) };
    },
  }),

  deleteSong: defineAction({
    description: "Exclui uma música definitivamente.",
    request: z.object({ id: z.number().int(), sessionToken: z.string().max(200).default("") }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.songs)
        .where(and(eq(schema.songs.id, args.id), eq(schema.songs.accountId, await resolveAccountId(ctx, args.sessionToken))));
      if (!row) return { ok: false };
      await db.delete(schema.songs).where(eq(schema.songs.id, args.id));
      if (row?.audioBlobKey) {
        try { await ctx.blobs.delete(row.audioBlobKey); } catch { /* arquivo já removido */ }
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveVoice: defineAction({
    description: "Salva um perfil de voz do usuário com a análise acústica feita no navegador.",
    request: z.object({
      name: z.string().trim().min(1).max(80),
      pitchHz: z.number().min(0).max(2000),
      pitchLow: z.number().min(0).max(2000),
      pitchHigh: z.number().min(0).max(3000),
      brightness: z.number().min(0).max(1),
      durationSec: z.number().min(0).max(3600),
      consent: z.literal(true),
      sessionToken: z.string().max(200).default(""),
    }),
    response: z.object({ voice: voiceOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.voices).values({
        accountId: await resolveAccountId(ctx, args.sessionToken),
        name: args.name, pitchHz: args.pitchHz, pitchLow: args.pitchLow,
        pitchHigh: args.pitchHigh, brightness: args.brightness, durationSec: args.durationSec,
      }).returning();
      if (!row) throw new Error("Não foi possível salvar a voz.");
      ctx.invalidateQueries();
      return { voice: { id: row.id, name: row.name, pitchHz: row.pitchHz, pitchLow: row.pitchLow, pitchHigh: row.pitchHigh, brightness: row.brightness, durationSec: row.durationSec, createdAt: row.createdAt.toISOString() } };
    },
  }),

  deleteVoice: defineAction({
    description: "Exclui um perfil de voz.",
    request: z.object({ id: z.number().int(), sessionToken: z.string().max(200).default("") }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [owner] = await db.select().from(schema.voices)
        .where(and(eq(schema.voices.id, args.id), eq(schema.voices.accountId, await resolveAccountId(ctx, args.sessionToken))));
      if (!owner) return { ok: false };
      const takes = await db.select().from(schema.voiceTakes).where(eq(schema.voiceTakes.voiceId, args.id));
      for (const take of takes) {
        if (take.blobKey) { try { await ctx.blobs.delete(take.blobKey); } catch { /* já removido */ } }
      }
      await db.delete(schema.voiceTakes).where(eq(schema.voiceTakes.voiceId, args.id));
      await db.delete(schema.voices).where(eq(schema.voices.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveVoiceTake: defineAction({
    description: "Salva uma gravação de voz (microfone ou arquivo) num perfil nomeado, guardando o áudio de verdade para referência/cover e dataset LoRA.",
    request: z.object({
      voiceId: z.number().int().nullable().default(null),
      voiceName: z.string().trim().max(80).default(""),
      takeName: z.string().trim().max(120).default(""),
      audioBase64: z.string().min(100).max(40000000),
      contentType: z.string().max(80).default("audio/webm"),
      fileName: z.string().max(160).default("voz.webm"),
      durationSec: z.number().min(0).max(3600).default(0),
      pitchHz: z.number().min(0).max(2000).default(0),
      pitchLow: z.number().min(0).max(2000).default(0),
      pitchHigh: z.number().min(0).max(3000).default(0),
      brightness: z.number().min(0).max(1).default(0.5),
      consent: z.literal(true),
      sessionToken: z.string().max(200).default(""),
    }),
    response: z.object({ voice: voiceOut, take: voiceTakeOut, message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const accountId = await resolveAccountId(ctx, args.sessionToken);
      let voice: typeof schema.voices.$inferSelect | undefined;
      if (args.voiceId != null) {
        [voice] = await db.select().from(schema.voices)
          .where(and(eq(schema.voices.id, args.voiceId), eq(schema.voices.accountId, accountId)));
      }
      if (!voice) {
        const name = args.voiceName.trim() || "minha-voz";
        [voice] = await db.insert(schema.voices).values({
          accountId,
          name, pitchHz: args.pitchHz, pitchLow: args.pitchLow,
          pitchHigh: args.pitchHigh, brightness: args.brightness, durationSec: args.durationSec,
        }).returning();
      }
      if (!voice) throw new Error("Não foi possível criar o perfil de voz.");
      const bytes = Buffer.from(args.audioBase64, "base64");
      if (bytes.length < 100) throw new Error("A gravação chegou vazia. Grave ou envie de novo.");
      const ext = (args.fileName.split(".").pop() || "webm").toLowerCase().replace(/[^a-z0-9]/g, "") || "webm";
      const blobKey = `voice-takes/voice-${voice.id}-${Date.now()}.${ext}`;
      await ctx.blobs.put(blobKey, bytes, { contentType: args.contentType || "audio/webm" });
      const [take] = await db.insert(schema.voiceTakes).values({
        accountId,
        voiceId: voice.id,
        name: args.takeName.trim() || args.fileName,
        blobKey,
        contentType: args.contentType || "audio/webm",
        fileName: args.fileName || `voz.${ext}`,
        durationSec: args.durationSec,
        pitchHz: args.pitchHz,
        brightness: args.brightness,
      }).returning();
      if (!take) throw new Error("Não foi possível salvar a gravação.");
      ctx.invalidateQueries();
      return {
        voice: { id: voice.id, name: voice.name, pitchHz: voice.pitchHz, pitchLow: voice.pitchLow, pitchHigh: voice.pitchHigh, brightness: voice.brightness, durationSec: voice.durationSec, createdAt: voice.createdAt.toISOString() },
        take: {
          id: take.id, voiceId: take.voiceId, name: take.name,
          audioUrl: await ctx.blobs.getUrl(take.blobKey).catch(() => ""),
          fileName: take.fileName, contentType: take.contentType, durationSec: take.durationSec,
          pitchHz: take.pitchHz, brightness: take.brightness, createdAt: take.createdAt.toISOString(),
        },
        message: `Gravação salva no perfil “${voice.name}”. Ela já pode entrar na criação como referência de timbre ou cover no motor oficial.`,
      };
    },
  }),

  deleteVoiceTake: defineAction({
    description: "Exclui uma gravação de voz de um perfil.",
    request: z.object({ id: z.number().int(), sessionToken: z.string().max(200).default("") }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [take] = await db.select().from(schema.voiceTakes)
        .where(and(eq(schema.voiceTakes.id, args.id), eq(schema.voiceTakes.accountId, await resolveAccountId(ctx, args.sessionToken))));
      if (!take) return { ok: false };
      await db.delete(schema.voiceTakes).where(eq(schema.voiceTakes.id, args.id));
      if (take?.blobKey) { try { await ctx.blobs.delete(take.blobKey); } catch { /* já removido */ } }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  exportVoiceDataset: defineAction({
    description: "Monta o dataset LoRA de um perfil de voz: manifesto com as gravações e URLs para baixar o pacote.",
    request: z.object({ voiceId: z.number().int(), sessionToken: z.string().max(200).default("") }),
    response: z.object({
      manifest: z.string(),
      takes: z.array(voiceTakeOut),
      message: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [voice] = await db.select().from(schema.voices)
        .where(and(eq(schema.voices.id, args.voiceId), eq(schema.voices.accountId, await resolveAccountId(ctx, args.sessionToken))));
      if (!voice) throw new Error("Perfil de voz não encontrado nesta conta.");
      const rows = await db.select().from(schema.voiceTakes)
        .where(eq(schema.voiceTakes.voiceId, args.voiceId))
        .orderBy(schema.voiceTakes.id);
      const takes = await Promise.all(rows.map(async (t) => ({
        id: t.id, voiceId: t.voiceId, name: t.name,
        audioUrl: t.blobKey ? await ctx.blobs.getUrl(t.blobKey).catch(() => "") : "",
        fileName: t.fileName, contentType: t.contentType, durationSec: t.durationSec,
        pitchHz: t.pitchHz, brightness: t.brightness, createdAt: t.createdAt.toISOString(),
      })));
      const totalSec = rows.reduce((acc, t) => acc + t.durationSec, 0);
      const manifest = JSON.stringify({
        perfil: voice.name,
        registroHz: voice.pitchHz,
        faixaHz: [voice.pitchLow, voice.pitchHigh],
        brilho: voice.brightness,
        totalGravacoes: rows.length,
        duracaoTotalSeg: Math.round(totalSec),
        uso: "Dataset para treino LoRA do ACE-Step 1.5 em servidor próprio (acestep training). Referência do projeto: cerca de 8 músicas/gravações por treino. Cada arquivo de áudio acompanha este manifesto no pacote baixado.",
        gravacoes: rows.map((t) => ({
          arquivo: t.fileName, nome: t.name, duracaoSeg: t.durationSec,
          alturaHz: t.pitchHz, criadoEm: t.createdAt.toISOString(),
        })),
      }, null, 2);
      return {
        manifest, takes,
        message: rows.length
          ? `Dataset de “${voice.name}”: ${rows.length} gravação(ões), ${Math.round(totalSec)}s no total.`
          : `O perfil “${voice.name}” ainda não tem gravações salvas — grave ou envie trechos na aba Vozes.`,
      };
    },
  }),

  saveCustomStyle: defineAction({
    description: "Salva um estilo musical próprio nomeado.",
    request: z.object({
      name: z.string().trim().min(1).max(80),
      description: z.string().max(500).default(""),
      baseStyle: z.string().min(1).max(40),
      sessionToken: z.string().max(200).default(""),
    }),
    response: z.object({ style: styleOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { sessionToken: _st, ...styleRest } = args;
      const [row] = await db.insert(schema.customStyles).values({ ...styleRest, accountId: await resolveAccountId(ctx, args.sessionToken) }).returning();
      if (!row) throw new Error("Não foi possível salvar o estilo.");
      ctx.invalidateQueries();
      return { style: { id: row.id, name: row.name, description: row.description, baseStyle: row.baseStyle, createdAt: row.createdAt.toISOString() } };
    },
  }),

  deleteCustomStyle: defineAction({
    description: "Exclui um estilo próprio.",
    request: z.object({ id: z.number().int(), sessionToken: z.string().max(200).default("") }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.customStyles)
        .where(and(eq(schema.customStyles.id, args.id), eq(schema.customStyles.accountId, await resolveAccountId(ctx, args.sessionToken))));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveAudioRef: defineAction({
    description: "Salva a análise de um áudio de referência do usuário.",
    request: z.object({
      name: z.string().trim().min(1).max(120),
      bpm: z.number().int().min(0).max(240),
      keyRoot: z.number().int().min(0).max(11),
      energy: z.number().int().min(1).max(10),
      durationSec: z.number().min(0).max(3600),
      sessionToken: z.string().max(200).default(""),
    }),
    response: z.object({ ref: refOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { sessionToken: _st2, ...refRest } = args;
      const [row] = await db.insert(schema.audioRefs).values({ ...refRest, accountId: await resolveAccountId(ctx, args.sessionToken) }).returning();
      if (!row) throw new Error("Não foi possível salvar a referência.");
      ctx.invalidateQueries();
      return { ref: { id: row.id, name: row.name, bpm: row.bpm, keyRoot: row.keyRoot, energy: row.energy, durationSec: row.durationSec, createdAt: row.createdAt.toISOString() } };
    },
  }),

  deleteAudioRef: defineAction({
    description: "Exclui um áudio de referência salvo.",
    request: z.object({ id: z.number().int(), sessionToken: z.string().max(200).default("") }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.audioRefs)
        .where(and(eq(schema.audioRefs.id, args.id), eq(schema.audioRefs.accountId, await resolveAccountId(ctx, args.sessionToken))));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveEngine: defineAction({
    description: "Salva a configuração do motor de IA conectável (servidor ACE-Step do usuário).",
    request: z.object({
      url: z.string().max(500).default(""),
      enabled: z.boolean().default(false),
      lastStatus: z.string().max(80).default("nao-configurado"),
      sessionToken: z.string().max(200).default(""),
    }),
    response: z.object({ engine: engineOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const accountId = await resolveAccountId(ctx, args.sessionToken);
      const existing = await getEngineRow(ctx, accountId);
      const values = { id: accountId, accountId, url: args.url.trim(), enabled: args.enabled ? 1 : 0, lastStatus: args.lastStatus, updatedAt: new Date() };
      if (existing) {
        await db.update(schema.engineSettings).set(values).where(eq(schema.engineSettings.accountId, accountId));
      } else {
        await db.insert(schema.engineSettings).values(values);
      }
      ctx.invalidateQueries();
      return { engine: { url: values.url, enabled: args.enabled, lastStatus: args.lastStatus, hasToken: Boolean(existing?.hfToken), username: existing?.hfUsername ?? "" } };
    },
  }),

  queueJob: defineAction({
    description: "Coloca um trabalho na fila do motor de IA conectável.",
    request: z.object({
      title: z.string().trim().min(1).max(120),
      prompt: z.string().max(1000).default(""),
      lyrics: z.string().max(8000).default(""),
      styleText: z.string().max(500).default(""),
      status: z.string().max(60).default("aguardando-conexao"),
      note: z.string().max(500).default(""),
      sessionToken: z.string().max(200).default(""),
    }),
    response: z.object({ job: jobOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { sessionToken: _st3, ...jobRest } = args;
      const [row] = await db.insert(schema.aiJobs).values({ ...jobRest, accountId: await resolveAccountId(ctx, args.sessionToken), updatedAt: new Date() }).returning();
      if (!row) throw new Error("Não foi possível enfileirar o trabalho.");
      ctx.invalidateQueries();
      return { job: jobToOut(row) };
    },
  }),

  updateJob: defineAction({
    description: "Atualiza o status de um trabalho da fila do motor de IA.",
    request: z.object({
      id: z.number().int(),
      status: z.string().max(60),
      note: z.string().max(500).default(""),
      sessionToken: z.string().max(200).default(""),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.update(schema.aiJobs).set({ status: args.status, note: args.note, updatedAt: new Date() }).where(and(eq(schema.aiJobs.id, args.id), eq(schema.aiJobs.accountId, await resolveAccountId(ctx, args.sessionToken))));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteJob: defineAction({
    description: "Remove um trabalho da fila do motor de IA.",
    request: z.object({ id: z.number().int(), sessionToken: z.string().max(200).default("") }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.aiJobs)
        .where(and(eq(schema.aiJobs.id, args.id), eq(schema.aiJobs.accountId, await resolveAccountId(ctx, args.sessionToken))));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveHfToken: defineAction({
    description: "Salva o token gratuito do Hugging Face do usuário para o motor ACE-Step (nunca devolvido ao cliente).",
    request: z.object({ token: z.string().trim().min(10).max(300), sessionToken: z.string().max(200).default("") }),
    response: z.object({ engine: engineOut, message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const accountId = await resolveAccountId(ctx, args.sessionToken);
      const existing = await getEngineRow(ctx, accountId);
      const values = {
        id: accountId, accountId, url: existing?.url ?? "", enabled: 1, lastStatus: "token-salvo",
        hfToken: args.token, hfUsername: existing?.hfUsername ?? "", updatedAt: new Date(),
      };
      if (existing) await db.update(schema.engineSettings).set(values).where(eq(schema.engineSettings.accountId, accountId));
      else await db.insert(schema.engineSettings).values(values);
      ctx.invalidateQueries();
      return {
        engine: engineToOut({ ...values, hfToken: args.token } as EngineRow),
        message: "Token salvo. Toque em “Testar conexão” para confirmar, ou já gere uma música com IA.",
      };
    },
  }),

  clearHfToken: defineAction({
    description: "Remove o token do Hugging Face salvo na plataforma.",
    request: z.object({ sessionToken: z.string().max(200).default("") }),
    response: z.object({ engine: engineOut, message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const accountId = await resolveAccountId(ctx, args.sessionToken);
      const existing = await getEngineRow(ctx, accountId);
      const values = {
        id: accountId, accountId, url: existing?.url ?? "", enabled: 1, lastStatus: "sem-token",
        hfToken: "", hfUsername: "", updatedAt: new Date(),
      };
      if (existing) await db.update(schema.engineSettings).set(values).where(eq(schema.engineSettings.accountId, accountId));
      else await db.insert(schema.engineSettings).values(values);
      ctx.invalidateQueries();
      return { engine: engineToOut(values as EngineRow), message: "Token removido desta conta." };
    },
  }),

  testHfConnection: defineAction({
    description: "Testa o token do Hugging Face e a disponibilidade do servidor ACE-Step.",
    request: z.object({ sessionToken: z.string().max(200).default("") }),
    response: z.object({ ok: z.boolean(), status: z.string(), message: z.string(), engine: engineOut }),
    async handler(ctx, args) {
      const accountId = await resolveAccountId(ctx, args.sessionToken);
      const engine = await getEngineRow(ctx, accountId);
      const token = engine?.hfToken ?? "";
      if (!token) {
        await setEngineStatus(ctx, "sem-token", undefined, accountId);
        return {
          ok: false, status: "sem-token",
          message: "Ainda não há token salvo. Crie a conta gratuita no Hugging Face, gere um token Read e cole aqui — o passo a passo está nesta tela.",
          engine: engineToOut(await getEngineRow(ctx, accountId)),
        };
      }
      let username = engine?.hfUsername ?? "";
      try {
        const who = await fetchWithTimeout(HF_WHOAMI, { headers: { Authorization: `Bearer ${token}` } }, 20000);
        if (who.status === 401 || who.status === 403) {
          await setEngineStatus(ctx, "token-invalido", undefined, accountId);
          return {
            ok: false, status: "token-invalido",
            message: "O Hugging Face recusou este token. Confira se copiou inteiro (começa com hf_) e se ele tem permissão de leitura (Read).",
            engine: engineToOut(await getEngineRow(ctx, accountId)),
          };
        }
        if (who.ok) {
          const data = await who.json().catch(() => ({})) as { name?: string; fullname?: string };
          username = data.name ?? username;
        }
      } catch {
        // rede instável no whoami: o teste do Space abaixo decide
      }
      try {
        const info = await fetchWithTimeout(`${HF_SPACE_OFFICIAL}/gradio_api/info`, {
          headers: { Authorization: `Bearer ${token}` },
        }, 30000);
        if (!info.ok) {
          const body = await info.text().catch(() => "");
          const c = classifyHfError(info.status, body);
          await setEngineStatus(ctx, c.engineStatus, username, accountId);
          return { ok: false, status: c.engineStatus, message: c.message, engine: engineToOut(await getEngineRow(ctx, accountId)) };
        }
        const parsed = await info.json().catch(() => ({})) as { named_endpoints?: Record<string, unknown> };
        if (!parsed.named_endpoints?.["/generation_wrapper"]) {
          await setEngineStatus(ctx, "erro", username, accountId);
          return {
            ok: false, status: "erro",
            message: "O servidor ACE-Step respondeu, mas sem o endpoint de geração esperado. Tente de novo mais tarde.",
            engine: engineToOut(await getEngineRow(ctx, accountId)),
          };
        }
      } catch {
        await setEngineStatus(ctx, "sem-resposta", username, accountId);
        return {
          ok: false, status: "sem-resposta",
          message: "Não consegui alcançar o servidor ACE-Step agora (ele pode estar acordando). Tente testar de novo em instantes.",
          engine: engineToOut(await getEngineRow(ctx, accountId)),
        };
      }
      await setEngineStatus(ctx, "conectado", username, accountId);
      ctx.invalidateQueries();
      return {
        ok: true, status: "conectado",
        message: username
          ? `Conectado como ${username}. O ACE-Step está pronto para gerar com a sua cota gratuita.`
          : "Conectado. O ACE-Step está pronto para gerar com a sua cota gratuita.",
        engine: engineToOut(await getEngineRow(ctx, accountId)),
      };
    },
  }),

  startAiGeneration: defineAction({
    description: "Cria um projeto e envia para o ACE-Step 1.5 no Hugging Face com o token do usuário; sem token, salva pronto para gerar.",
    request: aiParams.extend({
      voiceAudioBase64: z.string().max(40000000).default(""),
      voiceAudioContentType: z.string().max(80).default(""),
      voiceAudioFileName: z.string().max(160).default(""),
    }),
    response: z.object({ job: jobOut, message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const accountId = await resolveAccountId(ctx, args.sessionToken);
      const { voiceAudioBase64: _vb, voiceAudioContentType: _vc, voiceAudioFileName: _vf, sessionToken: _st4, ...storedParams } = args;
      const [row] = await db.insert(schema.aiJobs).values({
        accountId,
        title: args.title, prompt: args.caption, lyrics: args.lyrics, styleText: args.styleText,
        status: "criando", note: "", eventId: "", paramsJson: JSON.stringify(storedParams),
        resultSongIds: "[]", createdAt: now, updatedAt: now,
      }).returning();
      if (!row) throw new Error("Não foi possível criar o projeto.");
      const { voiceAudioBase64, voiceAudioContentType, voiceAudioFileName, ...params } = args;
      const { job, message } = await submitAiJob(ctx, row.id, { ...params, accountId }, voiceAudioBase64
        ? { base64: voiceAudioBase64, contentType: voiceAudioContentType, fileName: voiceAudioFileName }
        : undefined);
      ctx.invalidateQueries();
      return { job: jobToOut(job), message };
    },
  }),

  pollAiJob: defineAction({
    description: "Consulta o status de um trabalho do ACE-Step e, ao concluir, baixa o áudio e salva na biblioteca.",
    request: z.object({ id: z.number().int(), sessionToken: z.string().max(200).default("") }),
    response: z.object({ job: jobOut, songs: z.array(songOut), message: z.string() }),
    async handler(ctx, args) {
      const accountId = await resolveAccountId(ctx, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const [owned] = await db.select().from(schema.aiJobs)
        .where(and(eq(schema.aiJobs.id, args.id), eq(schema.aiJobs.accountId, accountId)));
      if (!owned) throw new Error("Trabalho não encontrado nesta conta.");
      // Uma conexão SSE longa: desconectar no meio pode cancelar o pedido
      // na fila, então esperamos o process_completed nesta mesma conexão.
      const { job, songs, message } = await pollAiJobOnce(ctx, args.id, 270000);
      return { job: jobToOut(job), songs, message };
    },
  }),

  retryAiJob: defineAction({
    description: "Reenvia manualmente um projeto salvo ao ACE-Step (nova tentativa explícita do usuário).",
    request: z.object({
      id: z.number().int(),
      voiceAudioBase64: z.string().max(40000000).default(""),
      voiceAudioContentType: z.string().max(80).default(""),
      voiceAudioFileName: z.string().max(160).default(""),
      sessionToken: z.string().max(200).default(""),
    }),
    response: z.object({ job: jobOut, message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const accountId = await resolveAccountId(ctx, args.sessionToken);
      const [job] = await db.select().from(schema.aiJobs)
        .where(and(eq(schema.aiJobs.id, args.id), eq(schema.aiJobs.accountId, accountId)));
      if (!job) throw new Error("Trabalho não encontrado nesta conta.");
      let params: AiParams;
      try {
        params = { ...aiParams.parse(JSON.parse(job.paramsJson || "{}")), accountId: job.accountId };
      } catch {
        throw new Error("Este trabalho antigo não tem parâmetros de geração salvos. Abra a aba Criar e gere de novo.");
      }
      const result = await submitAiJob(ctx, job.id, { ...params, seed: -1, accountId: job.accountId }, args.voiceAudioBase64
        ? { base64: args.voiceAudioBase64, contentType: args.voiceAudioContentType, fileName: args.voiceAudioFileName }
        : undefined);
      ctx.invalidateQueries();
      return { job: jobToOut(result.job), message: result.message };
    },
  }),

  createLocalAccount: defineAction({
    description: "Cria um diretório local separado (outra conta sem Google) com músicas, vozes, estilos e token isolados.",
    request: z.object({ name: z.string().trim().min(1).max(80) }),
    response: z.object({ account: accountOut, message: z.string(), sessionToken: z.string() }),
    async handler(ctx, args) {
      await ensureDefaultAccount(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.accounts).values({ name: args.name }).returning();
      if (!row) throw new Error("Não foi possível criar a conta.");
      ctx.invalidateQueries();
      return { account: accountToOut(row), message: `Conta “${row.name}” criada. Ela começa vazia, separada das outras.`, sessionToken: await issueSession(ctx, row.id) };
    },
  }),

  saveGoogleClientId: defineAction({
    description: "Salva o Client ID OAuth do Google usado pelo login (criado pelo usuário no Google Cloud Console).",
    request: z.object({ clientId: z.string().trim().max(300), sessionToken: z.string().max(200).default("") }),
    response: z.object({ googleClientId: z.string(), message: z.string() }),
    async handler(ctx, args) {
      const accountId = await resolveAccountId(ctx, args.sessionToken);
      if (accountId !== 1) throw new Error("Só a conta principal configura o login Google.");
      const db = ctx.db<typeof schema>();
      const value = args.clientId.trim();
      if (value && !value.endsWith(".apps.googleusercontent.com")) {
        throw new Error("Isso não parece um Client ID do Google (termina com .apps.googleusercontent.com).");
      }
      const [existing] = await db.select().from(schema.appSettings)
        .where(eq(schema.appSettings.key, "google_client_id"));
      if (existing) {
        await db.update(schema.appSettings).set({ value }).where(eq(schema.appSettings.key, "google_client_id"));
      } else {
        await db.insert(schema.appSettings).values({ key: "google_client_id", value });
      }
      ctx.invalidateQueries();
      return {
        googleClientId: value,
        message: value
          ? "Client ID salvo. Agora o botão “Entrar com Google” usa o seu projeto do Google Cloud."
          : "Client ID removido. O login Google fica desativado até salvar outro.",
      };
    },
  }),

  loginWithGoogle: defineAction({
    description: "Valida o token de identidade do Google, vincula a conta principal no primeiro login e devolve a conta ativa.",
    request: z.object({ credential: z.string().min(50).max(5000) }),
    response: z.object({ account: accountOut, message: z.string(), sessionToken: z.string() }),
    async handler(ctx, args) {
      await ensureDefaultAccount(ctx);
      const db = ctx.db<typeof schema>();
      const [setting] = await db.select().from(schema.appSettings)
        .where(eq(schema.appSettings.key, "google_client_id"));
      const clientId = setting?.value ?? "";
      if (!clientId) throw new Error("Salve primeiro o Client ID do Google na configuração de contas.");
      const res = await fetchWithTimeout(
        "https://oauth2.googleapis.com/tokeninfo",
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ id_token: args.credential }).toString(),
        }, 20000,
      );
      if (!res.ok) throw new Error("O Google não validou este login. Tente entrar de novo.");
      const info = await res.json().catch(() => ({})) as {
        aud?: string; iss?: string; sub?: string; email?: string; name?: string;
        picture?: string; exp?: string;
      };
      const expOk = !info.exp || Number(info.exp) * 1000 > Date.now();
      if (info.aud !== clientId || !info.sub || !expOk
        || (info.iss !== "https://accounts.google.com" && info.iss !== "accounts.google.com")) {
        throw new Error("O token do Google não corresponde a este aplicativo. Confira o Client ID.");
      }
      const [bySub] = await db.select().from(schema.accounts)
        .where(eq(schema.accounts.googleSub, info.sub));
      if (bySub) {
        const [updated] = await db.update(schema.accounts).set({
          email: info.email ?? bySub.email, name: info.name ?? bySub.name,
          picture: info.picture ?? bySub.picture,
        }).where(eq(schema.accounts.id, bySub.id)).returning();
        ctx.invalidateQueries();
        return { account: accountToOut(updated ?? bySub), message: `Entrou como ${info.email ?? info.name ?? "conta Google"}.`, sessionToken: await issueSession(ctx, bySub.id) };
      }
      const [principal] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, 1));
      if (principal && !principal.googleSub && isOwnerViewer(ctx)) {
        const [claimed] = await db.update(schema.accounts).set({
          googleSub: info.sub, email: info.email ?? "", name: info.name ?? principal.name,
          picture: info.picture ?? "",
        }).where(eq(schema.accounts.id, 1)).returning();
        ctx.invalidateQueries();
        return {
          account: accountToOut(claimed ?? principal),
          message: "Conta Google vinculada à conta principal: biblioteca, voz, token e “Mundo Cheio” continuam aqui, sem perda.",
          sessionToken: await issueSession(ctx, 1),
        };
      }
      const [created] = await db.insert(schema.accounts).values({
        googleSub: info.sub, email: info.email ?? "", name: info.name ?? "Conta Google",
        picture: info.picture ?? "",
      }).returning();
      if (!created) throw new Error("Não foi possível criar a conta Google.");
      ctx.invalidateQueries();
      return { account: accountToOut(created), message: `Conta Google criada: ${created.email || created.name}. Diretório separado e vazio.`, sessionToken: await issueSession(ctx, created.id) };
    },
  }),

  ensureMundoCheioProject: defineAction({
    description: "Garante o projeto pronto “Mundo Cheio” com a letra exata do usuário e, se houver token, tenta gerar no ACE-Step.",
    request: z.object({ sessionToken: z.string().max(200).default("") }),
    response: z.object({ job: jobOut, songs: z.array(songOut), message: z.string() }),
    async handler(ctx, args) {
      if (!(await canUseAccount(ctx, 1)) || (!isOwnerViewer(ctx) && (await sessionAccountId(ctx, args.sessionToken)) !== 1)) {
        throw new Error("Este projeto pertence à conta principal. Entre como dono do Space ou com o Google vinculado para gerá-lo.");
      }
      const db = ctx.db<typeof schema>();
      const jobs = await db.select().from(schema.aiJobs).where(eq(schema.aiJobs.accountId, 1)).orderBy(desc(schema.aiJobs.id));
      const mundoCheio = jobs.filter((j) => j.title === "Mundo Cheio" && j.paramsJson !== "{}");
      const existing = mundoCheio.find((j) => j.status === "concluido") ?? mundoCheio[0];
      const voices = await db.select().from(schema.voices).where(eq(schema.voices.accountId, 1)).orderBy(desc(schema.voices.id));
      const voice = voices[0];
      if (existing) {
        if (existing.status === "concluido") {
          const done = await pollAiJobOnce(ctx, existing.id, 1000);
          return { job: jobToOut(done.job), songs: done.songs, message: done.message };
        }
        const engine = await getEngineRow(ctx);
        if (!engine?.hfToken) {
          return { job: jobToOut(existing), songs: [], message: existing.note };
        }
        // Pedido ainda vivo na fila (formato novo): só acompanha o SSE.
        if (["na-fila", "gerando", "enviando"].includes(existing.status) && parseQueueRef(existing.eventId)) {
          const current = await pollAiJobOnce(ctx, existing.id, 480000);
          return { job: jobToOut(current.job), songs: current.songs, message: current.message };
        }
        // Sem token antes, pronto, ou falhou (ex.: o 404 do caminho antigo):
        // reenvia pelo protocolo de fila corrigido e acompanha até concluir.
        let params: AiParams;
        try { params = { ...aiParams.parse(JSON.parse(existing.paramsJson || "{}")), accountId: 1 }; }
        catch { return { job: jobToOut(existing), songs: [], message: existing.note }; }
        const submitted = await submitAiJob(ctx, existing.id, { ...params, seed: -1, engine: "oficial", accountId: 1 });
        if (!submitted.job.eventId) return { job: jobToOut(submitted.job), songs: [], message: submitted.message };
        const current = await pollAiJobOnce(ctx, existing.id, 480000);
        return { job: jobToOut(current.job), songs: current.songs, message: current.message };
      }
      const voiceNote = voice
        ? `Perfil de voz “${voice.name}” usado como referência descritiva de registro/timbre; o Space público não aceita áudio de referência, então não é um clone da sua voz.`
        : "Sem perfil de voz salvo ainda: a voz será masculina genérica do modelo até você gravar a sua na aba Vozes — não vou fingir que é a sua voz.";
      const caption = [
        "Brazilian emotional pop-rock ballad, male vocal singing in Portuguese, piano and acoustic guitar, restrained electric guitar, drums building into the chorus, melancholic mood of grief and urban loneliness, studio production",
        voice ? `vocal register around ${Math.round(voice.pitchHz)} Hz, ${voice.brightness >= 0.5 ? "bright" : "warm"} timbre, intimate and expressive delivery` : "intimate expressive male delivery",
      ].join(", ");
      const params: AiParams = { ...aiParams.parse({
        title: "Mundo Cheio",
        caption,
        description: "Balada pop-rock brasileira emocional sobre luto e solidão urbana — projeto pronto do teste final.",
        lyrics: MUNDO_CHEIO_LYRICS,
        styleText: "Balada pop-rock brasileira emocional · voz masculina em português · piano e violão · guitarra elétrica contida · bateria crescente no refrão · luto e solidão urbana · produção de estúdio",
        style: "balada", mood: "melancolico", bpm: 0, displayBpm: 76,
        keyscale: "", timesignature: "4/4", keyRoot: 9, scale: "menor",
        durationSec: 180, energy: 6, seed: -1, batchSize: 2,
        instrumental: false, thinking: true,
        extra: JSON.stringify({ kindLabel: "ACE-Step 1.5 · IA cantada", caption, source: "ace-step", finalTest: true }),
      }), accountId: 1 };
      const now = new Date();
      const [row] = await db.insert(schema.aiJobs).values({
        accountId: 1,
        title: params.title, prompt: params.caption, lyrics: params.lyrics, styleText: params.styleText,
        status: "pronto-para-gerar", note: voiceNote, eventId: "",
        paramsJson: JSON.stringify(params), resultSongIds: "[]", createdAt: now, updatedAt: now,
      }).returning();
      if (!row) throw new Error("Não foi possível salvar o projeto Mundo Cheio.");
      const engine = await getEngineRow(ctx);
      if (!engine?.hfToken) {
        const job = await updateJobRow(ctx, row.id, {
          status: "sem-token",
          note: `${voiceNote} Projeto pronto: cole seu token gratuito do Hugging Face na aba Motor IA e toque em “Gerar agora” para o ACE-Step cantar esta letra.`,
        });
        ctx.invalidateQueries();
        return { job: jobToOut(job), songs: [], message: job.note };
      }
      const submitted = await submitAiJob(ctx, row.id, params);
      if (!submitted.job.eventId) return { job: jobToOut(submitted.job), songs: [], message: submitted.message };
      const current = await pollAiJobOnce(ctx, row.id, 480000);
      return { job: jobToOut(current.job), songs: current.songs, message: current.message };
    },
  }),

} satisfies ActionsModule;
