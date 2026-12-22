import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, fileToBase64 } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import sinthSymbol from "./assets/sinth-symbol.png";
import sinthWordmark from "./assets/sinth-wordmark.png";
import sinthLogo from "./assets/sinth-logo.png";
import {
DEFAULT_MIXER, IDEAS, LAYERS, MASTER_PRESETS, MOODS, NOTE_NAMES, SCALES, STYLES,
analyzeReference, analyzeVoice, autoTitle, compose, countSyllables, detectFromText,
drawCover, formatTime, keyLabel, lyricContentLines, moodLabel, renderWav,
scheduleScore, seedFromText, slugify, styleLabel,
type Influences, type LayerId, type MixerState, type MoodId, type ReferenceInfo,
type ScaleId, type SongParams, type StyleId, type StyleMixItem, type Track,
type VoiceProfileInfo, type ScheduledPlayback,
} from "./music";

const FIELDS = actionFields<typeof Actions>();
type LibraryRow = ApiResponse<typeof api, "listLibrary">["songs"][number];

// Logomarca oficial Sinth: recortes do arquivo original enviado
// pelo usuário (workspace/user/files/108376_10_1zwu.png), sem
// redesenho — só o branco virou transparência e o preto virou o
// branco da página, para a marca exata viver sobre o fundo escuro.
function SinthMark({ className = "h-10 w-auto" }: { className?: string }) {
  return <img src={sinthSymbol} alt="Sinth" className={className} />;
}

function toTrack(row: LibraryRow): Track {
  let extra: Partial<SongParams> = {};
  try { extra = JSON.parse(row.extra || "{}") as Partial<SongParams>; } catch { extra = {}; }
  return {
    ...extra,
    id: row.id,
    title: row.title,
    description: row.description,
    lyrics: row.lyrics,
    style: row.style as StyleId,
    mood: row.mood as MoodId,
    bpm: row.bpm,
    keyRoot: row.keyRoot,
    scale: row.scale as ScaleId,
    durationSec: row.durationSec,
    energy: row.energy,
    seed: row.seed,
    inLibrary: row.inLibrary,
    favorite: row.favorite,
    createdAt: row.createdAt,
    audioUrl: row.audioUrl || undefined,
    audioFileName: row.audioFileName || undefined,
    audioContentType: row.audioContentType || undefined,
    source: row.source,
  };
}

function songParams(track: Track): SongParams {
  const { id: _id, inLibrary: _lib, favorite: _fav, createdAt: _created, audioUrl: _au, audioFileName: _af, audioContentType: _ac, ...params } = track;
  return params;
}

function serverParams(track: Track, sessionToken = "") {
  const params = songParams(track);
  const { styleMix, styleText, influences, voiceProfile, reference, melodyGuide, instrumental, replaceSection, replaceSeed, kindLabel, sectionOrder, caption, source, ...base } = params;
  return {
    ...base,
    sessionToken,
    extra: JSON.stringify({ styleMix, styleText, influences, voiceProfile, reference, melodyGuide, instrumental, replaceSection, replaceSeed, kindLabel, sectionOrder, caption, source }),
  };
}

function trackKey(track: Track): string {
  return `${track.id ?? "local"}-${track.seed}`;
}

type JobRow = ApiResponse<typeof api, "listLibrary">["jobs"][number];

interface StylePreset {
  id: string; label: string; refs: string; caption: string;
  style: StyleId; mood: MoodId; bpm: number; durationSec: number; energy: number; scale: ScaleId;
  group: "seus" | "biblioteca"; vocalLanguage: string;
}

// Fragmento de caption (inglês, língua do ACE-Step) de cada estilo da
// mistura: os pesos viram a receita que vai para o motor IA.
const STYLE_CAPTIONS: Record<StyleId, string> = {
  pop: "Brazilian pop, catchy chorus, bright synths, punchy drums, polished radio production",
  rock: "Brazilian rock, electric guitars, live drums, driving bass, anthemic chorus",
  mpb: "Brazilian MPB, nylon acoustic guitar, rich harmony, soft percussion, poetic songwriting",
  bossa: "bossa nova, syncopated nylon guitar, brushed drums, upright bass, soft intimate vocal",
  sertanejo: "Brazilian sertanejo, viola caipira, acoustic guitar, accordion, heartfelt storytelling chorus",
  forro: "Brazilian forró, sanfona accordion, zabumba, triangle, danceable arrasta-pé groove",
  funk: "Brazilian funk carioca, heavy beat, tamborzão rhythm, dancefloor energy, confident vocal",
  trap: "Brazilian trap, 808 bass, fast hi-hats, dark atmospheric synths, melodic rap-sung vocal",
  eletronico: "electronic dance music, four-on-the-floor kick, bright synths, festival drop",
  lofi: "lo-fi hip hop, dusty piano chords, vinyl crackle, mellow boom-bap drums, rainy mood",
  balada: "emotional ballad, piano and acoustic guitar, strings swelling into a heartfelt chorus",
  gospel: "Brazilian gospel, piano, choir harmonies, uplifting worship chorus, soulful vocal",
  samba: "Brazilian samba, cavaquinho, pandeiro, surdo, joyful swing, call-and-response chorus",
  reggae: "reggae, offbeat guitar skank, deep bassline, relaxed groove, sunny vocal",
  metal: "heavy metal, distorted guitar riffs, double-kick drums, powerful intense vocal",
  jazz: "jazz, swing drums, walking bass, piano comping, saxophone lines, sophisticated harmony",
};

// Presets a partir das músicas do próprio Alex (Enfrentar, Solavanco, Cogito
// Ergo Sum, Viajaram em Mim, Dipirona no Telhado, Garapa do Vô Zé, Amor de
// Quatro Patas, Mundo por Dentro, Lies on the Wire). A caption é editável.
const STYLE_PRESETS: StylePreset[] = [
  { id: "balada-pop-rock", label: "Balada pop-rock emocional", refs: "Enfrentar · Amor de Quatro Patas",
    caption: "Brazilian emotional pop-rock ballad, male vocal singing in Portuguese, piano and acoustic guitar, restrained electric guitar, drums building into a big heartfelt chorus, melancholic and hopeful, studio production",
    style: "balada", mood: "melancolico", bpm: 76, durationSec: 180, energy: 6, scale: "menor", group: "seus", vocalLanguage: "pt" },
  { id: "rock-ansioso", label: "Rock ansioso acelerado", refs: "Solavanco",
    caption: "fast anxious Brazilian rock, urgent male vocal in Portuguese, driving drums, tense electric guitars, breathless verses exploding into a desperate chorus, raw studio production",
    style: "rock", mood: "sombrio", bpm: 150, durationSec: 150, energy: 9, scale: "menor", group: "seus", vocalLanguage: "pt" },
  { id: "mpb-filosofica", label: "MPB filosófica", refs: "Cogito Ergo Sum · Viajaram em Mim",
    caption: "Brazilian MPB with philosophical lyrics, warm male vocal in Portuguese, nylon acoustic guitar, soft percussion, rich harmony, introspective and poetic, intimate studio production",
    style: "mpb", mood: "calmo", bpm: 88, durationSec: 180, energy: 4, scale: "dorico", group: "seus", vocalLanguage: "pt" },
  { id: "sertanejo-raiz", label: "Sertanejo raiz / modão", refs: "Garapa do Vô Zé",
    caption: "Brazilian sertanejo raiz modão, viola caipira and acoustic guitar, nostalgic male vocal in Portuguese with rural storytelling, accordion touches, warm countryside atmosphere, studio production",
    style: "sertanejo", mood: "alegre", bpm: 96, durationSec: 180, energy: 6, scale: "maior", group: "seus", vocalLanguage: "pt" },
  { id: "pop-infantil", label: "Pop infantil afetivo", refs: "Mundo por Dentro",
    caption: "gentle Brazilian children's pop, tender male vocal in Portuguese, ukulele and piano, soft handclaps, bright and affectionate chorus for kids and families, clean studio production",
    style: "pop", mood: "alegre", bpm: 104, durationSec: 150, energy: 6, scale: "maior", group: "seus", vocalLanguage: "pt" },
  { id: "pop-dancante-en", label: "Pop dançante em inglês", refs: "Lies on the Wire",
    caption: "danceable English pop with attitude, confident male vocal, punchy drums, funky bassline, bright synths, defiant catchy chorus, polished studio production",
    style: "pop", mood: "energetico", bpm: 118, durationSec: 150, energy: 8, scale: "menor", group: "seus", vocalLanguage: "en" },
  { id: "pop-absurdo", label: "Pop absurdo divertido", refs: "Dipirona no Telhado",
    caption: "playful absurd Brazilian pop, funny male vocal in Portuguese, bouncy rhythm, quirky synths and brass stabs, surreal humorous lyrics, energetic studio production",
    style: "pop", mood: "alegre", bpm: 126, durationSec: 120, energy: 8, scale: "maior", group: "seus", vocalLanguage: "pt" },

  // Biblioteca ampla: a referência do Alex é a régua de qualidade, não um
  // estilo único — todos estes geram pelo mesmo motor IA cantado.
  { id: "lib-pop", label: "Pop", refs: "biblioteca de estilos",
    caption: "Brazilian pop, male vocal singing in Portuguese, catchy radio chorus, bright synths, punchy drums, polished studio production",
    style: "pop", mood: "alegre", bpm: 104, durationSec: 150, energy: 7, scale: "maior", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-rock", label: "Rock", refs: "biblioteca de estilos",
    caption: "Brazilian rock, male vocal in Portuguese, electric guitars, live drums, driving bass, anthemic chorus, studio production",
    style: "rock", mood: "energetico", bpm: 128, durationSec: 150, energy: 8, scale: "menor", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-mpb", label: "MPB", refs: "biblioteca de estilos",
    caption: "Brazilian MPB, warm male vocal in Portuguese, nylon acoustic guitar, rich harmony, soft percussion, poetic lyrics, intimate studio production",
    style: "mpb", mood: "calmo", bpm: 88, durationSec: 180, energy: 4, scale: "dorico", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-bossa", label: "Bossa Nova", refs: "biblioteca de estilos",
    caption: "bossa nova, soft male vocal in Portuguese, syncopated nylon guitar, brushed drums, upright bass, gentle and sophisticated, studio production",
    style: "bossa", mood: "calmo", bpm: 82, durationSec: 150, energy: 3, scale: "maior", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-sertanejo-uni", label: "Sertanejo universitário", refs: "biblioteca de estilos",
    caption: "Brazilian sertanejo universitário, male vocal in Portuguese, acoustic guitar and accordion, sofrência chorus made to sing along, modern studio production",
    style: "sertanejo", mood: "romantico", bpm: 108, durationSec: 150, energy: 7, scale: "maior", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-forro", label: "Forró", refs: "biblioteca de estilos",
    caption: "Brazilian forró, sanfona accordion, zabumba and triangle, joyful male vocal in Portuguese, danceable arrasta-pé groove, studio production",
    style: "forro", mood: "alegre", bpm: 112, durationSec: 150, energy: 7, scale: "maior", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-funk", label: "Funk", refs: "biblioteca de estilos",
    caption: "Brazilian funk carioca, heavy tamborzão beat, confident male vocal in Portuguese, dancefloor energy, modern studio production",
    style: "funk", mood: "energetico", bpm: 130, durationSec: 120, energy: 9, scale: "menor", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-trap", label: "Trap", refs: "biblioteca de estilos",
    caption: "Brazilian trap, 808 bass, fast hi-hats, dark atmospheric synths, melodic rap-sung male vocal in Portuguese, night mood, studio production",
    style: "trap", mood: "sombrio", bpm: 140, durationSec: 150, energy: 7, scale: "menor", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-eletronico", label: "Eletrônico / dance", refs: "biblioteca de estilos",
    caption: "electronic dance music, four-on-the-floor kick, bright synths, festival drop, energetic male vocal in Portuguese, polished studio production",
    style: "eletronico", mood: "energetico", bpm: 124, durationSec: 150, energy: 9, scale: "menor", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-dance-en", label: "Dance em inglês", refs: "biblioteca de estilos",
    caption: "English dance pop, confident male vocal, four-on-the-floor beat, funky bassline, bright synths, catchy defiant chorus, polished studio production",
    style: "eletronico", mood: "energetico", bpm: 122, durationSec: 150, energy: 8, scale: "menor", group: "biblioteca", vocalLanguage: "en" },
  { id: "lib-lofi", label: "Lo-fi", refs: "biblioteca de estilos",
    caption: "lo-fi, dusty piano chords, vinyl crackle, mellow boom-bap drums, soft male vocal in Portuguese, rainy introspective mood, cozy production",
    style: "lofi", mood: "calmo", bpm: 76, durationSec: 150, energy: 3, scale: "dorico", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-balada", label: "Balada", refs: "biblioteca de estilos",
    caption: "emotional Brazilian ballad, male vocal in Portuguese, piano and acoustic guitar, strings swelling into a heartfelt chorus, studio production",
    style: "balada", mood: "romantico", bpm: 72, durationSec: 180, energy: 5, scale: "maior", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-gospel", label: "Gospel", refs: "biblioteca de estilos",
    caption: "Brazilian gospel, piano, choir harmonies, uplifting worship chorus, soulful male vocal in Portuguese, studio production",
    style: "gospel", mood: "alegre", bpm: 84, durationSec: 180, energy: 6, scale: "maior", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-samba", label: "Samba", refs: "biblioteca de estilos",
    caption: "Brazilian samba, cavaquinho, pandeiro and surdo, joyful male vocal in Portuguese, swing and call-and-response chorus, studio production",
    style: "samba", mood: "alegre", bpm: 100, durationSec: 150, energy: 7, scale: "maior", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-reggae", label: "Reggae", refs: "biblioteca de estilos",
    caption: "reggae, offbeat guitar skank, deep bassline, relaxed groove, sunny male vocal in Portuguese, studio production",
    style: "reggae", mood: "calmo", bpm: 76, durationSec: 150, energy: 4, scale: "maior", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-metal", label: "Metal", refs: "biblioteca de estilos",
    caption: "heavy metal, distorted guitar riffs, double-kick drums, powerful male vocal in Portuguese, intense chorus, studio production",
    style: "metal", mood: "sombrio", bpm: 150, durationSec: 150, energy: 10, scale: "menor", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-jazz", label: "Jazz", refs: "biblioteca de estilos",
    caption: "jazz, swing drums, walking bass, piano comping, saxophone lines, smooth male vocal in Portuguese, sophisticated harmony, studio production",
    style: "jazz", mood: "calmo", bpm: 96, durationSec: 180, energy: 4, scale: "dorico", group: "biblioteca", vocalLanguage: "pt" },
  { id: "lib-infantil", label: "Infantil", refs: "biblioteca de estilos",
    caption: "gentle Brazilian children's song, tender male vocal in Portuguese, ukulele and piano, soft handclaps, bright affectionate chorus for kids, clean studio production",
    style: "pop", mood: "alegre", bpm: 104, durationSec: 120, energy: 5, scale: "maior", group: "biblioteca", vocalLanguage: "pt" },
];

const NOTE_EN = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function jobStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    "pronto-para-gerar": "Pronto para gerar",
    "sem-token": "Aguardando seu token",
    "criando": "Criando projeto…",
    "enviando": "Enviando ao ACE-Step…",
    "na-fila": "Na fila da GPU",
    "gerando": "Gerando…",
    "concluido": "Concluído",
    "erro-cota": "Cota gratuita esgotada",
    "erro-fila": "Fila cheia",
    "erro-token": "Token recusado",
    "erro": "Erro — tentar de novo",
    "aguardando-conexao": "Aguardando conexão",
    "enviado": "Enviado",
  };
  return labels[status] ?? status;
}

// ---------- ícones SVG próprios ----------
const iconProps = {
  width: 20, height: 20, viewBox: "0 0 24 24", fill: "none",
  stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round",
} as const;

