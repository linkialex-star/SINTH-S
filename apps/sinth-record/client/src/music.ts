// XCAPE Studio — motor de composição procedural original.
// Gera partitura determinística a partir dos parâmetros + semente e a
// sintetiza com Web Audio API (ao vivo e via OfflineAudioContext p/ WAV).

export type StyleId =
  | "pop" | "rock" | "mpb" | "bossa" | "sertanejo" | "forro" | "funk" | "trap"
  | "eletronico" | "lofi" | "balada" | "gospel" | "samba" | "reggae" | "metal" | "jazz";

export interface StyleMixItem { style: StyleId; weight: number }
export interface Influences { style: number; reference: number; creativity: number; voice: number }
export interface VoiceProfileInfo { name: string; pitchHz: number; brightness: number }
export interface ReferenceInfo { name: string; bpm: number; keyRoot: number; energy: number }
export type MoodId =
  | "alegre" | "melancolico" | "romantico" | "energetico" | "calmo" | "sombrio";
export type ScaleId = "maior" | "menor" | "penta-maior" | "penta-menor" | "dorico";

export interface SongParams {
  title: string;
  description: string;
  lyrics: string;
  style: StyleId;
  mood: MoodId;
  bpm: number;
  keyRoot: number; // 0 = Dó ... 11 = Si
  scale: ScaleId;
  durationSec: number;
  energy: number; // 1..10
  seed: number;
  styleMix?: StyleMixItem[];
  styleText?: string;
  influences?: Influences;
  voiceProfile?: VoiceProfileInfo;
  reference?: ReferenceInfo;
  melodyGuide?: number[];
  instrumental?: boolean;
  replaceSection?: string;
  replaceSeed?: number;
  kindLabel?: string;
  sectionOrder?: string[];
  caption?: string;
  source?: string;
}

export interface Track extends SongParams {
  id: number | null;
  inLibrary: boolean;
  favorite: boolean;
  createdAt?: string;
  audioUrl?: string;
  audioFileName?: string;
  audioContentType?: string;
}

export const STYLES: { id: StyleId; label: string; hint: string; defaultBpm: number }[] = [
  { id: "pop", label: "Pop", hint: "refrão marcante", defaultBpm: 104 },
  { id: "rock", label: "Rock", hint: "guitarras e bateria firme", defaultBpm: 128 },
  { id: "mpb", label: "MPB", hint: "violão e harmonia rica", defaultBpm: 88 },
  { id: "bossa", label: "Bossa Nova", hint: "violão sincopado e leveza", defaultBpm: 82 },
  { id: "sertanejo", label: "Sertanejo", hint: "viola e refrão de estrada", defaultBpm: 96 },
  { id: "forro", label: "Forró", hint: "sanfona, zabumba e arrasta-pé", defaultBpm: 112 },
  { id: "funk", label: "Funk", hint: "groove e batida dançante", defaultBpm: 130 },
  { id: "trap", label: "Trap", hint: "808, hi-hats rápidos e clima noturno", defaultBpm: 140 },
  { id: "eletronico", label: "Eletrônico", hint: "synths e pista", defaultBpm: 124 },
  { id: "lofi", label: "Lo-fi", hint: "clima de chuva e fita", defaultBpm: 76 },
  { id: "balada", label: "Balada", hint: "piano e emoção", defaultBpm: 72 },
  { id: "gospel", label: "Gospel", hint: "piano, coro e elevação", defaultBpm: 84 },
  { id: "samba", label: "Samba", hint: "cavaquinho, pandeiro e balanço", defaultBpm: 100 },
  { id: "reggae", label: "Reggae", hint: "contratempo e brisa", defaultBpm: 76 },
  { id: "metal", label: "Metal", hint: "riffs pesados e bateria intensa", defaultBpm: 150 },
  { id: "jazz", label: "Jazz", hint: "harmonia sofisticada e swing", defaultBpm: 96 },
];

export const MOODS: { id: MoodId; label: string }[] = [
  { id: "alegre", label: "Alegre" },
  { id: "melancolico", label: "Melancólico" },
  { id: "romantico", label: "Romântico" },
  { id: "energetico", label: "Energético" },
  { id: "calmo", label: "Calmo" },
  { id: "sombrio", label: "Sombrio" },
];

export const SCALES: { id: ScaleId; label: string; intervals: number[]; minorFamily: boolean }[] = [
  { id: "maior", label: "maior", intervals: [0, 2, 4, 5, 7, 9, 11], minorFamily: false },
  { id: "menor", label: "menor", intervals: [0, 2, 3, 5, 7, 8, 10], minorFamily: true },
  { id: "penta-maior", label: "pentatônica maior", intervals: [0, 2, 4, 7, 9], minorFamily: false },
  { id: "penta-menor", label: "pentatônica menor", intervals: [0, 3, 5, 7, 10], minorFamily: true },
  { id: "dorico", label: "dórico", intervals: [0, 2, 3, 5, 7, 9, 10], minorFamily: true },
];

export const NOTE_NAMES = ["Dó", "Dó#", "Ré", "Ré#", "Mi", "Fá", "Fá#", "Sol", "Sol#", "Lá", "Lá#", "Si"];

export function styleLabel(id: string): string {
  return STYLES.find((s) => s.id === id)?.label ?? id;
}
export function moodLabel(id: string): string {
  return MOODS.find((m) => m.id === id)?.label ?? id;
}
export function keyLabel(root: number, scale: string): string {
  const s = SCALES.find((x) => x.id === scale);
  return `${NOTE_NAMES[root] ?? "Dó"} ${s?.label ?? scale}`;
}

