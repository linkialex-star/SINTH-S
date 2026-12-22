// Sinth Cam — globo de câmeras públicas ao vivo, de Nepomuceno-MG para o mundo.
//
// Regra do produto (2026-12-22): nada de links externos. Só entra câmera
// que reproduz dentro da página — stream HLS https com CORS, live do
// YouTube embutível ou imagem https que se atualiza.
//
// Catálogo: conjunto regional curado (Portal do Voo/CXTV) + conjunto
// mundial de lives oficiais/públicas do YouTube, cada uma verificada em
// 2026-12-22 como ao vivo (isLiveNow) e embutível (oembed) antes de
// entrar; coordenadas do lugar publicado pela fonte/índice da câmera.
// A varredura diária confere cada stream (HLS: playlist; YouTube:
// oembed + isLiveNow quando a página responde), procura câmera nova em
// Nepomuceno/vizinhas e no mundo (continente em rodízio) e registra o
// resultado. Sem câmera tocável em Nepomuceno, a página diz isso em uma
// linha — Nepomuceno é o ponto de partida do globo, não uma invenção.

import {
  defineAction,
  z,
  type ActionsModule,
  type Ctx,
} from "@hatch/space-sdk";
import { asc, desc, eq, inArray } from "drizzle-orm";
import * as schema from "./schema";

// Nepomuceno-MG (geocodificado na construção do artefato).
const CENTER = { lat: -21.23421, lng: -45.23558 };
const IN_CITY_KM = 12;

const CONTINENTS = [
  "america-do-sul",
  "america-do-norte",
  "europa",
  "africa",
  "asia",
  "oceania",
] as const;
type Continent = (typeof CONTINENTS)[number];

const CATEGORIES = [
  "clima",
  "cidade",
  "aeroporto",
  "montanha",
  "rodovia",
  "radio",
  "natureza",
  "praia",
  "animal",
  "outra",
] as const;
type Category = (typeof CATEGORIES)[number];