const PlayIcon = () => (<svg {...iconProps} fill="currentColor" stroke="none" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>);
const PauseIcon = () => (<svg {...iconProps} fill="currentColor" stroke="none" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg>);
const DiceIcon = () => (<svg {...iconProps} aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" /><circle cx="8.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" /><circle cx="15.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" /><circle cx="15.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" /><circle cx="8.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" /></svg>);
const HeartIcon = ({ filled }: { filled?: boolean }) => (<svg {...iconProps} fill={filled ? "currentColor" : "none"} aria-hidden="true"><path d="M12 20.5C7 16.5 3.5 13.3 3.5 9.6 3.5 6.8 5.6 4.5 8.2 4.5c1.6 0 3 .8 3.8 2 .8-1.2 2.2-2 3.8-2 2.6 0 4.7 2.3 4.7 5.1 0 3.7-3.5 6.9-8.5 10.9z" /></svg>);
const DownloadIcon = () => (<svg {...iconProps} aria-hidden="true"><path d="M12 3v12" /><path d="m6.5 10.5 5.5 5.5 5.5-5.5" /><path d="M4 20h16" /></svg>);
const TrashIcon = () => (<svg {...iconProps} aria-hidden="true"><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 13h10l1-13" /></svg>);
const EditIcon = () => (<svg {...iconProps} aria-hidden="true"><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z" /><path d="m13.5 6.5 3 3" /></svg>);
const RemixIcon = () => (<svg {...iconProps} aria-hidden="true"><path d="M16 3h5v5" /><path d="M4 20 21 3" /><path d="M21 16v5h-5" /><path d="m15 15 6 6" /><path d="M4 4l5 5" /></svg>);
const RepeatIcon = () => (<svg {...iconProps} aria-hidden="true"><path d="m17 2 4 4-4 4" /><path d="M3 11v-1a4 4 0 0 1 4-4h14" /><path d="m7 22-4-4 4-4" /><path d="M21 13v1a4 4 0 0 1-4 4H3" /></svg>);
const VolumeIcon = () => (<svg {...iconProps} aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" stroke="none" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></svg>);
const ChevronIcon = ({ up }: { up?: boolean }) => (<svg {...iconProps} aria-hidden="true" style={{ transform: up ? "rotate(180deg)" : undefined }}><path d="m6 9 6 6 6-6" /></svg>);
const MusicIcon = () => (<svg {...iconProps} aria-hidden="true"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>);
const SaveIcon = () => (<svg {...iconProps} aria-hidden="true"><path d="M5 3h11l5 5v13H5z" /><path d="M8 3v5h8V3" /><path d="M8 21v-7h8v7" /></svg>);
const TextIcon = () => (<svg {...iconProps} aria-hidden="true"><path d="M6 3h9l5 5v13H6z" /><path d="M9 12h6M9 16h6" /></svg>);

function Cover({ track, className }: { track: Track; className?: string }) {
  className = `${className ?? ""} rounded-[14px] shadow-[0_6px_18px_rgba(0,0,0,0.45)]`;
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawCover(ref.current, track.seed, track.style);
  }, [track.seed, track.style]);
  return (
    <canvas
      ref={ref}
      width={400}
      height={400}
      className={className}
      role="img"
      aria-label={`Capa gerada para ${track.title}`}
    />
  );
}

// Seções e pistas em preto/branco: tons de tinta, acento só na voz.
const SECTION_COLORS: Record<string, string> = {
  intro: "#a3a3a0", verse: "#f5f5f2", prechorus: "#d6d6d2",
  chorus: "#14b8a6", bridge: "#8a8a86", outro: "#a3a3a0",
};
const LAYER_COLORS: Record<LayerId, string> = {
  voz: "#14b8a6", harmonia: "#f5f5f2", baixo: "#a3a3a0",
  bateria: "#d6d6d2", pads: "#6e6e6a",
};

function layerOfKind(kind: string): LayerId {
  return kind === "melody" ? "voz" : kind === "bass" ? "baixo" : kind === "pad" ? "pads" : "harmonia";
}

function DawWorkspace({
  track, position, playing, onSeek, mixer, setMixer, onApplyOrder,
}: {
  track: Track;
  position: number;
  playing: boolean;
  onSeek: (sec: number) => void;
  mixer: MixerState;
  setMixer: (m: MixerState) => void;
  onApplyOrder: (order: string[]) => void;
}) {
  const score = useMemo(() => compose(songParams(track)), [track]);
  const beatSec = 60 / track.bpm;
  const [zoom, setZoom] = useState(100);
  const [order, setOrder] = useState<string[]>(score.sections.map((s) => s.kind));
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const waveRef = useRef<HTMLCanvasElement>(null);
  const rollRef = useRef<HTMLCanvasElement>(null);
  const laneRefs = useRef<Partial<Record<LayerId, HTMLCanvasElement | null>>>({});

  useEffect(() => { setOrder(score.sections.map((s) => s.kind)); }, [score]);

  const progress = score.durationSec > 0 ? Math.min(1, position / score.durationSec) : 0;
  const currentSectionIdx = score.sections.findIndex(
    (s) => position >= s.startBeat * beatSec && position < (s.startBeat + s.bars * 4) * beatSec,
  );

  // forma de onda grande
  useEffect(() => {
    const canvas = waveRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    const buckets = 260;
    const peaks = new Array<number>(buckets).fill(0.04);
    for (const note of score.notes) {
      const idx = Math.min(buckets - 1, Math.floor((note.startBeat / score.totalBeats) * buckets));
      peaks[idx] = Math.min(1, (peaks[idx] ?? 0) + note.vel * 0.55);
    }
    for (const drum of score.drums) {
      const idx = Math.min(buckets - 1, Math.floor((drum.startBeat / score.totalBeats) * buckets));
      peaks[idx] = Math.min(1, (peaks[idx] ?? 0) + drum.vel * 0.4);
    }
    const barW = width / buckets;
    peaks.forEach((peak, i) => {
      const wobble = 0.75 + Math.abs(Math.sin(i * 2.3 + track.seed)) * 0.35;
      const h = Math.max(3, peak * wobble * height * 0.92);
      const played = i / buckets <= progress;
      ctx.fillStyle = played ? "#f5f5f2" : "rgba(245,245,242,0.28)";
      ctx.fillRect(i * barW + 0.5, (height - h) / 2, Math.max(1, barW - 1.5), h);
    });
    // marcadores de seção
    ctx.font = "500 17px system-ui";
    for (const section of score.sections) {
      const x = (section.startBeat / score.totalBeats) * width;
      ctx.strokeStyle = SECTION_COLORS[section.kind] ?? "#fff";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillText(section.name, x + 6, 20);
    }
  }, [score, progress, track.seed]);

  // piano roll da melodia
  useEffect(() => {
    const canvas = rollRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    const melody = score.notes.filter((n) => n.kind === "melody");
    if (!melody.length) {
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.font = "20px system-ui";
      ctx.fillText("Faixa instrumental — sem notas de voz-guia.", 16, height / 2);
      return;
    }
    const midis = melody.map((n) => n.midi);
    const minMidi = Math.min(...midis) - 2;
    const maxMidi = Math.max(...midis) + 2;
    const rows = maxMidi - minMidi + 1;
    const rowH = height / rows;
    // grade de compassos
    const totalBars = score.totalBeats / 4;
    ctx.strokeStyle = "rgba(255,255,255,0.09)";
    ctx.lineWidth = 1;
    for (let bar = 0; bar <= totalBars; bar++) {
      const x = (bar / totalBars) * width;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    for (let r = 0; r < rows; r++) {
      const midi = maxMidi - r;
      if (midi % 12 === track.keyRoot) {
        ctx.fillStyle = "rgba(255,255,255,0.05)";
        ctx.fillRect(0, r * rowH, width, rowH);
      }
    }
    const posBeat = position / beatSec;
    for (const note of melody) {
      const x = (note.startBeat / score.totalBeats) * width;
      const w = Math.max(4, (note.durBeat / score.totalBeats) * width - 2);
      const y = (maxMidi - note.midi) * rowH;
      const active = playing && posBeat >= note.startBeat && posBeat < note.startBeat + note.durBeat;
      ctx.fillStyle = active ? "#f5f5f2" : "#14b8a6";
      ctx.globalAlpha = active ? 1 : 0.82;
      ctx.fillRect(x, y + 1, w, Math.max(3, rowH - 2));
      ctx.globalAlpha = 1;
    }
    // playhead
    const px = progress * width;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, height); ctx.stroke();
  }, [score, position, playing, progress, beatSec, track.keyRoot]);

  // pistas
  useEffect(() => {
    for (const layer of LAYERS) {
      const canvas = laneRefs.current[layer.id];
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) continue;
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "rgba(255,255,255,0.03)";
      ctx.fillRect(0, 0, width, height);
      const totalBars = score.totalBeats / 4;
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      for (let bar = 0; bar <= totalBars; bar++) {
        const x = (bar / totalBars) * width;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      }
      ctx.fillStyle = LAYER_COLORS[layer.id];
      if (layer.id === "bateria") {
        for (const drum of score.drums) {
          const x = (drum.startBeat / score.totalBeats) * width;
          const laneY = drum.type === "kick" ? height * 0.72 : drum.type === "snare" || drum.type === "crash" ? height * 0.45 : height * 0.18;
          ctx.globalAlpha = 0.45 + drum.vel * 0.55;
          ctx.beginPath();
          ctx.rect(x - 2, laneY - 2, drum.type === "crash" ? 7 : 4.5, drum.type === "crash" ? 7 : 4.5);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else {
        const notes = score.notes.filter((n) => layerOfKind(n.kind) === layer.id);
        const midis = notes.map((n) => n.midi);
        const minMidi = midis.length ? Math.min(...midis) : 48;
        const maxMidi = midis.length ? Math.max(...midis) : 72;
        const span = Math.max(6, maxMidi - minMidi);
        for (const note of notes) {
          const x = (note.startBeat / score.totalBeats) * width;
          const w = Math.max(3, (note.durBeat / score.totalBeats) * width - 1.5);
          const y = height - ((note.midi - minMidi) / span) * (height - 10) - 7;
          ctx.globalAlpha = 0.5 + note.vel * 0.5;
          ctx.fillRect(x, y, w, 5);
        }
        ctx.globalAlpha = 1;
      }
      const px = progress * width;
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, height); ctx.stroke();
    }
  }, [score, progress]);

  const moveSection = (index: number, delta: number) => {
    const next = [...order];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(index, 1);
    if (item) next.splice(target, 0, item);
    setOrder(next);
  };
  const orderChanged = order.join(",") !== score.sections.map((s) => s.kind).join(",");
  const sectionName = (kind: string, i: number) => score.sections[i]?.name ?? kind;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display truncate text-xl font-medium">{track.title}</h2>
          <p className="text-xs text-[var(--dim)]">
            {styleLabel(track.style)} · {track.bpm} BPM · {keyLabel(track.keyRoot, track.scale)} · {formatTime(score.durationSec)}
            {track.kindLabel ? ` · ${track.kindLabel}` : ""}
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-[var(--dim)]">
          Zoom
          <input
            type="range" min={100} max={320} step={10} value={zoom}
            aria-label="Zoom da linha do tempo"
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-28"
          />
          <span className="tabular-nums">{zoom}%</span>
        </label>
      </div>

      <div className="overflow-x-auto" aria-label="Linha do tempo da música">
        <div style={{ width: `${zoom}%`, minWidth: "100%" }} className="relative p-2">
          <div className="relative flex text-[10px] tabular-nums text-[var(--dim)]" aria-hidden="true">
            {Array.from({ length: Math.floor(score.totalBeats / 4) }, (_, bar) => (
              <span key={bar} style={{ flexGrow: 1 }} className="border-l border-white/10 pl-1">{bar + 1}</span>
            ))}
          </div>
          <div className="relative mt-1 flex gap-1">
            {order.map((kind, i) => {
              const original = score.sections[i];
              const bars = original?.bars ?? 4;
              return (
                <div
                  key={`${kind}-${i}`}
                  draggable
                  onDragStart={() => setDragIndex(i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex == null || dragIndex === i) return;
                    const next = [...order];
                    const [item] = next.splice(dragIndex, 1);
                    if (item) next.splice(i, 0, item);
                    setOrder(next);
                    setDragIndex(null);
                  }}
                  style={{ flexGrow: bars }}
                  className={`min-w-16 border-t-2 px-1 pb-1 pt-1.5 ${i === currentSectionIdx ? "border-[var(--accent)]" : "border-[var(--border)]"}`}
                >
                  <button
                    type="button"
                    aria-label={`Ouvir a partir de ${sectionName(kind, i)}`}
                    onClick={() => original && onSeek(original.startBeat * beatSec + 0.01)}
                    className="block w-full truncate text-left text-xs font-semibold"
                  >
                    {sectionName(kind, i)}
                  </button>
                  <div className="mt-0.5 flex gap-1">
                    <button type="button" aria-label={`Mover ${sectionName(kind, i)} para antes`} onClick={() => moveSection(i, -1)} className="flex h-7 w-7 items-center justify-center text-sm text-[var(--dim)] hover:text-[var(--text)]">‹</button>
                    <button type="button" aria-label={`Mover ${sectionName(kind, i)} para depois`} onClick={() => moveSection(i, 1)} className="flex h-7 w-7 items-center justify-center text-sm text-[var(--dim)] hover:text-[var(--text)]">›</button>
                    <span className="ml-auto text-[10px] tabular-nums text-[var(--dim)]">{bars} comp.</span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="relative mt-2">
            <canvas
              ref={waveRef} width={1600} height={220}
              className="h-28 w-full cursor-pointer"
              role="img" aria-label="Forma de onda da música. Toque para pular para um ponto."
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                onSeek(((e.clientX - rect.left) / rect.width) * score.durationSec);
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-px bg-[var(--accent)]"
              style={{ left: `${progress * 100}%` }}
            />
          </div>
        </div>
      </div>
      {orderChanged && (
        <button
          type="button"
          onClick={() => onApplyOrder(order)}
          className="grad-btn min-h-11 w-full px-4 text-sm font-bold"
        >
          Aplicar nova ordem das seções (gera variação)
        </button>
      )}

      <div className="space-y-1.5" aria-label="Pistas da música">
        {LAYERS.map((layer) => {
          const state = mixer.layers[layer.id];
          return (
            <div key={layer.id} className="flex items-stretch gap-2">
              <div className="flex w-32 shrink-0 flex-col justify-center py-1 pr-2 sm:w-40">
                <span className="flex items-center gap-1.5 text-xs font-bold">
                  <span aria-hidden="true" className="h-2 w-2" style={{ background: LAYER_COLORS[layer.id] }} />
                  {layer.label}
                </span>
                <span className="mt-1 flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`${state.muted ? "Desmutar" : "Mutar"} pista ${layer.label}`}
                    aria-pressed={state.muted}
                    onClick={() => setMixer({ ...mixer, layers: { ...mixer.layers, [layer.id]: { ...state, muted: !state.muted } } })}
                    className={`flex h-8 w-8 items-center justify-center text-[11px] font-bold ${state.muted ? "bg-rose-600 text-white" : "text-[var(--dim)] hover:text-[var(--text)]"}`}
                  >M</button>
                  <button
                    type="button"
                    aria-label={`Solo da pista ${layer.label}`}
                    aria-pressed={state.solo}
                    onClick={() => setMixer({ ...mixer, layers: { ...mixer.layers, [layer.id]: { ...state, solo: !state.solo } } })}
                    className={`flex h-8 w-8 items-center justify-center text-[11px] font-bold ${state.solo ? "bg-[#f5f5f2] text-black" : "text-[var(--dim)] hover:text-[var(--text)]"}`}
                  >S</button>
                  <input
                    type="range" min={0} max={1} step={0.01} value={state.volume}
                    aria-label={`Volume da pista ${layer.label}`}
                    onChange={(e) => setMixer({ ...mixer, layers: { ...mixer.layers, [layer.id]: { ...state, volume: Number(e.target.value) } } })}
                    className="min-w-0 flex-1"
                  />
                </span>
              </div>
              <canvas
                ref={(el) => { laneRefs.current[layer.id] = el; }}
                width={1200} height={90}
                className="h-16 min-w-0 flex-1 cursor-pointer border-b border-[var(--border)]"
                role="img" aria-label={`Notas da pista ${layer.label}. Toque para pular para um ponto.`}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  onSeek(((e.clientX - rect.left) / rect.width) * score.durationSec);
                }}
              />
            </div>
          );
        })}
      </div>

      <div>
        <h3 className="text-sm font-semibold">Piano roll</h3>
        <canvas
          ref={rollRef} width={1400} height={300}
          className="mt-2 h-44 w-full cursor-pointer border-b border-[var(--border)]"
          role="img" aria-label="Piano roll com as notas da melodia. Toque para pular para um ponto."
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            onSeek(((e.clientX - rect.left) / rect.width) * score.durationSec);
          }}
        />
      </div>
    </div>
  );
}


// ZIP simples sem compressão, para baixar o dataset de voz num pacote só.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const b of bytes) crc = (CRC_TABLE[(crc ^ b) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function makeZip(files: { name: string; bytes: Uint8Array }[]): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const crc = crc32(file.bytes);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, file.bytes.length, true);
    local.setUint32(22, file.bytes.length, true);
    local.setUint16(26, nameBytes.length, true);
    chunks.push(new Uint8Array(local.buffer), nameBytes, file.bytes);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, file.bytes.length, true);
    cen.setUint32(24, file.bytes.length, true);
    cen.setUint16(28, nameBytes.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), nameBytes);
    offset += 30 + nameBytes.length + file.bytes.length;
  }
  const centralSize = central.reduce((acc, c) => acc + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)] as BlobPart[], { type: "application/zip" });
}