// ---------- semente determinística ----------
export function hashText(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seedFromText(parts: string[]): number {
  return hashText(parts.join("|").toLowerCase().trim()) % 2147483647;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- detecção de palavras-chave ----------
function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

const MOOD_KEYWORDS: [MoodId, string[]][] = [
  ["melancolico", ["triste", "saudade", "chorar", "choro", "melancol", "sozinho", "solidão", "solidao", "adeus", "perdi", "dor ", "magoa", "nostalg"]],
  ["romantico", ["amor", "apaixon", "beijo", "coração", "coracao", "romantic", "namor", "ela ", "ele ", "abraço", "abraco", "paixão", "paixao"]],
  ["energetico", ["festa", "dançar", "dancar", "pista", "animad", "energia", "balada dançante", "pular", "verão", "verao", "praia", "carnaval"]],
  ["calmo", ["calma", "calmo", "mar ", "rio", "amanhecer", "pôr do sol", "por do sol", "brisa", "descanso", "paz", "medita", "chuva leve"]],
  ["sombrio", ["noite escura", "sombrio", "medo", "trevas", "escuro", "assombr", "morte", "abismo", "pesadelo"]],
  ["alegre", ["alegre", "feliz", "sol ", "sorriso", "celebrar", "vitória", "vitoria", "liberdade", "voar", "céu azul", "ceu azul"]],
];

const STYLE_KEYWORDS: [StyleId, string[]][] = [
  ["rock", ["rock", "guitarra", "estrada de moto", "rebelde"]],
  ["mpb", ["bossa", "mpb", "violão", "violao", "samba", "café", "cafe"]],
  ["sertanejo", ["sertanejo", "viola", "roça", "roca", "fazenda", "peão", "peao", "interior"]],
  ["funk", ["funk", "baile", "favela", "quebrada", "batidão", "batidao"]],
  ["eletronico", ["eletrônico", "eletronico", "synth", "neon", "futuro", "robô", "robo", "cyber"]],
  ["lofi", ["lo-fi", "lofi", "chuva na janela", "estudar", "fita cassete", "quarto"]],
  ["balada", ["balada", "piano", "carta de amor", "despedida"]],
  ["forro", ["forró", "forro", "sanfona", "zabumba", "arrasta-pé"]],
  ["trap", ["trap", "808"]],
  ["gospel", ["gospel", "louvor", "igreja", "fé", "fe em deus"]],
  ["samba", ["samba", "pandeiro", "cavaquinho", "pagode"]],
  ["reggae", ["reggae", "contratempo"]],
  ["metal", ["metal", "riff pesado", "headbang"]],
  ["jazz", ["jazz", "swing", "saxofone", "sax"]],
  ["bossa", ["bossa nova", "bossa"]],
  ["pop", ["pop", "refrão chiclete", "refrao chiclete", "hit"]],
];

export interface Detection {
  style?: StyleId;
  mood?: MoodId;
  tags: string[];
}

export function detectFromText(text: string): Detection {
  const t = ` ${normalize(text)} `;
  const tags: string[] = [];
  let mood: MoodId | undefined;
  let style: StyleId | undefined;
  for (const [id, words] of MOOD_KEYWORDS) {
    if (words.some((w) => t.includes(normalize(w)))) { mood = id; break; }
  }
  for (const [id, words] of STYLE_KEYWORDS) {
    if (words.some((w) => t.includes(normalize(w)))) { style = id; break; }
  }
  if (style) tags.push(styleLabel(style));
  if (mood) tags.push(moodLabel(mood));
  return { style, mood, tags };
}

export const IDEAS: { text: string; title: string }[] = [
  { text: "Uma música alegre sobre pegar a estrada ao amanhecer com o coração leve e o céu azul", title: "Estrada ao Amanhecer" },
  { text: "Balada romântica de piano sobre um amor que ficou numa carta nunca enviada", title: "Carta Não Enviada" },
  { text: "Funk de baile com batidão, festa na quebrada até o sol nascer", title: "Até o Sol Nascer" },
  { text: "Lo-fi calmo de chuva na janela, café quente e saudade boa de quem mora longe", title: "Chuva na Janela" },
  { text: "Rock de guitarra sobre liberdade, moto na estrada e nenhum plano pra voltar", title: "Sem Plano de Volta" },
  { text: "Bossa nova com violão sobre o mar, brisa e um abraço no pôr do sol", title: "Brisa do Mar" },
  { text: "Sertanejo de viola sobre a roça, o interior e um amor que espera na porteira", title: "Amor na Porteira" },
  { text: "Eletrônico neon sobre dançar na pista numa cidade do futuro que nunca dorme", title: "Cidade Neon" },
  { text: "Pop energético de verão, praia, sorriso e refrão chiclete pra cantar junto", title: "Verão em Mim" },
  { text: "Canção melancólica de saudade, adeus na estação e um coração sozinho", title: "Adeus na Estação" },
  { text: "Música sombria de noite escura, medo e um abismo que chama pelo nome", title: "Noite Escura" },
  { text: "Pop romântico sobre se apaixonar no meio da cidade e voar sem sair do chão", title: "Voar Sem Sair do Chão" },
  { text: "Balada de despedida com piano, dor e a esperança de um recomeço", title: "Recomeço" },
  { text: "MPB calma sobre rio, amanhecer e paz depois da tempestade", title: "Depois da Tempestade" },
  { text: "Rock rebelde sobre vitória, liberdade e gritar pro céu azul", title: "Gritar pro Céu" },
  { text: "Lo-fi de quarto, fita cassete e nostalgia de um verão que não volta", title: "Fita Cassete" },
];

export function autoTitle(description: string): string {
  const words = description.replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter((w) => w.length > 2);
  const stop = new Set(["uma", "sobre", "com", "para", "que", "música", "musica", "canção", "cancao"]);
  const picked = words.filter((w) => !stop.has(w.toLowerCase())).slice(0, 4);
  if (!picked.length) return "Nova Música";
  return picked.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

// ---------- composição ----------
export interface Section { name: string; kind: string; startBeat: number; bars: number }
export interface NoteEvent { startBeat: number; durBeat: number; midi: number; kind: "melody" | "pad" | "pluck" | "piano" | "arp" | "strum" | "bass"; vel: number }
export interface DrumEvent { startBeat: number; type: "kick" | "snare" | "hat" | "openhat" | "crash"; vel: number }
export interface Score {
  durationSec: number;
  totalBeats: number;
  sections: Section[];
  notes: NoteEvent[];
  drums: DrumEvent[];
  chords: string[];
}

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];
const MAJOR_QUALITIES = ["maj", "min", "min", "maj", "maj", "min", "dim"];
const MINOR_QUALITIES = ["min", "dim", "maj", "min", "min", "maj", "maj"];

const PROGRESSIONS: Record<StyleId, { major: number[]; minor: number[] }> = {
  pop: { major: [0, 4, 5, 3], minor: [0, 5, 2, 6] },
  rock: { major: [0, 3, 4, 0], minor: [0, 6, 5, 6] },
  mpb: { major: [1, 4, 0, 5], minor: [0, 3, 5, 4] },
  sertanejo: { major: [0, 4, 5, 3], minor: [0, 5, 2, 6] },
  funk: { major: [5, 3, 0, 4], minor: [0, 6, 5, 6] },
  eletronico: { major: [5, 3, 0, 4], minor: [0, 5, 2, 6] },
  lofi: { major: [1, 4, 0, 5], minor: [0, 3, 5, 4] },
  balada: { major: [0, 5, 3, 4], minor: [0, 5, 2, 4] },
  bossa: { major: [0, 1, 4, 0], minor: [0, 3, 5, 4] },
  forro: { major: [0, 4, 0, 3], minor: [0, 6, 5, 6] },
  trap: { major: [5, 3, 0, 4], minor: [0, 5, 2, 6] },
  gospel: { major: [0, 3, 0, 4], minor: [0, 5, 2, 4] },
  samba: { major: [0, 5, 1, 4], minor: [0, 3, 5, 4] },
  reggae: { major: [0, 3, 0, 4], minor: [0, 6, 5, 6] },
  metal: { major: [0, 6, 5, 6], minor: [0, 6, 5, 3] },
  jazz: { major: [1, 4, 0, 5], minor: [1, 4, 0, 5] },
};

function planSections(totalBars: number): { name: string; kind: string; bars: number }[] {
  const templates: Record<string, [string, string, number][]> = {
    short: [["Intro", "intro", 2], ["Verso", "verse", 4], ["Refrão", "chorus", 4], ["Final", "outro", 2]],
    medium: [["Intro", "intro", 2], ["Verso", "verse", 4], ["Refrão", "chorus", 4], ["Verso 2", "verse", 4], ["Refrão", "chorus", 4], ["Final", "outro", 2]],
    long: [["Intro", "intro", 2], ["Verso", "verse", 4], ["Refrão", "chorus", 4], ["Verso 2", "verse", 4], ["Refrão", "chorus", 4], ["Ponte", "bridge", 4], ["Refrão final", "chorus", 4], ["Final", "outro", 2]],
  };
  const key = totalBars <= 14 ? "short" : totalBars <= 24 ? "medium" : "long";
  const base = templates[key] ?? templates.medium!;
  const baseTotal = base.reduce((a, s) => a + s[2], 0);
  const sections = base.map(([name, kind, bars]) => ({ name, kind, bars }));
  let diff = totalBars - baseTotal;
  // distribui a diferença nos versos/refrões, mantendo o total exato
  let i = 0;
  while (diff !== 0 && sections.length) {
    const idx = 1 + (i % Math.max(1, sections.length - 2));
    const sec = sections[idx]!;
    if (diff > 0) { sec.bars += 1; diff -= 1; }
    else if (sec.bars > 2) { sec.bars -= 1; diff += 1; }
    i++;
    if (i > 200) break;
  }
  return sections.filter((s) => s.bars > 0);
}

const RHYTHMS: Record<StyleId, [number, number][][]> = {
  // padrões de melodia em 2 compassos (8 tempos): [início, duração]
  pop: [
    [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1], [3, 1], [4, 1], [5, 0.5], [5.5, 0.5], [6, 2]],
    [[0, 0.5], [0.5, 0.5], [1, 1], [2, 0.5], [2.5, 0.5], [3, 1], [4, 1.5], [5.5, 0.5], [6, 1], [7, 1]],
  ],
  rock: [
    [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 1], [3, 1], [4, 0.5], [4.5, 0.5], [5, 0.5], [5.5, 0.5], [6, 2]],
    [[0, 1], [1, 1], [2, 0.5], [2.5, 0.5], [3, 1], [4, 1], [5, 1], [6, 0.5], [6.5, 0.5], [7, 1]],
  ],
  mpb: [
    [[0, 1.5], [1.5, 0.5], [2, 1], [3.5, 0.5], [4, 1.5], [5.5, 0.5], [6, 1], [7, 1]],
    [[0.5, 1], [1.5, 1], [2.5, 0.5], [3, 1], [4.5, 1], [5.5, 0.5], [6, 2]],
  ],
  sertanejo: [
    [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1]],
    [[0, 0.5], [0.5, 0.5], [1, 1], [2, 2], [4, 0.5], [4.5, 0.5], [5, 1], [6, 2]],
  ],
  funk: [
    [[0, 0.5], [0.75, 0.5], [1.5, 0.5], [2.25, 0.5], [3, 1], [4, 0.5], [4.75, 0.5], [5.5, 0.5], [6.25, 0.5], [7, 1]],
    [[0, 0.75], [1, 0.5], [1.75, 0.5], [2.5, 0.5], [3, 1], [4, 0.75], [5, 0.5], [5.75, 0.5], [6.5, 0.5], [7, 1]],
  ],
  eletronico: [
    [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1]],
    [[0, 0.5], [0.5, 0.5], [1, 1], [2, 0.5], [2.5, 0.5], [3, 1], [4, 0.5], [4.5, 0.5], [5, 1], [6, 2]],
  ],
  lofi: [
    [[0, 2], [2.5, 1], [4, 2], [6.5, 1.5]],
    [[0, 1.5], [2, 1], [3.5, 0.5], [4, 2], [6, 2]],
  ],
  balada: [
    [[0, 2], [2, 1], [3, 1], [4, 2], [6, 2]],
    [[0, 1], [1, 1], [2, 2], [4, 1], [5, 1], [6, 2]],
  ],
  bossa: [
    [[0, 1.5], [1.5, 0.5], [2.5, 1], [4, 1.5], [5.5, 0.5], [6.5, 1.5]],
    [[0.5, 1], [2, 1], [3.5, 0.5], [4.5, 1], [6, 2]],
  ],
  forro: [
    [[0, 0.5], [0.5, 0.5], [1, 1], [2, 0.5], [2.5, 0.5], [3, 1], [4, 0.5], [4.5, 0.5], [5, 1], [6, 1], [7, 1]],
    [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1], [3, 1], [4, 1], [5, 0.5], [5.5, 0.5], [6, 2]],
  ],
  trap: [
    [[0, 1], [1.5, 0.5], [2, 1], [3.5, 0.5], [4, 1], [5.5, 0.5], [6, 2]],
    [[0, 0.5], [0.5, 0.5], [1, 1.5], [3, 1], [4, 0.5], [4.5, 0.5], [5, 1.5], [7, 1]],
  ],
  gospel: [
    [[0, 1], [1, 1], [2, 2], [4, 1], [5, 1], [6, 2]],
    [[0, 2], [2, 0.5], [2.5, 0.5], [3, 1], [4, 2], [6, 1], [7, 1]],
  ],
  samba: [
    [[0, 0.5], [0.75, 0.5], [1.5, 0.5], [2, 1], [3, 1], [4, 0.5], [4.75, 0.5], [5.5, 0.5], [6, 1], [7, 1]],
    [[0, 1], [1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 1], [4, 1], [5.5, 0.5], [6, 2]],
  ],
  reggae: [
    [[0.5, 1], [2.5, 1], [4.5, 1], [6.5, 1.5]],
    [[0, 1.5], [2.5, 0.5], [3, 1], [4, 1.5], [6.5, 1.5]],
  ],
  metal: [
    [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 1], [4, 0.5], [4.5, 0.5], [5, 0.5], [5.5, 0.5], [6, 2]],
    [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1], [3, 1], [4, 1], [5, 0.5], [5.5, 0.5], [6, 1], [7, 1]],
  ],
  jazz: [
    [[0, 1.5], [2, 0.5], [2.5, 1], [4, 1], [5.5, 0.5], [6, 2]],
    [[0.5, 1], [1.5, 0.5], [2, 1.5], [4.5, 1], [6, 1], [7, 1]],
  ],
};