function haversineKm(lat: number, lng: number): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(lat - CENTER.lat) / 2) ** 2 +
    Math.cos(rad(CENTER.lat)) *
      Math.cos(rad(lat)) *
      Math.sin(rad(lng - CENTER.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const cameraShape = z.object({
  id: z.number(),
  name: z.string(),
  city: z.string(),
  uf: z.string(),
  country: z.string(),
  continent: z.enum(CONTINENTS),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  distanceKm: z.number().nullable(),
  category: z.enum(CATEGORIES),
  origin: z.enum(["climaaovivo", "curada", "usuario"]),
  streamUrl: z.string(),
  streamKind: z.enum(["hls", "youtube", "imagem"]),
  favorite: z.boolean(),
});

type CameraRow = typeof schema.cameras.$inferSelect;

function toCamera(row: CameraRow): z.infer<typeof cameraShape> {
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    uf: row.uf,
    country: row.country,
    continent: row.continent,
    lat: row.lat,
    lng: row.lng,
    distanceKm: row.distanceKm,
    category: row.category,
    origin: row.origin,
    streamUrl: row.streamUrl ?? "",
    streamKind:
      row.streamKind === "youtube" || row.streamKind === "imagem"
        ? row.streamKind
        : "hls",
    favorite: row.favorite,
  };
}

type Curated = {
  code: string;
  name: string;
  city: string;
  uf?: string;
  country: string;
  continent: Continent;
  lat: number;
  lng: number;
  category: Category;
  streamUrl: string;
  streamKind: "hls" | "youtube";
};

// Região de Nepomuceno — streams testados em 2026-12-22 (DATA-PLAN.md).
const REGIONAL: Curated[] = [
  { code: "curada:ssbv-bandeiras", name: "Rampa CSMVL — bandeiras no topo", city: "São Sebastião da Bela Vista", uf: "MG", country: "Brasil", continent: "america-do-sul", lat: -22.2296, lng: -45.7116, category: "montanha", streamUrl: "https://csmvl.mywire.org/hls/cam2/live.m3u8", streamKind: "hls" },
  { code: "curada:ssbv-vale", name: "Rampa CSMVL — vale", city: "São Sebastião da Bela Vista", uf: "MG", country: "Brasil", continent: "america-do-sul", lat: -22.2296, lng: -45.7116, category: "montanha", streamUrl: "https://csmvl.mywire.org/hls/cam3/live.m3u8", streamKind: "hls" },
  { code: "curada:ssbv-decolagem", name: "Rampa CSMVL — decolagem", city: "São Sebastião da Bela Vista", uf: "MG", country: "Brasil", continent: "america-do-sul", lat: -22.2296, lng: -45.7116, category: "montanha", streamUrl: "https://csmvl.mywire.org/hls/cam1/live.m3u8", streamKind: "hls" },
  { code: "curada:radio-d2-fm", name: "Rádio D2 FM 95,3 — estúdio", city: "Santa Rita do Sapucaí", uf: "MG", country: "Brasil", continent: "america-do-sul", lat: -22.24102, lng: -45.70369, category: "radio", streamUrl: "https://s1.tvr.ovh/ibraim3622/ibraim3622/playlist.m3u8", streamKind: "hls" },
  { code: "curada:pico-gaviao-decolagem", name: "Pico do Gavião — decolagem", city: "Andradas", uf: "MG", country: "Brasil", continent: "america-do-sul", lat: -22.01562, lng: -46.57943, category: "montanha", streamUrl: "https://6836041ea1117.streamlock.net/picodogaviao2/picodogaviao2.stream/playlist.m3u8", streamKind: "hls" },
  { code: "curada:pico-gaviao-vale", name: "Pico do Gavião — vale", city: "Andradas", uf: "MG", country: "Brasil", continent: "america-do-sul", lat: -22.01562, lng: -46.57943, category: "montanha", streamUrl: "https://6836041ea1117.streamlock.net/picodogaviao3/picodogaviao3.stream/playlist.m3u8", streamKind: "hls" },
  { code: "curada:pico-gaviao-2", name: "Pico do Gavião — câmera 2", city: "Andradas", uf: "MG", country: "Brasil", continent: "america-do-sul", lat: -22.01562, lng: -46.57943, category: "montanha", streamUrl: "https://6836041ea1117.streamlock.net/picogaviao/picogaviao.stream/playlist.m3u8", streamKind: "hls" },
  { code: "curada:sp123-campos-jordao", name: "SP-123 km 46 — rodovia", city: "Campos do Jordão", uf: "SP", country: "Brasil", continent: "america-do-sul", lat: -22.71864, lng: -45.56664, category: "rodovia", streamUrl: "https://34.104.32.249.nip.io/SP123-KM046/stream.m3u8", streamKind: "hls" },
  { code: "curada:aparecida-altar", name: "Santuário Nacional — altar", city: "Aparecida", uf: "SP", country: "Brasil", continent: "america-do-sul", lat: -22.85045, lng: -45.23377, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=juUt-rN5CVo", streamKind: "youtube" },
  { code: "curada:98fm-bh", name: "98 FM — estúdio", city: "Belo Horizonte", uf: "MG", country: "Brasil", continent: "america-do-sul", lat: -19.94104, lng: -43.93316, category: "radio", streamUrl: "https://www.youtube.com/watch?v=APUv1eL0sC4", streamKind: "youtube" },
  { code: "curada:gospel-fm-araras", name: "Gospel FM 90 — estúdio", city: "Araras", uf: "SP", country: "Brasil", continent: "america-do-sul", lat: -22.36301, lng: -47.38951, category: "radio", streamUrl: "https://virtues.live:1936/gospel90/gospel90/playlist.m3u8", streamKind: "hls" },
  { code: "curada:clube-ararense", name: "Rádio Clube Ararense 101,7 — estúdio", city: "Araras", uf: "SP", country: "Brasil", continent: "america-do-sul", lat: -22.35857, lng: -47.37974, category: "radio", streamUrl: "https://virtues.live:1936/clubeararense/clubeararense/playlist.m3u8", streamKind: "hls" },
];

// Mundo — lives públicas verificadas ao vivo e embutíveis em 2026-12-22
// (oembed + isLiveNow de cada uma; ver DATA-PLAN.md).
const WORLD: Curated[] = [
  { code: "mundo:okaukuejo-waterhole-etosha-national-park", name: "Etosha — bebedouro de Okaukuejo", city: "Etosha", country: "Namíbia", continent: "africa", lat: -19.183, lng: 15.917, category: "animal", streamUrl: "https://www.youtube.com/watch?v=JMMoRwYo5kE", streamKind: "youtube" },
  { code: "mundo:namib-desert-waterhole", name: "Deserto do Namibe — bebedouro", city: "Namibe", country: "Namíbia", continent: "africa", lat: -24.75, lng: 15.3, category: "animal", streamUrl: "https://www.youtube.com/watch?v=ydYDqZQpim8", streamKind: "youtube" },
  { code: "mundo:ol-donyo-lodge-waterhole-chyulu-hills", name: "ol Donyo — bebedouro", city: "Chyulu Hills", country: "Quênia", continent: "africa", lat: -2.65, lng: 37.85, category: "animal", streamUrl: "https://www.youtube.com/watch?v=XsOU8JnEpNM", streamKind: "youtube" },
  { code: "mundo:maasai-mara-national-reserve", name: "Safári no Maasai Mara", city: "Maasai Mara", country: "Quênia", continent: "africa", lat: -1.5, lng: 35.2, category: "animal", streamUrl: "https://www.youtube.com/watch?v=xXZqU5vnEug", streamKind: "youtube" },
  { code: "mundo:victoria-falls-safari-lodge-waterhole", name: "Cataratas Vitória — bebedouro", city: "Cataratas Vitória", country: "Zimbábue", continent: "africa", lat: -17.924, lng: 25.83, category: "animal", streamUrl: "https://www.youtube.com/watch?v=f9uqHbXChno", streamKind: "youtube" },
  { code: "mundo:table-mountain-cape-town", name: "Table Mountain e praia", city: "Cidade do Cabo", country: "África do Sul", continent: "africa", lat: -33.925, lng: 18.424, category: "montanha", streamUrl: "https://www.youtube.com/watch?v=vOLCjL4kv-w", streamKind: "youtube" },
  { code: "mundo:djuma-waterhole-sabi-sand", name: "Djuma — bebedouro", city: "Sabi Sand", country: "África do Sul", continent: "africa", lat: -24.8, lng: 31.5, category: "animal", streamUrl: "https://www.youtube.com/watch?v=4xaPISwTpJ8", streamKind: "youtube" },
  { code: "mundo:tembe-elephant-park", name: "Tembe — elefantes no bebedouro", city: "Tembe", country: "África do Sul", continent: "africa", lat: -27.033, lng: 32.417, category: "animal", streamUrl: "https://www.youtube.com/watch?v=0P_LBKqVbfs", streamKind: "youtube" },
  { code: "mundo:calgary", name: "Centro de Calgary", city: "Calgary", country: "Canadá", continent: "america-do-norte", lat: 51.045, lng: -114.058, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=MwcqP3ta6RI", streamKind: "youtube" },
  { code: "mundo:churchill-polar-bear-tundra", name: "Tundra dos ursos-polares", city: "Churchill", country: "Canadá", continent: "america-do-norte", lat: 58.769, lng: -94.169, category: "animal", streamUrl: "https://www.youtube.com/watch?v=dF6frKSZZU8", streamKind: "youtube" },
  { code: "mundo:vancouver-harbour", name: "Porto de Vancouver", city: "Vancouver", country: "Canadá", continent: "america-do-norte", lat: 49.289, lng: -123.116, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=GHEmhcWjiTE", streamKind: "youtube" },
  { code: "mundo:whistler", name: "Praça Olímpica de Whistler", city: "Whistler", country: "Canadá", continent: "america-do-norte", lat: 50.116, lng: -122.957, category: "montanha", streamUrl: "https://www.youtube.com/watch?v=IEhDUXECe_k", streamKind: "youtube" },
  { code: "mundo:big-bear-bald-eagle-nest-big-bear-lake", name: "Ninho de águia-careca", city: "Big Bear Lake", country: "Estados Unidos", continent: "america-do-norte", lat: 34.261, lng: -116.911, category: "animal", streamUrl: "https://www.youtube.com/watch?v=y-kJZZvi8Gg", streamKind: "youtube" },
  { code: "mundo:starbase-starship-facility-boca-chica", name: "Starbase — SpaceX", city: "Boca Chica", country: "Estados Unidos", continent: "america-do-norte", lat: 25.997, lng: -97.156, category: "outra", streamUrl: "https://www.youtube.com/watch?v=inCQ49QGmqQ", streamKind: "youtube" },
  { code: "mundo:yellowstone-river-at-gardiner", name: "Rio Yellowstone", city: "Gardiner", country: "Estados Unidos", continent: "america-do-norte", lat: 45.032, lng: -110.706, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=IvZ22jZgvOI", streamKind: "youtube" },
  { code: "mundo:kilauea", name: "Vulcão Kilauea", city: "Havaí", country: "Estados Unidos", continent: "america-do-norte", lat: 19.406, lng: -155.283, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=FVdmnpJ2kM0", streamKind: "youtube" },
  { code: "mundo:grand-teton-national-park-jackson-hole", name: "Grand Teton", city: "Jackson Hole", country: "Estados Unidos", continent: "america-do-norte", lat: 43.74, lng: -110.8, category: "montanha", streamUrl: "https://www.youtube.com/watch?v=XhBUrjhJm1A", streamKind: "youtube" },
  { code: "mundo:brooks-river-katmai-national-park", name: "Katmai — rio dos ursos", city: "Katmai", country: "Estados Unidos", continent: "america-do-norte", lat: 58.556, lng: -155.777, category: "animal", streamUrl: "https://www.youtube.com/watch?v=uLgdUiT9WZQ", streamKind: "youtube" },
  { code: "mundo:las-vegas-strip", name: "Las Vegas Strip", city: "Las Vegas", country: "Estados Unidos", continent: "america-do-norte", lat: 36.114, lng: -115.173, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=i_zHnBgVPeQ", streamKind: "youtube" },
  { code: "mundo:hollywood-los-angeles", name: "Hollywood", city: "Los Angeles", country: "Estados Unidos", continent: "america-do-norte", lat: 34.092, lng: -118.329, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=YHWJd_DNgKY", streamKind: "youtube" },
  { code: "mundo:venice-beach-los-angeles", name: "Venice Beach", city: "Los Angeles", country: "Estados Unidos", continent: "america-do-norte", lat: 33.985, lng: -118.469, category: "praia", streamUrl: "https://www.youtube.com/watch?v=EO_1LWqsCNE", streamKind: "youtube" },
  { code: "mundo:kennedy-space-center-merritt-island", name: "Costa Espacial — NASA/SpaceX", city: "Merritt Island", country: "Estados Unidos", continent: "america-do-norte", lat: 28.573, lng: -80.649, category: "outra", streamUrl: "https://www.youtube.com/watch?v=Jm8wRjD3xVA", streamKind: "youtube" },
  { code: "mundo:niagara-falls", name: "Cataratas do Niágara", city: "Niagara Falls", country: "Estados Unidos", continent: "america-do-norte", lat: 43.079, lng: -79.074, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=qx7gry390YA", streamKind: "youtube" },
  { code: "mundo:bourbon-street-new-orleans", name: "Bourbon Street", city: "Nova Orleans", country: "Estados Unidos", continent: "america-do-norte", lat: 29.958, lng: -90.065, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=QxFFjXu_zqs", streamKind: "youtube" },
  { code: "mundo:times-square", name: "Times Square — 1560 Broadway", city: "Nova York", country: "Estados Unidos", continent: "america-do-norte", lat: 40.758, lng: -73.9855, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=VXo0VqVcbK4", streamKind: "youtube" },
  { code: "mundo:seattle-skyline-from-uw-tower", name: "Skyline de Seattle", city: "Seattle", country: "Estados Unidos", continent: "america-do-norte", lat: 47.66, lng: -122.31, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=9-hGCRgqMMs", streamKind: "youtube" },
  { code: "mundo:golden-gate-bridge-san-francisco", name: "Golden Gate", city: "São Francisco", country: "Estados Unidos", continent: "america-do-norte", lat: 37.82, lng: -122.478, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=46UxBBAzSaY", streamKind: "youtube" },
  { code: "mundo:nuuk-fjord", name: "Fiorde de Nuuk — aurora", city: "Nuuk", country: "Groenlândia", continent: "america-do-norte", lat: 64.181, lng: -51.694, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=wN5qtfbWd0Y", streamKind: "youtube" },
  { code: "mundo:mexico-city-from-torre-latinoamericana", name: "Cidade do México — Torre Latino", city: "Cidade do México", country: "México", continent: "america-do-norte", lat: 19.433, lng: -99.14, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=FXMV7gcPSVI", streamKind: "youtube" },
  { code: "mundo:panama-city-skyline", name: "Skyline da Cidade do Panamá", city: "Cidade do Panamá", country: "Panamá", continent: "america-do-norte", lat: 8.983, lng: -79.517, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=OZW-5BNJcIA", streamKind: "youtube" },
  { code: "mundo:buenos-aires-street", name: "Centro de Buenos Aires", city: "Buenos Aires", country: "Argentina", continent: "america-do-sul", lat: -34.604, lng: -58.382, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=xoyKM6BQceM", streamKind: "youtube" },
  { code: "mundo:el-calafate", name: "Patagônia — giro de câmeras", city: "El Calafate", country: "Argentina", continent: "america-do-sul", lat: -50.337, lng: -72.264, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=8MhY4vTPzzk", streamKind: "youtube" },
  { code: "mundo:pinamar-beach", name: "Praias da Argentina — giro", city: "Pinamar", country: "Argentina", continent: "america-do-sul", lat: -37.109, lng: -56.859, category: "praia", streamUrl: "https://www.youtube.com/watch?v=RugYzs0uftE", streamKind: "youtube" },
  { code: "mundo:arraial-do-cabo-beach", name: "Praia de Arraial do Cabo", city: "Arraial do Cabo", country: "Brasil", continent: "america-do-sul", lat: -22.966, lng: -42.028, category: "praia", streamUrl: "https://www.youtube.com/watch?v=dagh0b2SiHM", streamKind: "youtube" },
  { code: "mundo:balneario-camboriu-center", name: "Avenida Atlântica", city: "Balneário Camboriú", country: "Brasil", continent: "america-do-sul", lat: -26.992, lng: -48.635, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=XQ9MBlM0kCU", streamKind: "youtube" },
  { code: "mundo:praia-do-forte-cabo-frio", name: "Praia do Forte", city: "Cabo Frio", country: "Brasil", continent: "america-do-sul", lat: -22.879, lng: -42.019, category: "praia", streamUrl: "https://www.youtube.com/watch?v=JcQoKSXE2lw", streamKind: "youtube" },
  { code: "mundo:guarulhos-international-airport", name: "Aeroporto de Guarulhos (GRU)", city: "Guarulhos", country: "Brasil", continent: "america-do-sul", lat: -23.435, lng: -46.473, category: "aeroporto", streamUrl: "https://www.youtube.com/watch?v=i71zF1K60pg", streamKind: "youtube" },
  { code: "mundo:porto-de-galinhas-beach", name: "Praia de Porto de Galinhas", city: "Ipojuca", country: "Brasil", continent: "america-do-sul", lat: -8.506, lng: -35.005, category: "praia", streamUrl: "https://www.youtube.com/watch?v=Nf2l84pYsCw", streamKind: "youtube" },
  { code: "mundo:lake-guaiba-porto-alegre", name: "Lago Guaíba", city: "Porto Alegre", country: "Brasil", continent: "america-do-sul", lat: -30.034, lng: -51.23, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=Q7VS4S-fNFI", streamKind: "youtube" },
  { code: "mundo:recife-airport", name: "Aeroporto do Recife", city: "Recife", country: "Brasil", continent: "america-do-sul", lat: -8.126, lng: -34.923, category: "aeroporto", streamUrl: "https://www.youtube.com/watch?v=1QFjj78RIhs", streamKind: "youtube" },
  { code: "mundo:copacabana-beach-posto-6-rio-de-janeiro", name: "Copacabana — Posto 6", city: "Rio de Janeiro", country: "Brasil", continent: "america-do-sul", lat: -22.988, lng: -43.19, category: "praia", streamUrl: "https://www.youtube.com/watch?v=A9Ztonz1Lgs", streamKind: "youtube" },
  { code: "mundo:santos-orla", name: "Orla de Santos", city: "Santos", country: "Brasil", continent: "america-do-sul", lat: -23.96, lng: -46.333, category: "praia", streamUrl: "https://www.youtube.com/watch?v=CkHrJQGVukI", streamKind: "youtube" },
  { code: "mundo:santiago-skyline", name: "Skyline de Santiago", city: "Santiago", country: "Chile", continent: "america-do-sul", lat: -33.456, lng: -70.6, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=_Nrt155MExU", streamKind: "youtube" },
  { code: "mundo:ciudad-del-este", name: "Fronteira — Ciudad del Este", city: "Ciudad del Este", country: "Paraguai", continent: "america-do-sul", lat: -25.509, lng: -54.611, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=Tldo8RNCT-0", streamKind: "youtube" },
  { code: "mundo:hong-kong-skyline", name: "Skyline de Hong Kong", city: "Hong Kong", country: "China", continent: "asia", lat: 22.28, lng: 114.16, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=OtreHvXgAoA", streamKind: "youtube" },
  { code: "mundo:han-river-seoul-2", name: "Rio Han", city: "Seul", country: "Coreia do Sul", continent: "asia", lat: 37.532, lng: 127.01, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=jF8-FvIj4-E", streamKind: "youtube" },
  { code: "mundo:mount-merapi-sleman", name: "Vulcão Merapi", city: "Sleman", country: "Indonésia", continent: "asia", lat: -7.54, lng: 110.446, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=8X7gHBhD1Tw", streamKind: "youtube" },
  { code: "mundo:western-wall-jerusalem", name: "Muro das Lamentações", city: "Jerusalém", country: "Israel", continent: "asia", lat: 31.777, lng: 35.234, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=LAo1ww3zkkQ", streamKind: "youtube" },
  { code: "mundo:mount-fuji-from-fumotoppara-fujinomiya", name: "Monte Fuji de Fumotoppara", city: "Fujinomiya", country: "Japão", continent: "asia", lat: 35.417, lng: 138.617, category: "montanha", streamUrl: "https://www.youtube.com/watch?v=cvrTVNfsgCM", streamKind: "youtube" },
  { code: "mundo:sakurajima-and-kagoshima-city", name: "Vulcão Sakurajima e Kagoshima", city: "Kagoshima", country: "Japão", continent: "asia", lat: 31.596, lng: 130.557, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=rXBP07YI-wk", streamKind: "youtube" },
  { code: "mundo:kyoto-station-bus-terminal", name: "Estação de Kyoto", city: "Kyoto", country: "Japão", continent: "asia", lat: 34.985, lng: 135.758, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=ABJKHT5ZrF4", streamKind: "youtube" },
  { code: "mundo:osaka-skyline", name: "Osaka ao vivo", city: "Osaka", country: "Japão", continent: "asia", lat: 34.693, lng: 135.502, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=5vssLYz9tXo", streamKind: "youtube" },
  { code: "mundo:susukino-crossing-sapporo", name: "Cruzamento de Susukino", city: "Sapporo", country: "Japão", continent: "asia", lat: 43.055, lng: 141.353, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=T8K4Lp_AY9s", streamKind: "youtube" },
  { code: "mundo:shibuya-crossing-tokyo", name: "Cruzamento de Shibuya", city: "Tóquio", country: "Japão", continent: "asia", lat: 35.659, lng: 139.7, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=dfVK7ld38Ys", streamKind: "youtube" },
  { code: "mundo:maldives-beach", name: "Praia nas Maldivas", city: "Maldivas", country: "Maldivas", continent: "asia", lat: 3.202, lng: 73.22, category: "praia", streamUrl: "https://www.youtube.com/watch?v=_BMi3usEwi8", streamKind: "youtube" },
  { code: "mundo:kuala-lumpur-skyline", name: "Kuala Lumpur ao vivo", city: "Kuala Lumpur", country: "Malásia", continent: "asia", lat: 3.148, lng: 101.694, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=BPZfRhJAxZ4", streamKind: "youtube" },
  { code: "mundo:singapore-cbd", name: "Centro financeiro de Singapura", city: "Singapura", country: "Singapura", continent: "asia", lat: 1.283, lng: 103.851, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=jGK19cpq4M0", streamKind: "youtube" },
  { code: "mundo:koh-phangan-beach", name: "Praia em Koh Phangan", city: "Koh Phangan", country: "Tailândia", continent: "asia", lat: 9.75, lng: 100.017, category: "praia", streamUrl: "https://www.youtube.com/watch?v=MW3fisTCXRQ", streamKind: "youtube" },
  { code: "mundo:phuket-skyline-from-monkey-mountain", name: "Phuket da Monkey Mountain", city: "Phuket", country: "Tailândia", continent: "asia", lat: 7.884, lng: 98.392, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=zMJVwWFgMAQ", streamKind: "youtube" },
  { code: "mundo:xiangshan-view-of-taipei", name: "Taipei do Monte Xiangshan", city: "Taipei", country: "Taiwan", continent: "asia", lat: 25.027, lng: 121.571, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=z_fY1pj1VBw", streamKind: "youtube" },
  { code: "mundo:hamburg-harbour-from-st-michaelis", name: "Porto de Hamburgo", city: "Hamburgo", country: "Alemanha", continent: "europa", lat: 53.548, lng: 9.979, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=OmyDLXvaus4", streamKind: "youtube" },
  { code: "mundo:marienplatz-munich", name: "Marienplatz", city: "Munique", country: "Alemanha", continent: "europa", lat: 48.137, lng: 11.575, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=VAS9A0LRGHA", streamKind: "youtube" },
  { code: "mundo:hvar-port", name: "Porto de Hvar", city: "Hvar", country: "Croácia", continent: "europa", lat: 43.172, lng: 16.441, category: "praia", streamUrl: "https://www.youtube.com/watch?v=jH43yXDmclA", streamKind: "youtube" },
  { code: "mundo:tallinn-city-center", name: "Centro de Tallinn", city: "Tallinn", country: "Estônia", continent: "europa", lat: 59.437, lng: 24.753, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=VhVgZi2lGv0", streamKind: "youtube" },
  { code: "mundo:helsinki-skyline", name: "Skyline de Helsinque", city: "Helsinque", country: "Finlândia", continent: "europa", lat: 60.17, lng: 24.938, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=I-fAu5oh7qM", streamKind: "youtube" },
  { code: "mundo:santa-claus-village-rovaniemi", name: "Vila do Papai Noel", city: "Rovaniemi", country: "Finlândia", continent: "europa", lat: 66.544, lng: 25.847, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=LfY3ThzoXlw", streamKind: "youtube" },
  { code: "mundo:paris-skyline-with-eiffel-tower", name: "Paris — Torre Eiffel", city: "Paris", country: "França", continent: "europa", lat: 48.858, lng: 2.294, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=QI-PPEW2Bgc", streamKind: "youtube" },
  { code: "mundo:dublin-port", name: "Baía de Dublin", city: "Dublin", country: "Irlanda", continent: "europa", lat: 53.347, lng: -6.2, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=oxx7MqjhOpw", streamKind: "youtube" },
  { code: "mundo:reykjavik", name: "Islândia — giro de câmeras", city: "Reykjavík", country: "Islândia", continent: "europa", lat: 64.147, lng: -21.942, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=n28qm4yrGhk", streamKind: "youtube" },
  { code: "mundo:dolomites-panorama", name: "Dolomitas — panorama", city: "Dolomitas", country: "Itália", continent: "europa", lat: 46.41, lng: 11.85, category: "montanha", streamUrl: "https://www.youtube.com/watch?v=Y1qp-EVF_oU", streamKind: "youtube" },
  { code: "mundo:venice-canals", name: "Canais de Veneza — giro", city: "Veneza", country: "Itália", continent: "europa", lat: 45.438, lng: 12.335, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=a1mcaV3Sf9U", streamKind: "youtube" },
  { code: "mundo:hammerfest-harbour", name: "Noruega — giro de câmeras", city: "Hammerfest", country: "Noruega", continent: "europa", lat: 70.663, lng: 23.682, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=xYqhMHETOgI", streamKind: "youtube" },
  { code: "mundo:oslo", name: "Oslo ao vivo", city: "Oslo", country: "Noruega", continent: "europa", lat: 59.914, lng: 10.67, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=faKBmRq0lYg", streamKind: "youtube" },
  { code: "mundo:dam-square-amsterdam", name: "Praça Dam", city: "Amsterdã", country: "Países Baixos", continent: "europa", lat: 52.373, lng: 4.893, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=Gd9d4q6WvUY", streamKind: "youtube" },
  { code: "mundo:sanctuary-of-fatima", name: "Santuário de Fátima", city: "Fátima", country: "Portugal", continent: "europa", lat: 39.632, lng: -8.672, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=HN8vhpcFKqg", streamKind: "youtube" },
  { code: "mundo:lisbon", name: "Lisboa ao vivo", city: "Lisboa", country: "Portugal", continent: "europa", lat: 38.722, lng: -9.139, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=tKIgNtEgLN0", streamKind: "youtube" },
  { code: "mundo:nazare", name: "Nazaré — ondas gigantes", city: "Nazaré", country: "Portugal", continent: "europa", lat: 39.604, lng: -9.07, category: "praia", streamUrl: "https://www.youtube.com/watch?v=_Gi8UC_HPKM", streamKind: "youtube" },
  { code: "mundo:london-bridge-and-river-thames", name: "London Bridge e Tâmisa", city: "Londres", country: "Reino Unido", continent: "europa", lat: 51.508, lng: -0.087, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=P-NlDyi02LM", streamKind: "youtube" },
  { code: "mundo:swiss-alps-panorama", name: "Alpes Suíços — panorama", city: "Alpes", country: "Suíça", continent: "europa", lat: 46.56, lng: 8.56, category: "montanha", streamUrl: "https://www.youtube.com/watch?v=enYFXf8u7Lc", streamKind: "youtube" },
  { code: "mundo:prague", name: "Praga — vista da cidade", city: "Praga", country: "Tchéquia", continent: "europa", lat: 50.087, lng: 14.421, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=kvYMIaXclIE", streamKind: "youtube" },
  { code: "mundo:brisbane-skyline", name: "Skyline de Brisbane", city: "Brisbane", country: "Austrália", continent: "oceania", lat: -27.454, lng: 153.026, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=6pg1lv1JxyA", streamKind: "youtube" },
  { code: "mundo:melbourne-southbank", name: "Southbank", city: "Melbourne", country: "Austrália", continent: "oceania", lat: -37.82, lng: 144.965, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=l_8DrACHpwY", streamKind: "youtube" },
  { code: "mundo:sydney-harbour", name: "Baía de Sydney — Ópera", city: "Sydney", country: "Austrália", continent: "oceania", lat: -33.847, lng: 151.21, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=6FLSjlQhiKo", streamKind: "youtube" },
  { code: "mundo:auckland-harbour", name: "Nova Zelândia — giro de câmeras", city: "Auckland", country: "Nova Zelândia", continent: "oceania", lat: -36.843, lng: 174.767, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=J4oNJrCzyzU", streamKind: "youtube" },
  { code: "mundo:taiaroa-head-albatross-colony-dunedin", name: "Albatroz-real — Taiaroa Head", city: "Dunedin", country: "Nova Zelândia", continent: "oceania", lat: -45.775, lng: 170.728, category: "animal", streamUrl: "https://www.youtube.com/watch?v=Mm_zVDDUeNA", streamKind: "youtube" },
  { code: "mundo:lyall-bay-wellington", name: "Lyall Bay", city: "Wellington", country: "Nova Zelândia", continent: "oceania", lat: -41.327, lng: 174.795, category: "praia", streamUrl: "https://www.youtube.com/watch?v=AajdfhglWd8", streamKind: "youtube" },
];

const CURATED: Curated[] = [...REGIONAL, ...WORLD];

function detectStreamKind(url: string): "hls" | "youtube" | "imagem" | null {
  const u = url.toLowerCase();
  if (!u.startsWith("https://")) return null;
  if (u.includes("youtube.com") || u.includes("youtu.be")) return "youtube";
  if (u.includes(".m3u8")) return "hls";
  if (/\.(jpe?g|png|webp)(\?|$)/.test(u)) return "imagem";
  return null;
}

async function streamResponds(
  streamUrl: string,
  kind: "hls" | "youtube" | "imagem",
): Promise<boolean> {
  try {
    if (kind === "youtube") {
      const oe = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(streamUrl)}&format=json`,
        {
          headers: { "User-Agent": "Mozilla/5.0 (Sinth Cam)" },
          signal: AbortSignal.timeout(12000),
        },
      );
      if (!oe.ok) return false;
      // Live encerrada sai do ar: só reprova quando a página responde
      // claramente que é conteúdo ao vivo mas não está ao vivo agora.
      // Página bloqueada/sem marcador mantém o veredito do oembed.
      try {
        const watch = await fetch(streamUrl, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
          },
          signal: AbortSignal.timeout(15000),
        });
        if (watch.ok) {
          const html = await watch.text();
          if (
            html.includes('"isLiveContent":true') &&
            !html.includes('"isLiveNow":true')
          ) {
            return false;
          }
        }
      } catch {
        // Sem a página, vale o oembed.
      }
      return true;
    }
    const res = await fetch(streamUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (Sinth Cam)" },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return false;
    if (kind === "hls") {
      const text = await res.text();
      return text.includes("#EXTM3U");
    }
    return true;
  } catch {
    return false;
  }
}

const discoverySchema = z.object({
  cameras: z.array(
    z.object({
      name: z.string(),
      city: z.string(),
      country: z.string(),
      continent: z.enum(CONTINENTS),
      url: z.string(),
    }),
  ),
});

type Discovered = z.infer<typeof discoverySchema>["cameras"][number];

async function discoverPlayableCameras(ctx: Ctx): Promise<Discovered[]> {
  // Nepomuceno sempre; mundo em rodízio diário por continente.
  const day = Math.floor(Date.now() / 86_400_000);
  const worldQueries = [
    "live webcam youtube South America city beach 24/7 live stream",
    "live webcam youtube North America landmark 24/7 live stream",
    "live webcam youtube Europe city square 24/7 live stream",
    "live webcam youtube Africa safari waterhole 24/7 live stream",
    "live webcam youtube Asia city crossing 24/7 live stream",
    "live webcam youtube Australia New Zealand harbour 24/7 live stream",
  ];
  const queries = [
    "câmera ao vivo Nepomuceno MG youtube transmissão",
    "câmera ao vivo Lavras MG OR Varginha MG youtube transmissão cidade",
    worldQueries[day % worldQueries.length] as string,
    worldQueries[(day + 3) % worldQueries.length] as string,
  ];
  const seen = new Map<string, { title: string; url: string; snippet: string }>();
  for (const q of queries) {
    try {
      const { content } = await ctx.tool.web_search(q, { language_code: "pt" });
      const parsed = z
        .object({
          results: z.array(
            z.object({
              title: z.string(),
              url: z.string().nullable(),
              snippet: z.string().nullable().optional(),
            }),
          ),
        })
        .safeParse(content);
      if (!parsed.success) continue;
      for (const r of parsed.data.results) {
        if (r.url && detectStreamKind(r.url) && !seen.has(r.url)) {
          seen.set(r.url, {
            title: r.title,
            url: r.url,
            snippet: (r.snippet ?? "").slice(0, 400),
          });
        }
      }
    } catch {
      // Uma consulta falhar não derruba a varredura.
    }
  }
  if (seen.size === 0) return [];
  const listing = [...seen.values()]
    .slice(0, 24)
    .map((r, i) => `${i + 1}. ${r.title}\n   ${r.url}\n   ${r.snippet}`)
    .join("\n");
  const found = await ctx.inference.complete(
    `Resultados de busca por câmeras públicas ao vivo (Nepomuceno-MG/vizinhas e mundo):\n\n${listing}\n\nSelecione SOMENTE transmissões contínuas 24/7 de um lugar fixo (webcam de cidade/praça/praia/rodovia/estúdio/natureza). Exclua eventos, sessões, notícias, jogos, passeios IRL e vídeos gravados. Informe cidade, país e continente de cada uma. Na dúvida, exclua. Se nada se qualificar, retorne a lista vazia.`,
    { schema: discoverySchema },
  );
  return found.cameras.filter((c) => seen.has(c.url));
}

async function runSweep(ctx: Ctx): Promise<{ summary: string }> {
  const db = ctx.db<typeof schema>();
  const now = new Date();
  const existing = await db.select().from(schema.cameras);
  const byCode = new Map(existing.map((r) => [r.code, r]));
  const curatedCodes = new Set(CURATED.map((c) => c.code));

  // Curadas: garante presença e confere se o stream responde, em lotes
  // paralelos para a varredura não levar a soma de todos os tempos.
  const checks: boolean[] = new Array(CURATED.length).fill(false);
  const BATCH = 12;
  for (let i = 0; i < CURATED.length; i += BATCH) {
    const slice = CURATED.slice(i, i + BATCH);
    const results = await Promise.all(
      slice.map((cam) => streamResponds(cam.streamUrl, cam.streamKind)),
    );
    results.forEach((ok, j) => {
      checks[i + j] = ok;
    });
  }
  let online = 0;
  for (const [i, cam] of CURATED.entries()) {
    const ok = checks[i] ?? false;
    if (ok) online += 1;
    const prev = byCode.get(cam.code);
    const values = {
      name: cam.name,
      city: cam.city,
      uf: cam.uf ?? "",
      country: cam.country,
      continent: cam.continent,
      lat: cam.lat,
      lng: cam.lng,
      distanceKm: haversineKm(cam.lat, cam.lng),
      category: cam.category,
      origin: "curada" as const,
      sourceName: "Sinth Cam",
      sourceUrl: cam.streamUrl,
      embedUrl: null,
      streamUrl: cam.streamUrl,
      streamKind: cam.streamKind,
      status: ok ? ("listada" as const) : ("inativa" as const),
      lastSeenAt: ok ? now : (prev?.lastSeenAt ?? null),
      updatedAt: now,
    };
    if (prev) {
      await db
        .update(schema.cameras)
        .set(values)
        .where(eq(schema.cameras.id, prev.id));
    } else {
      await db.insert(schema.cameras).values({ code: cam.code, ...values });
    }
  }

  // Fora do conjunto tocável e não sendo do usuário nem descoberta: sai.
  const stale = existing.filter(
    (r) =>
      r.origin !== "usuario" &&
      !curatedCodes.has(r.code) &&
      !r.code.startsWith("descoberta:"),
  );
  if (stale.length > 0) {
    await db
      .delete(schema.cameras)
      .where(inArray(schema.cameras.id, stale.map((r) => r.id)));
  }
  const userUnplayable = existing.filter(
    (r) => r.origin === "usuario" && (!r.streamUrl || !detectStreamKind(r.streamUrl)),
  );
  if (userUnplayable.length > 0) {
    await db
      .delete(schema.cameras)
      .where(inArray(schema.cameras.id, userUnplayable.map((r) => r.id)));
  }

  // Descoberta: câmera tocável nova, região e mundo (best-effort).
  let discovered = 0;
  try {
    const found = await discoverPlayableCameras(ctx);
    const rows = await db.select().from(schema.cameras);
    const known = new Set(rows.map((r) => r.streamUrl));
    for (const cam of found) {
      const kind = detectStreamKind(cam.url);
      if (!kind || known.has(cam.url)) continue;
      if (!(await streamResponds(cam.url, kind))) continue;
      await db.insert(schema.cameras).values({
        code: `descoberta:${slugify(cam.country)}:${slugify(cam.city)}:${slugify(cam.name).slice(0, 40)}`,
        name: cam.name,
        city: cam.city,
        uf: "",
        country: cam.country,
        continent: cam.continent,
        category: "cidade",
        origin: "curada",
        sourceName: "Sinth Cam",
        sourceUrl: cam.url,
        streamUrl: cam.url,
        streamKind: kind,
        status: "listada",
        lastSeenAt: now,
      });
      discovered += 1;
    }
  } catch {
    // Descoberta é complementar.
  }

  const all = await db.select().from(schema.cameras);
  const active = all.filter((r) => r.status !== "inativa" && r.streamUrl);
  const inNepomuceno = active.some(
    (r) => r.distanceKm != null && r.distanceKm <= IN_CITY_KM,
  );
  const nearest =
    active.length > 0
      ? Math.min(...active.map((r) => r.distanceKm ?? Infinity))
      : null;
  const countries = new Set(active.map((r) => r.country)).size;
  const summary = inNepomuceno
    ? `Há câmera tocando de Nepomuceno. ${active.length} no ar em ${countries} países.`
    : `${active.length} câmeras tocando aqui dentro em ${countries} países${nearest != null && Number.isFinite(nearest) ? `, a mais perto a ${nearest.toFixed(0)} km de Nepomuceno` : ""}. Nenhuma na cidade ainda${discovered > 0 ? `; ${discovered} nova(s) entrou` : ""}.`;
  await db.insert(schema.scanLog).values({
    checkedAt: now,
    totalInRadius: active.length,
    nearestKm: nearest != null && Number.isFinite(nearest) ? nearest : null,
    foundInNepomuceno: inNepomuceno,
    summary,
    error: online === 0 ? "Nenhum stream respondeu na varredura." : null,
  });
  ctx.invalidateQueries();
  return { summary };
}

export const Actions = {
  listCameras: defineAction({
    description:
      "Lista as câmeras do mundo que reproduzem dentro da Sinth Cam, por distância de Nepomuceno-MG, com a última varredura.",
    request: z.object({}),
    response: z.object({
      cameras: z.array(cameraShape),
      center: z.object({ lat: z.number(), lng: z.number() }),
      scan: z
        .object({
          checkedAt: z.string(),
          foundInNepomuceno: z.boolean(),
          summary: z.string(),
        })
        .nullable(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.cameras)
        .orderBy(asc(schema.cameras.distanceKm));
      const playable = rows.filter(
        (r) =>
          r.status !== "inativa" &&
          r.streamUrl &&
          detectStreamKind(r.streamUrl),
      );
      const scans = await db
        .select()
        .from(schema.scanLog)
        .orderBy(desc(schema.scanLog.id))
        .limit(1);
      const scan = scans[0];
      return {
        cameras: playable.map(toCamera),
        center: CENTER,
        scan: scan
          ? {
              checkedAt: scan.checkedAt.toISOString(),
              foundInNepomuceno: scan.foundInNepomuceno,
              summary: scan.summary,
            }
          : null,
      };
    },
  }),

  refreshCameras: defineAction({
    description:
      "Confere os streams das câmeras do mundo, procura câmera tocável nova em Nepomuceno e no mundo e atualiza a lista. Roda diariamente e pelo botão Atualizar.",
    request: z.object({}),
    response: z.object({ summary: z.string() }),
    async handler(ctx) {
      return runSweep(ctx);
    },
  }),

  toggleFavorite: defineAction({
    description: "Marca ou desmarca uma câmera como favorita.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ id: z.number(), favorite: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.cameras)
        .where(eq(schema.cameras.id, args.id))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Câmera não encontrada.");
      const favorite = !row.favorite;
      await db
        .update(schema.cameras)
        .set({ favorite, updatedAt: new Date() })
        .where(eq(schema.cameras.id, args.id));
      ctx.invalidateQueries();
      return { id: args.id, favorite };
    },
  }),

  addCamera: defineAction({
    description:
      "Adiciona uma câmera que toca dentro da página: live do YouTube, stream HLS (.m3u8) ou imagem https que se atualiza.",
    request: z.object({
      name: z.string().trim().min(1, "Dê um nome para a câmera.").max(120),
      city: z.string().trim().min(1, "Informe a cidade.").max(80),
      country: z.string().trim().min(1, "Informe o país.").max(80).default("Brasil"),
      continent: z.enum(CONTINENTS).default("america-do-sul"),
      url: z
        .string()
        .trim()
        .min(1, "Cole o link da transmissão.")
        .max(600)
        .refine(
          (u) => detectStreamKind(u) != null,
          "Só entra transmissão que toca aqui dentro: live do YouTube, stream .m3u8 ou imagem, sempre https.",
        ),
      lat: z.number().min(-90).max(90).nullable().default(null),
      lng: z.number().min(-180).max(180).nullable().default(null),
    }),
    response: z.object({ camera: cameraShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const kind = detectStreamKind(args.url);
      if (!kind) {
        throw new Error(
          "Só entra transmissão que toca aqui dentro: live do YouTube, stream .m3u8 ou imagem, sempre https.",
        );
      }
      const hasCoords = args.lat != null && args.lng != null;
      const [inserted] = await db
        .insert(schema.cameras)
        .values({
          code: `usuario:${Date.now().toString(36)}:${slugify(args.name).slice(0, 40)}`,
          name: args.name,
          city: args.city,
          uf: "",
          country: args.country,
          continent: args.continent,
          lat: hasCoords ? args.lat : null,
          lng: hasCoords ? args.lng : null,
          distanceKm: hasCoords
            ? haversineKm(args.lat as number, args.lng as number)
            : null,
          category: "outra",
          origin: "usuario",
          sourceName: "Adicionada por você",
          sourceUrl: args.url,
          streamUrl: args.url,
          streamKind: kind,
          status: "usuario",
          lastSeenAt: new Date(),
        })
        .returning();
      if (!inserted) throw new Error("Não foi possível salvar a câmera.");
      ctx.invalidateQueries();
      return { camera: toCamera(inserted) };
    },
  }),

  removeCamera: defineAction({
    description: "Remove uma câmera adicionada pelo usuário.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.cameras)
        .where(eq(schema.cameras.id, args.id))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Câmera não encontrada.");
      if (row.origin !== "usuario") {
        throw new Error("Só dá para remover câmeras adicionadas por você.");
      }
      await db.delete(schema.cameras).where(eq(schema.cameras.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
