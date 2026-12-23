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
  "hotel",
  "rua",
  "empresa",
  "posto",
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

// Expansão 2026-12-23 — varredura Brasil + todos os continentes
// (hotéis, empresas, ruas, praias, portos, aeroportos): 98 lives
// públicas verificadas ao vivo e embutíveis (oEmbed + live ativa).
// Posto de combustíveis: nenhum público legal embutível encontrado.
const EXPANSAO: Curated[] = [
  { code: "expansao:guaratuba:guaratuba-ao-vivo-praias-e-morro-do-cris", name: "Guaratuba ao vivo — praias e Morro do Cristo", city: "Guaratuba", uf: "PR", country: "Brasil", continent: "america-do-sul", lat: -25.882, lng: -48.575, category: "praia", streamUrl: "https://www.youtube.com/watch?v=4y4k-0hOiRI", streamKind: "youtube" },
  { code: "expansao:sao-paulo:avenida-sao-joao-e-praca-julio-mesquita", name: "Avenida São João e Praça Júlio Mesquita", city: "São Paulo", uf: "SP", country: "Brasil", continent: "america-do-sul", lat: -23.538, lng: -46.641, category: "rua", streamUrl: "https://www.youtube.com/watch?v=EFaJC2sH7I0", streamKind: "youtube" },
  { code: "expansao:curitiba:curitiba-ao-vivo-24h", name: "Curitiba ao vivo 24h", city: "Curitiba", uf: "PR", country: "Brasil", continent: "america-do-sul", lat: -25.429, lng: -49.267, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=SLEZh-sLcn0", streamKind: "youtube" },
  { code: "expansao:pirassununga:aeroclube-de-pirassununga-patio-de-aeron", name: "Aeroclube de Pirassununga — pátio de aeronaves", city: "Pirassununga", uf: "SP", country: "Brasil", continent: "america-do-sul", lat: -21.986, lng: -47.435, category: "aeroporto", streamUrl: "https://www.youtube.com/watch?v=C_eIb-Rxn18", streamKind: "youtube" },
  { code: "expansao:manaus:teatro-amazonas-ao-vivo", name: "Teatro Amazonas ao vivo", city: "Manaus", uf: "AM", country: "Brasil", continent: "america-do-sul", lat: -3.13, lng: -60.023, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=HWYA8yyQcp8", streamKind: "youtube" },
  { code: "expansao:uberaba:trens-ao-vivo-passagem-de-nivel-em-ubera", name: "Trens ao vivo — passagem de nível em Uberaba", city: "Uberaba", uf: "MG", country: "Brasil", continent: "america-do-sul", lat: -19.748, lng: -47.931, category: "outra", streamUrl: "https://www.youtube.com/watch?v=lDhPApzjYfc", streamKind: "youtube" },
  { code: "expansao:canela:cascata-do-caracol-parque-bondinhos-cane", name: "Cascata do Caracol — Parque Bondinhos Canela", city: "Canela", uf: "RS", country: "Brasil", continent: "america-do-sul", lat: -29.311, lng: -50.85, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=GM1gGdFAQ_U", streamKind: "youtube" },
  { code: "expansao:natal:praia-de-ponta-negra", name: "Praia de Ponta Negra", city: "Natal", uf: "RN", country: "Brasil", continent: "america-do-sul", lat: -5.879, lng: -35.175, category: "praia", streamUrl: "https://www.youtube.com/watch?v=jKzxWzCk8F0", streamKind: "youtube" },
  { code: "expansao:chapeco:catedral-desbravador-e-praca-central", name: "Catedral, Desbravador e Praça Central", city: "Chapecó", uf: "SC", country: "Brasil", continent: "america-do-sul", lat: -27.096, lng: -52.616, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=M52qWLuvlLU", streamKind: "youtube" },
  { code: "expansao:chapeco:goio-en-rio-uruguai", name: "Goio-Ên — Rio Uruguai", city: "Chapecó", uf: "SC", country: "Brasil", continent: "america-do-sul", lat: -27.13, lng: -52.79, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=CgbQc9SaXus", streamKind: "youtube" },
  { code: "expansao:itajai:porto-de-itajai", name: "Porto de Itajaí", city: "Itajaí", uf: "SC", country: "Brasil", continent: "america-do-sul", lat: -26.909, lng: -48.662, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=geIqGgZp3xg", streamKind: "youtube" },
  { code: "expansao:florianopolis:praia-da-lagoinha-do-norte-restaurante-c", name: "Praia da Lagoinha do Norte — Restaurante Canto da Lagoinha", city: "Florianópolis", uf: "SC", country: "Brasil", continent: "america-do-sul", lat: -27.398, lng: -48.41, category: "praia", streamUrl: "https://www.youtube.com/watch?v=MQDs8aq_Bu0", streamKind: "youtube" },
  { code: "expansao:santos:entrada-do-canal-do-porto-de-santos", name: "Entrada do Canal do Porto de Santos", city: "Santos", uf: "SP", country: "Brasil", continent: "america-do-sul", lat: -23.995, lng: -46.31, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=fGYrAZAdHBU", streamKind: "youtube" },
  { code: "expansao:arroio-do-meio:trevo-da-ers-130", name: "Trevo da ERS-130", city: "Arroio do Meio", uf: "RS", country: "Brasil", continent: "america-do-sul", lat: -29.401, lng: -51.943, category: "rodovia", streamUrl: "https://www.youtube.com/watch?v=-iHgnqUVqFo", streamKind: "youtube" },
  { code: "expansao:sao-bernardo-do-campo:riacho-grande", name: "Riacho Grande", city: "São Bernardo do Campo", uf: "SP", country: "Brasil", continent: "america-do-sul", lat: -23.795, lng: -46.5, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=kgtY3i7f-cA", streamKind: "youtube" },
  { code: "expansao:gramado:praca-das-etnias", name: "Praça das Etnias", city: "Gramado", uf: "RS", country: "Brasil", continent: "america-do-sul", lat: -29.379, lng: -50.873, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=0tMTEejJwhc", streamKind: "youtube" },
  { code: "expansao:florianopolis:jurere-internacional-restaurante-caravel", name: "Jurerê Internacional — Restaurante Caravela", city: "Florianópolis", uf: "SC", country: "Brasil", continent: "america-do-sul", lat: -27.438, lng: -48.499, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=wCMacsxZqLI", streamKind: "youtube" },
  { code: "expansao:manaus:ponta-negra-ao-vivo", name: "Ponta Negra ao vivo", city: "Manaus", uf: "AM", country: "Brasil", continent: "america-do-sul", lat: -3.06, lng: -60.1, category: "praia", streamUrl: "https://www.youtube.com/watch?v=xt5k4nWXOEc", streamKind: "youtube" },
  { code: "expansao:manaus:vieiralves-ao-vivo", name: "Vieiralves ao vivo", city: "Manaus", uf: "AM", country: "Brasil", continent: "america-do-sul", lat: -3.103, lng: -60.014, category: "rua", streamUrl: "https://www.youtube.com/watch?v=RzuMa_pzqkk", streamKind: "youtube" },
  { code: "expansao:natal:br-101-na-arena-das-dunas-camera-do-monz", name: "BR-101 na Arena das Dunas — câmera do Monza Palace Hotel", city: "Natal", uf: "RN", country: "Brasil", continent: "america-do-sul", lat: -5.826, lng: -35.212, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=vHVhPGzGnds", streamKind: "youtube" },
  { code: "expansao:natal:av-prudente-de-morais-av-alexandrino-de-", name: "Av. Prudente de Morais × Av. Alexandrino de Alencar", city: "Natal", uf: "RN", country: "Brasil", continent: "america-do-sul", lat: -5.805, lng: -35.2, category: "rua", streamUrl: "https://www.youtube.com/watch?v=b2TVbZ4jZBc", streamKind: "youtube" },
  { code: "expansao:blumenau:praca-juscelino-kubitschek-e-prainha", name: "Praça Juscelino Kubitschek e Prainha", city: "Blumenau", uf: "SC", country: "Brasil", continent: "america-do-sul", lat: -26.918, lng: -49.065, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=0h789ghpUCQ", streamKind: "youtube" },
  { code: "expansao:balneario-camboriu:avenida-brasil", name: "Avenida Brasil", city: "Balneário Camboriú", uf: "SC", country: "Brasil", continent: "america-do-sul", lat: -26.991, lng: -48.632, category: "rua", streamUrl: "https://www.youtube.com/watch?v=ZMcmtGYYg5E", streamKind: "youtube" },
  { code: "expansao:serra-branca:praca-central-de-serra-branca", name: "Praça Central de Serra Branca", city: "Serra Branca", uf: "PB", country: "Brasil", continent: "america-do-sul", lat: -7.482, lng: -36.66, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=sJYduX1iSM0", streamKind: "youtube" },
  { code: "expansao:sao-jose-do-calcado:praca-pedro-vieira-camera-itanet", name: "Praça Pedro Vieira — câmera Itanet", city: "São José do Calçado", uf: "ES", country: "Brasil", continent: "america-do-sul", lat: -21.028, lng: -41.657, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=G1HuBgLw28o", streamKind: "youtube" },
  { code: "expansao:praia-grande:praia-de-ocian", name: "Praia de Ocian", city: "Praia Grande", uf: "SP", country: "Brasil", continent: "america-do-sul", lat: -24.022, lng: -46.474, category: "praia", streamUrl: "https://www.youtube.com/watch?v=N_UQicZLqv8", streamKind: "youtube" },
  { code: "expansao:balneario-camboriu:parque-unipraias-vista-panoramica", name: "Parque Unipraias — vista panorâmica", city: "Balneário Camboriú", uf: "SC", country: "Brasil", continent: "america-do-sul", lat: -26.997, lng: -48.603, category: "outra", streamUrl: "https://www.youtube.com/watch?v=6nBg1oTuixA", streamKind: "youtube" },
  { code: "expansao:guaruja:hotel-palmar-praia-da-enseada-posto-11", name: "Hotel Palmar — Praia da Enseada, Posto 11", city: "Guarujá", uf: "SP", country: "Brasil", continent: "america-do-sul", lat: -23.968, lng: -46.195, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=v5Y6WsD577M", streamKind: "youtube" },
  { code: "expansao:praia-grande:praia-do-boqueirao", name: "Praia do Boqueirão", city: "Praia Grande", uf: "SP", country: "Brasil", continent: "america-do-sul", lat: -24.009, lng: -46.41, category: "praia", streamUrl: "https://www.youtube.com/watch?v=wNXOI0pmz7I", streamKind: "youtube" },
  { code: "expansao:cabo-de-santo-agostinho:praia-de-calhetas-bar-do-artur", name: "Praia de Calhetas — Bar do Artur", city: "Cabo de Santo Agostinho", uf: "PE", country: "Brasil", continent: "america-do-sul", lat: -8.337, lng: -34.949, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=sCmXpBwHvqY", streamKind: "youtube" },
  { code: "expansao:miami:porto-de-miami-e-baia-de-biscayne", name: "Porto de Miami e Baía de Biscayne", city: "Miami", country: "Estados Unidos", continent: "america-do-norte", lat: 25.778, lng: -80.179, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=-nZPjAFbVaI", streamKind: "youtube" },
  { code: "expansao:fort-walton-beach:the-island-resort-praia-de-fort-walton", name: "The Island Resort — praia de Fort Walton", city: "Fort Walton Beach", country: "Estados Unidos", continent: "america-do-norte", lat: 30.395, lng: -86.595, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=zmJi667gy9w", streamKind: "youtube" },
  { code: "expansao:anchorage:base-de-hidroavioes-do-lago-hood", name: "Base de hidroaviões do Lago Hood", city: "Anchorage", country: "Estados Unidos", continent: "america-do-norte", lat: 61.182, lng: -149.966, category: "aeroporto", streamUrl: "https://www.youtube.com/watch?v=61pi8UjLOlo", streamKind: "youtube" },
  { code: "expansao:san-diego:shelter-island-norte", name: "Shelter Island norte", city: "San Diego", country: "Estados Unidos", continent: "america-do-norte", lat: 32.717, lng: -117.231, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=ct7IRmzDggk", streamKind: "youtube" },
  { code: "expansao:san-diego:baia-de-san-diego-leste-seaport-village", name: "Baía de San Diego leste — Seaport Village", city: "San Diego", country: "Estados Unidos", continent: "america-do-norte", lat: 32.709, lng: -117.171, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=OAk3giBu5_k", streamKind: "youtube" },
  { code: "expansao:banff:vale-spray-visto-do-banff-centre", name: "Vale Spray visto do Banff Centre", city: "Banff", country: "Canadá", continent: "america-do-norte", lat: 51.173, lng: -115.564, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=HghxOQ12dy4", streamKind: "youtube" },
  { code: "expansao:oceanside:rooftop-bar-do-mission-pacific-beach-res", name: "Rooftop Bar do Mission Pacific Beach Resort", city: "Oceanside", country: "Estados Unidos", continent: "america-do-norte", lat: 33.193, lng: -117.386, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=cvP_F-c2Upw", streamKind: "youtube" },
  { code: "expansao:sint-maarten:aeroporto-sxm-e-praia-maho", name: "Aeroporto SXM e praia Maho", city: "Sint Maarten", country: "Sint Maarten", continent: "america-do-norte", lat: 18.041, lng: -63.109, category: "aeroporto", streamUrl: "https://www.youtube.com/watch?v=2IQmpCXbOmM", streamKind: "youtube" },
  { code: "expansao:reno:aeroporto-de-reno-tahoe", name: "Aeroporto de Reno-Tahoe", city: "Reno", country: "Estados Unidos", continent: "america-do-norte", lat: 39.498, lng: -119.768, category: "aeroporto", streamUrl: "https://www.youtube.com/watch?v=fFl0qD108sk", streamKind: "youtube" },
  { code: "expansao:puerto-vallarta:hyatt-ziva-puerto-vallarta", name: "Hyatt Ziva Puerto Vallarta", city: "Puerto Vallarta", country: "México", continent: "america-do-norte", lat: 20.54, lng: -105.255, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=xMJrMGtXEGI", streamKind: "youtube" },
  { code: "expansao:nashville:lower-broadway", name: "Lower Broadway", city: "Nashville", country: "Estados Unidos", continent: "america-do-norte", lat: 36.161, lng: -86.778, category: "rua", streamUrl: "https://www.youtube.com/watch?v=viULePW19AE", streamKind: "youtube" },
  { code: "expansao:del-rio:veterans-blvd-camera-de-transito", name: "Veterans Blvd — câmera de trânsito", city: "Del Rio", country: "Estados Unidos", continent: "america-do-norte", lat: 29.37, lng: -100.896, category: "rodovia", streamUrl: "https://www.youtube.com/watch?v=kXve34XzLc8", streamKind: "youtube" },
  { code: "expansao:woodward:centro-de-woodward", name: "Centro de Woodward", city: "Woodward", country: "Estados Unidos", continent: "america-do-norte", lat: 36.434, lng: -99.392, category: "rua", streamUrl: "https://www.youtube.com/watch?v=bBhZoLZBmNs", streamKind: "youtube" },
  { code: "expansao:san-jose-del-cabo:hoteles-solaris-los-cabos", name: "Hoteles Solaris Los Cabos", city: "San José del Cabo", country: "México", continent: "america-do-norte", lat: 23.043, lng: -109.691, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=DoRxExItSXc", streamKind: "youtube" },
  { code: "expansao:toronto:torre-cn-e-gardiner-expressway", name: "Torre CN e Gardiner Expressway", city: "Toronto", country: "Canadá", continent: "america-do-norte", lat: 43.643, lng: -79.386, category: "rodovia", streamUrl: "https://www.youtube.com/watch?v=0r5sNl5MTj8", streamKind: "youtube" },
  { code: "expansao:key-west:duval-street-em-frente-ao-sloppy-joe-s-b", name: "Duval Street em frente ao Sloppy Joe's Bar", city: "Key West", country: "Estados Unidos", continent: "america-do-norte", lat: 24.559, lng: -81.803, category: "rua", streamUrl: "https://www.youtube.com/watch?v=GYEdeLtxz6c", streamKind: "youtube" },
  { code: "expansao:valparaiso:baia-e-porto-de-valparaiso", name: "Baía e porto de Valparaíso", city: "Valparaíso", country: "Chile", continent: "america-do-sul", lat: -33.04, lng: -71.628, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=5jPpMkg5daM", streamKind: "youtube" },
  { code: "expansao:vina-del-mar:costa-de-vina-del-mar", name: "Costa de Viña del Mar", city: "Viña del Mar", country: "Chile", continent: "america-do-sul", lat: -33.024, lng: -71.552, category: "praia", streamUrl: "https://www.youtube.com/watch?v=s10bmXh4TtA", streamKind: "youtube" },
  { code: "expansao:san-clemente-del-tuyu:balneario-riazor-e-pier", name: "Balneário Riazor e píer", city: "San Clemente del Tuyú", country: "Argentina", continent: "america-do-sul", lat: -36.359, lng: -56.722, category: "praia", streamUrl: "https://www.youtube.com/watch?v=7-HICh8vQpg", streamKind: "youtube" },
  { code: "expansao:concepcion:centro-de-concepcion-concecam", name: "Centro de Concepción (ConceCam)", city: "Concepción", country: "Chile", continent: "america-do-sul", lat: -36.827, lng: -73.05, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=RhdmP5017VM", streamKind: "youtube" },
  { code: "expansao:roterda:ponte-erasmus-e-terminal-de-cruzeiros", name: "Ponte Erasmus e terminal de cruzeiros", city: "Roterdã", country: "Países Baixos", continent: "europa", lat: 51.909, lng: 4.486, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=nFozEhYTEMo", streamKind: "youtube" },
  { code: "expansao:cannes:quai-laubeuf", name: "Quai Laubeuf", city: "Cannes", country: "França", continent: "europa", lat: 43.551, lng: 7.012, category: "praia", streamUrl: "https://www.youtube.com/watch?v=asO_10T0k2k", streamKind: "youtube" },
  { code: "expansao:dresden:margem-do-rio-elba-elbufer", name: "Margem do rio Elba (Elbufer)", city: "Dresden", country: "Alemanha", continent: "europa", lat: 51.054, lng: 13.737, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=vTJGeIvg8EY", streamKind: "youtube" },
  { code: "expansao:southampton:ferry-red-funnel-southampton-cowes", name: "Ferry Red Funnel Southampton–Cowes", city: "Southampton", country: "Reino Unido", continent: "europa", lat: 50.895, lng: -1.405, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=QO-hO_kwwmY", streamKind: "youtube" },
  { code: "expansao:puerto-del-carmen:praia-de-puerto-del-carmen-long-beach-cl", name: "Praia de Puerto del Carmen (Long Beach Club)", city: "Puerto del Carmen", country: "Espanha", continent: "europa", lat: 28.919, lng: -13.675, category: "praia", streamUrl: "https://www.youtube.com/watch?v=EUkmKa47U7I", streamKind: "youtube" },
  { code: "expansao:geiranger:pier-de-cruzeiros-do-fiorde-de-geiranger", name: "Píer de cruzeiros do fiorde de Geiranger", city: "Geiranger", country: "Noruega", continent: "europa", lat: 62.102, lng: 7.202, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=yMSc-qqW3To", streamKind: "youtube" },
  { code: "expansao:troms:vervet-vista-sul-de-troms", name: "Vervet — vista sul de Tromsø", city: "Tromsø", country: "Noruega", continent: "europa", lat: 69.643, lng: 18.96, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=3y7_fkAzzps", streamKind: "youtube" },
  { code: "expansao:le-havre:porto-de-le-havre-e-museu-muma", name: "Porto de Le Havre e museu MuMa", city: "Le Havre", country: "França", continent: "europa", lat: 49.485, lng: 0.102, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=wHWL7lDnChY", streamKind: "youtube" },
  { code: "expansao:funchal:hotel-penha-de-franca-mar", name: "Hotel Penha de França Mar", city: "Funchal", country: "Portugal", continent: "europa", lat: 32.639, lng: -16.931, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=CqyPIduELzA", streamKind: "youtube" },
  { code: "expansao:estocolmo:riddarfjarden-visto-do-dn-skrapan", name: "Riddarfjärden visto do DN-Skrapan", city: "Estocolmo", country: "Suécia", continent: "europa", lat: 59.328, lng: 18.032, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=agY6ZaM1G_o", streamKind: "youtube" },
  { code: "expansao:bratislava:castelo-de-bratislava", name: "Castelo de Bratislava", city: "Bratislava", country: "Eslováquia", continent: "europa", lat: 48.142, lng: 17.1, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=Kycpb3_xCeo", streamKind: "youtube" },
  { code: "expansao:castelldefels:praia-de-castelldefels-escola-garbi", name: "Praia de Castelldefels (Escola Garbí)", city: "Castelldefels", country: "Espanha", continent: "europa", lat: 41.263, lng: 1.982, category: "praia", streamUrl: "https://www.youtube.com/watch?v=oe5GPi_C7Go", streamKind: "youtube" },
  { code: "expansao:kiel:eclusas-de-kiel-holtenau-canal-de-kiel", name: "Eclusas de Kiel-Holtenau — Canal de Kiel", city: "Kiel", country: "Alemanha", continent: "europa", lat: 54.368, lng: 10.141, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=7AWAGFNept8", streamKind: "youtube" },
  { code: "expansao:dover:york-street-com-townwall-street", name: "York Street com Townwall Street", city: "Dover", country: "Reino Unido", continent: "europa", lat: 51.126, lng: 1.314, category: "rua", streamUrl: "https://www.youtube.com/watch?v=AQMaw6OAeHY", streamKind: "youtube" },
  { code: "expansao:jimbaran-bali:panorama-da-costa-de-bukit-jimbaran", name: "Panorama da costa de Bukit Jimbaran", city: "Jimbaran (Bali)", country: "Indonésia", continent: "asia", lat: -8.79, lng: 115.17, category: "praia", streamUrl: "https://www.youtube.com/watch?v=L1duJDAqbJY", streamKind: "youtube" },
  { code: "expansao:toquio:rua-de-kabukicho-shinjuku", name: "Rua de Kabukicho, Shinjuku", city: "Tóquio", country: "Japão", continent: "asia", lat: 35.695, lng: 139.702, category: "rua", streamUrl: "https://www.youtube.com/watch?v=DjdUEyjx8GM", streamKind: "youtube" },
  { code: "expansao:toquio:aeroporto-de-haneda-terminal-2", name: "Aeroporto de Haneda — Terminal 2", city: "Tóquio", country: "Japão", continent: "asia", lat: 35.549, lng: 139.78, category: "aeroporto", streamUrl: "https://www.youtube.com/watch?v=Pmdk2kHf-l8", streamKind: "youtube" },
  { code: "expansao:bangkok:restaurante-el-gaucho-sukhumvit-soi-19", name: "Restaurante El Gaucho — Sukhumvit Soi 19", city: "Bangkok", country: "Tailândia", continent: "asia", lat: 13.737, lng: 100.562, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=Q71sLS8h9a4", streamKind: "youtube" },
  { code: "expansao:bangkok:sukhumvit-soi-11", name: "Sukhumvit Soi 11", city: "Bangkok", country: "Tailândia", continent: "asia", lat: 13.743, lng: 100.554, category: "rua", streamUrl: "https://www.youtube.com/watch?v=UemFRPrl1hk", streamKind: "youtube" },
  { code: "expansao:hanoi:ponte-vinh-tuy-e-rio-vermelho", name: "Ponte Vinh Tuy e Rio Vermelho", city: "Hanói", country: "Vietnã", continent: "asia", lat: 21.028, lng: 105.868, category: "rodovia", streamUrl: "https://www.youtube.com/watch?v=kTIrhoR48wk", streamKind: "youtube" },
  { code: "expansao:davao:rua-leon-garcia-agdao", name: "Rua Leon Garcia, Agdao", city: "Davao", country: "Filipinas", continent: "asia", lat: 7.083, lng: 125.627, category: "rua", streamUrl: "https://www.youtube.com/watch?v=FWvIPfxK5Jo", streamKind: "youtube" },
  { code: "expansao:busan:praia-de-songjeong-ola-hotel", name: "Praia de Songjeong — Ola Hotel", city: "Busan", country: "Coreia do Sul", continent: "asia", lat: 35.178, lng: 129.199, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=NBZdNZYF1gI", streamKind: "youtube" },
  { code: "expansao:busan:praia-de-gwangalli-e-ponte-gwangan", name: "Praia de Gwangalli e Ponte Gwangan", city: "Busan", country: "Coreia do Sul", continent: "asia", lat: 35.153, lng: 129.118, category: "praia", streamUrl: "https://www.youtube.com/watch?v=m_EmGDe_P84", streamKind: "youtube" },
  { code: "expansao:busan:praia-de-haeundae", name: "Praia de Haeundae", city: "Busan", country: "Coreia do Sul", continent: "asia", lat: 35.1587, lng: 129.1604, category: "praia", streamUrl: "https://www.youtube.com/watch?v=veNquzwc_TY", streamKind: "youtube" },
  { code: "expansao:koh-samui:praia-chaweng-noi-villa-kitalay", name: "Praia Chaweng Noi — Villa Kitalay", city: "Koh Samui", country: "Tailândia", continent: "asia", lat: 9.514, lng: 100.065, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=EXpcR60WKhw", streamKind: "youtube" },
  { code: "expansao:ginowan-okinawa:laguna-garden-hotel-costa-de-ginowan", name: "Laguna Garden Hotel — costa de Ginowan", city: "Ginowan (Okinawa)", country: "Japão", continent: "asia", lat: 26.281, lng: 127.778, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=ZqavWSqkkXE", streamKind: "youtube" },
  { code: "expansao:nago-okinawa:praia-do-hotel-the-busena-terrace", name: "Praia do hotel The Busena Terrace", city: "Nago (Okinawa)", country: "Japão", continent: "asia", lat: 26.544, lng: 127.946, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=VWpOgCVKoK4", streamKind: "youtube" },
  { code: "expansao:onna-okinawa:resort-kariyushi-beach-piscina-e-praia", name: "Resort Kariyushi Beach — piscina e praia", city: "Onna (Okinawa)", country: "Japão", continent: "asia", lat: 26.506, lng: 127.852, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=AhQErfreEOE", streamKind: "youtube" },
  { code: "expansao:sabi-sand:poco-d-agua-do-nkorho-bush-lodge-sabi-sa", name: "Poço d'água do Nkorho Bush Lodge, Sabi Sand", city: "Sabi Sand", country: "África do Sul", continent: "africa", lat: -24.8, lng: 31.5, category: "animal", streamUrl: "https://www.youtube.com/watch?v=dIChLG4_WNs", streamKind: "youtube" },
  { code: "expansao:kasane:poco-d-agua-do-senyati-safari-camp-chobe", name: "Poço d'água do Senyati Safari Camp, Chobe", city: "Kasane", country: "Botsuana", continent: "africa", lat: -17.8716, lng: 25.2359, category: "animal", streamUrl: "https://www.youtube.com/watch?v=EdDdTrahHjI", streamKind: "youtube" },
  { code: "expansao:hwange:hwange-safari-lodge", name: "Hwange Safari Lodge", city: "Hwange", country: "Zimbábue", continent: "africa", lat: -18.65, lng: 26.95, category: "animal", streamUrl: "https://www.youtube.com/watch?v=DhCfRI7XssU", streamKind: "youtube" },
  { code: "expansao:madikwe:tau-game-lodge-madikwe", name: "Tau Game Lodge, Madikwe", city: "Madikwe", country: "África do Sul", continent: "africa", lat: -24.7087, lng: 26.2034, category: "animal", streamUrl: "https://www.youtube.com/watch?v=8J9USywkGmw", streamKind: "youtube" },
  { code: "expansao:amboseli:tortilis-camp-amboseli-vista-do-kilimanj", name: "Tortilis Camp, Amboseli — vista do Kilimanjaro", city: "Amboseli", country: "Quênia", continent: "africa", lat: -2.85, lng: 37.25, category: "animal", streamUrl: "https://www.youtube.com/watch?v=XyPU5-pNg5E", streamKind: "youtube" },
  { code: "expansao:serengeti:poco-d-agua-do-serengeti-explorer", name: "Poço d'água do Serengeti Explorer", city: "Serengeti", country: "Tanzânia", continent: "africa", lat: -2.433, lng: 34.833, category: "animal", streamUrl: "https://www.youtube.com/watch?v=BmOLK7LTKbY", streamKind: "youtube" },
  { code: "expansao:tarangire:nimali-tarangire", name: "Nimali Tarangire", city: "Tarangire", country: "Tanzânia", continent: "africa", lat: -3.85, lng: 36.05, category: "animal", streamUrl: "https://www.youtube.com/watch?v=EbdnE0I_Aoo", streamKind: "youtube" },
  { code: "expansao:khwai:elephant-pan-khwai-borda-do-okavango", name: "Elephant Pan, Khwai — borda do Okavango", city: "Khwai", country: "Botsuana", continent: "africa", lat: -19.15, lng: 23.85, category: "animal", streamUrl: "https://www.youtube.com/watch?v=QJe1tGI1EZc", streamKind: "youtube" },
  { code: "expansao:makgadikgadi:migracao-de-zebras-em-meno-a-kwena-rio-b", name: "Migração de zebras em Meno a Kwena, rio Boteti", city: "Makgadikgadi", country: "Botsuana", continent: "africa", lat: -20.35, lng: 24.55, category: "animal", streamUrl: "https://www.youtube.com/watch?v=RZFMYVNhd4k", streamKind: "youtube" },
  { code: "expansao:makgadikgadi:salina-do-kalahari-makgadikgadi", name: "Salina do Kalahari, Makgadikgadi", city: "Makgadikgadi", country: "Botsuana", continent: "africa", lat: -20.65, lng: 24.75, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=ZVRUiKmCs84", streamKind: "youtube" },
  { code: "expansao:north-island:praia-da-ilha-do-norte-north-island", name: "Praia da Ilha do Norte (North Island)", city: "North Island", country: "Seicheles", continent: "africa", lat: -4.394, lng: 55.247, category: "praia", streamUrl: "https://www.youtube.com/watch?v=Thtj8Ht7Z_c", streamKind: "youtube" },
  { code: "expansao:graskop:cachoeira-lisbon-falls-rota-panorama", name: "Cachoeira Lisbon Falls, Rota Panorama", city: "Graskop", country: "África do Sul", continent: "africa", lat: -24.8609, lng: 30.9388, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=-q7PIgn8YLY", streamKind: "youtube" },
  { code: "expansao:melbourne:pinguins-do-zoologico-de-melbourne", name: "Pinguins do Zoológico de Melbourne", city: "Melbourne", country: "Austrália", continent: "oceania", lat: -37.784, lng: 144.951, category: "animal", streamUrl: "https://www.youtube.com/watch?v=3CAU9Ex_GKk", streamKind: "youtube" },
  { code: "expansao:noosa:rio-noosa-noosaville", name: "Rio Noosa, Noosaville", city: "Noosa", country: "Austrália", continent: "oceania", lat: -26.398, lng: 153.09, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=8U0f2BXXjv4", streamKind: "youtube" },
  { code: "expansao:oamaru:colonia-de-pinguins-azuis-de-oamaru", name: "Colônia de pinguins-azuis de Ōamaru", city: "Ōamaru", country: "Nova Zelândia", continent: "oceania", lat: -45.103, lng: 170.969, category: "animal", streamUrl: "https://www.youtube.com/watch?v=7V_7mzwjZaE", streamKind: "youtube" },
  { code: "expansao:napier:ninho-de-korora-no-porto-de-napier", name: "Ninho de kororā no Porto de Napier", city: "Napier", country: "Nova Zelândia", continent: "oceania", lat: -39.475, lng: 176.918, category: "animal", streamUrl: "https://www.youtube.com/watch?v=KD-QM0txA0A", streamKind: "youtube" },
  { code: "expansao:newcastle:porto-de-newcastle-navios-na-entrada-do-", name: "Porto de Newcastle — navios na entrada do porto", city: "Newcastle", country: "Austrália", continent: "oceania", lat: -32.926, lng: 151.78, category: "outra", streamUrl: "https://www.youtube.com/watch?v=dypAtzvl24s", streamKind: "youtube" },
  { code: "expansao:phillip-island:toca-de-pinguim-pequeno-phillip-island", name: "Toca de pinguim-pequeno, Phillip Island", city: "Phillip Island", country: "Austrália", continent: "oceania", lat: -38.51, lng: 145.15, category: "animal", streamUrl: "https://www.youtube.com/watch?v=yTxngt2eVDM", streamKind: "youtube" },
  { code: "expansao:raglan:manu-bay-onda-de-raglan", name: "Manu Bay — onda de Raglan", city: "Raglan", country: "Nova Zelândia", continent: "oceania", lat: -37.822, lng: 174.8, category: "praia", streamUrl: "https://www.youtube.com/watch?v=7N_KlxHzrkg", streamKind: "youtube" },
  { code: "expansao:broome:cable-beach-broome", name: "Cable Beach, Broome", city: "Broome", country: "Austrália", continent: "oceania", lat: -17.934, lng: 122.213, category: "praia", streamUrl: "https://www.youtube.com/watch?v=GWIF_ElLPb8", streamKind: "youtube" },
];


// Expansão 2 em 2026-12-23 — Brasil + mundo (praias, hotéis, ruas,
// empresas, natureza, vida selvagem e um posto de combustíveis em
// Tóquio): lives públicas verificadas ao vivo e embutíveis
// (oEmbed + marcador isLive na página da live, uma a uma).
const EXPANSAO2: Curated[] = [
  { code: "expansao2:peruibe:baixada-santista-ao-vivo-giro-de-cameras-per", name: "Baixada Santista ao vivo — giro de câmeras (Peruíbe e região)", city: "Peruíbe", uf: "SP", country: "Brasil", continent: "america-do-sul", lat: -24.318, lng: -46.995, category: "praia", streamUrl: "https://www.youtube.com/watch?v=Wy5Ag1F1_9w", streamKind: "youtube" },
  { code: "expansao2:cambuci:praca-central-de-cambuci", name: "Praça central de Cambuci", city: "Cambuci", uf: "RJ", country: "Brasil", continent: "america-do-sul", lat: -21.575, lng: -41.913, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=ERW0yoIhbDI", streamKind: "youtube" },
  { code: "expansao2:aperibe:praca-de-aperibe", name: "Praça de Aperibé", city: "Aperibé", uf: "RJ", country: "Brasil", continent: "america-do-sul", lat: -21.621, lng: -42.103, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=4VXBPoMBk8A", streamKind: "youtube" },
  { code: "expansao2:barra-do-garcas:ponte-sobre-o-rio-das-garcas", name: "Ponte sobre o Rio das Garças", city: "Barra do Garças", uf: "MT", country: "Brasil", continent: "america-do-sul", lat: -15.891, lng: -52.257, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=CplrZaeMJDk", streamKind: "youtube" },
  { code: "expansao2:florianopolis:praia-do-campeche", name: "Praia do Campeche", city: "Florianópolis", uf: "SC", country: "Brasil", continent: "america-do-sul", lat: -27.683, lng: -48.483, category: "praia", streamUrl: "https://www.youtube.com/watch?v=rdCrFl1VlUQ", streamKind: "youtube" },
  { code: "expansao2:arroio-do-silva:praia-de-arroio-do-silva", name: "Praia de Arroio do Silva", city: "Arroio do Silva", uf: "SC", country: "Brasil", continent: "america-do-sul", lat: -28.933, lng: -49.417, category: "praia", streamUrl: "https://www.youtube.com/watch?v=LJ2Y9OX_AHo", streamKind: "youtube" },
  { code: "expansao2:balneario-camboriu:praia-central-hotel-marambaia-sentido-barra-", name: "Praia Central — Hotel Marambaia, sentido Barra Sul", city: "Balneário Camboriú", uf: "SC", country: "Brasil", continent: "america-do-sul", lat: -27.006, lng: -48.601, category: "praia", streamUrl: "https://www.youtube.com/watch?v=XIo9QIA2Kmw", streamKind: "youtube" },
  { code: "expansao2:ubatuba:praia-do-tenorio-canto-direito", name: "Praia do Tenório — canto direito", city: "Ubatuba", uf: "SP", country: "Brasil", continent: "america-do-sul", lat: -23.433, lng: -45.083, category: "praia", streamUrl: "https://www.youtube.com/watch?v=E3W_tfPwLPc", streamKind: "youtube" },
  { code: "expansao2:toquio:posto-cosmo-e-parque-toneri-adachi", name: "Posto Cosmo e Parque Toneri — Adachi", city: "Tóquio", country: "Japão", continent: "asia", lat: 35.79, lng: 139.78, category: "posto", streamUrl: "https://www.youtube.com/watch?v=KOZD88I7h48", streamKind: "youtube" },
  { code: "expansao2:clearwater:the-edge-hotel-clearwater-beach", name: "The Edge Hotel — Clearwater Beach", city: "Clearwater", country: "Estados Unidos", continent: "america-do-norte", lat: 27.978, lng: -82.827, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=V7sUbjD_e3I", streamKind: "youtube" },
  { code: "expansao2:puerto-morelos:grand-residences-riviera-cancun", name: "Grand Residences Riviera Cancún", city: "Puerto Morelos", country: "México", continent: "america-do-norte", lat: 20.85, lng: -86.876, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=fQJRrJkDKo8", streamKind: "youtube" },
  { code: "expansao2:rodes:elysium-resort-praia-de-kallithea", name: "Elysium Resort — praia de Kallithea", city: "Rodes", country: "Grécia", continent: "europa", lat: 36.383, lng: 28.24, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=kOzNBWZlfHk", streamKind: "youtube" },
  { code: "expansao2:cancun:live-aqua-zona-hoteleira-de-cancun", name: "Live Aqua — Zona Hoteleira de Cancún", city: "Cancún", country: "México", continent: "america-do-norte", lat: 21.09, lng: -86.768, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=EQgngcJjApk", streamKind: "youtube" },
  { code: "expansao2:weehawken:sheraton-lincoln-harbor-skyline-de-manhattan", name: "Sheraton Lincoln Harbor — skyline de Manhattan", city: "Weehawken", country: "Estados Unidos", continent: "america-do-norte", lat: 40.768, lng: -74.023, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=vYedsV6r2l0", streamKind: "youtube" },
  { code: "expansao2:nova-york:coney-island-luna-park", name: "Coney Island — Luna Park", city: "Nova York", country: "Estados Unidos", continent: "america-do-norte", lat: 40.574, lng: -73.978, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=H67j7H-7QD0", streamKind: "youtube" },
  { code: "expansao2:arnolds-park:lago-spirit-lake-praia-de-arnolds-park", name: "Lago Spirit Lake — praia de Arnolds Park", city: "Arnolds Park", country: "Estados Unidos", continent: "america-do-norte", lat: 43.365, lng: -95.133, category: "praia", streamUrl: "https://www.youtube.com/watch?v=WHve7zk9jds", streamKind: "youtube" },
  { code: "expansao2:tregastel:hotel-de-la-mer-costa-de-granito-rosa", name: "Hôtel de la Mer — Costa de Granito Rosa", city: "Trégastel", country: "França", continent: "europa", lat: 48.829, lng: -3.513, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=hQUtSXm1LAw", streamKind: "youtube" },
  { code: "expansao2:southampton:terminal-de-cruzeiros-de-southampton", name: "Terminal de cruzeiros de Southampton", city: "Southampton", country: "Reino Unido", continent: "europa", lat: 50.896, lng: -1.41, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=WxdeHH9T7Yk", streamKind: "youtube" },
  { code: "expansao2:onguma:onguma-the-fort-bebedouro", name: "Onguma The Fort — bebedouro", city: "Onguma", country: "Namíbia", continent: "africa", lat: -18.77, lng: 17.05, category: "animal", streamUrl: "https://www.youtube.com/watch?v=yuIm1V7Ne7I", streamKind: "youtube" },
  { code: "expansao2:ol-pejeta:porini-rhino-camp-ol-pejeta", name: "Porini Rhino Camp — Ol Pejeta", city: "Ol Pejeta", country: "Quênia", continent: "africa", lat: 0.02, lng: 36.93, category: "animal", streamUrl: "https://www.youtube.com/watch?v=5dhmXmUD1ZE", streamKind: "youtube" },
  { code: "expansao2:semboku:distrito-samurai-de-kakunodate", name: "Distrito samurai de Kakunodate", city: "Semboku", country: "Japão", continent: "asia", lat: 39.596, lng: 140.564, category: "rua", streamUrl: "https://www.youtube.com/watch?v=NqMCWu_4QLY", streamKind: "youtube" },
  { code: "expansao2:kawagoe:rua-ichibangai", name: "Rua Ichibangai", city: "Kawagoe", country: "Japão", continent: "asia", lat: 35.923, lng: 139.483, category: "rua", streamUrl: "https://www.youtube.com/watch?v=rS5Iu49mitQ", streamKind: "youtube" },
  { code: "expansao2:toquio:akihabara-chuo-dori", name: "Akihabara — Chūō-dori", city: "Tóquio", country: "Japão", continent: "asia", lat: 35.698, lng: 139.773, category: "rua", streamUrl: "https://www.youtube.com/watch?v=dntwcO81mX4", streamKind: "youtube" },
  { code: "expansao2:naha:kokusai-dori", name: "Kokusai-dori", city: "Naha", country: "Japão", continent: "asia", lat: 26.215, lng: 127.679, category: "rua", streamUrl: "https://www.youtube.com/watch?v=ZBBezhwzCzY", streamKind: "youtube" },
  { code: "expansao2:kyoto:bosque-de-bambu-de-arashiyama", name: "Bosque de bambu de Arashiyama", city: "Kyoto", country: "Japão", continent: "asia", lat: 35.017, lng: 135.671, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=JLlY6Cg17cc", streamKind: "youtube" },
  { code: "expansao2:kanazawa:jardim-kenrokuen", name: "Jardim Kenrokuen", city: "Kanazawa", country: "Japão", continent: "asia", lat: 36.562, lng: 136.662, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=ZpzNv_hNxPE", streamKind: "youtube" },
  { code: "expansao2:mackay:harbour-beach", name: "Harbour Beach", city: "Mackay", country: "Austrália", continent: "oceania", lat: -21.112, lng: 149.217, category: "praia", streamUrl: "https://www.youtube.com/watch?v=_x6FKG24-IM", streamKind: "youtube" },
  { code: "expansao2:auckland:porto-de-waitemata-beach-haven", name: "Porto de Waitematā — Beach Haven", city: "Auckland", country: "Nova Zelândia", continent: "oceania", lat: -36.785, lng: 174.682, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=fDTsDH7-lkc", streamKind: "youtube" },
  { code: "expansao2:mount-martha:mount-martha-yacht-club", name: "Mount Martha Yacht Club", city: "Mount Martha", country: "Austrália", continent: "oceania", lat: -38.27, lng: 145.005, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=n7PAMWMMC2o", streamKind: "youtube" },
  { code: "expansao2:burnie:centro-de-pinguins-de-burnie", name: "Centro de Pinguins de Burnie", city: "Burnie", country: "Austrália", continent: "oceania", lat: -41.056, lng: 145.91, category: "animal", streamUrl: "https://www.youtube.com/watch?v=xtbpVRKCEsY", streamKind: "youtube" },
  { code: "expansao2:sydney:skyline-de-sydney-opera-e-harbour-bridge", name: "Skyline de Sydney — Ópera e Harbour Bridge", city: "Sydney", country: "Austrália", continent: "oceania", lat: -33.857, lng: 151.215, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=bgez25cDsFo", streamKind: "youtube" },
  { code: "expansao2:launceston:bacia-do-tamar", name: "Bacia do Tamar", city: "Launceston", country: "Austrália", continent: "oceania", lat: -41.433, lng: 147.135, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=o7QHuvi0kdY", streamKind: "youtube" },
  { code: "expansao2:gengda:centro-de-pandas-de-shenshuping", name: "Centro de Pandas de Shenshuping", city: "Gengda", country: "China", continent: "asia", lat: 30.9, lng: 103.2, category: "animal", streamUrl: "https://www.youtube.com/watch?v=BsZEOvS3qTM", streamKind: "youtube" },
  { code: "expansao2:millbrook:pandas-vermelhos-do-trevor-zoo", name: "Pandas-vermelhos do Trevor Zoo", city: "Millbrook", country: "Estados Unidos", continent: "america-do-norte", lat: 41.785, lng: -73.69, category: "animal", streamUrl: "https://www.youtube.com/watch?v=dkFYrv1NFPg", streamKind: "youtube" },
  { code: "expansao2:nanaimo:porto-de-nanaimo", name: "Porto de Nanaimo", city: "Nanaimo", country: "Canadá", continent: "america-do-norte", lat: 49.166, lng: -123.936, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=q0tSrSt80jg", streamKind: "youtube" },
  { code: "expansao2:bod:porto-de-bod", name: "Porto de Bodø", city: "Bodø", country: "Noruega", continent: "europa", lat: 67.284, lng: 14.383, category: "empresa", streamUrl: "https://www.youtube.com/watch?v=04jMCyigPQM", streamKind: "youtube" },
  { code: "expansao2:grindavik:grindavik-e-campos-de-lava", name: "Grindavík e campos de lava", city: "Grindavík", country: "Islândia", continent: "europa", lat: 63.843, lng: -22.433, category: "natureza", streamUrl: "https://www.youtube.com/watch?v=kXD4A9uFHcg", streamKind: "youtube" },
  { code: "expansao2:mehamn:vila-pesqueira-de-mehamn", name: "Vila pesqueira de Mehamn", city: "Mehamn", country: "Noruega", continent: "europa", lat: 71.033, lng: 27.85, category: "cidade", streamUrl: "https://www.youtube.com/watch?v=2D8hhRDEzwY", streamKind: "youtube" },
  { code: "expansao2:marathokampos:hotel-amfilissos-praia-de-balos-samos", name: "Hotel Amfilissos — praia de Balos, Samos", city: "Marathokampos", country: "Grécia", continent: "europa", lat: 37.71, lng: 26.7, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=FJikTsEOgvc", streamKind: "youtube" },
  { code: "expansao2:jesolo:park-hotel-brasilia-praia-de-jesolo", name: "Park Hotel Brasilia — praia de Jesolo", city: "Jesolo", country: "Itália", continent: "europa", lat: 45.505, lng: 12.64, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=vK6AtkTojz0", streamKind: "youtube" },
  { code: "expansao2:jesolo:hotel-termini-lido-de-jesolo", name: "Hotel Termini — Lido de Jesolo", city: "Jesolo", country: "Itália", continent: "europa", lat: 45.5, lng: 12.63, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=JFpV_LBgK3M", streamKind: "youtube" },
  { code: "expansao2:rosolina-mare:rosapineta-sud-beach-resort", name: "Rosapineta Sud Beach Resort", city: "Rosolina Mare", country: "Itália", continent: "europa", lat: 45.116, lng: 12.32, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=ZZGnUkyVQIY", streamKind: "youtube" },
  { code: "expansao2:york:anchorage-inn-long-sands-beach", name: "Anchorage Inn — Long Sands Beach", city: "York", country: "Estados Unidos", continent: "america-do-norte", lat: 43.166, lng: -70.613, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=JhzmoVE_Xag", streamKind: "youtube" },
  { code: "expansao2:surfside-beach:surfside-beach-oceanfront-hotel", name: "Surfside Beach Oceanfront Hotel", city: "Surfside Beach", country: "Estados Unidos", continent: "america-do-norte", lat: 33.605, lng: -78.97, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=EaYwBsJERv0", streamKind: "youtube" },
  { code: "expansao2:fort-myers-beach:pink-shell-resort-fort-myers-beach", name: "Pink Shell Resort — Fort Myers Beach", city: "Fort Myers Beach", country: "Estados Unidos", continent: "america-do-norte", lat: 26.478, lng: -81.96, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=uK-eZz0w-go", streamKind: "youtube" },
  { code: "expansao2:puerto-vallarta:grand-park-royal-vallarta", name: "Grand Park Royal Vallarta", city: "Puerto Vallarta", country: "México", continent: "america-do-norte", lat: 20.68, lng: -105.24, category: "hotel", streamUrl: "https://www.youtube.com/watch?v=duccREgWTx4", streamKind: "youtube" },
];

const CURATED: Curated[] = [...REGIONAL, ...WORLD, ...EXPANSAO, ...EXPANSAO2];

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