export function App() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"criar" | "estudio" | "vozes" | "biblioteca" | "motor">("criar");
  const [accountId, setAccountId] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem("sinth-account-id")) || 1;
      const tokens = JSON.parse(localStorage.getItem("sinth-session-tokens") ?? "{}") as Record<number, string>;
      if (tokens[saved]) return saved;
      const withToken = Object.keys(tokens).map(Number).filter((id) => tokens[id]);
      return withToken[0] ?? saved;
    } catch { return 1; }
  });
  const [showAccounts, setShowAccounts] = useState(false);
  const [newAccountName, setNewAccountName] = useState("");
  const [googleClientIdInput, setGoogleClientIdInput] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [sessionTokens, setSessionTokens] = useState<Record<number, string>>(() => {
    try { return JSON.parse(localStorage.getItem("sinth-session-tokens") ?? "{}") as Record<number, string>; }
    catch { return {}; }
  });
  const sessionToken = sessionTokens[accountId] ?? "";
  const storeSession = useCallback((id: number, token: string) => {
    if (!token) return;
    setSessionTokens((prev) => {
      const next = { ...prev, [id]: token };
      try { localStorage.setItem("sinth-session-tokens", JSON.stringify(next)); } catch { /* sessão */ }
      return next;
    });
  }, []);
  const [mode, setMode] = useState<"simples" | "avancado">("simples");
  const [creationEngine, setCreationEngine] = useState<"ia" | "rascunho">("ia");
  const [presetId, setPresetId] = useState<string>("");
  const [autoBpmKey, setAutoBpmKey] = useState(true);
  const [aiJob, setAiJob] = useState<JobRow | null>(null);
  const [description, setDescription] = useState("");
  const [title, setTitle] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [style, setStyle] = useState<StyleId>("pop");
  const [mood, setMood] = useState<MoodId>("alegre");
  const [bpm, setBpm] = useState(104);
  const [keyRoot, setKeyRoot] = useState(0);
  const [scale, setScale] = useState<ScaleId>("maior");
  const [durationSec, setDurationSec] = useState(60);
  const [energy, setEnergy] = useState(6);
  const [descError, setDescError] = useState("");
  const [notice, setNotice] = useState("");
  const [generating, setGenerating] = useState(false);
  const [versions, setVersions] = useState<Track[]>([]);
  const [search, setSearch] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [renameTarget, setRenameTarget] = useState<Track | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Track | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [styleMix, setStyleMix] = useState<StyleMixItem[]>([{ style: "pop", weight: 100 }]);
  const [styleText, setStyleText] = useState("");
  const [influences, setInfluences] = useState<Influences>({ style: 70, reference: 50, creativity: 40, voice: 70 });
  const [variations, setVariations] = useState(2);
  const [instrumental, setInstrumental] = useState(false);
  const [activeVoiceId, setActiveVoiceId] = useState<number | null>(null);
  const [aceEngine, setAceEngine] = useState<"oficial" | "simples">("oficial");
  const [vocalLanguage, setVocalLanguage] = useState("pt");
  const [voiceMode, setVoiceMode] = useState<"nenhum" | "referencia" | "cover">("referencia");
  const [coverStrength, setCoverStrength] = useState(0.7);
  const [activeTakeId, setActiveTakeId] = useState<number | null>(null);
  const [melodyGuide, setMelodyGuide] = useState<number[]>([]);
  const [referenceInfo, setReferenceInfo] = useState<ReferenceInfo | null>(null);
  const [mixer, setMixer] = useState<MixerState>(DEFAULT_MIXER);
  const [customStyleName, setCustomStyleName] = useState("");
  const [coverTarget, setCoverTarget] = useState<Track | null>(null);
  const [coverStyle, setCoverStyle] = useState<StyleId>("bossa");
  const [replaceTarget, setReplaceTarget] = useState<Track | null>(null);
  const [replaceKind, setReplaceKind] = useState("chorus");
  // vozes
  const [voiceName, setVoiceName] = useState("");
  const [voiceConsent, setVoiceConsent] = useState(false);
  const [voiceAnalysis, setVoiceAnalysis] = useState<ReturnType<typeof analyzeVoice> | null>(null);
  const [voiceAudioUrl, setVoiceAudioUrl] = useState("");
  const [voiceFile, setVoiceFile] = useState<File | null>(null);
  const [savingTake, setSavingTake] = useState(false);
  const [recording, setRecording] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  // motor de IA (ACE-Step via Hugging Face, token do usuário)
  const [engineStatus, setEngineStatus] = useState("");
  const [hfTokenInput, setHfTokenInput] = useState("");
  const [testingEngine, setTestingEngine] = useState(false);
  const [savingToken, setSavingToken] = useState(false);

  // player
  const [current, setCurrent] = useState<Track | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [trackDuration, setTrackDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [repeat, setRepeat] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // estado real do AudioContext, exibido na tela para diagnosticar silêncio
  const [audioState, setAudioState] = useState<"aguardando" | "ativo" | "suspenso" | "interrompido" | "indisponivel">("aguardando");
  const [audioSampleRate, setAudioSampleRate] = useState(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const playbackRef = useRef<ScheduledPlayback | null>(null);
  const startedAtRef = useRef(0);
  const offsetRef = useRef(0);
  const currentRef = useRef<Track | null>(null);
  const playingRef = useRef(false);
  const repeatRef = useRef(false);
  const durationRef = useRef(0);
  const mixerRef = useRef<MixerState>(DEFAULT_MIXER);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  currentRef.current = current;
  playingRef.current = playing;
  repeatRef.current = repeat;
  durationRef.current = trackDuration;
  mixerRef.current = mixer;

  const library = useQuery({
    queryKey: ["library", search, favoritesOnly, accountId, sessionToken],
    queryFn: () => api.listLibrary({ search, favoritesOnly, sessionToken }),
  });
  useEffect(() => {
    const issued = library.data?.sessionToken;
    const active = library.data?.activeAccountId;
    if (issued && active) {
      storeSession(active, issued);
      try { localStorage.setItem("sinth-account-id", String(active)); } catch { /* sessão */ }
      if (active !== accountId) setAccountId(active);
    }
  }, [library.data?.sessionToken, library.data?.activeAccountId, accountId, storeSession]);
  const accounts = library.data?.accounts ?? [];
  const activeAccount = accounts.find((a) => a.id === (library.data?.activeAccountId ?? accountId));
  const googleClientId = library.data?.googleClientId ?? "";
  const switchAccount = useCallback((id: number, token?: string) => {
    if (token) storeSession(id, token);
    else if (!sessionTokens[id]) {
      setNotice("Para abrir essa conta neste aparelho, entre com o Google dela ou crie uma conta separada — a sessão é verificada no servidor.");
      return;
    }
    setAccountId(id);
    try { localStorage.setItem("sinth-account-id", String(id)); } catch { /* sessão */ }
    setActiveVoiceId(null);
    setActiveTakeId(null);
    setVersions([]);
    setAiJob(null);
    setCurrent(null);
    setPlaying(false);
  }, []);
  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ["library"] }),
    [queryClient],
  );

  const engineSaved = library.data?.engine;
  useEffect(() => {
    if (engineSaved) setEngineStatus(engineSaved.lastStatus);
  }, [engineSaved?.lastStatus]);

  const detection = useMemo(
    () => detectFromText(`${description} ${lyrics}`),
    [description, lyrics],
  );

  const syncAudioState = useCallback((ctx: AudioContext) => {
    const state = ctx.state as string;
    setAudioSampleRate(ctx.sampleRate);
    setAudioState(
      state === "running" ? "ativo"
      : state === "interrupted" ? "interrompido"
      : state === "closed" ? "indisponivel"
      : "suspenso",
    );
  }, []);

  // Desbloqueio do áudio: precisa rodar de forma síncrona dentro do gesto do
  // usuário (toque em Criar/Play/Ativar som). Cria o contexto se preciso,
  // toca um buffer silencioso (desbloqueio clássico de WebView) e chama
  // resume() ainda dentro do gesto — sem isso o Android mantém o contexto
  // suspenso e a música "toca" sem sair som.
  const ensureAudio = useCallback(() => {
    if (!audioCtxRef.current) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) {
        setAudioState("indisponivel");
        throw new Error("Web Audio indisponível neste aparelho.");
      }
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = volume;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.78;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.ratio.value = 4;
      // analisador fora do caminho serial: só observa, não pode silenciar
      master.connect(compressor);
      compressor.connect(ctx.destination);
      master.connect(analyser);
      audioCtxRef.current = ctx;
      masterRef.current = master;
      analyserRef.current = analyser;
      ctx.onstatechange = () => syncAudioState(ctx);
    }
    const ctx = audioCtxRef.current;
    if (ctx.state !== "running") {
      try {
        const silent = ctx.createBufferSource();
        silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        silent.connect(ctx.destination);
        silent.start(0);
      } catch { /* desbloqueio é best-effort */ }
      ctx.resume().then(
        () => syncAudioState(ctx),
        () => syncAudioState(ctx),
      );
    }
    syncAudioState(ctx);
    return ctx;
  }, [volume, syncAudioState]);

  // Botão "Ativar som": gesto direto para retomar um contexto suspenso/
  // interrompido. Se nada estiver tocando, emite um tom curto de confirmação
  // para o usuário ouvir que o som destravou; se houver música agendada,
  // retomar o contexto faz ela soar do ponto em que o relógio parou.
  const activateSound = useCallback(() => {
    if (volume < 0.05) setVolume(0.85);
    const ctx = ensureAudio();
    if (masterRef.current && volume < 0.05) masterRef.current.gain.value = 0.85;
    if (audioState === "ativo" && playingRef.current) {
      setNotice("O som já está ativo e a música está tocando.");
    } else if (!playingRef.current) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 660;
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.5);
      setNotice("Som ativado — você deve ter ouvido um tom curto de confirmação. Agora toque em Criar ou no play de uma música.");
    } else {
      setNotice("Som ativado — a música deve começar a soar agora.");
    }
  }, [ensureAudio, volume, audioState]);

  // Primeiro toque em qualquer lugar já cria/retoma o contexto dentro do
  // gesto, para a geração (assíncrona) não depender de autoplay depois.
  useEffect(() => {
    const unlock = () => {
      try { ensureAudio(); } catch { /* sem Web Audio */ }
    };
    window.addEventListener("pointerdown", unlock, { capture: true });
    return () => window.removeEventListener("pointerdown", unlock, { capture: true });
  }, [ensureAudio]);

  // Ao voltar para a aba/app, o Android pode deixar o contexto suspenso ou
  // interrompido: tenta retomar e reflete o estado no indicador.
  useEffect(() => {
    const revive = () => {
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      syncAudioState(ctx);
      if (ctx.state !== "running" && playingRef.current) {
        ctx.resume().then(
          () => syncAudioState(ctx),
          () => syncAudioState(ctx),
        );
      }
    };
    const onVisible = () => { if (document.visibilityState === "visible") revive(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", revive);
    window.addEventListener("pageshow", revive);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", revive);
      window.removeEventListener("pageshow", revive);
    };
  }, [syncAudioState]);

  const startPlayback = useCallback((track: Track, offset: number) => {
    if (track.audioUrl) {
      playbackRef.current?.stop();
      playbackRef.current = null;
      if (!audioElRef.current) audioElRef.current = new Audio();
      const el = audioElRef.current;
      if (!el.src.endsWith(track.audioUrl.replace(/^\.\//, "/"))) el.src = track.audioUrl;
      el.volume = volume;
      const applyOffset = () => { try { el.currentTime = offset; } catch { /* metadata ainda não carregou */ } };
      if (el.readyState >= 1) applyOffset();
      else el.addEventListener("loadedmetadata", applyOffset, { once: true });
      el.onloadedmetadata = () => {
        if (Number.isFinite(el.duration) && el.duration > 0) setTrackDuration(el.duration);
      };
      setCurrent(track);
      setTrackDuration(track.durationSec);
      setPosition(offset);
      offsetRef.current = offset;
      void el.play().then(
        () => { setPlaying(true); setAudioState("ativo"); },
        () => { setPlaying(false); setNotice("A música está pronta — toque em play para ouvir (o aparelho segurou a reprodução automática)."); },
      );
      return;
    }
    audioElRef.current?.pause();
    const ctx = ensureAudio();
    if (!masterRef.current) return;
    playbackRef.current?.stop();
    const score = compose(songParams(track));
    const startAt = ctx.currentTime + 0.07;
    playbackRef.current = scheduleScore(ctx, masterRef.current, songParams(track), score, startAt, offset, { mixer: mixerRef.current });
    startedAtRef.current = startAt - offset;
    offsetRef.current = offset;
    setCurrent(track);
    setTrackDuration(score.durationSec);
    setPosition(offset);
    setPlaying(true);
  }, [ensureAudio, volume]);

  const pausePlayback = useCallback(() => {
    if (currentRef.current?.audioUrl && audioElRef.current) {
      audioElRef.current.pause();
      offsetRef.current = audioElRef.current.currentTime;
      setPosition(offsetRef.current);
      setPlaying(false);
      return;
    }
    const ctx = audioCtxRef.current;
    if (ctx) offsetRef.current = Math.max(0, ctx.currentTime - startedAtRef.current);
    playbackRef.current?.stop();
    playbackRef.current = null;
    setPosition(offsetRef.current);
    setPlaying(false);
  }, []);

  const toggleTrack = useCallback((track: Track) => {
    const cur = currentRef.current;
    if (cur && trackKey(cur) === trackKey(track)) {
      if (playingRef.current) pausePlayback();
      else startPlayback(track, offsetRef.current >= durationRef.current - 0.1 ? 0 : offsetRef.current);
    } else {
      startPlayback(track, 0);
    }
  }, [pausePlayback, startPlayback]);

  const seek = useCallback((sec: number) => {
    const cur = currentRef.current;
    if (!cur) return;
    offsetRef.current = sec;
    setPosition(sec);
    if (cur.audioUrl && audioElRef.current) {
      try { audioElRef.current.currentTime = sec; } catch { /* metadata pendente */ }
      if (playingRef.current) void audioElRef.current.play().catch(() => setPlaying(false));
      return;
    }
    if (playingRef.current) startPlayback(cur, sec);
  }, [startPlayback]);

  useEffect(() => {
    if (masterRef.current) masterRef.current.gain.value = volume;
    if (audioElRef.current) audioElRef.current.volume = volume;
  }, [volume]);

  useEffect(() => {
    let lastResumeTry = 0;
    const timer = window.setInterval(() => {
      const curTrack = currentRef.current;
      if (curTrack?.audioUrl && audioElRef.current) {
        const el = audioElRef.current;
        if (!playingRef.current) return;
        if (Number.isFinite(el.duration) && el.duration > 0) setTrackDuration(el.duration);
        if (el.ended) {
          if (repeatRef.current) {
            el.currentTime = 0;
            void el.play().catch(() => setPlaying(false));
          } else {
            offsetRef.current = 0;
            setPosition(el.duration || durationRef.current);
            setPlaying(false);
          }
        } else {
          setPosition(el.currentTime);
          offsetRef.current = el.currentTime;
        }
        return;
      }
      const ctx = audioCtxRef.current;
      if (!ctx || !playingRef.current) return;
      if (ctx.state !== "running") {
        // contexto suspenso/interrompido no meio da reprodução: o relógio
        // congela (a posição não anda) e o indicador mostra o botão
        // "Ativar som"; tenta retomar no máximo a cada 2s
        syncAudioState(ctx);
        const now = Date.now();
        if (now - lastResumeTry > 2000) {
          lastResumeTry = now;
          ctx.resume().then(
            () => syncAudioState(ctx),
            () => syncAudioState(ctx),
          );
        }
        return;
      }
      const pos = ctx.currentTime - startedAtRef.current;
      if (pos >= durationRef.current) {
        const cur = currentRef.current;
        if (repeatRef.current && cur) {
          startPlayback(cur, 0);
        } else {
          playbackRef.current?.stop();
          playbackRef.current = null;
          offsetRef.current = 0;
          setPosition(durationRef.current);
          setPlaying(false);
        }
      } else {
        setPosition(Math.max(0, pos));
      }
    }, 150);
    return () => window.clearInterval(timer);
  }, [startPlayback, syncAudioState]);

  const mixerFirstRef = useRef(true);
  useEffect(() => {
    if (mixerFirstRef.current) { mixerFirstRef.current = false; return; }
    const timer = window.setTimeout(() => {
      const cur = currentRef.current;
      const ctx = audioCtxRef.current;
      if (cur && ctx && playingRef.current) {
        startPlayback(cur, Math.max(0, ctx.currentTime - startedAtRef.current));
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [mixer, startPlayback]);

  // ---------- mutações ----------
  const recordCreations = useMutation({
    mutationFn: (items: SongParams[]) => api.recordCreations({ items }),
    onSettled: invalidate,
  });
  const saveMutation = useMutation({
    mutationFn: (track: Track) => api.saveToLibrary({ id: track.id, song: serverParams(track, sessionToken) }),
    onSuccess: ({ song }) => {
      const saved = toTrack(song);
      setVersions((prev) => prev.map((t) => (trackKey(t) === trackKey(saved) || t.seed === saved.seed ? saved : t)));
      setCurrent((prev) => (prev && prev.seed === saved.seed ? { ...prev, id: saved.id, inLibrary: true } : prev));
      setNotice(`“${saved.title}” salva na biblioteca.`);
      invalidate();
    },
    onError: () => setNotice("Não foi possível salvar agora. Tente de novo."),
  });
  const favoriteMutation = useMutation({
    mutationFn: (track: Track) => api.toggleFavorite({ id: track.id ?? 0, favorite: !track.favorite, sessionToken }),
    onSuccess: ({ song }) => {
      const updated = toTrack(song);
      setVersions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setCurrent((prev) => (prev && prev.id === updated.id ? { ...prev, favorite: updated.favorite } : prev));
      invalidate();
    },
    onError: () => setNotice("Não foi possível atualizar o favorito."),
  });
  const renameMutation = useMutation({
    mutationFn: (args: { id: number; title: string }) => api.renameSong({ ...args, sessionToken }),
    onSuccess: ({ song }) => {
      const updated = toTrack(song);
      setVersions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setCurrent((prev) => (prev && prev.id === updated.id ? { ...prev, title: updated.title } : prev));
      setRenameTarget(null);
      setNotice("Música renomeada.");
      invalidate();
    },
    onError: () => setNotice("Não foi possível renomear."),
  });
  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.deleteSong({ id, sessionToken }),
    onSuccess: (_data, id) => {
      setVersions((prev) => prev.filter((t) => t.id !== id));
      if (currentRef.current?.id === id) {
        pausePlayback();
        setCurrent(null);
        setExpanded(false);
      }
      setDeleteTarget(null);
      setNotice("Música excluída.");
      invalidate();
    },
    onError: () => setNotice("Não foi possível excluir."),
  });

  const saveVoiceMutation = useMutation({
    mutationFn: (args: { name: string; pitchHz: number; pitchLow: number; pitchHigh: number; brightness: number; durationSec: number; consent: true }) =>
      api.saveVoice({ ...args, sessionToken }),
    onSuccess: ({ voice }) => {
      setActiveVoiceId(voice.id);
      setNotice(`Perfil de voz “${voice.name}” salvo e ativo como referência nas próximas criações.`);
      invalidate();
    },
    onError: () => setNotice("Não foi possível salvar o perfil de voz."),
  });
  const deleteVoiceMutation = useMutation({
    mutationFn: (id: number) => api.deleteVoice({ id, sessionToken }),
    onSuccess: (_d, id) => {
      if (activeVoiceId === id) setActiveVoiceId(null);
      setNotice("Perfil de voz excluído.");
      invalidate();
    },
    onError: () => setNotice("Não foi possível excluir a voz."),
  });
  const deleteTakeMutation = useMutation({
    mutationFn: (id: number) => api.deleteVoiceTake({ id, sessionToken }),
    onSuccess: (_d, id) => {
      if (activeTakeId === id) setActiveTakeId(null);
      setNotice("Gravação excluída.");
      invalidate();
    },
    onError: () => setNotice("Não foi possível excluir a gravação."),
  });
  const saveStyleMutation = useMutation({
    mutationFn: (args: { name: string; description: string; baseStyle: string }) => api.saveCustomStyle({ ...args, sessionToken }),
    onSuccess: ({ style: saved }) => {
      setCustomStyleName("");
      setNotice(`Estilo “${saved.name}” salvo.`);
      invalidate();
    },
    onError: () => setNotice("Não foi possível salvar o estilo."),
  });
  const deleteStyleMutation = useMutation({
    mutationFn: (id: number) => api.deleteCustomStyle({ id, sessionToken }),
    onSuccess: () => { setNotice("Estilo excluído."); invalidate(); },
    onError: () => setNotice("Não foi possível excluir o estilo."),
  });
  const saveRefMutation = useMutation({
    mutationFn: (args: { name: string; bpm: number; keyRoot: number; energy: number; durationSec: number }) =>
      api.saveAudioRef({ ...args, sessionToken }),
    onSuccess: () => { setNotice("Referência salva na biblioteca."); invalidate(); },
    onError: () => setNotice("Não foi possível salvar a referência."),
  });
  const deleteJobMutation = useMutation({
    mutationFn: (id: number) => api.deleteJob({ id, sessionToken }),
    onSuccess: () => { setNotice("Trabalho removido da fila."); invalidate(); },
  });

  const buildVersions = useCallback(async (base: SongParams, seeds: number[], titles: string[]): Promise<Track[]> => {
    const tracks: Track[] = seeds.map((seed, i) => ({
      ...base,
      title: titles[i] ?? base.title,
      seed,
      id: null,
      inLibrary: false,
      favorite: false,
    }));
    try {
      const result = await recordCreations.mutateAsync(tracks.map((t) => serverParams(t, sessionToken)));
      return tracks.map((t, i) => {
        const row = result.songs[i];
        return row ? toTrack(row) : t;
      });
    } catch {
      return tracks;
    }
  }, [recordCreations]);


  const buildCaption = (base: SongParams): string => {
    const preset = STYLE_PRESETS.find((pr) => pr.id === presetId);
    const parts: string[] = [];
    if (base.description.trim()) parts.push(base.description.trim());
    if (preset) parts.push(preset.caption);
    const mixItems = [...(base.styleMix ?? [{ style: base.style, weight: 100 }])]
      .sort((a, b) => b.weight - a.weight);
    if (!preset) {
      parts.push(mixItems.length > 1
        ? `style blend: ${mixItems.map((m) => `${STYLE_CAPTIONS[m.style]} (${m.weight}%)`).join("; ")}`
        : STYLE_CAPTIONS[mixItems[0]?.style ?? base.style]);
    }
    if (base.styleText && base.styleText !== preset?.caption) parts.push(base.styleText);
    if (!preset && !base.instrumental) parts.push(vocalLanguage === "en" ? "expressive male vocal singing in English" : "expressive male vocal singing in Portuguese");
    if (base.instrumental) parts.push("instrumental, no vocals");
    parts.push(`mood: ${moodLabel(base.mood).toLowerCase()}`);
    parts.push(base.energy >= 8 ? "high energy, powerful chorus" : base.energy <= 3 ? "soft, intimate, low energy" : "medium energy, emotional build");
    const inf = base.influences;
    if (inf) {
      if (inf.creativity >= 70) parts.push("unexpected harmonic turns and original melodic ideas");
      else if (inf.creativity <= 25) parts.push("straightforward catchy structure");
      if (inf.style <= 30) parts.push("loosely inspired by the style blend, free interpretation");
      else if (inf.style >= 85) parts.push("faithful to the style blend");
    }
    if (base.voiceProfile) {
      parts.push(`vocal register around ${Math.round(base.voiceProfile.pitchHz)} Hz, ${base.voiceProfile.brightness >= 0.5 ? "bright" : "warm"} timbre, intimate expressive delivery`);
    }
    if (base.reference && (inf?.reference ?? 0) >= 40) {
      parts.push(`inspired by a reference around ${base.reference.bpm} BPM`);
    }
    parts.push("studio production, clear mix");
    return parts.join(", ").slice(0, 2000);
  };

  const pollJobLoop = async (job: JobRow) => {
    let current = job;
    for (let i = 0; i < 6 && ["na-fila", "gerando", "enviando", "criando"].includes(current.status); i++) {
      const result = await api.pollAiJob({ id: current.id, sessionToken });
      current = result.job;
      setAiJob(current);
      if (result.songs.length > 0) {
        const tracks = result.songs.map(toTrack);
        setVersions(tracks);
        setGenerating(false);
        setNotice(result.message);
        invalidate();
        const first = tracks[0];
        if (first) startPlayback(first, 0);
        return;
      }
      if (current.status === "concluido") break;
      if (!["na-fila", "gerando"].includes(current.status)) break;
      setNotice(current.note || "Gerando no ACE-Step…");
    }
    setGenerating(false);
    invalidate();
    if (["na-fila", "gerando"].includes(current.status)) {
      setNotice("Ainda gerando na GPU gratuita. O projeto está salvo na aba Motor IA — toque em “Consultar status” daqui a pouco, sem precisar reenviar.");
    } else if (current.status !== "concluido") {
      setNotice(current.note || "A geração não concluiu. O projeto ficou salvo para nova tentativa manual.");
    }
  };

  const fetchTakePayload = async (takeId: number | null) => {
    if (takeId == null) return { voiceAudioBase64: "", voiceAudioContentType: "", voiceAudioFileName: "" };
    const take = (library.data?.voiceTakes ?? []).find((t) => t.id === takeId);
    if (!take?.audioUrl) return { voiceAudioBase64: "", voiceAudioContentType: "", voiceAudioFileName: "" };
    const response = await fetch(take.audioUrl);
    if (!response.ok) throw new Error("Não consegui ler a gravação de voz salva.");
    const blob = await response.blob();
    const { dataBase64, mimeType } = await fileToBase64(new File([blob], take.fileName || "voz.webm", { type: take.contentType || blob.type }));
    return { voiceAudioBase64: dataBase64, voiceAudioContentType: mimeType || take.contentType, voiceAudioFileName: take.fileName };
  };

  const createWithAi = async (base: SongParams, count: number) => {
    const caption = buildCaption(base);
    try {
      const voicePayload = aceEngine === "oficial" && voiceMode !== "nenhum"
        ? await fetchTakePayload(activeTakeId)
        : { voiceAudioBase64: "", voiceAudioContentType: "", voiceAudioFileName: "" };
      const { job, message } = await api.startAiGeneration({
        ...voicePayload,
        title: base.title,
        caption,
        description: base.description,
        lyrics: base.lyrics,
        styleText: base.styleText ?? "",
        style: base.style,
        mood: base.mood,
        bpm: autoBpmKey ? 0 : base.bpm,
        displayBpm: base.bpm,
        keyscale: autoBpmKey ? "" : `${NOTE_EN[base.keyRoot] ?? "C"} ${["menor", "penta-menor", "dorico"].includes(base.scale) ? "Minor" : "Major"}`,
        timesignature: "auto",
        keyRoot: base.keyRoot,
        scale: base.scale,
        durationSec: Math.min(300, Math.max(10, base.durationSec)),
        energy: base.energy,
        seed: -1,
        batchSize: Math.min(4, Math.max(1, count)),
        instrumental: Boolean(base.instrumental),
        thinking: true,
        engine: aceEngine,
        sessionToken,
        vocalLanguage,
        voiceTakeId: activeTakeId,
        voiceMode: activeTakeId != null && aceEngine === "oficial" ? voiceMode : "nenhum",
        coverStrength,
        extra: JSON.stringify({
          styleMix: base.styleMix, styleText: base.styleText, influences: base.influences,
          voiceProfile: base.voiceProfile, reference: base.reference, instrumental: base.instrumental,
          kindLabel: "ACE-Step 1.5 · IA cantada", caption, source: "ace-step",
        }),
      });
      setAiJob(job);
      setNotice(message);
      invalidate();
      if (["na-fila", "gerando", "enviando"].includes(job.status)) {
        await pollJobLoop(job);
      } else {
        setGenerating(false);
      }
    } catch (err) {
      setGenerating(false);
      setNotice(err instanceof Error ? err.message : "Não foi possível enviar ao motor de IA. Tente de novo.");
    }
  };

  const retryJob = async (job: JobRow) => {
    setGenerating(true);
    setAiJob(job);
    try {
      const voicePayload = await fetchTakePayload(job.voiceTakeId ?? activeTakeId).catch(() => ({ voiceAudioBase64: "", voiceAudioContentType: "", voiceAudioFileName: "" }));
      const result = await api.retryAiJob({ id: job.id, sessionToken, ...voicePayload });
      setAiJob(result.job);
      setNotice(result.message);
      invalidate();
      if (["na-fila", "gerando", "enviando"].includes(result.job.status)) {
        await pollJobLoop(result.job);
      } else {
        setGenerating(false);
      }
    } catch (err) {
      setGenerating(false);
      setNotice(err instanceof Error ? err.message : "Não foi possível reenviar o projeto.");
    }
  };

  const consultJob = async (job: JobRow) => {
    setGenerating(true);
    setAiJob(job);
    try {
      await pollJobLoop(job);
    } catch (err) {
      setGenerating(false);
      setNotice(err instanceof Error ? err.message : "Não foi possível consultar o status.");
    }
  };

  const applyPreset = (preset: StylePreset) => {
    setPresetId(preset.id);
    setVocalLanguage(preset.vocalLanguage);
    setStyle(preset.style);
    setStyleMix([{ style: preset.style, weight: 100 }]);
    setStyleText(preset.caption);
    setMood(preset.mood);
    setBpm(preset.bpm);
    setDurationSec(preset.durationSec);
    setEnergy(preset.energy);
    setScale(preset.scale);
    setNotice(`Preset “${preset.label}” aplicado (${preset.refs}). A caption dele está no campo de estilo livre e pode ser editada.`);
  };

  const handleCreate = async () => {
    // desbloqueia o áudio ainda dentro do toque, antes de qualquer await:
    // a geração é assíncrona e o autoplay depois dela não conta como gesto
    try { ensureAudio(); } catch { /* indicador mostra indisponível */ }
    const desc = description.trim();
    if (desc.length < 3 && lyrics.trim().length < 3) {
      setDescError("Descreva a música em algumas palavras para eu compor — ou toque no dado para uma ideia.");
      return;
    }
    setDescError("");
    ensureAudio();
    setGenerating(true);
    setNotice("");

    const primaryMix = [...styleMix].sort((a, b) => b.weight - a.weight)[0];
    let effStyle = mode === "avancado" && primaryMix ? primaryMix.style : style;
    let effMood = mood;
    let effBpm = bpm;
    let effKey = keyRoot;
    let effScale = scale;
    let effDuration = durationSec;
    let effEnergy = energy;
    const activePreset = STYLE_PRESETS.find((pr) => pr.id === presetId);
    if (mode === "simples" && activePreset) {
      effStyle = activePreset.style;
      effMood = activePreset.mood;
      effBpm = activePreset.bpm;
      effEnergy = activePreset.energy;
      effScale = activePreset.scale;
      effKey = keyRoot;
      effDuration = durationSec;
    } else if (mode === "simples") {
      effStyle = detection.style ?? "pop";
      effMood = detection.mood ?? "alegre";
      const baseBpm = STYLES.find((s) => s.id === effStyle)?.defaultBpm ?? 104;
      const moodDelta = effMood === "energetico" ? 8 : effMood === "calmo" ? -8 : effMood === "melancolico" ? -6 : effMood === "romantico" ? -4 : effMood === "sombrio" ? -2 : 4;
      effBpm = Math.min(160, Math.max(60, baseBpm + moodDelta));
      effEnergy = effMood === "energetico" ? 9 : effMood === "alegre" ? 7 : effMood === "calmo" ? 3 : effMood === "melancolico" ? 4 : effMood === "sombrio" ? 6 : 5;
      effScale = effMood === "melancolico" || effMood === "sombrio" ? "menor" : effStyle === "mpb" ? "dorico" : "maior";
      effKey = seedFromText([desc]) % 12;
      effDuration = creationEngine === "ia" ? durationSec : 60;
    }
    // influência da referência: aproxima andamento/tom/energia conforme o slider
    if (mode === "avancado" && referenceInfo && influences.reference > 0) {
      const w = influences.reference / 100;
      effBpm = Math.round(effBpm * (1 - w) + Math.min(160, Math.max(60, referenceInfo.bpm)) * w);
      effEnergy = Math.max(1, Math.min(10, Math.round(effEnergy * (1 - w) + referenceInfo.energy * w)));
      if (w >= 0.6) effKey = referenceInfo.keyRoot;
    }
    const activeVoice = (library.data?.voices ?? []).find((v) => v.id === activeVoiceId);
    const voiceProfile: VoiceProfileInfo | undefined = activeVoice
      ? { name: activeVoice.name, pitchHz: activeVoice.pitchHz, brightness: activeVoice.brightness }
      : undefined;
    const baseTitle = title.trim() || autoTitle(desc || lyrics);
    const base: SongParams = {
      title: baseTitle,
      description: desc,
      lyrics: lyrics.trim(),
      style: effStyle,
      mood: effMood,
      bpm: effBpm,
      keyRoot: effKey,
      scale: effScale,
      durationSec: effDuration,
      energy: effEnergy,
      seed: 0,
      styleMix: mode === "simples" ? [{ style: effStyle, weight: 100 }] : styleMix,
      styleText: styleText.trim() || undefined,
      influences,
      voiceProfile,
      reference: referenceInfo ?? undefined,
      melodyGuide: melodyGuide.length >= 4 ? melodyGuide : undefined,
      instrumental,
      kindLabel: creationEngine === "ia" ? "ACE-Step 1.5 · IA cantada" : "Rascunho rápido · procedural",
    };
    const baseSeed = seedFromText([
      desc, base.lyrics, effStyle, effMood, String(effBpm), String(effKey),
      effScale, String(effDuration), String(effEnergy), styleText,
      JSON.stringify(styleMix), JSON.stringify(influences), melodyGuide.join(","),
    ]);
    const count = mode === "simples" ? variations : variations;
    if (creationEngine === "ia") {
      await createWithAi(base, count);
      return;
    }
    const letters = ["A", "B", "C", "D"];
    await new Promise((resolve) => setTimeout(resolve, 750));
    const created = await buildVersions(
      base,
      Array.from({ length: count }, (_, i) => baseSeed + i * 7919),
      Array.from({ length: count }, (_, i) => (i === 0 ? baseTitle : `${baseTitle} — versão ${letters[i]}`)),
    );
    setVersions(created);
    setGenerating(false);
    setNotice(`${count} ${count === 1 ? "rascunho criado" : "rascunhos criados"} no motor procedural (sem voz cantada). Salve ou baixe em WAV — ou gere a versão cantada com IA.`);
    const first = created[0];
    if (first) startPlayback(first, 0);
  };

  const handleRemix = async (track: Track) => {
    if (track.audioUrl) {
      setTab("criar");
      setGenerating(true);
      const base = { ...songParams(track), title: `${track.title.replace(/ — versão [A-D]$/, "")} (nova geração IA)` };
      await createWithAi(base, 2);
      return;
    }
    ensureAudio();
    setTab("criar");
    setGenerating(true);
    const base = songParams(track);
    const remixTitle = track.title.replace(/ — versão B$/, "").includes("(remix)")
      ? track.title
      : `${track.title.replace(/ — versão B$/, "")} (remix)`;
    const seedA = Math.floor(Math.random() * 2000000000);
    await new Promise((resolve) => setTimeout(resolve, 600));
    const created = await buildVersions(
      { ...base, title: remixTitle },
      [seedA, seedA + 104729],
      [remixTitle, `${remixTitle} — versão B`],
    );
    setVersions(created);
    setGenerating(false);
    setNotice(`Remix de “${track.title}” criado com duas novas variações.`);
    const first = created[0];
    if (first) startPlayback(first, 0);
  };

  const generateDerived = async (base: SongParams, titles: string[], message: string) => {
    ensureAudio();
    setTab("criar");
    setGenerating(true);
    await new Promise((resolve) => setTimeout(resolve, 550));
    const seeds = titles.map(() => Math.floor(Math.random() * 2000000000));
    const created = await buildVersions(base, seeds, titles);
    setVersions(created);
    setGenerating(false);
    setNotice(message);
    const first = created[0];
    if (first) startPlayback(first, 0);
    return created;
  };

  const handleVariation = (track: Track) => {
    if (track.audioUrl) {
      setTab("criar");
      setGenerating(true);
      void createWithAi({ ...songParams(track), title: `${track.title.replace(/ — versão [A-D]$/, "")} — nova variação` }, 1);
      return;
    }
    void generateDerived(songParams(track), [`${track.title.replace(/ — versão [A-D]$/, "")} — nova variação`],
      `Nova variação de rascunho de “${track.title}” criada.`);
  };

  const handleCover = (track: Track, targetStyle: StyleId) => {
    if (track.audioUrl) {
      setCoverTarget(null);
      setTab("criar");
      setGenerating(true);
      const base = songParams(track);
      void createWithAi({
        ...base, style: targetStyle, styleMix: [{ style: targetStyle, weight: 100 }],
        bpm: STYLES.find((s) => s.id === targetStyle)?.defaultBpm ?? base.bpm,
        caption: `${track.caption || track.description}, reinterpreted as ${STYLE_CAPTIONS[targetStyle]}`,
        description: `${track.description} Cover em ${styleLabel(targetStyle)}.`,
        title: `${track.title.replace(/ — versão [A-D]$/, "")} (cover ${styleLabel(targetStyle)})`,
      }, 1);
      return;
    }
    const base = songParams(track);
    void generateDerived(
      { ...base, style: targetStyle, styleMix: [{ style: targetStyle, weight: 100 }], bpm: STYLES.find((s) => s.id === targetStyle)?.defaultBpm ?? base.bpm, kindLabel: "Cover · rascunho procedural" },
      [`${track.title.replace(/ — versão [A-D]$/, "")} (cover ${styleLabel(targetStyle)})`],
      `Cover de “${track.title}” em ${styleLabel(targetStyle)} criado — mesma letra e espírito, outro estilo.`,
    );
    setCoverTarget(null);
  };

  const handleExtend = (track: Track) => {
    if (track.audioUrl) {
      setTab("criar");
      setGenerating(true);
      const base = songParams(track);
      void createWithAi({
        ...base, durationSec: Math.min(300, base.durationSec + 60),
        caption: `${track.caption || track.description}, extended arrangement with a longer final chorus`,
        title: `${track.title.replace(/ — versão [A-D]$/, "")} (estendida)`,
      }, 1);
      return;
    }
    const base = songParams(track);
    const newDuration = Math.min(180, base.durationSec + 60);
    void generateDerived(
      { ...base, durationSec: newDuration, kindLabel: "Estendida · rascunho procedural" },
      [`${track.title.replace(/ — versão [A-D]$/, "")} (estendida)`],
      `“${track.title}” estendida para cerca de ${formatTime(newDuration)}.`,
    );
  };

  const handleReplaceSection = (track: Track, kind: string) => {
    if (track.audioUrl) {
      setReplaceTarget(null);
      setNotice("Substituir seção só existe no rascunho procedural. Na faixa de IA, gere uma nova variação ou um cover para mudar o arranjo.");
      return;
    }
    const base = songParams(track);
    const names: Record<string, string> = { intro: "intro", verse: "verso", chorus: "refrão", bridge: "ponte", outro: "final" };
    void generateDerived(
      { ...base, replaceSection: kind, replaceSeed: Math.floor(Math.random() * 2000000000), kindLabel: "Seção substituída · rascunho procedural" },
      [`${track.title.replace(/ — versão [A-D]$/, "")} (novo ${names[kind] ?? kind})`],
      `Seção “${names[kind] ?? kind}” de “${track.title}” substituída por uma nova ideia melódica.`,
    );
    setReplaceTarget(null);
  };

  const handleSectionOrder = (track: Track, order: string[]) => {
    const base = songParams(track);
    void generateDerived(
      { ...base, sectionOrder: order, kindLabel: "Seções rearranjadas · rascunho procedural" },
      [`${track.title.replace(/ — versão [A-D]$/, "")} (nova ordem)`],
      "Nova ordem das seções aplicada e gerada como variação.",
    );
  };

  const downloadStem = async (track: Track, layer: LayerId, label: string) => {
    if (track.audioUrl) {
      setNotice("Stems só existem no rascunho procedural. A faixa de IA é um arquivo único já mixado pelo modelo.");
      return;
    }
    const key = `${trackKey(track)}-stem-${layer}`;
    setDownloading(key);
    setNotice(`Renderizando o stem de ${label}…`);
    try {
      const blob = await renderWav(songParams(track), { mixer, onlyLayers: [layer] });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slugify(track.title)}-stem-${layer}.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setNotice(`Stem de ${label} baixado (${(blob.size / 1024 / 1024).toFixed(1)} MB).`);
    } catch {
      setNotice("Não foi possível renderizar o stem neste aparelho.");
    } finally {
      setDownloading(null);
    }
  };

  const decodeAudioFile = async (blob: Blob): Promise<AudioBuffer> => {
    const ctx = ensureAudio();
    const arrayBuffer = await blob.arrayBuffer();
    return ctx.decodeAudioData(arrayBuffer);
  };

  const handleVoiceFile = async (file: File) => {
    setAnalyzing(true);
    try {
      const buffer = await decodeAudioFile(file);
      const analysis = analyzeVoice(buffer);
      setVoiceAnalysis(analysis);
      setVoiceFile(file);
      setVoiceAudioUrl(URL.createObjectURL(file));
      if (!voiceName) setVoiceName(file.name.replace(/\.[^.]+$/, ""));
      setNotice(analysis.pitchHz > 0
        ? `Voz analisada: altura média de ${analysis.pitchHz} Hz. Dê um nome, confirme o consentimento e salve o perfil.`
        : "Não detectei altura clara nesse áudio. Tente cantar uma nota sustentada ou uma frase cantada.");
    } catch {
      setNotice("Não consegui ler esse arquivo de áudio.");
    } finally {
      setAnalyzing(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size) recordChunksRef.current.push(e.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
        void handleVoiceFile(new File([blob], `minha-voz.${ext}`, { type: blob.type }));
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setNotice("Gravando… cante uma frase ou cantarole uma melodia, depois toque em parar.");
    } catch {
      setNotice("Microfone indisponível ou permissão negada neste aparelho.");
    }
  };

  const stopRecording = () => recorderRef.current?.stop();

  const saveRecordingTake = async () => {
    if (!voiceFile || !voiceAnalysis) {
      setNotice("Grave ou envie um áudio de voz primeiro.");
      return;
    }
    if (!voiceConsent) {
      setNotice("Confirme o consentimento para salvar a gravação.");
      return;
    }
    setSavingTake(true);
    try {
      const { dataBase64, mimeType } = await fileToBase64(voiceFile);
      const result = await api.saveVoiceTake({
        voiceId: activeVoiceId,
        voiceName: voiceName.trim(),
        takeName: voiceFile.name,
        audioBase64: dataBase64,
        contentType: mimeType || voiceFile.type || "audio/webm",
        fileName: voiceFile.name,
        durationSec: voiceAnalysis.durationSec,
        pitchHz: voiceAnalysis.pitchHz,
        pitchLow: voiceAnalysis.pitchLow,
        pitchHigh: voiceAnalysis.pitchHigh,
        brightness: voiceAnalysis.brightness,
        consent: true,
        sessionToken,
      });
      setActiveVoiceId(result.voice.id);
      setActiveTakeId(result.take.id);
      setVoiceMode("referencia");
      setNotice(result.message);
      invalidate();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Não foi possível salvar a gravação.");
    } finally {
      setSavingTake(false);
    }
  };

  const downloadVoiceDataset = async (voice: { id: number; name: string }) => {
    try {
      const result = await api.exportVoiceDataset({ voiceId: voice.id, sessionToken });
      if (result.takes.length === 0) {
        setNotice(result.message);
        return;
      }
      const files: { name: string; bytes: Uint8Array }[] = [
        { name: "manifesto.json", bytes: new TextEncoder().encode(result.manifest) },
      ];
      for (const take of result.takes) {
        const response = await fetch(take.audioUrl);
        if (!response.ok) continue;
        files.push({ name: take.fileName || `gravacao-${take.id}.webm`, bytes: new Uint8Array(await response.arrayBuffer()) });
      }
      const blob = makeZip(files);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dataset-voz-${slugify(voice.name)}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setNotice(`${result.message} Pacote baixado com manifesto e áudios, pronto para treino LoRA em servidor próprio.`);
    } catch {
      setNotice("Não foi possível montar o dataset agora.");
    }
  };

  const handleReferenceFile = async (file: File) => {
    setAnalyzing(true);
    try {
      const buffer = await decodeAudioFile(file);
      const analysis = analyzeReference(buffer);
      const info: ReferenceInfo = {
        name: file.name.replace(/\.[^.]+$/, ""),
        bpm: analysis.bpm, keyRoot: analysis.keyRoot, energy: analysis.energy,
      };
      setReferenceInfo(info);
      setNotice(`Referência analisada: ~${analysis.bpm} BPM, tom aproximado de ${NOTE_NAMES[analysis.keyRoot]}, energia ${analysis.energy}/10. O slider de influência decide o quanto ela manda.`);
      saveRefMutation.mutate({ name: info.name, bpm: info.bpm, keyRoot: info.keyRoot, energy: info.energy, durationSec: analysis.durationSec });
    } catch {
      setNotice("Não consegui analisar esse áudio de referência.");
    } finally {
      setAnalyzing(false);
    }
  };

  const saveHfToken = async () => {
    const token = hfTokenInput.trim();
    if (token.length < 10) {
      setNotice("Cole o token inteiro do Hugging Face (ele começa com hf_). O passo a passo está logo abaixo.");
      return;
    }
    setSavingToken(true);
    try {
      const result = await api.saveHfToken({ token, sessionToken });
      setHfTokenInput("");
      setEngineStatus(result.engine.lastStatus);
      setNotice(result.message);
      invalidate();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Não foi possível salvar o token.");
    } finally {
      setSavingToken(false);
    }
  };

  const clearHfToken = async () => {
    try {
      const result = await api.clearHfToken({ sessionToken });
      setEngineStatus(result.engine.lastStatus);
      setNotice(result.message);
      invalidate();
    } catch {
      setNotice("Não foi possível remover o token agora.");
    }
  };

  const testEngine = async () => {
    setTestingEngine(true);
    setEngineStatus("testando");
    try {
      const result = await api.testHfConnection({ sessionToken });
      setEngineStatus(result.engine.lastStatus);
      setNotice(result.message);
      invalidate();
    } catch (err) {
      setEngineStatus("erro");
      setNotice(err instanceof Error ? err.message : "Não foi possível testar a conexão.");
    } finally {
      setTestingEngine(false);
    }
  };

  const handleDice = () => {
    const idea = IDEAS[Math.floor(Math.random() * IDEAS.length)] ?? IDEAS[0]!;
    setDescription(idea.text);
    setTitle(idea.title);
    setDescError("");
    const detected = detectFromText(idea.text);
    if (detected.style) {
      setStyle(detected.style);
      setBpm(STYLES.find((s) => s.id === detected.style)?.defaultBpm ?? 104);
    }
    if (detected.mood) setMood(detected.mood);
  };

  const downloadWav = async (track: Track) => {
    if (track.audioUrl) {
      const key = trackKey(track);
      setDownloading(key);
      try {
        const response = await fetch(track.audioUrl);
        if (!response.ok) throw new Error("download");
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = track.audioFileName || `${slugify(track.title)}.wav`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        setNotice(`Áudio de “${track.title}” baixado (${(blob.size / 1024 / 1024).toFixed(1)} MB).`);
      } catch {
        setNotice("Não foi possível baixar o áudio agora. Tente de novo.");
      } finally {
        setDownloading(null);
      }
      return;
    }
    const key = trackKey(track);
    setDownloading(key);
    setNotice(`Renderizando o WAV de “${track.title}”…`);
    try {
      const blob = await renderWav(songParams(track), { mixer });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slugify(track.title)}.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setNotice(`WAV de “${track.title}” baixado (${(blob.size / 1024 / 1024).toFixed(1)} MB).`);
    } catch {
      setNotice("Não foi possível renderizar o WAV neste aparelho.");
    } finally {
      setDownloading(null);
    }
  };

  const downloadLyrics = (track: Track) => {
    const text = `${track.title}\n${styleLabel(track.style)} · ${track.bpm} BPM · ${keyLabel(track.keyRoot, track.scale)}\n\n${track.lyrics}\n`;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slugify(track.title)}-letra.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const loadTrack = (track: Track) => {
    pausePlayback();
    offsetRef.current = 0;
    setPosition(0);
    setCurrent(track);
    setTrackDuration(track.audioUrl ? track.durationSec : compose(songParams(track)).durationSec);
  };

  const isCurrent = (track: Track) => current != null && trackKey(current) === trackKey(track);
  const history = (library.data?.history ?? []).map(toTrack);
  const librarySongs = (library.data?.songs ?? []).map(toTrack);
  const voices = library.data?.voices ?? [];
  const voiceTakes = library.data?.voiceTakes ?? [];
  const customStyles = library.data?.customStyles ?? [];
  const jobs = library.data?.jobs ?? [];
  const activeVoice = voices.find((v) => v.id === activeVoiceId) ?? null;

  const currentScore = useMemo(() => (current && !current.audioUrl ? compose(songParams(current)) : null), [current]);
  const lyricLines = useMemo(
    () => lyricContentLines(current?.lyrics ?? ""),
    [current],
  );
  const currentLyricIndex = useMemo(() => {
    if (!lyricLines.length) return -1;
    if (!currentScore) {
      if (trackDuration <= 0 || position <= 0) return -1;
      const weights = lyricLines.map((l) => Math.max(4, l.length));
      const total = weights.reduce((a, b) => a + b, 0);
      let acc = 0;
      for (let i = 0; i < lyricLines.length; i++) {
        const span = ((weights[i] ?? 4) / total) * trackDuration;
        if (position < acc + span) return i;
        acc += span;
      }
      return lyricLines.length - 1;
    }
    const beatSec = 60 / (current?.bpm ?? 100);
    const intro = currentScore.sections.find((s) => s.kind === "intro");
    const outro = [...currentScore.sections].reverse().find((s) => s.kind === "outro");
    const start = intro ? (intro.startBeat + intro.bars * 4) * beatSec : 0;
    const end = outro ? outro.startBeat * beatSec : currentScore.durationSec;
    if (position < start) return -1;
    const weights = lyricLines.map((l) => Math.max(4, l.length));
    const total = weights.reduce((a, b) => a + b, 0);
    let acc = start;
    for (let i = 0; i < lyricLines.length; i++) {
      const span = ((weights[i] ?? 4) / total) * (end - start);
      if (position < acc + span) return i;
      acc += span;
    }
    return lyricLines.length - 1;
  }, [currentScore, lyricLines, position, current, trackDuration]);

  const currentSection = useMemo(() => {
    if (!currentScore || !current) return null;
    const beatSec = 60 / current.bpm;
    return currentScore.sections.find(
      (s) => position >= s.startBeat * beatSec && position < (s.startBeat + s.bars * 4) * beatSec,
    ) ?? null;
  }, [currentScore, current, position]);

  // Uma linha só: o que a faixa é, em que estilo, quanto dura.
  // O resto (BPM, tom, caption) mora no Estúdio, não em toda lista.
  const trackMeta = (track: Track) =>
    `${track.audioUrl ? "IA cantada" : "Rascunho"} · ${styleLabel(track.style)} · ${formatTime(track.audioUrl ? track.durationSec : compose(songParams(track)).durationSec)}`;

  const versionCard = (track: Track, index: number) => (
    <article key={trackKey(track)}>
      <p className="flex items-baseline justify-between text-xs text-[var(--dim)]">
        <span>Versão {["A", "B", "C", "D"][index] ?? index + 1}</span>
        <span>{track.audioUrl ? "IA cantada" : "Rascunho"}</span>
      </p>
      <Cover track={track} className="mt-2 aspect-square w-full object-cover" />
      <h3 className="font-display mt-3 text-xl font-medium leading-tight">{track.title}</h3>
      <p className="mt-1 text-sm text-[var(--dim)]">{trackMeta(track)}</p>
      {track.description && <p className="mt-1 line-clamp-2 text-sm text-[var(--dim)]">{track.description}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
        <button
          type="button"
          aria-label={`${isCurrent(track) && playing ? "Pausar" : "Tocar"} ${track.title}`}
          onClick={() => toggleTrack(track)}
          className="flex min-h-10 items-center gap-2 text-sm font-semibold"
        >
          {isCurrent(track) && playing ? <PauseIcon /> : <PlayIcon />}
          {isCurrent(track) && playing ? "Pausar" : "Tocar"}
        </button>
        <button
          type="button"
          onClick={() => saveMutation.mutate(track)}
          disabled={track.inLibrary || saveMutation.isPending}
          className="min-h-10 text-sm font-semibold disabled:opacity-50"
        >
          {track.inLibrary ? "Salva" : "Salvar"}
        </button>
        <button
          type="button"
          aria-label={`Baixar áudio de ${track.title}`}
          onClick={() => void downloadWav(track)}
          disabled={downloading === trackKey(track)}
          className="min-h-10 text-sm text-[var(--dim)] hover:text-[var(--text)]"
        >
          {downloading === trackKey(track) ? "Baixando…" : "Baixar"}
        </button>
        {track.lyrics && (
          <button
            type="button"
            aria-label={`Baixar letra de ${track.title}`}
            onClick={() => downloadLyrics(track)}
            className="min-h-10 text-sm text-[var(--dim)] hover:text-[var(--text)]"
          >
            Letra
          </button>
        )}
        <button
          type="button"
          aria-label={`Remixar ${track.title}`}
          onClick={() => void handleRemix(track)}
          className="min-h-10 text-sm text-[var(--dim)] hover:text-[var(--text)]"
        >
          {track.audioUrl ? "Nova geração" : "Remixar"}
        </button>
      </div>
    </article>
  );

  const mundoJob = jobs.find((j) => j.title === "Mundo Cheio") ?? null;
  const engineHasToken = Boolean(library.data?.engine.hasToken);
  const engineUsername = library.data?.engine.username ?? "";

  const openJobInEditor = (job: JobRow) => {
    setTitle(job.title);
    setLyrics(job.lyrics);
    setDescription("Balada pop-rock brasileira emocional sobre luto e solidão urbana");
    setStyleText(job.prompt);
    setPresetId("balada-pop-rock");
    setStyle("balada");
    setStyleMix([{ style: "balada", weight: 100 }]);
    setMood("melancolico");
    setBpm(76);
    setDurationSec(180);
    setVariations(2);
    setCreationEngine("ia");
    setMode("avancado");
    setTab("criar");
    setNotice(`Projeto “${job.title}” aberto no editor com a letra exata. Ajuste se quiser e gere com IA.`);
  };

  const mundoCard = mundoJob ? (
    <section aria-label="Projeto pronto Mundo Cheio" className="space-y-3 border-t border-[var(--border)] pt-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-medium">Mundo <span className="font-editorial">Cheio</span></h2>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Sua letra exata, salva como balada pop-rock emocional.
            {voices.length === 0
              ? " Grave sua voz em Vozes para ela guiar o timbre."
              : voiceTakes.length > 0
                ? ` A gravação de “${voices[0]?.name}” pode entrar como referência ou cover.`
                : ` O perfil “${voices[0]?.name}” guia registro e timbre.`}
          </p>
        </div>
        <span className="text-sm text-[var(--accent)]">{jobStatusLabel(mundoJob.status)}</span>
      </div>
      {mundoJob.note && <p className="text-sm text-[var(--dim)]">{mundoJob.note}</p>}
      <details>
        <summary className="min-h-9 cursor-pointer text-sm font-semibold text-[var(--dim)]">Ver a letra salva (exata)</summary>
        <pre className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--dim)]">{mundoJob.lyrics}</pre>
      </details>
      <div className="flex flex-wrap gap-2">
        {mundoJob.status === "concluido" ? (
          <button type="button" onClick={() => setTab("biblioteca")} className="grad-btn min-h-11 px-5 text-sm font-bold">
            Ouvir na biblioteca
          </button>
        ) : ["na-fila", "gerando"].includes(mundoJob.status) ? (
          <button type="button" disabled={generating} onClick={() => void consultJob(mundoJob)} className="grad-btn min-h-11 px-5 text-sm font-bold disabled:opacity-50">
            Consultar status
          </button>
        ) : engineHasToken ? (
          <button type="button" disabled={generating} onClick={() => void retryJob(mundoJob)} className="grad-btn min-h-11 px-5 text-sm font-bold disabled:opacity-50">
            Gerar agora com IA
          </button>
        ) : (
          <button type="button" onClick={() => setTab("motor")} className="grad-btn min-h-11 px-5 text-sm font-bold">
            Colar token e gerar
          </button>
        )}
        <button type="button" onClick={() => openJobInEditor(mundoJob)} className="chip min-h-11 px-5 text-sm font-semibold">
          Abrir no editor
        </button>
      </div>
    </section>
  ) : null;

  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const handleGoogleCredential = useCallback(async (credential: string) => {
    setAccountBusy(true);
    try {
      const result = await api.loginWithGoogle({ credential });
      switchAccount(result.account.id, result.sessionToken);
      setNotice(result.message);
      invalidate();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Não foi possível entrar com o Google.");
    } finally {
      setAccountBusy(false);
    }
  }, [invalidate, switchAccount]);

  useEffect(() => {
    if (!showAccounts || !googleClientId || !googleBtnRef.current) return;
    const render = () => {
      const google = (window as unknown as { google?: { accounts: { id: {
        initialize: (o: Record<string, unknown>) => void;
        renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
      } } } }).google;
      if (!google || !googleBtnRef.current) return;
      google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (response: { credential?: string }) => {
          if (response.credential) void handleGoogleCredential(response.credential);
        },
      });
      googleBtnRef.current.innerHTML = "";
      google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "filled_black", size: "large", text: "signin_with", locale: "pt-BR",
      });
    };
    if ((window as unknown as { google?: unknown }).google) { render(); return; }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = render;
    script.onerror = () => setNotice("Não consegui carregar o login do Google. Confira a conexão e tente de novo.");
    document.head.appendChild(script);
  }, [showAccounts, googleClientId, handleGoogleCredential]);

  const createAccount = async () => {
    if (!newAccountName.trim()) { setNotice("Dê um nome para a nova conta."); return; }
    setAccountBusy(true);
    try {
      const result = await api.createLocalAccount({ name: newAccountName.trim() });
      setNewAccountName("");
      switchAccount(result.account.id, result.sessionToken);
      setNotice(result.message);
      invalidate();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Não foi possível criar a conta.");
    } finally { setAccountBusy(false); }
  };

  const saveGoogleClient = async () => {
    setAccountBusy(true);
    try {
      const result = await api.saveGoogleClientId({ clientId: googleClientIdInput.trim(), sessionToken });
      setGoogleClientIdInput("");
      setNotice(result.message);
      invalidate();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Não foi possível salvar o Client ID.");
    } finally { setAccountBusy(false); }
  };


  return (
    <div className="min-h-screen">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className={`cine-enter mx-auto w-full max-w-4xl px-5 pt-3 sm:px-8 ${current ? "pb-72" : "pb-40"}`}>
        <header className="flex items-center justify-between gap-4 pb-2 pt-3">
          <div className="flex items-center gap-3">
            <SinthMark className="h-9 w-auto shrink-0" />
            <img src={sinthWordmark} alt="sinth" className="cine-title h-6 w-auto" />
            <span className="font-display text-2xl font-light lowercase leading-none tracking-tight">record</span>
          </div>
          <button type="button" onClick={() => setShowAccounts((v) => !v)} aria-expanded={showAccounts}
            className="chip min-h-9 max-w-[45vw] truncate text-right text-xs font-medium text-[var(--dim)]">
            {activeAccount ? (activeAccount.email || activeAccount.name) : "Conta principal"}
          </button>
        </header>


        <section aria-label="Conta ativa">
          {showAccounts && (
            <div className="space-y-6 border-b border-[var(--border)] py-6">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-sm font-semibold" htmlFor="account-switch">Conta ativa</label>
                <select
                  id="account-switch"
                  value={library.data?.activeAccountId ?? accountId}
                  onChange={(e) => switchAccount(Number(e.target.value))}
                  className="min-h-10 min-w-0 flex-1 text-base text-sm"
                >
                  {(accounts.length ? accounts : [{ id: 1, name: "Conta principal", email: "", picture: "", isDefault: true, hasGoogle: false }]).map((a) => (
                    <option key={a.id} value={a.id}>{a.email || a.name}</option>
                  ))}
                </select>
                {accountId !== 1 && (
                  <button type="button" onClick={() => { switchAccount(1); setNotice("Você saiu desta conta e voltou à conta principal."); }}
                    className="chip min-h-10 px-4 text-sm font-semibold">
                    Sair da conta
                  </button>
                )}
              </div>
              <div>
                <h2 className="text-sm font-bold">Entrar com Google</h2>
                {googleClientId ? (
                  <>
                    <p className="mt-1 text-sm text-[var(--dim)]">
                      No primeiro login, sua conta Google é vinculada à conta principal, sem perder nada.
                      Outra conta ganha diretório próprio.
                    </p>
                    <div ref={googleBtnRef} className="mt-2 min-h-11" aria-label="Botão de login do Google" />
                    {accountBusy && <p className="text-sm text-[var(--dim)]">Validando login…</p>}
                  </>
                ) : (
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    Falta o Client ID OAuth do seu projeto no Google — só você pode criá-lo.
                  </p>
                )}
                <details className="mt-2">
                  <summary className="min-h-9 cursor-pointer text-sm font-semibold text-[var(--dim)]">
                    Passo a passo para criar o Client ID (grátis, ~3 min)
                  </summary>
                  <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-[var(--dim)]">
                    <li>Abra console.cloud.google.com e crie um projeto (ex.: “Sinth Record”).</li>
                    <li>Em “APIs e serviços → Tela de consentimento OAuth”, escolha Externo, preencha nome e e-mail e salve.</li>
                    <li>Em “Credenciais → Criar credenciais → ID do cliente OAuth”, tipo “Aplicativo da Web”.</li>
                    <li>Em “Origens JavaScript autorizadas”, adicione a origem onde você abre o Sinth Record.</li>
                    <li>Copie o Client ID (termina com .apps.googleusercontent.com) e cole abaixo.</li>
                  </ol>
                </details>
                <div className="mt-2 flex flex-wrap gap-2">
                  <label className="sr-only" htmlFor="google-client-id">Client ID do Google</label>
                  <input id="google-client-id" {...FIELDS.saveGoogleClientId.clientId} value={googleClientIdInput}
                    onChange={(e) => setGoogleClientIdInput(e.target.value)}
                    placeholder={googleClientId ? "Trocar Client ID…" : "Cole o Client ID do Google"}
                    className="min-h-11 min-w-0 flex-1 text-base text-sm" />
                  <button type="button" disabled={accountBusy} onClick={() => void saveGoogleClient()}
                    className="grad-btn min-h-11 px-5 text-sm font-bold disabled:opacity-50">
                    Salvar Client ID
                  </button>
                </div>
              </div>
              <div>
                <h2 className="text-sm font-bold">Outro diretório sem Google</h2>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  Diretório separado na hora; nada vaza entre contas.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <label className="sr-only" htmlFor="new-account-name">Nome da nova conta</label>
                  <input id="new-account-name" {...FIELDS.createLocalAccount.name} value={newAccountName}
                    onChange={(e) => setNewAccountName(e.target.value)}
                    placeholder="Nome da nova conta"
                    className="min-h-11 min-w-0 flex-1 text-base text-sm" />
                  <button type="button" disabled={accountBusy} onClick={() => void createAccount()}
                    className="chip min-h-11 px-5 text-sm font-semibold disabled:opacity-50">
                    Criar conta separada
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        <nav aria-label="Seções" className="mt-3 flex rounded-full bg-[var(--surface)] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
          {([
            ["criar", "Criar"],
            ["biblioteca", "Projetos"],
            ["estudio", "Estúdio"],
            ["vozes", "Vozes"],
            ["motor", "Motor"],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className={`min-h-10 min-w-0 flex-1 truncate rounded-full px-1 text-[13px] transition-colors duration-200 sm:text-sm ${tab === id ? "bg-[#f5f5f7] font-semibold text-black shadow-[0_2px_10px_rgba(0,0,0,0.35)]" : "font-medium text-[var(--dim)] hover:text-[var(--text)]"}`}
            >
              {label}
            </button>
          ))}
        </nav>

        {(audioState === "interrompido" || audioState === "indisponivel" || audioState === "suspenso" || (playing && audioState !== "ativo")) && (
          <div className="mt-3 flex flex-wrap items-center gap-2" role="status" aria-label="Estado do som">
            <span className="text-xs font-semibold text-[var(--dim)]">
              {audioState === "indisponivel"
                ? "Som indisponível neste aparelho"
                : audioState === "interrompido"
                  ? "Som interrompido pelo aparelho"
                  : audioState === "suspenso"
                    ? "Som suspenso pelo aparelho"
                    : "O aparelho segurou o som"}
            </span>
            {audioState !== "indisponivel" && (
              <button type="button" onClick={activateSound} className="grad-btn flex min-h-9 items-center gap-2 px-4 text-xs font-bold">
                <VolumeIcon /> Ativar som
              </button>
            )}
          </div>
        )}

        {notice && (
          <p role="status" className="mt-4 rounded-[18px] bg-[var(--surface)] px-4 py-3 text-[15px]">
            {notice}
          </p>
        )}

        {tab === "criar" && (
          <section aria-label="Criar música" className="cine-tab-enter mt-4 space-y-6">
            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <h1 className="font-display text-[38px] font-bold leading-[1.04] sm:text-5xl">
                  Uma música,<br />do zero.
                </h1>
                <p className="mt-2.5 text-[15px] leading-snug text-[var(--dim)]">
                  {creationEngine === "ia"
                    ? engineHasToken
                      ? "IA cantada · ACE-Step 1.5 · na sua cota gratuita"
                      : "IA cantada · falta conectar o token no Motor"
                    : "Rascunho procedural · instantâneo, sem voz"}
                </p>
              </div>
              <button type="button" aria-pressed={mode === "avancado"}
                onClick={() => setMode(mode === "avancado" ? "simples" : "avancado")}
                className="chip min-h-9 shrink-0 self-start text-xs font-semibold sm:mt-1">
                {mode === "avancado" ? "Voltar ao simples" : "Opções avançadas"}
              </button>
            </div>

            {mode === "avancado" && (
            <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Motor de criação">
              <button
                type="button" aria-pressed={creationEngine === "ia"}
                onClick={() => setCreationEngine("ia")}
                className="chip min-h-14 rounded-[18px] py-3 text-left" data-active={creationEngine === "ia"}
              >
                <span className="block text-sm font-semibold">IA cantada</span>
                <span className="block text-xs">Voz e produção, na sua cota gratuita</span>
              </button>
              <button
                type="button" aria-pressed={creationEngine === "rascunho"}
                onClick={() => setCreationEngine("rascunho")}
                className="chip min-h-14 rounded-[18px] py-3 text-left" data-active={creationEngine === "rascunho"}
              >
                <span className="block text-sm font-semibold">Rascunho rápido</span>
                <span className="block text-xs">Procedural, instantâneo, sem voz</span>
              </button>
            </div>
            )}
            {mode === "avancado" && creationEngine === "ia" && !engineHasToken && (
              <p className="text-sm text-[var(--dim)]">
                Falta o token para a IA cantar.{" "}
                <button type="button" onClick={() => setTab("motor")} className="min-h-9 font-semibold text-[var(--text)] underline underline-offset-4">
                  Configurar no Motor
                </button>
              </p>
            )}

            {mode === "avancado" && (
            <div>
              <label htmlFor="preset-estilo" className="text-sm font-semibold">Ponto de partida</label>
              <select
                id="preset-estilo"
                value={presetId}
                onChange={(e) => {
                  const preset = STYLE_PRESETS.find((pr) => pr.id === e.target.value);
                  if (preset) applyPreset(preset);
                  else setPresetId("");
                }}
                className="mt-1 min-h-11 w-full text-base outline-none"
              >
                <option value="">Livre, só pela descrição</option>
                <optgroup label="No seu estilo">
                  {STYLE_PRESETS.filter((pr) => pr.group === "seus").map((preset) => (
                    <option key={preset.id} value={preset.id}>{preset.label}</option>
                  ))}
                </optgroup>
                <optgroup label="Outros estilos">
                  {STYLE_PRESETS.filter((pr) => pr.group === "biblioteca").map((preset) => (
                    <option key={preset.id} value={preset.id}>{preset.label}</option>
                  ))}
                </optgroup>
              </select>
              {presetId && (
                <p className="mt-1 text-xs text-[var(--dim)]">
                  Referência: {STYLE_PRESETS.find((pr) => pr.id === presetId)?.refs}
                </p>
              )}
            </div>
            )}

            <div className="space-y-6">
              <div>
                <label htmlFor="descricao" className="text-[15px] font-semibold">
                  Descreva a música
                </label>
                <textarea
                  id="descricao"
                  {...FIELDS.startAiGeneration.description}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  placeholder="Um pop romântico sobre se apaixonar na cidade…"
                  className="mt-2 w-full resize-none text-[17px] leading-relaxed outline-none placeholder:text-[var(--dim)]"
                />
                {descError && <p role="alert" className="mt-2 text-sm text-rose-300">{descError}</p>}
                {mode === "avancado" && (
                <button type="button" onClick={handleDice}
                  className="mt-1 flex min-h-9 items-center gap-2 px-1 text-xs text-[var(--dim)] underline-offset-4 hover:underline">
                  <DiceIcon /> Ideia aleatória
                </button>
                )}
              </div>
              {mode === "simples" && (
                <div>
                  <label htmlFor="letra-simples" className="text-[15px] font-semibold">
                    Letra <span className="font-normal text-[var(--dim)]">· opcional</span>
                  </label>
                  <textarea
                    id="letra-simples"
                    {...FIELDS.startAiGeneration.lyrics}
                    value={lyrics}
                    onChange={(e) => setLyrics(e.target.value)}
                    rows={4}
                    placeholder={"[Verse]\nSua letra, uma linha por verso…\n[Chorus]\nO refrão que gruda."}
                    className="mt-2 w-full resize-y text-base leading-relaxed outline-none placeholder:text-[var(--dim)]"
                  />
                </div>
              )}
            </div>

            {mode === "avancado" && (
              <div className="space-y-8 border-t border-[var(--border)] pt-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="titulo" className="text-sm font-semibold">Título (opcional)</label>
                    <input
                      id="titulo"
                      {...FIELDS.startAiGeneration.title}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Se deixar vazio, eu invento um"
                      className="mt-2 min-h-11 w-full rounded border border-white/10 bg-black/40 px-4 text-base outline-none placeholder:text-[var(--dim)] focus:border-teal-400/60"
                    />
                  </div>
                  <div>
                    <span className="text-sm font-semibold" id="duracao-label">Duração</span>
                    <div className="mt-2 grid grid-cols-4 gap-2" role="group" aria-labelledby="duracao-label">
                      {[30, 60, 120, 180].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          aria-pressed={durationSec === sec}
                          onClick={() => setDurationSec(sec)}
                          className="chip min-h-11 px-3 text-sm font-bold"
                          data-active={durationSec === sec}
                        >
                          {sec === 30 ? "30s" : sec === 60 ? "1 min" : sec === 120 ? "2 min" : "3 min"}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="letra" className="text-sm font-semibold">Letra (opcional)</label>
                  <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Inserir seção na letra">
                    {["[Intro]", "[Verso]", "[Pré-refrão]", "[Refrão]", "[Ponte]", "[Final]"].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        aria-label={`Inserir ${tag} na letra`}
                        onClick={() => setLyrics((prev) => `${prev}${prev && !prev.endsWith("\n") ? "\n" : ""}${tag}\n`)}
                        className="chip min-h-9 px-3 text-xs font-bold"
                      >
                        {tag}
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-pressed={instrumental}
                      onClick={() => setInstrumental((v) => !v)}
                      className="chip min-h-9 px-3 text-xs font-bold"
                      data-active={instrumental}
                    >
                      Instrumental (sem voz)
                    </button>
                  </div>
                  <textarea
                    id="letra"
                    {...FIELDS.startAiGeneration.lyrics}
                    value={lyrics}
                    onChange={(e) => setLyrics(e.target.value)}
                    rows={4}
                    placeholder={"[Verse]\nEscreva a letra, uma linha por verso…\n[Chorus]\nNa IA, ela é cantada de verdade."}
                    className="mt-2 w-full resize-y rounded border border-white/10 bg-black/40 p-4 text-base outline-none placeholder:text-[var(--dim)] focus:border-teal-400/60"
                  />
                  {lyrics.trim() && (() => {
                    const lines = lyrics.split("\n").map((l) => l.trim()).filter((l) => l && !/^\[[^\]]+\]$/.test(l));
                    if (!lines.length) return null;
                    const avg = Math.round(lines.reduce((a, l) => a + countSyllables(l), 0) / lines.length);
                    return <p className="mt-1 text-xs text-[var(--dim)]">{lines.length} versos · média de {avg} sílabas por verso</p>;
                  })()}
                </div>

                <fieldset>
                  <legend className="text-sm font-semibold">Estilos <span className="font-normal text-[var(--dim)]">(misture até 3)</span></legend>
                  <label className="mt-2 block">
                    <span className="sr-only">Adicionar estilo à mistura</span>
                    <select
                      value=""
                      disabled={styleMix.length >= 3}
                      onChange={(e) => {
                        const found = STYLES.find((st) => st.id === e.target.value);
                        if (!found || styleMix.some((m) => m.style === found.id)) return;
                        setStyleMix([...styleMix, { style: found.id, weight: 40 }]);
                        setStyle(found.id);
                        setBpm(found.defaultBpm);
                      }}
                      className="min-h-11 w-full text-base outline-none disabled:opacity-50"
                    >
                      <option value="">{styleMix.length >= 3 ? "Mistura completa — remova um estilo para trocar" : "Adicionar estilo…"}</option>
                      {STYLES.filter((st) => !styleMix.some((m) => m.style === st.id)).map((st) => (
                        <option key={st.id} value={st.id}>{st.label}</option>
                      ))}
                    </select>
                  </label>
                  <div className="mt-3 space-y-2">
                    {styleMix.map((mix) => (
                      <label key={mix.style} className="flex items-center gap-3 text-sm">
                        <span className="w-28 shrink-0 font-semibold">{styleLabel(mix.style)}</span>
                        <input
                          type="range" min={5} max={100} step={5} value={mix.weight}
                          aria-label={`Peso de ${styleLabel(mix.style)} na mistura`}
                          onChange={(e) => setStyleMix(styleMix.map((m) => m.style === mix.style ? { ...m, weight: Number(e.target.value) } : m))}
                          className="min-w-0 flex-1"
                        />
                        <span className="w-12 text-right tabular-nums text-[var(--dim)]">{mix.weight}%</span>
                        {styleMix.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Remover ${styleLabel(mix.style)} da mistura`}
                            onClick={() => setStyleMix(styleMix.filter((m) => m.style !== mix.style))}
                            className="flex h-9 w-9 shrink-0 items-center justify-center text-[var(--dim)] hover:text-[var(--text)]"
                          >
                            <TrashIcon />
                          </button>
                        )}
                      </label>
                    ))}
                  </div>
                  <label htmlFor="estilo-livre" className="mt-4 block text-sm font-semibold">Estilo livre (texto)</label>
                  <input
                    id="estilo-livre"
                    {...FIELDS.startAiGeneration.styleText}
                    value={styleText}
                    onChange={(e) => setStyleText(e.target.value)}
                    placeholder="Ex.: pop acústico com violão de nylon e refrão de estádio"
                    className="mt-2 min-h-11 w-full rounded border border-white/10 bg-black/40 px-4 text-base outline-none placeholder:text-[var(--dim)] focus:border-teal-400/60"
                  />
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input
                      aria-label="Nome do estilo próprio"
                      {...FIELDS.saveCustomStyle.name}
                      value={customStyleName}
                      onChange={(e) => setCustomStyleName(e.target.value)}
                      placeholder="Nome do meu estilo"
                      className="min-h-11 min-w-0 flex-1 border border-white/10 bg-black/40 px-4 text-sm outline-none placeholder:text-[var(--dim)]"
                    />
                    <button
                      type="button"
                      disabled={!customStyleName.trim() || saveStyleMutation.isPending}
                      onClick={() => saveStyleMutation.mutate({
                        name: customStyleName.trim(),
                        description: styleText.trim() || styleMix.map((m) => `${styleLabel(m.style)} ${m.weight}%`).join(", "),
                        baseStyle: [...styleMix].sort((a, b) => b.weight - a.weight)[0]?.style ?? "pop",
                      })}
                      className="chip min-h-11 px-4 text-sm font-semibold"
                    >
                      Salvar estilo
                    </button>
                  </div>
                  {customStyles.length > 0 && (
                    <ul className="mt-3 divide-y divide-[var(--border)] border-y border-[var(--border)]">
                      {customStyles.map((cs) => (
                        <li key={cs.id} className="flex items-center gap-3 py-1">
                          <button
                            type="button"
                            aria-label={`Aplicar estilo ${cs.name}`}
                            onClick={() => {
                              setStyleMix([{ style: cs.baseStyle as StyleId, weight: 100 }]);
                              setStyleText(cs.description);
                              setNotice(`Estilo “${cs.name}” aplicado.`);
                            }}
                            className="min-h-10 flex-1 text-left text-sm font-semibold"
                          >
                            {cs.name}
                            <span className="ml-2 font-normal text-[var(--dim)]">{styleLabel(cs.baseStyle)}</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Excluir estilo ${cs.name}`}
                            onClick={() => deleteStyleMutation.mutate(cs.id)}
                            className="flex h-9 w-9 items-center justify-center text-[var(--dim)] hover:text-rose-300"
                          >
                            <TrashIcon />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </fieldset>

                <div>
                  <label htmlFor="clima" className="text-sm font-semibold">Clima</label>
                  <select
                    id="clima"
                    value={mood}
                    onChange={(e) => {
                      const next = e.target.value as MoodId;
                      setMood(next);
                      if (next === "melancolico" || next === "sombrio") setScale("menor");
                      if (next === "alegre" || next === "energetico") setScale("maior");
                    }}
                    className="mt-1 min-h-11 w-full text-base outline-none"
                  >
                    {MOODS.map((m) => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                </div>

                <fieldset>
                  <legend className="text-sm font-semibold">Influência</legend>
                  <div className="mt-3 space-y-3">
                    {([
                      ["style", "Estilo"],
                      ["reference", "Referência"],
                      ["creativity", "Estranheza"],
                      ["voice", "Voz"],
                    ] as [keyof Influences, string][]).map(([key, label]) => (
                      <div key={key}>
                        <label htmlFor={`inf-${key}`} className="flex justify-between text-sm font-semibold">
                          {label} <span className="tabular-nums text-[var(--dim)]">{influences[key]}%</span>
                        </label>
                        <input
                          id={`inf-${key}`}
                          type="range" min={0} max={100} step={1} value={influences[key]}
                          onChange={(e) => setInfluences({ ...influences, [key]: Number(e.target.value) })}
                          className="mt-1 h-8 w-full"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <label className="chip flex min-h-11 cursor-pointer items-center gap-2 px-4 text-sm font-semibold">
                      <MusicIcon /> Áudio de referência
                      <input
                        type="file" accept="audio/*" className="sr-only"
                        aria-label="Enviar áudio de referência"
                        onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleReferenceFile(f); e.target.value = ""; }}
                      />
                    </label>
                    {analyzing && <span className="text-sm text-[var(--dim)]">Analisando áudio…</span>}
                    {referenceInfo && (
                      <span className="text-xs text-[var(--dim)]">
                        Referência: {referenceInfo.name} · ~{referenceInfo.bpm} BPM · {NOTE_NAMES[referenceInfo.keyRoot]}
                      </span>
                    )}
                    {activeVoice && (
                      <span className="text-xs text-[var(--dim)]">Voz ativa: {activeVoice.name}</span>
                    )}
                    {melodyGuide.length >= 4 && (
                      <span className="text-xs text-[var(--dim)]">Guia do seu cantarolar ativo</span>
                    )}
                  </div>
                  <div className="mt-4 flex items-center gap-3">
                    <span className="text-sm font-semibold" id="variacoes-label">Variações por criação</span>
                    <div className="flex gap-1" role="group" aria-labelledby="variacoes-label">
                      {[1, 2, 3, 4].map((n) => (
                        <button
                          key={n} type="button" aria-pressed={variations === n}
                          onClick={() => setVariations(n)}
                          className="chip min-h-10 px-4 text-sm font-bold" data-active={variations === n}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                </fieldset>

                <label className="flex items-start gap-3 text-sm">
                  <input type="checkbox" checked={autoBpmKey} onChange={(e) => setAutoBpmKey(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
                  <span>
                    <strong>BPM e tom automáticos na IA</strong>
                    <span className="block text-xs text-[var(--dim)]">O ACE-Step planeja andamento e tom a partir da caption. Desmarque para mandar os valores abaixo.</span>
                  </span>
                </label>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="bpm" className="flex justify-between text-sm font-semibold">
                      Andamento <span className="text-[var(--dim)]">{bpm} BPM</span>
                    </label>
                    <input
                      id="bpm"
                      {...FIELDS.saveToLibrary.song.bpm}
                      type="range"
                      value={bpm}
                      onChange={(e) => setBpm(Number(e.target.value))}
                      className="mt-2 w-full"
                    />
                  </div>
                  <div>
                    <label htmlFor="energia" className="flex justify-between text-sm font-semibold">
                      Intensidade <span className="text-[var(--dim)]">{energy}/10</span>
                    </label>
                    <input
                      id="energia"
                      {...FIELDS.saveToLibrary.song.energy}
                      type="range"
                      value={energy}
                      onChange={(e) => setEnergy(Number(e.target.value))}
                      className="mt-2 w-full"
                    />
                  </div>
                  <div>
                    <label htmlFor="tom" className="text-sm font-semibold">Tom</label>
                    <select
                      id="tom"
                      value={keyRoot}
                      onChange={(e) => setKeyRoot(Number(e.target.value))}
                      className="mt-2 min-h-11 w-full rounded border border-white/10 bg-black/40 px-4 text-base outline-none"
                    >
                      {NOTE_NAMES.map((name, i) => (
                        <option key={name} value={i}>{name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="escala" className="text-sm font-semibold">Escala</label>
                    <select
                      id="escala"
                      value={scale}
                      onChange={(e) => setScale(e.target.value as ScaleId)}
                      className="mt-2 min-h-11 w-full rounded border border-white/10 bg-black/40 px-4 text-base outline-none"
                    >
                      {SCALES.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {mode === "avancado" && creationEngine === "ia" && (
              <section aria-label="Motor ACE-Step e sua voz" className="space-y-3 border-t border-[var(--border)] pt-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold" id="ace-engine-label">Servidor ACE-Step</span>
                  <div className="flex gap-1" role="group" aria-labelledby="ace-engine-label">
                    <button type="button" aria-pressed={aceEngine === "oficial"} onClick={() => setAceEngine("oficial")} className="chip min-h-10 px-3 text-sm font-bold" data-active={aceEngine === "oficial"}>
                      Oficial (referência/cover)
                    </button>
                    <button type="button" aria-pressed={aceEngine === "simples"} onClick={() => setAceEngine("simples")} className="chip min-h-10 px-3 text-sm font-bold" data-active={aceEngine === "simples"}>
                      Demo simples
                    </button>
                  </div>
                  <label className="ml-auto flex items-center gap-2 text-sm">
                    Idioma do canto
                    <select
                      aria-label="Idioma do canto"
                      value={vocalLanguage}
                      onChange={(e) => setVocalLanguage(e.target.value)}
                      className="min-h-10 border border-white/10 bg-black/40 px-3 text-sm outline-none"
                    >
                      <option value="pt">Português</option>
                      <option value="en">Inglês</option>
                      <option value="es">Espanhol</option>
                      <option value="unknown">Automático</option>
                    </select>
                  </label>
                </div>
                {voiceTakes.length > 0 ? (
                  <div className="space-y-2">
                    <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      Gravação da sua voz
                      <select
                        aria-label="Gravação de voz para usar na criação"
                        value={activeTakeId ?? ""}
                        onChange={(e) => setActiveTakeId(e.target.value ? Number(e.target.value) : null)}
                        className="min-h-10 min-w-0 flex-1 border border-white/10 bg-black/40 px-3 text-sm outline-none"
                      >
                        <option value="">Nenhuma (só caption)</option>
                        {voiceTakes.map((take) => (
                          <option key={take.id} value={take.id}>
                            {voices.find((v) => v.id === take.voiceId)?.name ?? "voz"} · {take.name} · {Math.round(take.durationSec)}s
                          </option>
                        ))}
                      </select>
                    </label>
                    {activeTakeId != null && aceEngine === "oficial" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex gap-1" role="group" aria-label="Como a gravação entra">
                          <button type="button" aria-pressed={voiceMode === "referencia"} onClick={() => setVoiceMode("referencia")} className="chip min-h-10 px-3 text-sm font-bold" data-active={voiceMode === "referencia"}>
                            Referência de timbre
                          </button>
                          <button type="button" aria-pressed={voiceMode === "cover"} onClick={() => setVoiceMode("cover")} className="chip min-h-10 px-3 text-sm font-bold" data-active={voiceMode === "cover"}>
                            Cover da gravação
                          </button>
                        </div>
                        {voiceMode === "cover" && (
                          <label className="flex items-center gap-2 text-sm">
                            Força do cover
                            <input
                              type="range" min={0} max={1} step={0.05} value={coverStrength}
                              aria-label="Força do cover"
                              onChange={(e) => setCoverStrength(Number(e.target.value))}
                              className="w-28"
                            />
                            <span className="tabular-nums text-[var(--dim)]">{Math.round(coverStrength * 100)}%</span>
                          </label>
                        )}
                      </div>
                    )}
                    <p className="text-xs text-[var(--dim)]">
                      {aceEngine === "oficial"
                        ? "A gravação guia o timbre; clone treinado é o LoRA, em Vozes."
                        : "O demo simples não aceita a gravação; só o perfil guia a caption."}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-[var(--dim)]">
                    Sem gravação de voz ainda.{" "}
                    <button type="button" onClick={() => setTab("vozes")} className="min-h-9 font-semibold text-[var(--text)] underline underline-offset-4">
                      Gravar em Vozes
                    </button>
                  </p>
                )}
              </section>
            )}

            {mode === "avancado" && creationEngine === "ia" && (
              <details className="border-t border-[var(--border)] pt-4">
                <summary className="min-h-9 cursor-pointer text-sm font-semibold">
                  Caption enviada ao motor
                </summary>
                <p className="mt-2 break-words text-sm leading-relaxed text-[var(--dim)]">
                  {buildCaption({
                    title: title || "Sem título", description, lyrics, style, mood, bpm, keyRoot, scale,
                    durationSec, energy, seed: 0, styleMix, styleText: styleText || undefined, influences,
                    voiceProfile: activeVoice ? { name: activeVoice.name, pitchHz: activeVoice.pitchHz, brightness: activeVoice.brightness } : undefined,
                    reference: referenceInfo ?? undefined, instrumental,
                  })}
                </p>
                <p className="mt-2 text-xs text-[var(--dim)]">
                  A letra vai separada, como você escreveu. BPM/tom: {autoBpmKey ? "automáticos" : `${bpm} BPM · ${keyLabel(keyRoot, scale)}`}.
                </p>
              </details>
            )}

            <section aria-label="Resumo da criação" className="overflow-hidden rounded-[22px] bg-[var(--surface)] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
              {([
                {
                  label: "Motor",
                  value: creationEngine === "ia"
                    ? engineHasToken ? "IA cantada · pronta" : "IA cantada · falta o token"
                    : "Rascunho rápido",
                  action: () => creationEngine === "ia" && !engineHasToken ? setTab("motor") : setMode("avancado"),
                  aria: creationEngine === "ia" && !engineHasToken ? "Motor: falta o token. Configurar no Motor" : "Motor: abrir opções avançadas",
                },
                {
                  label: "Estilo",
                  value: styleMix.length
                    ? styleMix.map((m) => `${styleLabel(m.style)} ${m.weight}%`).join(" · ")
                    : styleLabel(style),
                  action: () => setMode("avancado"),
                  aria: "Estilo: abrir opções avançadas",
                },
                {
                  label: "Duração e variações",
                  value: `${durationSec === 30 ? "30s" : durationSec === 60 ? "1 min" : durationSec === 120 ? "2 min" : "3 min"} · ${variations} ${variations === 1 ? "versão" : "versões"}`,
                  action: () => setMode("avancado"),
                  aria: "Duração e variações: abrir opções avançadas",
                },
                {
                  label: "Voz",
                  value: instrumental
                    ? "Instrumental, sem voz"
                    : activeTakeId != null
                      ? "Sua gravação como referência"
                      : activeVoice
                        ? activeVoice.name
                        : "Voz do modelo",
                  action: () => setTab("vozes"),
                  aria: "Voz: abrir a aba Vozes",
                },
              ] as const).map((row, i) => (
                <button
                  key={row.label}
                  type="button"
                  onClick={row.action}
                  aria-label={row.aria}
                  className={`flex min-h-[52px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--surface2)] ${i > 0 ? "border-t border-[var(--hairline)]" : ""}`}
                >
                  <span className="shrink-0 text-[15px] font-medium">{row.label}</span>
                  <span className="min-w-0 flex-1 truncate text-right text-[15px] text-[var(--dim)]">{row.value}</span>
                  <span aria-hidden="true" className="shrink-0 text-lg leading-none text-[var(--dim)]">›</span>
                </button>
              ))}
            </section>

            <button
              type="button"
              onClick={() => void handleCreate()}
              disabled={generating}
              className={`grad-btn flex min-h-[58px] w-full items-center justify-center px-5 text-[17px] font-semibold ${generating ? "cine-breath" : ""}`}
            >
              <span className="flex items-center gap-3">
                {generating && <span className="composing-dot inline-block h-2.5 w-2.5 bg-black" />}
                {generating
                  ? (creationEngine === "ia" ? "Gerando…" : "Compondo…")
                  : (creationEngine === "ia" ? "Gerar música" : "Gerar rascunho")}
              </span>
            </button>

            {aiJob && (
              <section aria-label="Status da geração com IA" className="space-y-2 border-t border-[var(--border)] pt-5">
                <p className="flex flex-wrap items-baseline justify-between gap-2">
                  <strong className="font-display text-lg font-medium">{aiJob.title}</strong>
                  <span className="text-sm text-[var(--accent)]">{jobStatusLabel(aiJob.status)}</span>
                </p>
                {aiJob.note && <p className="text-sm text-[var(--dim)]">{aiJob.note}</p>}
                <div className="flex flex-wrap gap-2">
                  {aiJob.status === "sem-token" && (
                    <button type="button" onClick={() => setTab("motor")} className="grad-btn min-h-11 px-5 text-sm font-bold">
                      Configurar no Motor
                    </button>
                  )}
                  {["erro", "erro-cota", "erro-fila", "erro-token", "sem-token"].includes(aiJob.status) && engineHasToken && (
                    <button type="button" disabled={generating} onClick={() => void retryJob(aiJob)} className="chip min-h-11 px-5 text-sm font-semibold disabled:opacity-50">
                      Tentar de novo
                    </button>
                  )}
                  {["na-fila", "gerando"].includes(aiJob.status) && !generating && (
                    <button type="button" onClick={() => void consultJob(aiJob)} className="chip min-h-11 px-5 text-sm font-semibold">
                      Consultar status
                    </button>
                  )}
                </div>
              </section>
            )}

            {versions.length > 0 && (
              <section aria-label="Versões criadas" className="space-y-5 border-t border-[var(--border)] pt-6">
                <h2 className="font-display text-2xl font-medium">Versões</h2>
                <div className="grid gap-8 sm:grid-cols-2">
                  {versions.map((track, i) => versionCard(track, i))}
                </div>
              </section>
            )}

          </section>
        )}

        {tab === "estudio" && (
          <section aria-label="Estúdio" className="cine-tab-enter mt-6 space-y-8">
            <h1 className="font-display text-4xl font-medium tracking-tight">Estúdio</h1>
            {(() => {
              const workspaceTrack = current ?? versions[0] ?? librarySongs[0] ?? history[0] ?? null;
              if (!workspaceTrack) {
                return (
                  <div className="border-t border-[var(--border)] py-10">
                    <p className="font-display text-xl font-medium">Nenhuma faixa ainda.</p>
                    <p className="mt-1 text-sm text-[var(--dim)]">Crie uma música e ela abre aqui.</p>
                    <button type="button" onClick={() => setTab("criar")} className="grad-btn mt-4 min-h-11 px-5 text-sm font-bold">
                      Criar música
                    </button>
                  </div>
                );
              }
              const selectable = [...versions, ...librarySongs, ...history]
                .filter((t, i, arr) => arr.findIndex((x) => trackKey(x) === trackKey(t)) === i)
                .slice(0, 10);
              return (
                <>
                  {selectable.length > 1 && (
                    <div>
                      <label htmlFor="faixa-estudio" className="text-sm font-semibold">Faixa</label>
                      <select
                        id="faixa-estudio"
                        value={trackKey(workspaceTrack)}
                        onChange={(e) => {
                          const found = selectable.find((t) => trackKey(t) === e.target.value);
                          if (found) loadTrack(found);
                        }}
                        className="mt-1 min-h-11 w-full text-base outline-none"
                      >
                        {selectable.map((t) => (
                          <option key={trackKey(t)} value={trackKey(t)}>{t.title}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {workspaceTrack.audioUrl ? (
                    <div className="space-y-5 border-t border-[var(--border)] pt-6">
                      <div className="flex flex-wrap items-start gap-5">
                        <Cover track={workspaceTrack} className="h-28 w-28 shrink-0 object-cover" />
                        <div className="min-w-0 flex-1">
                          <h2 className="font-display text-2xl font-medium">{workspaceTrack.title}</h2>
                          <p className="mt-1 text-sm text-[var(--dim)]">{trackMeta(workspaceTrack)}</p>
                          <p className="mt-2 text-xs text-[var(--dim)]">
                            {workspaceTrack.bpm} BPM · {keyLabel(workspaceTrack.keyRoot, workspaceTrack.scale)} · arquivo já mixado; para mudar o arranjo, gere variação, cover ou extensão.
                          </p>
                          {workspaceTrack.caption && (
                            <details className="mt-2">
                              <summary className="min-h-9 cursor-pointer text-sm font-semibold text-[var(--dim)]">Caption da geração</summary>
                              <p className="mt-1 break-words text-sm leading-relaxed text-[var(--dim)]">{workspaceTrack.caption}</p>
                            </details>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => toggleTrack(workspaceTrack)} className="grad-btn flex min-h-11 items-center gap-2 px-5 text-sm font-bold">
                          {isCurrent(workspaceTrack) && playing ? <PauseIcon /> : <PlayIcon />}
                          {isCurrent(workspaceTrack) && playing ? "Pausar" : "Tocar"}
                        </button>
                        <button type="button" onClick={() => void downloadWav(workspaceTrack)} disabled={downloading === trackKey(workspaceTrack)} className="chip flex min-h-11 items-center gap-2 px-4 text-sm font-semibold">
                          <DownloadIcon /> {downloading === trackKey(workspaceTrack) ? "Baixando…" : "Baixar áudio"}
                        </button>
                        {workspaceTrack.lyrics && (
                          <button type="button" onClick={() => downloadLyrics(workspaceTrack)} className="chip flex min-h-11 items-center gap-2 px-4 text-sm font-semibold">
                            <TextIcon /> Letra (.txt)
                          </button>
                        )}
                        <button type="button" onClick={() => handleVariation(workspaceTrack)} className="chip min-h-11 px-4 text-sm font-semibold">Nova variação IA</button>
                        <button type="button" onClick={() => setCoverTarget(workspaceTrack)} className="chip min-h-11 px-4 text-sm font-semibold">Cover em outro estilo</button>
                        <button type="button" onClick={() => handleExtend(workspaceTrack)} className="chip min-h-11 px-4 text-sm font-semibold">Estender com IA</button>
                      </div>
                      {workspaceTrack.lyrics && (
                        <details>
                          <summary className="min-h-9 cursor-pointer text-sm font-semibold text-[var(--dim)]">Letra</summary>
                          <pre className="mt-2 max-h-80 overflow-y-auto whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--dim)]">{workspaceTrack.lyrics}</pre>
                        </details>
                      )}
                    </div>
                  ) : (
                  <>
                  <div className="border-t border-[var(--border)] pt-6">
                    <DawWorkspace
                      track={workspaceTrack}
                      position={current && trackKey(current) === trackKey(workspaceTrack) ? position : 0}
                      playing={playing && !!current && trackKey(current) === trackKey(workspaceTrack)}
                      onSeek={(sec) => {
                        if (!current || trackKey(current) !== trackKey(workspaceTrack)) {
                          startPlayback(workspaceTrack, sec);
                        } else {
                          seek(sec);
                          if (!playing) startPlayback(workspaceTrack, sec);
                        }
                      }}
                      mixer={mixer}
                      setMixer={setMixer}
                      onApplyOrder={(order) => handleSectionOrder(workspaceTrack, order)}
                    />
                  </div>

                  <div className="space-y-6 border-t border-[var(--border)] pt-6">
                    <h2 className="font-display text-xl font-medium">Mixer</h2>
                    <div className="grid gap-4 sm:grid-cols-3">
                      {([
                        ["reverb", "Reverb"],
                        ["delay", "Delay"],
                        ["chorus", "Chorus"],
                      ] as const).map(([key, label]) => (
                        <div key={key}>
                          <label htmlFor={`fx-${key}`} className="flex justify-between text-sm font-semibold">
                            {label} <span className="tabular-nums text-[var(--dim)]">{mixer[key]}%</span>
                          </label>
                          <input
                            id={`fx-${key}`} type="range" min={0} max={100} step={1} value={mixer[key]}
                            onChange={(e) => setMixer({ ...mixer, [key]: Number(e.target.value) })}
                            className="mt-1 h-8 w-full"
                          />
                        </div>
                      ))}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3">
                      {([
                        ["low", "Graves"],
                        ["mid", "Médios"],
                        ["high", "Agudos"],
                      ] as const).map(([key, label]) => (
                        <div key={key}>
                          <label htmlFor={`eq-${key}`} className="flex justify-between text-sm font-semibold">
                            EQ · {label} <span className="tabular-nums text-[var(--dim)]">{mixer.eq[key] > 0 ? "+" : ""}{mixer.eq[key]} dB</span>
                          </label>
                          <input
                            id={`eq-${key}`} type="range" min={-12} max={12} step={1} value={mixer.eq[key]}
                            onChange={(e) => setMixer({ ...mixer, eq: { ...mixer.eq, [key]: Number(e.target.value) } })}
                            className="mt-1 h-8 w-full"
                          />
                        </div>
                      ))}
                    </div>
                    <div>
                      <span className="text-sm font-semibold" id="preset-label">Masterização</span>
                      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-labelledby="preset-label">
                        {MASTER_PRESETS.map((preset) => (
                          <button
                            key={preset.id} type="button" aria-pressed={mixer.preset === preset.id}
                            onClick={() => setMixer({ ...mixer, preset: preset.id })}
                            className="chip min-h-11 px-4 text-sm font-semibold" data-active={mixer.preset === preset.id}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold">Exportar</h3>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button type="button" onClick={() => void downloadWav(workspaceTrack)} disabled={downloading === trackKey(workspaceTrack)} className="grad-btn flex min-h-11 items-center gap-2 px-4 text-sm font-bold">
                          <DownloadIcon /> Mix completa (WAV)
                        </button>
                        {LAYERS.filter((l) => l.id !== "pads").map((layer) => (
                          <button
                            key={layer.id} type="button"
                            aria-label={`Baixar stem de ${layer.label}`}
                            onClick={() => void downloadStem(workspaceTrack, layer.id, layer.label)}
                            disabled={downloading === `${trackKey(workspaceTrack)}-stem-${layer.id}`}
                            className="chip flex min-h-11 items-center gap-2 px-4 text-sm font-semibold"
                          >
                            <DownloadIcon /> Stem {layer.label}
                          </button>
                        ))}
                        {workspaceTrack.lyrics && (
                          <button type="button" onClick={() => downloadLyrics(workspaceTrack)} className="chip flex min-h-11 items-center gap-2 px-4 text-sm font-semibold">
                            <TextIcon /> Letra (.txt)
                          </button>
                        )}
                      </div>
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold">Transformar</h3>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button type="button" onClick={() => handleVariation(workspaceTrack)} className="chip min-h-11 px-4 text-sm font-semibold">Nova variação</button>
                        <button type="button" onClick={() => setCoverTarget(workspaceTrack)} className="chip min-h-11 px-4 text-sm font-semibold">Cover em outro estilo</button>
                        <button type="button" onClick={() => handleExtend(workspaceTrack)} className="chip min-h-11 px-4 text-sm font-semibold">Estender</button>
                        <button type="button" onClick={() => setReplaceTarget(workspaceTrack)} className="chip min-h-11 px-4 text-sm font-semibold">Substituir seção</button>
                        <button type="button" onClick={() => void handleRemix(workspaceTrack)} className="chip flex min-h-11 items-center gap-2 px-4 text-sm font-semibold"><RemixIcon /> Remix</button>
                      </div>
                    </div>
                  </div>
                  </>
                  )}
                </>
              );
            })()}
          </section>
        )}

        {tab === "vozes" && (
          <section aria-label="Minha voz" className="cine-tab-enter mt-6 space-y-8">
            <div>
              <h1 className="font-display text-4xl font-medium tracking-tight">Minha <span className="font-editorial font-normal">voz</span></h1>
              <p className="mt-2 text-sm text-[var(--dim)]">Trechos limpos, só voz, de 10 a 60 segundos.</p>
            </div>
            <div className="space-y-5 border-t border-[var(--border)] pt-6">
              <div className="flex flex-wrap gap-2">
                {recording ? (
                  <button type="button" onClick={stopRecording} className="flex min-h-12 items-center gap-2 bg-rose-600 px-5 text-sm font-bold text-white">
                    <span className="composing-dot inline-block h-2.5 w-2.5 bg-white" /> Parar gravação
                  </button>
                ) : (
                  <button type="button" onClick={() => void startRecording()} className="grad-btn flex min-h-12 items-center gap-2 px-5 text-sm font-bold">
                    Gravar pelo microfone
                  </button>
                )}
                <label className="chip flex min-h-12 cursor-pointer items-center gap-2 px-5 text-sm font-semibold">
                  Enviar áudio da voz
                  <input
                    type="file" accept="audio/*" className="sr-only" aria-label="Enviar áudio da voz"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleVoiceFile(f); e.target.value = ""; }}
                  />
                </label>
                {analyzing && <span className="self-center text-sm text-[var(--dim)]">Analisando…</span>}
              </div>
              {voiceAudioUrl && (
                <audio controls src={voiceAudioUrl} className="w-full" aria-label="Ouvir a gravação enviada" />
              )}
              {voiceAnalysis && (
                <div className="border-y border-[var(--border)] py-4 text-sm">
                  <p>
                    Altura média <strong>{voiceAnalysis.pitchHz} Hz</strong>
                    <span className="text-[var(--dim)]"> · faixa {voiceAnalysis.pitchLow}–{voiceAnalysis.pitchHigh} Hz · {voiceAnalysis.durationSec}s</span>
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-5">
                    <button
                      type="button"
                      disabled={voiceAnalysis.contour.length < 4}
                      onClick={() => {
                        setMelodyGuide(voiceAnalysis.contour);
                        setNotice("Contorno do seu cantarolar ativo como guia melódico das próximas criações.");
                      }}
                      className="chip min-h-10 text-sm font-semibold disabled:opacity-50"
                    >
                      Usar cantarolar como guia melódico
                    </button>
                    {melodyGuide.length >= 4 && (
                      <button type="button" onClick={() => setMelodyGuide([])} className="chip min-h-10 text-sm font-semibold">
                        Remover guia
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <div>
                  <label htmlFor="nome-voz" className="text-sm font-semibold">Nome do perfil de voz</label>
                  <input
                    id="nome-voz" {...FIELDS.saveVoice.name} value={voiceName} onChange={(e) => setVoiceName(e.target.value)}
                    placeholder="Ex.: Minha voz principal"
                    className="mt-2 min-h-11 w-full rounded border border-white/10 bg-black/40 px-4 text-base outline-none placeholder:text-[var(--dim)] focus:border-teal-400/60"
                  />
                </div>
                <button
                  type="button"
                  disabled={!voiceFile || !voiceAnalysis || !voiceConsent || savingTake}
                  onClick={() => void saveRecordingTake()}
                  className="grad-btn min-h-11 self-end px-5 text-sm font-bold disabled:opacity-50"
                >
                  {savingTake ? "Salvando gravação…" : activeVoiceId ? "Salvar gravação no perfil ativo" : "Salvar gravação e criar perfil"}
                </button>
                <button
                  type="button"
                  disabled={!voiceAnalysis || !voiceName.trim() || !voiceConsent || saveVoiceMutation.isPending}
                  onClick={() => voiceAnalysis && saveVoiceMutation.mutate({
                    name: voiceName.trim(),
                    pitchHz: voiceAnalysis.pitchHz,
                    pitchLow: voiceAnalysis.pitchLow,
                    pitchHigh: voiceAnalysis.pitchHigh,
                    brightness: voiceAnalysis.brightness,
                    durationSec: voiceAnalysis.durationSec,
                    consent: true,
                  })}
                  className="grad-btn min-h-11 self-end px-5 text-sm font-bold disabled:opacity-50"
                >
                  Salvar só análise
                </button>
              </div>
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox" checked={voiceConsent} onChange={(e) => setVoiceConsent(e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0"
                />
<span>Confirmo que esta é a minha própria voz e autorizo o Sinth Record a guardar a gravação e usá-la como referência de timbre, cover e dataset de treino.</span>
              </label>
              <details>
                <summary className="min-h-9 cursor-pointer text-sm font-semibold text-[var(--dim)]">Como a voz é usada</summary>
                <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--dim)]">
                  A gravação fica guardada aqui e sobe para o servidor oficial do ACE-Step quando você cria com
                  referência ou cover. Isso guia o timbre, mas não é um clone treinado: o clone vem do treino LoRA
                  com o dataset exportável de cada perfil (cerca de 8 gravações), num servidor ACE-Step próprio.
                </p>
              </details>
            </div>

            <section aria-label="Perfis de voz salvos" className="space-y-3">
              <h2 className="font-display text-2xl font-medium">Perfis</h2>
              {voices.length === 0 ? (
                <p className="border-t border-[var(--border)] py-5 text-sm text-[var(--dim)]">Nenhum perfil ainda.</p>
              ) : (
                <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                  {voices.map((voice) => {
                    const takes = voiceTakes.filter((t) => t.voiceId === voice.id);
                    return (
                    <li key={voice.id} className="space-y-3 p-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{voice.name}</p>
                          <p className="text-xs text-[var(--dim)]">
                            {Math.round(voice.pitchHz)} Hz · {takes.length} {takes.length === 1 ? "gravação" : "gravações"}
                          </p>
                        </div>
                        <button
                          type="button" aria-pressed={activeVoiceId === voice.id}
                          onClick={() => setActiveVoiceId(activeVoiceId === voice.id ? null : voice.id)}
                          className="chip min-h-10 px-4 text-sm font-semibold" data-active={activeVoiceId === voice.id}
                        >
                          {activeVoiceId === voice.id ? "Ativa" : "Usar esta voz"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void downloadVoiceDataset(voice)}
                          className="chip flex min-h-10 items-center gap-2 px-4 text-sm font-semibold"
                        >
                          <DownloadIcon /> Dataset LoRA
                        </button>
                        <button
                          type="button" aria-label={`Excluir perfil ${voice.name}`}
                          onClick={() => deleteVoiceMutation.mutate(voice.id)}
                          className="chip flex h-10 w-10 items-center justify-center text-[var(--dim)] hover:text-rose-300"
                        >
                          <TrashIcon />
                        </button>
                      </div>
                      {takes.length > 0 && (
                        <ul className="space-y-2" aria-label={`Gravações de ${voice.name}`}>
                          {takes.map((take) => (
                            <li key={take.id} className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] py-2">
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold">{take.name}</p>
                                <p className="text-xs text-[var(--dim)]">{Math.round(take.durationSec)}s · {Math.round(take.pitchHz)} Hz</p>
                              </div>
                              {take.audioUrl && <audio controls src={take.audioUrl} className="h-10 max-w-full" aria-label={`Ouvir ${take.name}`} />}
                              <button
                                type="button" aria-pressed={activeTakeId === take.id}
                                onClick={() => { setActiveTakeId(activeTakeId === take.id ? null : take.id); setActiveVoiceId(voice.id); }}
                                className="chip min-h-10 px-3 text-sm font-semibold" data-active={activeTakeId === take.id}
                              >
                                {activeTakeId === take.id ? "Na criação" : "Usar na criação"}
                              </button>
                              <button
                                type="button" aria-label={`Excluir gravação ${take.name}`}
                                onClick={() => deleteTakeMutation.mutate(take.id)}
                                className="chip flex h-10 w-10 items-center justify-center text-[var(--dim)] hover:text-rose-300"
                              >
                                <TrashIcon />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </section>
        )}

        {tab === "motor" && (
          <section aria-label="Motor de IA" className="cine-tab-enter mt-6 space-y-8">
            <div>
              <h1 className="font-display text-4xl font-medium tracking-tight">Motor</h1>
              <p className="mt-2 text-sm text-[var(--dim)]">A geração cantada roda na sua cota gratuita do Hugging Face.</p>
            </div>

            {mundoCard}

            <div className="space-y-5 border-t border-[var(--border)] pt-6">
              <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm" role="status" aria-label="Status do motor de IA">
                <span className={engineStatus === "conectado" ? "font-semibold text-[var(--accent)]" : engineStatus === "cota-esgotada" || engineStatus === "token-invalido" ? "font-semibold text-rose-300" : "text-[var(--dim)]"}>
                  {engineStatus === "conectado" ? `Conectado${engineUsername ? ` como ${engineUsername}` : ""}`
                    : engineStatus === "gerando" ? "Gerando…"
                    : engineStatus === "cota-esgotada" ? "Cota gratuita esgotada"
                    : engineStatus === "token-invalido" ? "Token recusado"
                    : engineStatus === "fila-cheia" ? "Fila cheia"
                    : engineStatus === "testando" ? "Testando…"
                    : engineHasToken ? "Token salvo"
                    : "Sem token"}
                </span>
              </p>

              <div>
                <label htmlFor="hf-token" className="block text-sm font-semibold">
                  Token do Hugging Face {engineHasToken && <span className="font-normal text-[var(--dim)]">(já salvo: •••••••• — cole outro para trocar)</span>}
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  <input
                    id="hf-token"
                    {...FIELDS.saveHfToken.token}
                    type="password"
                    autoComplete="off"
                    value={hfTokenInput}
                    onChange={(e) => setHfTokenInput(e.target.value)}
                    placeholder="hf_…"
                    className="min-h-11 min-w-0 flex-1 rounded border border-white/10 bg-black/40 px-4 text-base outline-none placeholder:text-[var(--dim)] focus:border-teal-400/60"
                  />
                  <button type="button" disabled={savingToken || hfTokenInput.trim().length < 10} onClick={() => void saveHfToken()} className="grad-btn min-h-11 px-5 text-sm font-bold disabled:opacity-50">
                    {savingToken ? "Salvando…" : "Salvar token"}
                  </button>
                </div>
                <p className="mt-2 text-xs text-[var(--dim)]">
                  Guardado só aqui, mascarado, nunca mostrado de volta.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void testEngine()} disabled={testingEngine} className="chip min-h-11 px-5 text-sm font-semibold disabled:opacity-50">
                  {testingEngine ? "Testando…" : "Testar conexão"}
                </button>
                {engineHasToken && (
                  <button type="button" onClick={() => void clearHfToken()} className="chip min-h-11 px-5 text-sm font-semibold text-rose-300">
                    Remover token
                  </button>
                )}
                <button type="button" onClick={() => setTab("criar")} className="chip min-h-11 px-5 text-sm font-semibold">
                  Criar música com IA
                </button>
              </div>

              <details>
                <summary className="min-h-9 cursor-pointer text-sm font-semibold">Como pegar o token gratuito</summary>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-[var(--dim)]">
                  <li>Crie uma conta gratuita em <strong className="text-white">huggingface.co</strong> (botão Sign Up), se ainda não tiver.</li>
                  <li>Abra <a href="https://huggingface.co/settings/tokens" target="_blank" rel="noreferrer" className="font-semibold text-[var(--accent)] underline">huggingface.co/settings/tokens</a> já logado.</li>
                  <li>Toque em <strong className="text-white">Create new token</strong>, dê um nome (ex.: Sinth Record), escolha o tipo <strong className="text-white">Read</strong> e confirme.</li>
                  <li>Copie o token que começa com <strong className="text-white">hf_</strong>, cole no campo acima e salve. Depois toque em “Testar conexão”.</li>
                </ol>
                <p className="mt-3 text-xs text-[var(--dim)]">
                  Quando a cota acabar, o projeto espera na fila para nova tentativa manual quando ela renovar.
                </p>
              </details>
            </div>

            <section aria-label="Fila de trabalhos do motor de IA" className="space-y-3">
              <h2 className="font-display text-2xl font-medium">Fila</h2>
              {jobs.length === 0 ? (
                <p className="border-t border-[var(--border)] py-5 text-sm text-[var(--dim)]">Nenhum projeto na fila.</p>
              ) : (
                <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                  {jobs.map((job) => (
                    <li key={job.id} className="flex flex-wrap items-start gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{job.title}</p>
                        <p className="truncate text-xs text-[var(--dim)]">{job.styleText}</p>
                        {job.note && <p className="mt-1 text-xs text-[var(--dim)]">{job.note}</p>}
                        <div className="mt-2 flex flex-wrap gap-2">
                          {job.status === "concluido" ? (
                            <button type="button" onClick={() => setTab("biblioteca")} className="chip min-h-10 px-4 text-xs font-bold">
                              Ouvir na biblioteca
                            </button>
                          ) : ["na-fila", "gerando"].includes(job.status) ? (
                            <button type="button" disabled={generating} onClick={() => void consultJob(job)} className="chip min-h-10 px-4 text-xs font-bold disabled:opacity-50">
                              Consultar status
                            </button>
                          ) : engineHasToken ? (
                            <button type="button" disabled={generating} onClick={() => void retryJob(job)} className="chip min-h-10 px-4 text-xs font-bold disabled:opacity-50">
                              Gerar agora
                            </button>
                          ) : (
                            <span className="text-xs text-[var(--dim)]">Cole o token acima para gerar.</span>
                          )}
                          <button type="button" onClick={() => openJobInEditor(job)} className="chip min-h-10 px-4 text-xs font-bold">
                            Abrir no editor
                          </button>
                        </div>
                      </div>
                      <span className="text-sm text-[var(--dim)]">{jobStatusLabel(job.status)}</span>
                      <button
                        type="button" aria-label={`Remover trabalho ${job.title}`}
                        onClick={() => deleteJobMutation.mutate(job.id)}
                        className="chip flex h-10 w-10 items-center justify-center text-[var(--dim)] hover:text-rose-300"
                      >
                        <TrashIcon />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </section>
        )}

        {tab === "biblioteca" && (
          <section aria-label="Projetos" className="cine-tab-enter mt-6 space-y-6">
            <h1 className="font-display text-4xl font-medium tracking-tight">Seus <span className="font-editorial font-normal">projetos</span></h1>
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <input
                {...FIELDS.listLibrary.search}
                aria-label="Buscar por título"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por título…"
                className="min-h-11 min-w-0 flex-1 text-base outline-none placeholder:text-[var(--dim)]"
              />
              <button
                type="button"
                aria-pressed={favoritesOnly}
                onClick={() => setFavoritesOnly((v) => !v)}
                className="chip flex min-h-11 items-center gap-2 text-sm font-semibold"
                data-active={favoritesOnly}
              >
                <HeartIcon filled={favoritesOnly} /> Favoritas
              </button>
            </div>

            {library.isPending ? (
              <p className="text-sm text-[var(--dim)]">Carregando sua biblioteca…</p>
            ) : library.isError ? (
              <div className="border-t border-[var(--border)] py-8">
                <p className="text-sm">Não foi possível carregar a biblioteca.</p>
                <button type="button" onClick={() => void library.refetch()} className="chip mt-3 min-h-11 px-4 text-sm font-semibold">
                  Tentar de novo
                </button>
              </div>
            ) : librarySongs.length === 0 ? (
              <div className="border-t border-[var(--border)] py-10">
                <p className="font-display text-xl font-medium">
                  {search || favoritesOnly ? "Nada por aqui." : "Ainda nada guardado."}
                </p>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  {search || favoritesOnly ? "Tente outra busca." : "Crie uma música e salve a versão que ficar."}
                </p>
                <button type="button" onClick={() => setTab("criar")} className="grad-btn mt-4 min-h-11 px-5 text-sm font-bold">
                  Criar música
                </button>
              </div>
            ) : (
              <ol className="border-t border-[var(--border)]">
                {librarySongs.map((track, index) => (
                  <li key={trackKey(track)} className="border-b border-[var(--border)] py-4">
                    <article className="flex items-center gap-4">
                      <span aria-hidden="true" className="font-display hidden w-10 shrink-0 text-2xl font-light tabular-nums text-[var(--dim)] sm:block">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <Cover track={track} className="h-14 w-14 shrink-0 object-cover sm:h-16 sm:w-16" />
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display truncate text-lg font-medium leading-tight">{track.title}</h3>
                        <p className="mt-0.5 text-xs text-[var(--dim)]">{trackMeta(track)}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={`${isCurrent(track) && playing ? "Pausar" : "Tocar"} ${track.title}`}
                        onClick={() => toggleTrack(track)}
                        className="flex h-11 w-11 shrink-0 items-center justify-center"
                      >
                        {isCurrent(track) && playing ? <PauseIcon /> : <PlayIcon />}
                      </button>
                      <button
                        type="button"
                        aria-label={track.favorite ? `Desfavoritar ${track.title}` : `Favoritar ${track.title}`}
                        aria-pressed={track.favorite}
                        onClick={() => favoriteMutation.mutate(track)}
                        className={`flex h-11 w-11 shrink-0 items-center justify-center ${track.favorite ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}
                      >
                        <HeartIcon filled={track.favorite} />
                      </button>
                    </article>
                    <details className="mt-1 sm:pl-14">
                      <summary className="flex min-h-9 cursor-pointer items-center text-xs font-semibold text-[var(--dim)]">
                        Ações
                      </summary>
                      <div className="flex flex-wrap gap-x-5 pb-1">
                        <button type="button" onClick={() => void downloadWav(track)} disabled={downloading === trackKey(track)} className="min-h-10 text-sm text-[var(--dim)] hover:text-[var(--text)]">
                          {downloading === trackKey(track) ? "Baixando…" : "Baixar áudio"}
                        </button>
                        {track.lyrics && (
                          <button type="button" onClick={() => downloadLyrics(track)} className="min-h-10 text-sm text-[var(--dim)] hover:text-[var(--text)]">
                            Baixar letra
                          </button>
                        )}
                        <button type="button" onClick={() => void handleRemix(track)} className="min-h-10 text-sm text-[var(--dim)] hover:text-[var(--text)]">
                          {track.audioUrl ? "Nova geração" : "Remixar"}
                        </button>
                        <button type="button" onClick={() => { setRenameTarget(track); setRenameValue(track.title); }} className="min-h-10 text-sm text-[var(--dim)] hover:text-[var(--text)]">
                          Renomear
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(track)} className="min-h-10 text-sm text-[var(--dim)] hover:text-rose-300">
                          Excluir
                        </button>
                      </div>
                    </details>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        <footer className="mt-20 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-2">
          <img
            src={sinthLogo}
            alt="Sinth — One Core. Infinite Directions."
            className="h-24 w-auto opacity-90"
          />
          <p className="font-display pb-1 text-lg font-light lowercase leading-none">record</p>
        </footer>
      </main>

      {current && (
        <div className="cine-player-enter fixed inset-x-0 bottom-0 z-40">
          {expanded && current && (
            <section aria-label="Tocando agora" className="cine-tab-enter mx-3 max-h-[58vh] overflow-y-auto rounded-[28px] border border-[var(--hairline)] bg-[rgba(28,28,30,0.92)] shadow-[0_24px_64px_rgba(0,0,0,0.6)] backdrop-blur-xl">
              <div className="mx-auto w-full max-w-4xl space-y-5 px-5 py-5 sm:px-8">
                <div className="flex gap-5">
                  <Cover track={current} className="h-24 w-24 shrink-0 object-cover sm:h-32 sm:w-32" />
                  <div className="min-w-0">
                    <h2 className="font-display text-2xl font-medium leading-tight">{current.title}</h2>
                    <p className="mt-1 text-sm text-[var(--dim)]">{trackMeta(current)}</p>
                    {current.description && <p className="mt-1 line-clamp-2 text-sm text-[var(--dim)]">{current.description}</p>}
                    {currentScore && (
                      <p className="mt-2 text-xs text-[var(--dim)]">
                        Acordes: {currentScore.chords.join(" · ")}
                        {currentSection ? ` — agora: ${currentSection.name}` : ""}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {!current.inLibrary && (
                        <button type="button" onClick={() => saveMutation.mutate(current)} className="grad-btn flex min-h-10 items-center gap-2 px-4 text-sm font-semibold">
                          <SaveIcon /> Salvar
                        </button>
                      )}
                      <button type="button" onClick={() => void downloadWav(current)} disabled={downloading === trackKey(current)} className="chip flex min-h-10 items-center gap-2 px-4 text-sm font-semibold">
                        <DownloadIcon /> {downloading === trackKey(current) ? "Baixando…" : current.audioUrl ? "Baixar áudio" : "Baixar WAV"}
                      </button>
                      {current.lyrics && (
                        <button type="button" onClick={() => downloadLyrics(current)} className="chip flex min-h-10 items-center gap-2 px-4 text-sm font-semibold">
                          <TextIcon /> Letra
                        </button>
                      )}
                      </div>
                      <details>
                        <summary className="flex min-h-10 cursor-pointer items-center text-sm font-semibold text-[var(--dim)]">Mais ações</summary>
                        <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" onClick={() => void handleRemix(current)} className="chip flex min-h-10 items-center gap-2 px-4 text-sm font-semibold">
                        <RemixIcon /> {current.audioUrl ? "Nova geração" : "Remixar"}
                      </button>
                      <button type="button" onClick={() => handleVariation(current)} className="chip min-h-10 px-4 text-sm font-semibold">Nova variação</button>
                      <button type="button" onClick={() => setCoverTarget(current)} className="chip min-h-10 px-4 text-sm font-semibold">Cover</button>
                      <button type="button" onClick={() => handleExtend(current)} className="chip min-h-10 px-4 text-sm font-semibold">Estender</button>
                      {!current.audioUrl && (
                        <button type="button" onClick={() => setReplaceTarget(current)} className="chip min-h-10 px-4 text-sm font-semibold">Substituir seção</button>
                      )}
                      <button type="button" onClick={() => setTab("estudio")} className="chip min-h-10 px-4 text-sm font-semibold">Abrir no Estúdio</button>
                        </div>
                      </details>
                  </div>
                </div>

                {currentScore && (
                <div aria-label="Estrutura da música" className="flex gap-1">
                  {currentScore.sections.map((section) => {
                    const beatSec = 60 / current.bpm;
                    const start = section.startBeat * beatSec;
                    const end = (section.startBeat + section.bars * 4) * beatSec;
                    const active = position >= start && position < end;
                    return (
                      <button
                        key={`${section.name}-${section.startBeat}`}
                        type="button"
                        aria-label={`Ir para ${section.name}`}
                        onClick={() => seek(start + 0.01)}
                        style={{ flexGrow: section.bars }}
                        className={`min-h-9 min-w-0 truncate border-t-2 px-1 text-[11px] font-semibold ${active ? "border-[var(--accent)] text-[var(--text)]" : "border-[var(--border)] text-[var(--dim)]"}`}
                      >
                        {section.name}
                      </button>
                    );
                  })}
                </div>
                )}

                {lyricLines.length > 0 ? (
                  <div aria-label="Letra" className="border-t border-[var(--border)] pt-4">
                    <p className="font-editorial text-xl leading-snug">
                      {currentLyricIndex >= 0 ? lyricLines[currentLyricIndex] : lyricLines[0]}
                    </p>
                    {lyricLines[currentLyricIndex + 1] && (
                      <p className="mt-1 text-sm text-[var(--dim)]">{lyricLines[currentLyricIndex + 1]}</p>
                    )}
                    <details className="mt-3">
                      <summary className="min-h-9 cursor-pointer text-sm font-semibold text-[var(--dim)]">Letra inteira</summary>
                      <div className="mt-2 space-y-1">
                        {lyricLines.map((line, i) => (
                          <p key={`${i}-${line}`} className={`text-sm leading-relaxed ${i === currentLyricIndex ? "font-semibold text-[var(--text)]" : "text-[var(--dim)]"}`}>
                            {line}
                          </p>
                        ))}
                      </div>
                    </details>
                  </div>
                ) : (
                  <p className="border-t border-[var(--border)] pt-4 text-sm text-[var(--dim)]">
                    Sem letra nesta faixa.{currentSection ? ` Você está em: ${currentSection.name}.` : ""}
                  </p>
                )}
              </div>
            </section>
          )}

          <div className="mx-auto w-full max-w-4xl px-3 pb-safe">
            <div className="mt-2 rounded-[28px] border border-[var(--hairline)] bg-[rgba(28,28,30,0.92)] px-4 pt-3 shadow-[0_24px_64px_rgba(0,0,0,0.6)] backdrop-blur-xl">
              <div className="flex items-center gap-3">
                <Cover track={current} className="h-12 w-12 shrink-0 object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="font-display truncate text-base font-medium">{current.title}</p>
                  <p className="truncate text-xs text-[var(--dim)]">
                    {styleLabel(current.style)}{currentSection ? ` · ${currentSection.name}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={repeat ? "Desligar repetir" : "Repetir música"}
                  aria-pressed={repeat}
                  onClick={() => setRepeat((v) => !v)}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center ${repeat ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}
                >
                  <RepeatIcon />
                </button>
                <button
                  type="button"
                  aria-label={playing ? `Pausar ${current.title}` : `Tocar ${current.title}`}
                  onClick={() => toggleTrack(current)}
                  className="grad-btn flex h-12 w-12 shrink-0 items-center justify-center"
                >
                  {playing ? <PauseIcon /> : <PlayIcon />}
                </button>
                <button
                  type="button"
                  aria-label={expanded ? "Fechar detalhes da faixa" : "Abrir detalhes da faixa"}
                  aria-expanded={expanded}
                  onClick={() => setExpanded((v) => !v)}
                  className="chip flex h-11 w-11 shrink-0 items-center justify-center"
                >
                  <ChevronIcon up={!expanded} />
                </button>
              </div>
              <div className="mt-2 flex items-center gap-2 pb-2">
                <span className="w-10 text-right text-xs tabular-nums text-[var(--dim)]">{formatTime(position)}</span>
                <input
                  type="range"
                  aria-label="Progresso da música"
                  min={0}
                  max={Math.max(1, trackDuration)}
                  step={0.1}
                  value={Math.min(position, trackDuration)}
                  onChange={(e) => seek(Number(e.target.value))}
                  className="min-w-0 flex-1"
                />
                <span className="w-10 text-xs tabular-nums text-[var(--dim)]">{formatTime(trackDuration)}</span>
                <span className="hidden items-center gap-1 text-[var(--dim)] sm:flex">
                  <VolumeIcon />
                  <input
                    type="range"
                    aria-label="Volume"
                    min={0}
                    max={1}
                    step={0.01}
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="w-20"
                  />
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {coverTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Cover em outro estilo">
          <div className="panel w-full max-w-md space-y-4 p-5">
            <h2 className="font-display text-lg font-bold">Cover de “{coverTarget.title}”</h2>
            <p className="text-sm text-[var(--dim)]">Mesma letra e espírito, arranjo em outro estilo.</p>
            <label htmlFor="cover-estilo" className="block text-sm font-semibold">Novo estilo</label>
            <select
              id="cover-estilo" value={coverStyle} onChange={(e) => setCoverStyle(e.target.value as StyleId)}
              className="min-h-11 w-full rounded border border-white/10 bg-black/40 px-4 text-base outline-none"
            >
              {STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            <div className="flex gap-2">
              <button type="button" onClick={() => setCoverTarget(null)} className="chip min-h-11 flex-1 px-4 text-sm font-semibold">Cancelar</button>
              <button type="button" onClick={() => handleCover(coverTarget, coverStyle)} className="grad-btn min-h-11 flex-1 px-4 text-sm font-bold">Criar cover</button>
            </div>
          </div>
        </div>
      )}

      {replaceTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Substituir seção">
          <div className="panel w-full max-w-md space-y-4 p-5">
            <h2 className="font-display text-lg font-bold">Substituir seção de “{replaceTarget.title}”</h2>
            <p className="text-sm text-[var(--dim)]">Uma nova ideia melódica entra só na seção escolhida; o restante se mantém.</p>
            <label htmlFor="replace-secao" className="block text-sm font-semibold">Seção</label>
            <select
              id="replace-secao" value={replaceKind} onChange={(e) => setReplaceKind(e.target.value)}
              className="min-h-11 w-full rounded border border-white/10 bg-black/40 px-4 text-base outline-none"
            >
              <option value="verse">Verso</option>
              <option value="chorus">Refrão</option>
              <option value="bridge">Ponte</option>
              <option value="intro">Intro</option>
              <option value="outro">Final</option>
            </select>
            <div className="flex gap-2">
              <button type="button" onClick={() => setReplaceTarget(null)} className="chip min-h-11 flex-1 px-4 text-sm font-semibold">Cancelar</button>
              <button type="button" onClick={() => handleReplaceSection(replaceTarget, replaceKind)} className="grad-btn min-h-11 flex-1 px-4 text-sm font-bold">Substituir</button>
            </div>
          </div>
        </div>
      )}

      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Renomear música">
          <form
            className="panel w-full max-w-md space-y-4 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (renameTarget.id != null && renameValue.trim()) {
                renameMutation.mutate({ id: renameTarget.id, title: renameValue.trim() });
              }
            }}
          >
            <h2 className="font-display text-lg font-bold">Renomear música</h2>
            <label htmlFor="novo-titulo" className="sr-only">Novo título</label>
            <input
              id="novo-titulo"
              {...FIELDS.renameSong.title}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="min-h-11 w-full rounded border border-white/10 bg-black/40 px-4 text-base outline-none focus:border-teal-400/60"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setRenameTarget(null)} className="chip min-h-11 flex-1 px-4 text-sm font-semibold">Cancelar</button>
              <button type="submit" disabled={!renameValue.trim() || renameMutation.isPending} className="grad-btn min-h-11 flex-1 px-4 text-sm font-bold">Salvar nome</button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Excluir música">
          <div className="panel w-full max-w-md space-y-4 p-5">
            <h2 className="font-display text-lg font-bold">Excluir “{deleteTarget.title}”?</h2>
            <p className="text-sm text-[var(--dim)]">Ela sai da biblioteca e do histórico. Essa ação não pode ser desfeita.</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="chip min-h-11 flex-1 px-4 text-sm font-semibold">Cancelar</button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteTarget.id != null && deleteMutation.mutate(deleteTarget.id)}
                className="min-h-11 flex-1 bg-rose-600 px-4 text-sm font-bold text-white"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