const DRUM_PATTERNS: Record<StyleId, { kick: number[]; snare: number[]; hat: number[]; open?: number[] }> = {
  pop: { kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  rock: { kick: [0, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [14] },
  mpb: { kick: [0, 7, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  sertanejo: { kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  funk: { kick: [0, 3, 6, 8, 11], snare: [4, 12], hat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
  eletronico: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], open: [14] },
  lofi: { kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  balada: { kick: [0, 8], snare: [4, 12], hat: [0, 4, 8, 12] },
  bossa: { kick: [0, 8], snare: [3, 6, 11, 14], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  forro: { kick: [0, 4, 8, 12], snare: [2, 6, 10, 14], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  trap: { kick: [0, 7, 10], snare: [8], hat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
  gospel: { kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  samba: { kick: [0, 6, 8, 14], snare: [4, 7, 12, 15], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  reggae: { kick: [8], snare: [8], hat: [0, 4, 8, 12] },
  metal: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [14] },
  jazz: { kick: [0, 8], snare: [4, 12], hat: [0, 3, 4, 7, 8, 11, 12, 15] },
};

const scoreCache = new Map<string, Score>();

export function compose(params: SongParams): Score {
  const cacheKey = JSON.stringify(params);
  const cached = scoreCache.get(cacheKey);
  if (cached) return cached;

  const rng = mulberry32(params.seed * 2654435761 + hashText(params.description + params.lyrics + (params.styleText ?? "")));
  const influences = params.influences ?? { style: 70, reference: 50, creativity: 40, voice: 70 };
  const creativity = influences.creativity / 100;
  const styleInfluence = influences.style / 100;
  const harmonyStyle: StyleId =
    params.style === "bossa" || params.style === "samba" || params.style === "jazz" ? "mpb"
    : params.style === "forro" ? "sertanejo"
    : params.style === "gospel" ? "balada"
    : params.style === "trap" ? "funk"
    : params.style === "metal" ? "rock"
    : params.style === "reggae" ? "pop"
    : params.style;
  const secondaryStyle = (params.styleMix ?? []).filter((m) => m.style !== params.style).sort((a, b) => b.weight - a.weight)[0];
  const scaleDef = SCALES.find((s) => s.id === params.scale) ?? SCALES[0]!;
  const intervals = scaleDef.intervals;
  const minorFamily = scaleDef.minorFamily || params.mood === "sombrio";
  const familyScale = minorFamily ? MINOR_SCALE : MAJOR_SCALE;
  const qualities = minorFamily ? MINOR_QUALITIES : MAJOR_QUALITIES;
  const progression = (minorFamily ? PROGRESSIONS[params.style].minor : PROGRESSIONS[params.style].major).slice();
  // variação determinística da progressão por semente (rotação)
  const rotation = Math.floor(rng() * progression.length);
  const prog = progression.map((_, i) => progression[(i + rotation) % progression.length]!);

  const beatSec = 60 / params.bpm;
  const barSec = beatSec * 4;
  const totalBars = Math.max(8, Math.round(params.durationSec / barSec));
  const lyricTags = [...params.lyrics.matchAll(/\[([^\]]+)\]/g)].map((m) => (m[1] ?? "").trim().toLowerCase());
  const tagKind = (tag: string) =>
    tag.includes("refr") || tag.includes("coro") ? "chorus"
    : tag.includes("ponte") || tag.includes("bridge") ? "bridge"
    : tag.includes("intro") ? "intro"
    : tag.includes("final") || tag.includes("outro") ? "outro"
    : "verse";
  const sectionPlan = lyricTags.length >= 2
    ? lyricTags.map((tag, i) => {
        const kind = tagKind(tag);
        const bars = Math.max(2, Math.round(totalBars / lyricTags.length));
        return { name: tag.charAt(0).toUpperCase() + tag.slice(1), kind, bars: i === lyricTags.length - 1 ? Math.max(2, totalBars - bars * (lyricTags.length - 1)) : bars };
      })
    : params.sectionOrder && params.sectionOrder.length >= 2
    ? params.sectionOrder.map((kind, i) => {
        const names: Record<string, string> = { intro: "Intro", verse: "Verso", chorus: "Refrão", bridge: "Ponte", outro: "Final" };
        const baseBars = kind === "intro" || kind === "outro" ? 2 : 4;
        const baseTotal = params.sectionOrder!.reduce((a, k) => a + (k === "intro" || k === "outro" ? 2 : 4), 0);
        const bars = i === params.sectionOrder!.length - 1
          ? Math.max(2, totalBars - Math.round((baseTotal - baseBars) * totalBars / baseTotal))
          : Math.max(2, Math.round(baseBars * totalBars / baseTotal));
        return { name: names[kind] ?? kind, kind, bars };
      })
    : planSections(totalBars);
  const sections: Section[] = [];
  let barCursor = 0;
  for (const s of sectionPlan) {
    sections.push({ name: s.name, kind: s.kind, startBeat: barCursor * 4, bars: s.bars });
    barCursor += s.bars;
  }
  const totalBeats = totalBars * 4;
  const durationSec = totalBeats * beatSec;

  const rootMidi = 60 + ((params.keyRoot + 6) % 12) - 6; // tônica perto do dó central
  const degreeToMidi = (deg: number) => {
    const len = intervals.length;
    const octave = Math.floor(deg / len);
    const idx = ((deg % len) + len) % len;
    return rootMidi + 12 + (intervals[idx] ?? 0) + octave * 12;
  };

  const chordForBar = (bar: number) => {
    const degree = prog[bar % prog.length] ?? 0;
    const rootSemi = familyScale[degree] ?? 0;
    const quality = qualities[degree] ?? "maj";
    const third = quality === "maj" ? 4 : 3;
    const fifth = quality === "dim" ? 6 : 7;
    const tones = [0, third, fifth];
    if (harmonyStyle === "mpb" || harmonyStyle === "lofi" || harmonyStyle === "balada" || creativity > 0.75) {
      tones.push(quality === "maj" ? 11 : 10); // sétima
      if (harmonyStyle !== "balada" && rng() > 0.5 - creativity * 0.3) tones.push(14); // nona
    }
    const root = rootMidi - 12 + rootSemi;
    const name = `${NOTE_NAMES[(params.keyRoot + rootSemi) % 12]}${quality === "min" ? "m" : quality === "dim" ? "°" : ""}${tones.length > 3 ? "7" : ""}`;
    return { degree, rootSemi, quality, tones, root, name, pitchClasses: tones.map((t) => (params.keyRoot + rootSemi + t) % 12) };
  };

  const notes: NoteEvent[] = [];
  const drums: DrumEvent[] = [];
  const chords: string[] = [];
  const energyNorm = params.energy / 10;
  const lyricLines = params.lyrics.split("\n").map((l) => l.trim()).filter(Boolean);
  const avgWords = lyricLines.length
    ? lyricLines.reduce((a, l) => a + l.split(/\s+/).length, 0) / lyricLines.length
    : 0;
  const lyricDensity = lyricLines.length ? Math.min(1.4, Math.max(0.7, avgWords / 7)) : 1;

  // motivos melódicos (graus da escala) reutilizados com variação
  const makeMotif = (register: number): number[] => {
    const motif: number[] = [];
    let deg = register + Math.floor(rng() * 3);
    for (let i = 0; i < 16; i++) {
      motif.push(deg);
      const steps = creativity > 0.65 ? [-4, -3, -2, -1, 0, 1, 2, 3, 4] : creativity < 0.25 ? [-1, -1, 0, 0, 1, 1] : [-2, -1, -1, 0, 1, 1, 2, 3];
      const step = steps[Math.floor(rng() * steps.length)] ?? 1;
      deg = Math.max(-2, Math.min(intervals.length + 3, deg + step));
      if (i === 7) deg = register + Math.floor(rng() * 2); // respira no meio
    }
    return motif;
  };
  const guideDegrees = (params.melodyGuide ?? []).length >= 4
    ? (params.melodyGuide ?? []).map((midi) => {
        let best = 0; let bestDist = 999;
        for (let d = -4; d <= intervals.length + 5; d++) {
          const dist = Math.abs(degreeToMidi(d) - midi);
          if (dist < bestDist) { bestDist = dist; best = d; }
        }
        return best;
      })
    : null;
  const chorusMotif = guideDegrees ?? makeMotif(2);
  const verseMotif = makeMotif(0);
  const bridgeMotif = makeMotif(1);
  const altMotif = (() => {
    const altRng = mulberry32((params.replaceSeed ?? params.seed + 31337) * 40503);
    const motif: number[] = [];
    let deg = 1 + Math.floor(altRng() * 3);
    for (let i = 0; i < 16; i++) {
      motif.push(deg);
      deg = Math.max(-2, Math.min(intervals.length + 3, deg + [-2, -1, 0, 1, 2][Math.floor(altRng() * 5)]!));
    }
    return motif;
  })();

  const snapToChord = (deg: number, pitchClasses: number[]): number => {
    for (const delta of [0, 1, -1, 2, -2]) {
      const midi = degreeToMidi(deg + delta);
      if (pitchClasses.includes(((midi % 12) + 12) % 12)) return deg + delta;
    }
    return deg;
  };

  const sectionIntensity = (kind: string) =>
    kind === "intro" ? 0.45 : kind === "verse" ? 0.75 : kind === "chorus" ? 1 : kind === "bridge" ? 0.6 : 0.5;

  for (const section of sections) {
    const intensity = sectionIntensity(section.kind) * (0.55 + energyNorm * 0.65);
    for (let b = 0; b < section.bars; b++) {
      const bar = section.startBeat / 4 + b;
      const barBeat = bar * 4;
      const chord = chordForBar(bar);
      if (b === 0 || chords[chords.length - 1] !== chord.name) chords.push(chord.name);
      const fade = section.kind === "outro" ? 1 - (b / Math.max(1, section.bars)) * 0.6 : 1;

      // ---- harmonia ----
      const voicing = chord.tones.map((t) => chord.root + 12 + t);
      const harmVel = 0.32 * intensity * fade;
      if (harmonyStyle === "rock") {
        const power = [chord.root, chord.root + 7, chord.root + 12];
        for (let e = 0; e < 8; e++) {
          for (const m of power) notes.push({ startBeat: barBeat + e * 0.5, durBeat: 0.45, midi: m, kind: "strum", vel: harmVel * (e % 2 ? 0.7 : 1) });
        }
      } else if (harmonyStyle === "mpb") {
        for (const at of [0, 1.5, 2, 3.5]) {
          voicing.forEach((m, i) => notes.push({ startBeat: barBeat + at + i * 0.03, durBeat: 0.9, midi: m, kind: "pluck", vel: harmVel }));
        }
      } else if (harmonyStyle === "sertanejo") {
        const pattern = [0, 1, 2, 1, 0, 1, 2, 1];
        pattern.forEach((vi, e) => {
          const m = voicing[vi % voicing.length] ?? chord.root + 12;
          notes.push({ startBeat: barBeat + e * 0.5, durBeat: 0.5, midi: m, kind: "pluck", vel: harmVel * 1.1 });
        });
        if (section.kind === "chorus") {
          voicing.forEach((m, i) => notes.push({ startBeat: barBeat + i * 0.02, durBeat: 1, midi: m, kind: "strum", vel: harmVel * 0.8 }));
        }
      } else if (harmonyStyle === "funk") {
        for (const at of [0, 0.75, 1.5, 2.25, 3, 3.75]) {
          voicing.slice(0, 3).forEach((m) => notes.push({ startBeat: barBeat + at, durBeat: 0.22, midi: m + 12, kind: "pluck", vel: harmVel * 0.9 }));
        }
      } else if (harmonyStyle === "eletronico") {
        voicing.forEach((m) => notes.push({ startBeat: barBeat, durBeat: 4, midi: m, kind: "pad", vel: harmVel * 0.8 }));
        const steps = params.energy >= 7 ? 16 : 8;
        for (let s = 0; s < steps; s++) {
          const m = (voicing[s % voicing.length] ?? chord.root + 12) + 12;
          notes.push({ startBeat: barBeat + (s * 4) / steps, durBeat: 0.22, midi: m, kind: "arp", vel: harmVel * 0.55 * intensity });
        }
      } else if (harmonyStyle === "lofi") {
        for (const at of [0, 2.5]) {
          voicing.forEach((m) => notes.push({ startBeat: barBeat + at, durBeat: 1.8, midi: m, kind: "piano", vel: harmVel }));
        }
      } else if (harmonyStyle === "balada") {
        const pattern = [0, 1, 2, 3, 2, 1, 2, 3];
        pattern.forEach((vi, e) => {
          const m = voicing[vi % voicing.length] ?? chord.root + 12;
          notes.push({ startBeat: barBeat + e * 0.5, durBeat: 0.9, midi: m, kind: "piano", vel: harmVel * 1.15 });
        });
      } else {
        // pop
        voicing.forEach((m) => notes.push({ startBeat: barBeat, durBeat: 4, midi: m, kind: "pad", vel: harmVel * 0.7 }));
        for (let e = 0; e < 8; e++) {
          const m = (voicing[e % voicing.length] ?? chord.root + 12) + 12;
          notes.push({ startBeat: barBeat + e * 0.5, durBeat: 0.4, midi: m, kind: "arp", vel: harmVel * 0.5 });
        }
      }

      // ---- baixo ----
      const bassRoot = chord.root - 12;
      const bassVel = 0.5 * intensity * fade;
      const bassPattern: [number, number][] =
        harmonyStyle === "funk" ? [[0, 0], [0.75, 12], [1.5, 0], [2.25, 7], [3, 0], [3.75, 12]]
        : harmonyStyle === "mpb" ? [[0, 0], [1.5, 7], [2, 0], [3.5, 7]]
        : harmonyStyle === "eletronico" ? [[0, 0], [1, 0], [2, 0], [3, 0]]
        : harmonyStyle === "lofi" || harmonyStyle === "balada" ? [[0, 0], [2, 7]]
        : [[0, 0], [1, 0], [2, 7], [3, 0]];
      if (!(section.kind === "intro" && b === 0 && harmonyStyle === "balada")) {
        for (const [at, interval] of bassPattern) {
          notes.push({ startBeat: barBeat + at, durBeat: 0.45, midi: bassRoot + interval, kind: "bass", vel: bassVel });
        }
      }

      // ---- bateria ----
      const pat = DRUM_PATTERNS[params.style];
      const drumVel = (0.35 + energyNorm * 0.65) * fade;
      const swing = harmonyStyle === "mpb" || harmonyStyle === "lofi" || params.style === "jazz" ? 0.05 : 0;
      const stepBeat = (step: number) => barBeat + step * 0.25 + (step % 2 === 1 ? swing : 0);
      const sparse = section.kind === "intro" || section.kind === "outro";
      if (!sparse || b > 0) {
        for (const s of pat.kick) drums.push({ startBeat: stepBeat(s), type: "kick", vel: drumVel * intensity * 1.2 });
        for (const s of pat.snare) drums.push({ startBeat: stepBeat(s), type: "snare", vel: drumVel * intensity * (harmonyStyle === "lofi" || harmonyStyle === "mpb" ? 0.55 : 0.95) });
        if (secondaryStyle && secondaryStyle.weight >= 20) {
          const secPat = DRUM_PATTERNS[secondaryStyle.style];
          const blend = (secondaryStyle.weight / 100) * styleInfluence;
          for (const s of secPat.hat) {
            if (!pat.hat.includes(s) && rng() < blend) {
              drums.push({ startBeat: stepBeat(s), type: "hat", vel: drumVel * intensity * 0.3 * blend });
            }
          }
          for (const s of secPat.kick) {
            if (!pat.kick.includes(s) && rng() < blend * 0.7) {
              drums.push({ startBeat: stepBeat(s), type: "kick", vel: drumVel * intensity * 0.7 * blend });
            }
          }
        }
      }
      const hatSteps = sparse ? pat.hat.filter((s) => s % 4 === 0) : pat.hat;
      for (const s of hatSteps) {
        const isOpen = pat.open?.includes(s) && section.kind === "chorus";
        drums.push({ startBeat: stepBeat(s), type: isOpen ? "openhat" : "hat", vel: drumVel * intensity * (s % 4 === 0 ? 0.5 : 0.32) });
      }
      if (section.kind === "chorus" && b === 0 && params.energy >= 5) {
        drums.push({ startBeat: barBeat, type: "crash", vel: 0.4 * drumVel });
      }
      if (section.kind === "bridge" && b === section.bars - 1) {
        for (let s = 8; s < 16; s++) drums.push({ startBeat: stepBeat(s), type: "snare", vel: drumVel * 0.3 + (s - 8) * 0.06 });
      }
    }

    // ---- melodia (voz-guia) por pares de compassos ----
    if (!params.instrumental && (section.kind !== "intro" || section.bars > 2)) {
      const motif = params.replaceSection === section.kind ? altMotif
        : section.kind === "chorus" ? chorusMotif : section.kind === "bridge" ? bridgeMotif : verseMotif;
      const useSecondary = secondaryStyle && rng() < (secondaryStyle.weight / 100) * styleInfluence * 0.8;
      const patterns = RHYTHMS[useSecondary ? secondaryStyle.style : params.style];
      for (let pair = 0; pair < section.bars; pair += 2) {
        const pairBeat = section.startBeat + pair * 4;
        if (section.kind === "intro" && pair === 0) continue;
        const pattern = patterns[Math.floor(rng() * patterns.length)] ?? patterns[0]!;
        let slots = pattern.slice();
        if (lyricDensity > 1.15 && slots.length < 12) {
          slots = slots.flatMap(([at, dur]) => dur >= 1 ? [[at, dur / 2] as [number, number], [at + dur / 2, dur / 2] as [number, number]] : [[at, dur] as [number, number]]);
        } else if (lyricDensity < 0.85 || params.energy <= 3) {
          slots = slots.filter((_, i) => i % 2 === 0 || rng() > 0.4);
        }
        const isLastPair = pair + 2 >= section.bars;
        slots.forEach(([at, dur], i) => {
          const bar = Math.floor((pairBeat + at) / 4);
          const chord = chordForBar(bar);
          let deg = motif[(i + pair * 2) % motif.length] ?? 0;
          if (section.kind === "verse" && pair > 0 && i >= slots.length - 2) deg += rng() > 0.5 ? 1 : -1;
          if (at % 1 === 0) deg = snapToChord(deg, chord.pitchClasses);
          if (section.kind === "outro" && isLastPair && i === slots.length - 1) deg = 0;
          const vel = (section.kind === "chorus" ? 0.62 : 0.52) * (0.7 + energyNorm * 0.5) * (0.35 + (influences.voice / 100) * 0.85);
          const voiceShift = params.voiceProfile && params.voiceProfile.pitchHz > 0
            ? params.voiceProfile.pitchHz < 140 ? -12 : params.voiceProfile.pitchHz > 280 ? 12 : 0
            : 0;
          notes.push({ startBeat: pairBeat + at, durBeat: Math.max(0.2, dur * 0.92), midi: degreeToMidi(deg) + voiceShift, kind: "melody", vel });
        });
      }
    }
  }

  notes.sort((a, b) => a.startBeat - b.startBeat);
  drums.sort((a, b) => a.startBeat - b.startBeat);
  const score: Score = { durationSec, totalBeats, sections, notes, drums, chords: chords.slice(0, 8) };
  if (scoreCache.size > 24) scoreCache.clear();
  scoreCache.set(cacheKey, score);
  return score;
}

// ---------- síntese ----------
const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = noiseBuffers.get(ctx);
  if (existing) return existing;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const rng = mulberry32(1234567);
  for (let i = 0; i < data.length; i++) data[i] = rng() * 2 - 1;
  noiseBuffers.set(ctx, buffer);
  return buffer;
}

function impulseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 1.0);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  const rng = mulberry32(987654);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (rng() * 2 - 1) * Math.pow(1 - i / length, 2.4);
    }
  }
  return buffer;
}

const midiToFreq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

export interface ScheduledPlayback {
  stop: () => void;
}

export type LayerId = "voz" | "harmonia" | "baixo" | "bateria" | "pads";
export const LAYERS: { id: LayerId; label: string }[] = [
  { id: "voz", label: "Voz-guia" },
  { id: "harmonia", label: "Harmonia" },
  { id: "baixo", label: "Baixo" },
  { id: "bateria", label: "Bateria" },
  { id: "pads", label: "Pads" },
];
export interface MixerState {
  layers: Record<LayerId, { volume: number; muted: boolean; solo: boolean }>;
  reverb: number; delay: number; chorus: number;
  eq: { low: number; mid: number; high: number };
  preset: string;
}
export const DEFAULT_MIXER: MixerState = {
  layers: {
    voz: { volume: 0.9, muted: false, solo: false },
    harmonia: { volume: 0.8, muted: false, solo: false },
    baixo: { volume: 0.85, muted: false, solo: false },
    bateria: { volume: 0.85, muted: false, solo: false },
    pads: { volume: 0.7, muted: false, solo: false },
  },
  reverb: 35, delay: 12, chorus: 10,
  eq: { low: 0, mid: 0, high: 0 },
  preset: "limpo",
};
export const MASTER_PRESETS: { id: string; label: string; eq: { low: number; mid: number; high: number }; threshold: number; reverbBoost: number }[] = [
  { id: "limpo", label: "Limpo", eq: { low: 0, mid: 0, high: 0 }, threshold: -14, reverbBoost: 0 },
  { id: "radio", label: "Rádio", eq: { low: -2, mid: 3, high: 4 }, threshold: -20, reverbBoost: -5 },
  { id: "quente", label: "Quente", eq: { low: 4, mid: 1, high: -3 }, threshold: -16, reverbBoost: 5 },
  { id: "ao-vivo", label: "Ao vivo", eq: { low: 2, mid: 0, high: 2 }, threshold: -12, reverbBoost: 30 },
];
export interface ScheduleOptions {
  mixer?: MixerState;
  onlyLayers?: LayerId[];
}
function layerOfNote(kind: NoteEvent["kind"]): LayerId {
  return kind === "melody" ? "voz" : kind === "bass" ? "baixo" : kind === "pad" ? "pads" : "harmonia";
}

export function scheduleScore(
  ctx: BaseAudioContext,
  destination: AudioNode,
  params: SongParams,
  score: Score,
  startAt: number,
  offsetSec: number,
  options: ScheduleOptions = {},
): ScheduledPlayback {
  const beatSec = 60 / params.bpm;
  const sources: AudioScheduledSourceNode[] = [];
  const mixer = options.mixer ?? DEFAULT_MIXER;
  const preset = MASTER_PRESETS.find((p) => p.id === mixer.preset) ?? MASTER_PRESETS[0]!;
  const bus = ctx.createGain();
  bus.gain.value = 0.9;
  const eqLow = ctx.createBiquadFilter();
  eqLow.type = "lowshelf"; eqLow.frequency.value = 200;
  eqLow.gain.value = mixer.eq.low + preset.eq.low;
  const eqMid = ctx.createBiquadFilter();
  eqMid.type = "peaking"; eqMid.frequency.value = 1000; eqMid.Q.value = 0.8;
  eqMid.gain.value = mixer.eq.mid + preset.eq.mid;
  const eqHigh = ctx.createBiquadFilter();
  eqHigh.type = "highshelf"; eqHigh.frequency.value = 6000;
  eqHigh.gain.value = mixer.eq.high + preset.eq.high;
  bus.connect(eqLow); eqLow.connect(eqMid); eqMid.connect(eqHigh); eqHigh.connect(destination);
  const anySolo = LAYERS.some((l) => mixer.layers[l.id].solo);
  const layerGains = {} as Record<LayerId, GainNode>;
  for (const layer of LAYERS) {
    const g = ctx.createGain();
    const state = mixer.layers[layer.id];
    const audible = !state.muted && (!anySolo || state.solo) &&
      (!options.onlyLayers || options.onlyLayers.includes(layer.id));
    g.gain.value = audible ? state.volume : 0;
    g.connect(bus);
    layerGains[layer.id] = g;
  }

  const reverb = ctx.createConvolver();
  reverb.buffer = impulseBuffer(ctx);
  const wet = ctx.createGain();
  wet.gain.value = Math.max(0, Math.min(0.85, ((mixer.reverb + preset.reverbBoost) / 100) * 0.65));
  reverb.connect(wet);
  wet.connect(bus);
  const send = ctx.createGain();
  send.gain.value = 1;
  send.connect(reverb);
  const delayNode = ctx.createDelay(1);
  delayNode.delayTime.value = (60 / params.bpm) * 0.75;
  const delayFeedback = ctx.createGain();
  delayFeedback.gain.value = 0.32;
  const delayWet = ctx.createGain();
  delayWet.gain.value = (mixer.delay / 100) * 0.55;
  delayNode.connect(delayFeedback); delayFeedback.connect(delayNode);
  delayNode.connect(delayWet); delayWet.connect(bus);
  const delaySend = ctx.createGain();
  delaySend.connect(delayNode);
  const chorusDelay = ctx.createDelay(0.05);
  chorusDelay.delayTime.value = 0.018;
  const chorusLfo = ctx.createOscillator();
  chorusLfo.frequency.value = 0.7;
  const chorusDepth = ctx.createGain();
  chorusDepth.gain.value = 0.006;
  chorusLfo.connect(chorusDepth); chorusDepth.connect(chorusDelay.delayTime);
  chorusLfo.start(startAt);
  chorusLfo.stop(startAt + score.durationSec + 1);
  sources.push(chorusLfo);
  const chorusWet = ctx.createGain();
  chorusWet.gain.value = (mixer.chorus / 100) * 0.45;
  chorusDelay.connect(chorusWet); chorusWet.connect(bus);
  const chorusSend = ctx.createGain();
  chorusSend.connect(chorusDelay);

  const track = <T extends AudioScheduledSourceNode>(node: T): T => {
    sources.push(node);
    // libera o nó da lista quando ele termina, para não acumular milhares
    // de fontes já encerradas durante a reprodução ao vivo
    node.onended = () => {
      const i = sources.indexOf(node);
      if (i >= 0) sources.splice(i, 1);
      try { node.disconnect(); } catch { /* ok */ }
    };
    return node;
  };

  const playTone = (note: NoteEvent) => {
    const start = startAt + note.startBeat * beatSec - offsetSec;
    const dur = note.durBeat * beatSec;
    if (start + dur < startAt) return;
    const t = Math.max(start, startAt);
    const remaining = Math.max(0.05, start + dur - t);
    const freq = midiToFreq(note.midi);
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.connect(gain);
    gain.connect(layerGains[layerOfNote(note.kind)]);
    if (note.kind === "melody" || note.kind === "pad" || note.kind === "piano") {
      const sendGain = ctx.createGain();
      sendGain.gain.value = note.kind === "melody" ? 0.5 : 0.35;
      gain.connect(sendGain);
      sendGain.connect(send);
      const dGain = ctx.createGain();
      dGain.gain.value = note.kind === "melody" ? 0.6 : 0.25;
      gain.connect(dGain);
      dGain.connect(delaySend);
      const cGain = ctx.createGain();
      cGain.gain.value = 0.5;
      gain.connect(cGain);
      cGain.connect(chorusSend);
    }

    const addOsc = (type: OscillatorType, detune: number, level: number, freqMul = 1) => {
      const osc = track(ctx.createOscillator());
      osc.type = type;
      osc.frequency.value = freq * freqMul;
      osc.detune.value = detune;
      const og = ctx.createGain();
      og.gain.value = level;
      osc.connect(og);
      og.connect(filter);
      osc.start(t);
      osc.stop(t + remaining + 0.15);
      return osc;
    };

    const peak = note.vel;
    if (note.kind === "melody") {
      filter.frequency.value = params.voiceProfile ? 1600 + params.voiceProfile.brightness * 3600 : 3400;
      const osc = addOsc("triangle", 0, 0.9);
      addOsc("sine", 4, 0.55);
      addOsc("sine", 0, 0.18, 2);
      const lfo = track(ctx.createOscillator());
      lfo.frequency.value = 5.4;
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0, t);
      lfoGain.gain.linearRampToValueAtTime(7, t + Math.min(0.35, remaining));
      lfo.connect(lfoGain);
      lfoGain.connect(osc.detune);
      lfo.start(t);
      lfo.stop(t + remaining + 0.1);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.045);
      gain.gain.setValueAtTime(peak * 0.85, t + Math.max(0.05, remaining - 0.09));
      gain.gain.linearRampToValueAtTime(0, t + remaining + 0.06);
    } else if (note.kind === "bass") {
      filter.frequency.value = 700;
      addOsc("sine", 0, 1);
      addOsc("triangle", 0, 0.4);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.25), t + remaining);
      gain.gain.linearRampToValueAtTime(0, t + remaining + 0.03);
    } else if (note.kind === "pad") {
      filter.frequency.value = params.style === "eletronico" ? 2400 : 1800;
      addOsc("sawtooth", -7, 0.32);
      addOsc("sawtooth", 7, 0.32);
      addOsc("triangle", 0, 0.4);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(peak, t + Math.min(0.4, remaining * 0.3));
      gain.gain.setValueAtTime(peak, t + Math.max(0.1, remaining - 0.3));
      gain.gain.linearRampToValueAtTime(0, t + remaining + 0.1);
    } else if (note.kind === "strum") {
      filter.frequency.value = params.style === "rock" ? 2600 : 3200;
      addOsc("sawtooth", 0, 0.5);
      addOsc("square", 3, 0.16);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.15), t + remaining);
      gain.gain.linearRampToValueAtTime(0, t + remaining + 0.03);
    } else if (note.kind === "arp") {
      filter.frequency.value = 4200;
      addOsc(params.style === "eletronico" ? "square" : "triangle", 0, 0.6);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.1), t + remaining);
      gain.gain.linearRampToValueAtTime(0, t + remaining + 0.02);
    } else {
      // piano / pluck
      filter.frequency.value = note.kind === "piano" ? 3000 : 3600;
      addOsc("triangle", 0, 0.85);
      addOsc("sine", 0, 0.35, 2);
      addOsc("sine", 0, 0.12, 3);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.12), t + Math.max(remaining, 0.35));
      gain.gain.linearRampToValueAtTime(0, t + Math.max(remaining, 0.35) + 0.05);
    }
  };

  const playDrum = (drum: DrumEvent) => {
    const start = startAt + drum.startBeat * beatSec - offsetSec;
    if (start < startAt - 0.05) return;
    const t = Math.max(start, startAt);
    const gain = ctx.createGain();
    gain.connect(layerGains.bateria);
    if (drum.type === "kick") {
      const osc = track(ctx.createOscillator());
      osc.type = "sine";
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      gain.gain.setValueAtTime(drum.vel, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      osc.start(t);
      osc.stop(t + 0.28);
    } else {
      const noise = track(ctx.createBufferSource());
      noise.buffer = noiseBuffer(ctx);
      noise.loop = true;
      const filter = ctx.createBiquadFilter();
      const dur = drum.type === "crash" ? 1.1 : drum.type === "openhat" ? 0.35 : drum.type === "snare" ? 0.16 : 0.05;
      if (drum.type === "snare") { filter.type = "bandpass"; filter.frequency.value = 1900; filter.Q.value = 0.8; }
      else { filter.type = "highpass"; filter.frequency.value = drum.type === "crash" ? 5200 : 7800; }
      noise.connect(filter);
      filter.connect(gain);
      gain.gain.setValueAtTime(drum.vel, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      noise.start(t, (drum.startBeat % 1) * 0.5);
      noise.stop(t + dur + 0.05);
      if (drum.type === "snare") {
        const body = track(ctx.createOscillator());
        body.type = "triangle";
        body.frequency.value = 190;
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(drum.vel * 0.5, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        body.connect(bg);
        bg.connect(layerGains.bateria);
        body.start(t);
        body.stop(t + 0.12);
      }
    }
  };

  // Agendamento em janela (lookahead): ao vivo, só cria os nós dos próximos
  // ~3 segundos e vai alimentando conforme o relógio do contexto avança.
  // Agendar a música inteira de uma vez criava milhares de nós simultâneos,
  // o que silenciava a reprodução no WebView do Android. Na renderização
  // offline (WAV) o relógio não anda em tempo real, então agenda tudo.
  const isOffline =
    typeof OfflineAudioContext !== "undefined" && ctx instanceof OfflineAudioContext;
  let noteIdx = 0;
  let drumIdx = 0;
  let timer: number | null = null;
  let stopped = false;
  const scheduleWindow = () => {
    if (stopped) return;
    const horizonSec = isOffline
      ? Number.POSITIVE_INFINITY
      : offsetSec + Math.max(0, ctx.currentTime - startAt) + 3;
    while (noteIdx < score.notes.length) {
      const note = score.notes[noteIdx];
      if (!note || note.startBeat * beatSec > horizonSec) break;
      playTone(note);
      noteIdx++;
    }
    while (drumIdx < score.drums.length) {
      const drum = score.drums[drumIdx];
      if (!drum || drum.startBeat * beatSec > horizonSec) break;
      playDrum(drum);
      drumIdx++;
    }
    if (timer != null && noteIdx >= score.notes.length && drumIdx >= score.drums.length) {
      window.clearInterval(timer);
      timer = null;
    }
  };
  scheduleWindow();
  if (!isOffline && (noteIdx < score.notes.length || drumIdx < score.drums.length)) {
    timer = window.setInterval(scheduleWindow, 250);
  }

  return {
    stop: () => {
      stopped = true;
      if (timer != null) {
        window.clearInterval(timer);
        timer = null;
      }
      for (const source of [...sources]) {
        try { source.stop(); } catch { /* já parou */ }
      }
      sources.length = 0;
      try { bus.disconnect(); } catch { /* ok */ }
    },
  };
}

// ---------- WAV ----------
function audioBufferToWav(buffer: AudioBuffer): Blob {
  const channels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length * channels * 2 + 44;
  const out = new ArrayBuffer(length);
  const view = new DataView(out);
  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeString(0, "RIFF");
  view.setUint32(4, length - 8, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, length - 44, true);
  const channelData: Float32Array[] = [];
  for (let ch = 0; ch < channels; ch++) channelData.push(buffer.getChannelData(ch));
  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < channels; ch++) {
      const sample = Math.max(-1, Math.min(1, channelData[ch]?.[i] ?? 0));
      view.setInt16(offset, sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([out], { type: "audio/wav" });
}

export async function renderWav(params: SongParams, options: ScheduleOptions = {}): Promise<Blob> {
  const score = compose(params);
  const sampleRate = 32000;
  const ctx = new OfflineAudioContext(2, Math.ceil((score.durationSec + 0.4) * sampleRate), sampleRate);
  const master = ctx.createGain();
  master.gain.value = 0.9;
  const compressor = ctx.createDynamicsCompressor();
  const preset = MASTER_PRESETS.find((p) => p.id === (options.mixer?.preset ?? "limpo")) ?? MASTER_PRESETS[0]!;
  compressor.threshold.value = preset.threshold;
  compressor.ratio.value = 4;
  master.connect(compressor);
  compressor.connect(ctx.destination);
  scheduleScore(ctx, master, params, score, 0.05, 0, options);
  const rendered = await ctx.startRendering();
  return audioBufferToWav(rendered);
}

// ---------- capa: composição modular Sinth ----------
// Como uma capa desenhada à mão para a marca: fundo preto ou papel,
// grade de módulos que conectam e se separam, um único módulo de
// acento e linhas finas. Sem degradê, sem brilho, sem ilustração
// genérica — cada faixa é uma arrumação diferente dos mesmos blocos.
export function drawCover(canvas: HTMLCanvasElement, seed: number, style: string) {
  const size = canvas.width;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const rng = mulberry32(seed * 40503 + hashText(style));
  const paper = rng() < 0.34;
  const ground = paper ? "#f5f5f2" : "#0a0a0a";
  const ink = paper ? "#0a0a0a" : "#f5f5f2";
  const faint = paper ? "rgba(10,10,10,0.16)" : "rgba(245,245,242,0.16)";
  const accent = "#14b8a6";
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, size, size);

  const margin = size * 0.14;
  const cell = (size - margin * 2) / 4;
  const gap = cell * 0.14;

  // grade fina de fundo, quase só uma pauta
  ctx.strokeStyle = faint;
  ctx.lineWidth = Math.max(1, size * 0.003);
  for (let i = 0; i <= 4; i++) {
    const p = margin + i * cell;
    ctx.beginPath(); ctx.moveTo(p, margin); ctx.lineTo(p, size - margin); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(margin, p); ctx.lineTo(size - margin, p); ctx.stroke();
  }

  // caminho de módulos: entra por um canto, atravessa a grade e sai
  // pelo lado oposto — a mesma ideia do símbolo, nunca a mesma capa
  const cells: [number, number][] = [];
  let x = Math.floor(rng() * 2);
  let y = 0;
  cells.push([x, y]);
  while (y < 3) {
    const move = rng();
    if (move < 0.45 && x < 3) x += 1;
    else if (move < 0.62 && x > 0) x -= 1;
    else y += 1;
    if (!cells.some(([cx, cy]) => cx === x && cy === y)) cells.push([x, y]);
  }
  if (x < 3 && rng() < 0.7) cells.push([x + 1, 3]);
  const accentAt = Math.floor(rng() * cells.length);

  cells.forEach(([cx, cy], i) => {
    const px = margin + cx * cell + gap / 2;
    const py = margin + cy * cell + gap / 2;
    const w = cell - gap;
    ctx.fillStyle = i === accentAt ? accent : ink;
    // um módulo de cada capa é só contorno: respiro na composição
    if (i === (accentAt + 2) % cells.length && cells.length > 4) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.5, size * 0.006);
      ctx.strokeRect(px, py, w, w);
    } else {
      ctx.fillRect(px, py, w, w);
    }
  });

  // assinatura: régua fina e ponto de acento no rodapé da capa
  ctx.strokeStyle = faint;
  ctx.beginPath();
  ctx.moveTo(margin, size - margin * 0.62);
  ctx.lineTo(size - margin, size - margin * 0.62);
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.fillRect(margin, size - margin * 0.5, size * 0.028, size * 0.028);
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function slugify(text: string): string {
  return normalize(text).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "musica";
}

// ---------- análise de áudio (voz e referência) ----------
export interface VoiceAnalysis {
  pitchHz: number; pitchLow: number; pitchHigh: number;
  brightness: number; durationSec: number; contour: number[];
}
export interface ReferenceAnalysis {
  bpm: number; keyRoot: number; energy: number; durationSec: number;
}

function autocorrelatePitch(frame: Float32Array, sampleRate: number): number {
  let rms = 0;
  for (let i = 0; i < frame.length; i++) rms += (frame[i] ?? 0) ** 2;
  rms = Math.sqrt(rms / frame.length);
  if (rms < 0.01) return 0;
  const minPeriod = Math.floor(sampleRate / 500);
  const maxPeriod = Math.min(frame.length - 1, Math.floor(sampleRate / 60));
  let bestPeriod = 0;
  let bestCorr = 0;
  for (let period = minPeriod; period <= maxPeriod; period++) {
    let corr = 0;
    for (let i = 0; i < frame.length - period; i++) corr += (frame[i] ?? 0) * (frame[i + period] ?? 0);
    corr /= frame.length - period;
    if (corr > bestCorr) { bestCorr = corr; bestPeriod = period; }
  }
  if (!bestPeriod || bestCorr < rms * rms * 0.35) return 0;
  return sampleRate / bestPeriod;
}

export function analyzeVoice(buffer: AudioBuffer): VoiceAnalysis {
  const data = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  const frameSize = 2048;
  const hop = Math.floor(sampleRate * 0.12);
  const pitches: number[] = [];
  const contour: number[] = [];
  let zeroCrossings = 0;
  let energySum = 0;
  for (let i = 1; i < data.length; i++) {
    if ((data[i - 1] ?? 0) * (data[i] ?? 0) < 0) zeroCrossings++;
    energySum += Math.abs(data[i] ?? 0);
  }
  for (let start = 0; start + frameSize < data.length; start += hop) {
    const frame = data.slice(start, start + frameSize);
    const pitch = autocorrelatePitch(frame, sampleRate);
    if (pitch > 60 && pitch < 600) {
      pitches.push(pitch);
      contour.push(Math.round(69 + 12 * Math.log2(pitch / 440)));
    }
  }
  pitches.sort((a, b) => a - b);
  const median = pitches.length ? pitches[Math.floor(pitches.length / 2)] ?? 0 : 0;
  const low = pitches.length ? pitches[Math.floor(pitches.length * 0.1)] ?? median : 0;
  const high = pitches.length ? pitches[Math.floor(pitches.length * 0.9)] ?? median : 0;
  const zcr = data.length ? zeroCrossings / data.length : 0;
  const brightness = Math.max(0.05, Math.min(0.98, zcr * 14));
  // contorno suavizado, no máximo 32 notas
  const smoothed: number[] = [];
  const step = Math.max(1, Math.floor(contour.length / 32));
  for (let i = 0; i < contour.length; i += step) smoothed.push(contour[i] ?? 69);
  return {
    pitchHz: Math.round(median),
    pitchLow: Math.round(low),
    pitchHigh: Math.round(high),
    brightness: Math.round(brightness * 100) / 100,
    durationSec: Math.round(buffer.duration * 10) / 10,
    contour: smoothed,
  };
}

export function analyzeReference(buffer: AudioBuffer): ReferenceAnalysis {
  const data = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  // energia por janela de 10ms -> onsets -> andamento por autocorrelação
  const win = Math.floor(sampleRate * 0.01);
  const frames = Math.floor(data.length / win);
  const energy: number[] = [];
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let i = 0; i < win; i++) sum += Math.abs(data[f * win + i] ?? 0);
    energy.push(sum / win);
  }
  const onset = energy.map((v, i) => Math.max(0, v - (energy[i - 1] ?? 0)));
  let bestLag = 50;
  let bestScore = -1;
  for (let lag = 30; lag <= 100; lag++) { // 60–200 BPM em janelas de 10ms
    let score = 0;
    for (let i = 0; i + lag < onset.length; i++) score += (onset[i] ?? 0) * (onset[i + lag] ?? 0);
    if (score > bestScore) { bestScore = score; bestLag = lag; }
  }
  let bpm = Math.round(6000 / bestLag);
  while (bpm > 160) bpm = Math.round(bpm / 2);
  while (bpm < 60) bpm *= 2;
  const avgEnergy = energy.reduce((a, b) => a + b, 0) / Math.max(1, energy.length);
  const energyLevel = Math.max(1, Math.min(10, Math.round(avgEnergy * 55)));
  // tom aproximado: cromagrama grosseiro via Goertzel nas 12 classes (oitava central)
  const chroma = new Array<number>(12).fill(0);
  const segment = data.slice(0, Math.min(data.length, sampleRate * 8));
  for (let pc = 0; pc < 12; pc++) {
    const freq = 261.63 * Math.pow(2, pc / 12);
    const omega = (2 * Math.PI * freq) / sampleRate;
    const coeff = 2 * Math.cos(omega);
    let s0 = 0, s1 = 0, s2 = 0;
    for (let i = 0; i < segment.length; i++) {
      s0 = (segment[i] ?? 0) + coeff * s1 - s2;
      s2 = s1; s1 = s0;
    }
    chroma[pc] = Math.abs(s1);
  }
  const keyRoot = chroma.indexOf(Math.max(...chroma));
  return { bpm, keyRoot, energy: energyLevel, durationSec: Math.round(buffer.duration * 10) / 10 };
}

// ---------- letra ----------
export function countSyllables(line: string): number {
  const clean = line.replace(/\[[^\]]+\]/g, "").toLowerCase();
  const groups = clean.match(/[aeiouáéíóúâêôãõàü]+/g);
  return groups ? groups.length : 0;
}

export function lyricContentLines(lyrics: string): string[] {
  return lyrics.split("\n").map((l) => l.trim()).filter((l) => l && !/^\[[^\]]+\]$/.test(l));
}
