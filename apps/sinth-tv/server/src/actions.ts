// Sinth TV — canais brasileiros gratuitos que tocam DENTRO da tela:
// HLS público (.m3u8 https com CORS) ou live oficial do YouTube com embed
// liberado. Nenhum canal é link externo; quem não toca embutido não entra.
// A grade é curada (sem TV paga retransmitida) e refreshChannels reverifica
// cada stream e resolve o live atual dos canais do YouTube.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";

type Category = "abertos" | "filmes" | "jornais" | "esportes" | "desenhos" | "documentarios" | "musica" | "religiosos";

interface ChannelDef {
  slug: string;
  name: string;
  category: Category;
  kind: "hls" | "youtube";
  description: string;
  streamUrl?: string;
  iptvName?: string;
  youtubeHandle?: string;
}

const CATALOG: ChannelDef[] = [
  // ---- Canais abertos ----
  { slug: "tv-brasil", name: "TV Brasil", category: "abertos", kind: "youtube", youtubeHandle: "TVBrasil", description: "Emissora pública da EBC: jornalismo, cultura, esporte e infantil." },
  { slug: "sbt", name: "SBT", category: "abertos", kind: "hls", iptvName: "SBT Nacional (1080p)", streamUrl: "https://cdn.live.br1.jmvstream.com/w/LVW-10801/LVW10801_Xvg4R0u57n/chunklist.m3u8", description: "Sinal nacional do SBT ao vivo." },
  { slug: "record", name: "Record", category: "abertos", kind: "hls", iptvName: "RecordTV Sao Paulo (720p)", streamUrl: "https://cdn-6.nxplay.com.br/RECORD_SP/index.m3u8", description: "Record São Paulo ao vivo: jornalismo, novelas e entretenimento." },
  { slug: "redetv", name: "RedeTV!", category: "abertos", kind: "hls", iptvName: "Rede TV! Mais (720p)", streamUrl: "https://cdn.live.br1.jmvstream.com/webtv/AVJ-15235/playlist/playlist.m3u8", description: "RedeTV! ao vivo pela internet." },
  { slug: "rede-brasil", name: "Rede Brasil", category: "abertos", kind: "hls", iptvName: "Rede Brasil (1080p)", streamUrl: "https://redebrasil.nuvemplay.live/hls/stream.m3u8", description: "Filmes, séries clássicas e variedades." },
  { slug: "tv-a-critica", name: "TV A Crítica", category: "abertos", kind: "hls", iptvName: "TV A Critica (1080p)", streamUrl: "https://cdn.live.br1.jmvstream.com/w/LVW-20715/LVW20715_50E3x2MCm2/playlist.m3u8", description: "Emissora amazonense: jornalismo e entretenimento regional." },
  { slug: "amazon-sat", name: "Amazon Sat", category: "abertos", kind: "hls", iptvName: "Amazon Sat (1080p)", streamUrl: "https://amazonsat.brasilstream.com.br/hls/amazonsat/index.m3u8", description: "Programação da Amazônia para todo o Brasil." },
  { slug: "rede-ngt", name: "Rede NGT", category: "abertos", kind: "hls", iptvName: "Rede NGT (1080p)", streamUrl: "https://isaocorp.cloudecast.com/ngt/index.m3u8", description: "Entretenimento, jornalismo e variedades." },
  { slug: "rede-meio-norte", name: "Rede Meio Norte", category: "abertos", kind: "hls", iptvName: "Rede Meio Norte (720p)", streamUrl: "https://maystreaming.cloudecast.com/redemeio/index.m3u8", description: "Emissora piauiense com jornalismo e variedades." },
  { slug: "tv-arapuan", name: "TV Arapuan", category: "abertos", kind: "hls", iptvName: "TV Arapuan (720p)", streamUrl: "https://5b7f3c45ab7c2.streamlock.net/arapuan/ngrp:arapuan_all/playlist.m3u8", description: "Emissora paraibana ao vivo." },
  { slug: "rba-tv", name: "RBA TV", category: "abertos", kind: "hls", iptvName: "RBATV (720p)", streamUrl: "https://cdn.live.br1.jmvstream.com/w/LVW-15748/LVW15748_Yed7yzLuRC/playlist.m3u8", description: "Rede Brasil Amazônia, do Pará, ao vivo." },
  { slug: "tv-cidade-verde", name: "TV Cidade Verde", category: "abertos", kind: "hls", iptvName: "TV Cidade Verde Cuiaba", streamUrl: "https://televisaocidadeverde.brasilstream.com.br/hls/televisaocidadeverde/index.m3u8", description: "Emissora de Cuiabá ao vivo." },
  { slug: "tv-vila-real", name: "TV Vila Real", category: "abertos", kind: "hls", iptvName: "TV Vila Real (720p)", streamUrl: "https://cdn.jmvstream.com/w/LVW-10841/LVW10841_mT77z9o2cP/playlist.m3u8", description: "Emissora mato-grossense ao vivo." },
  { slug: "redetv-parana", name: "RedeTV! Paraná", category: "abertos", kind: "hls", iptvName: "RedeTV! Parana (1080p)", streamUrl: "https://tv01.zas.media:1936/redetvparana/redetvparana/playlist.m3u8", description: "RedeTV! no Paraná ao vivo." },
  { slug: "tv-petropolis", name: "TV Petrópolis", category: "abertos", kind: "hls", iptvName: "TV Petropolis (720p)", streamUrl: "https://video02.logicahost.com.br/tvpetropolis/tvpetropolis/playlist.m3u8", description: "TV de Petrópolis (RJ) ao vivo." },
  { slug: "tv-guarapari", name: "TV Guarapari", category: "abertos", kind: "hls", iptvName: "TV Guarapari (720p)", streamUrl: "https://video.welltecnologia.com.br/tvguarapari/tvguarapari/playlist.m3u8", description: "TV de Guarapari (ES) ao vivo." },
  { slug: "tv-passo-fundo", name: "TV Passo Fundo", category: "abertos", kind: "hls", iptvName: "TV Passo Fundo (720p)", streamUrl: "https://5a57bda70564a.streamlock.net/tvpasso/tvpasso.sdp/playlist.m3u8", description: "TV de Passo Fundo (RS) ao vivo." },
  { slug: "tv-marajoara", name: "TV Marajoara", category: "abertos", kind: "hls", iptvName: "TV Marajoara (720p)", streamUrl: "https://tv02.zas.media:1936/tvmarajoara/tvmarajoara/playlist.m3u8", description: "Emissora paraense ao vivo." },
  { slug: "tv-difusao", name: "TV Difusão", category: "abertos", kind: "hls", iptvName: "TV Difusao (720p)", streamUrl: "https://tvdsoultv.acessaradios.com.br/tvdsoultv/tvdsoultv.stream/playlist.m3u8", description: "Emissora maranhense ao vivo." },
  { slug: "tv-mais-marica", name: "TV Mais Maricá", category: "abertos", kind: "hls", iptvName: "TV Mais Marica (1080p)", streamUrl: "https://5cf4a2c2512a2.streamlock.net/tvmaismarica/tvmaismarica/playlist.m3u8", description: "TV de Maricá (RJ) ao vivo." },
  { slug: "catve2", name: "CATVE", category: "abertos", kind: "hls", iptvName: "Catve2 (720p)", streamUrl: "https://5b33b873179a2.streamlock.net:1443/catve2/catve2/playlist.m3u8", description: "TV de Cascavel (PR) ao vivo." },
  { slug: "tv-alianca", name: "TV Aliança Catarinense", category: "abertos", kind: "hls", iptvName: "TV Alianca Catarinense (720p)", streamUrl: "https://video01.logicahost.com.br/tvalianca/tvalianca/playlist.m3u8", description: "TV catarinense ao vivo." },
  { slug: "tv-metropole", name: "TV Metrópole", category: "abertos", kind: "hls", iptvName: "TV Metropole (720p) [Not 24/7]", streamUrl: "https://cdn-fundacao-2110.ciclano.io:1443/fundacao-2110/fundacao-2110/playlist.m3u8", description: "TV de Caucaia (CE) ao vivo." },
  { slug: "demais-tv", name: "Demais TV", category: "abertos", kind: "hls", iptvName: "Demais TV (720p)", streamUrl: "https://stmv1.samcast.com.br/demaistv6503/demaistv6503/playlist.m3u8", description: "Variedades e entretenimento ao vivo." },
  { slug: "sou-tv", name: "SOU TV", category: "abertos", kind: "hls", iptvName: "SOU TV (720p)", streamUrl: "https://video10.logicahost.com.br/soutv/soutv/playlist.m3u8", description: "Variedades ao vivo." },
  { slug: "adesso-tv", name: "Adesso TV", category: "abertos", kind: "hls", iptvName: "Adesso TV (720p)", streamUrl: "https://cdn.jmvstream.com/w/LVW-9715/LVW9715_12B26T62tm/playlist.m3u8", description: "Variedades e entretenimento ao vivo." },
  { slug: "dia-tv", name: "DiaTV", category: "abertos", kind: "youtube", youtubeHandle: "DiaTV", description: "Entretenimento e variedades ao vivo 24h." },
  { slug: "rtp-mundo", name: "RTP Mundo", category: "abertos", kind: "hls", iptvName: "RTP Mundo (576p)", streamUrl: "https://n-5-2.eu.cdn-redge.media/livehls/oeu/mt/live/rtp_internacional/live.livx/playlist.m3u8", description: "Canal internacional da RTP (Portugal) ao vivo." },
  { slug: "porto-canal", name: "Porto Canal", category: "abertos", kind: "hls", iptvName: "Porto Canal (720p)", streamUrl: "https://pull-live-156-1.global.ssl.fastly.net/pc5865dc25400thmb-ea6bf03b14fa318f7133/smil:pc1-jhrgyuoqe5865db-68tkgb14fa318f7133f03.smil/playlist.m3u8", description: "Canal do Porto (Portugal) ao vivo." },
  { slug: "ecotv-mocambique", name: "EcoTV Moçambique", category: "abertos", kind: "hls", iptvName: "EcoTV (1080i)", streamUrl: "https://streaming.ecotv.co.mz/hls/index.m3u8", description: "Emissora moçambicana em português ao vivo." },
  { slug: "tv-zimbo", name: "TV Zimbo", category: "abertos", kind: "hls", iptvName: "TV Zimbo (1080p)", streamUrl: "https://sgn-cdn-video.vods2africa.com/Tv-Zimbo/index.fmp4.m3u8", description: "Emissora angolana em português ao vivo." },
  // ---- Filmes ----
  { slug: "cindie-tv", name: "CiND!E TV", category: "filmes", kind: "hls", iptvName: "CINDIE TV (1080p)", streamUrl: "https://cc-hqw8u5r1nshjc.akamaized.net/scheduler/scheduleMaster/352.m3u8", description: "Cinema gratuito 24h: ação, comédia, drama e aventura." },
  { slug: "mytime-movie", name: "MyTime Movie Network", category: "filmes", kind: "hls", iptvName: "MyTime Movie Network (720p)", streamUrl: "https://appletree-mytime-samsungbrazil.amagi.tv/playlist.m3u8", description: "Filmes dublados 24h, de graça." },
  { slug: "wedotv-amor", name: "wedotv Amor", category: "filmes", kind: "hls", iptvName: "wedotv Amor (1080p)", streamUrl: "https://amg00735-videosolutions-amg00735c15-wedotv-eu-1915.playouts.now.amagi.tv/playlist/amg00735-videosolutionsagfast-wedoamor-wedotveu/playlist.m3u8", description: "Filmes de romance 24h em português." },
  { slug: "kuriakos-cine", name: "Kuriakos Cine", category: "filmes", kind: "hls", iptvName: "Kuriakos Cine (1080p)", streamUrl: "https://w2.manasat.com/kcine/smil:kcine.smil/playlist.m3u8", description: "Filmes para toda a família." },
  { slug: "awtv-classicos", name: "AWTV Clássicos", category: "filmes", kind: "hls", iptvName: "AWTV (1080p) [Geo-blocked]", streamUrl: "https://awtv.nuvemplay.live/hls/stream.m3u8", description: "Séries e filmes clássicos 24h." },
  { slug: "gospel-movie", name: "Gospel Movie TV", category: "filmes", kind: "hls", iptvName: "Gospel Movie TV (360p)", streamUrl: "https://stmv1.srvif.com/gospelf/gospelf/playlist.m3u8", description: "Filmes cristãos 24h." },
  { slug: "mr-bean", name: "Mr. Bean", category: "filmes", kind: "hls", streamUrl: "https://amg00627-amg00627c39-samsung-gb-5569.playouts.now.amagi.tv/playlist.m3u8", description: "Comédia do Mr. Bean 24h, sem diálogos." },
  // ---- Jornais ----
  { slug: "cnn-brasil", name: "CNN Brasil", category: "jornais", kind: "youtube", youtubeHandle: "CNNBrasil", description: "Notícias do Brasil e do mundo, ao vivo 24h." },
  { slug: "jovem-pan-news", name: "Jovem Pan News", category: "jornais", kind: "youtube", youtubeHandle: "JovemPanNews", description: "Jornalismo e debate ao vivo." },
  { slug: "record-news", name: "Record News", category: "jornais", kind: "youtube", youtubeHandle: "RecordNews", description: "Canal de notícias 24h da Record." },
  { slug: "sbt-news", name: "SBT News", category: "jornais", kind: "hls", iptvName: "SBT News (720p)", streamUrl: "https://dai.google.com/linear/hls/event/1XSOdtQ0SH2G8OEmEfGgjQ/master.m3u8", description: "Jornalismo do SBT ao vivo." },
  { slug: "times-brasil", name: "Times Brasil", category: "jornais", kind: "hls", iptvName: "Times Brasil (720p)", streamUrl: "https://ssai2-ads.api.leiniao.com/global-adinsertion-api/hls/live/v2/21fdb6dd7491406bba86497a24390a25/playlist.m3u8", description: "Negócios, economia e notícias (licenciado CNBC)." },
  { slug: "veja-mais", name: "VEJA+ TV", category: "jornais", kind: "hls", iptvName: "VEJA+ TV (1080p)", streamUrl: "https://gpa-vja.otteravision.com/gpa/vja/vja.m3u8", description: "Jornalismo e entrevistas da VEJA." },
  { slug: "aratu-on", name: "Aratu On", category: "jornais", kind: "hls", iptvName: "Aratu On (1080p)", streamUrl: "https://cdn.live.br1.jmvstream.com/w/LVW-9359/LVW9359_XSyReL0QVf/playlist.m3u8", description: "Notícias da Bahia ao vivo." },
  { slug: "uol", name: "UOL", category: "jornais", kind: "youtube", youtubeHandle: "UOL", description: "UOL News e entrevistas ao vivo." },
  { slug: "tv-camara", name: "TV Câmara", category: "jornais", kind: "hls", iptvName: "TV Camara (1080p)", streamUrl: "https://stream3.camara.gov.br/tv1/manifest.m3u8", description: "Sessões e jornalismo da Câmara dos Deputados." },
  { slug: "tv-senado", name: "TV Senado", category: "jornais", kind: "youtube", youtubeHandle: "TVSenado", description: "Plenário, comissões e jornalismo do Senado." },
  { slug: "canal-gov", name: "Canal Gov", category: "jornais", kind: "youtube", youtubeHandle: "CanalGov", description: "Canal oficial do Governo Federal, ao vivo." },
  { slug: "band-jornalismo", name: "Band Jornalismo", category: "jornais", kind: "youtube", youtubeHandle: "BandJornalismo", description: "Jornalismo da Band ao vivo." },
  { slug: "plena-tv", name: "Plena TV", category: "jornais", kind: "hls", iptvName: "Plena TV (720p)", streamUrl: "https://cdn.jmvstream.com/w/LVW-9591/LVW9591_PmXtgATnaS/playlist.m3u8", description: "Notícias e entrevistas ao vivo." },
  { slug: "canal-38", name: "Canal 38", category: "jornais", kind: "hls", iptvName: "Canal 38 (720p)", streamUrl: "https://cdn.jmvstream.com/w/LVW-8503/LVW8503_d0V5oduFlK/playlist.m3u8", description: "Notícias regionais ao vivo." },
  { slug: "j3-news", name: "J3 News", category: "jornais", kind: "hls", iptvName: "J3NEWS TV", streamUrl: "https://video01.brascast.com/d92ebb4f/d92ebb4f/playlist.m3u8", description: "Jornalismo ao vivo." },
  { slug: "tcm-10", name: "TCM 10", category: "jornais", kind: "hls", iptvName: "TCM 10 HD (1080p)", streamUrl: "https://live.tcm10.com.br/tcm10hd/stream.m3u8", description: "Notícias de Mossoró (RN) ao vivo." },
  { slug: "tv-brusque", name: "TV Brusque", category: "jornais", kind: "hls", iptvName: "TV Brusque (720p)", streamUrl: "https://5ad482a77183d.streamlock.net/rodrigotvbrusque.com.br/5d880199c902eb4a1e8df00d/playlist.m3u8", description: "Notícias de Brusque (SC) ao vivo." },
  { slug: "o-dia-tv", name: "O Dia TV", category: "jornais", kind: "hls", iptvName: "O Dia TV (450p)", streamUrl: "https://6836041ea1117.streamlock.net/tvodia/tvodia/playlist.m3u8", description: "Jornal O Dia (RJ) ao vivo." },
  { slug: "stz-tv", name: "STZ TV", category: "jornais", kind: "hls", iptvName: "STZ TV (1080p)", streamUrl: "https://cdn.live.br1.jmvstream.com/webtv/AVJ-12952/playlist/playlist.m3u8", description: "Cultura e notícias ao vivo." },
  { slug: "tv-zoom", name: "TV Zoom", category: "jornais", kind: "hls", iptvName: "TV Zoom (720p)", streamUrl: "https://cdn.jmvstream.com/w/LVW-9730/LVW9730_LmUwslM8jt/playlist.m3u8", description: "Notícias e entretenimento ao vivo." },
  // ---- Esportes ----
  { slug: "red-bull-tv", name: "Red Bull TV", category: "esportes", kind: "hls", iptvName: "Red Bull TV BR (1080p)", streamUrl: "https://d03ae6b5c6724c24867e97a3dc04934a.mediatailor.us-west-2.amazonaws.com/v1/master/ba62fe743df0fe93366eba3a257d792884136c7f/LINEAR-1026-WORBBRPTFAST-WHALETVPLUS/1026/hls/master/playlist.m3u8", description: "Esportes radicais, aventura e documentários esportivos." },
  { slug: "fifa-plus", name: "FIFA+ Português", category: "esportes", kind: "hls", iptvName: "FIFA+ Portuguese (720p)", streamUrl: "https://e3be9ac5.wurl.com/master/f36d25e7e52f1ba8d7e56eb859c636563214f541/TEctYnJfRklGQVBsdXNQb3J0dWd1ZXNlX0hMUw/playlist.m3u8", description: "Futebol, histórias de Copas e bastidores, em português." },
  { slug: "ge-tv", name: "ge tv", category: "esportes", kind: "youtube", youtubeHandle: "getv", description: "Futebol e esporte ao vivo do Globo Esporte." },
  { slug: "tnt-sports", name: "TNT Sports Brasil", category: "esportes", kind: "youtube", youtubeHandle: "tntsportsbr", description: "Debate esportivo e transmissões ao vivo." },
  { slug: "cazetv", name: "CazéTV", category: "esportes", kind: "youtube", youtubeHandle: "CazeTV", description: "Futebol e esporte ao vivo nos dias de jogo." },
  { slug: "espn-brasil", name: "ESPN Brasil", category: "esportes", kind: "youtube", youtubeHandle: "ESPNBrasil", description: "Debate esportivo oficial ao vivo." },
  // ---- Desenhos ----
  { slug: "cultura-fast", name: "TV Cultura", category: "desenhos", kind: "hls", iptvName: "Cultura Fast (720p)", streamUrl: "https://fpa-gateway.tvcultura.com.br:8181/memfs/606caef0-a290-413d-9f1f-8fcdb3a73831.m3u8", description: "Canal FAST da TV Cultura: infantil, cultura e educação." },
  { slug: "kuriakos-kids", name: "Kuriakos Kids", category: "desenhos", kind: "hls", iptvName: "Kuriakos Kids (1080p)", streamUrl: "https://w2.manasat.com/kkids/smil:kkids.smil/playlist.m3u8", description: "Desenhos e programação infantil cristã." },
  { slug: "loading-tv", name: "Loading TV", category: "desenhos", kind: "hls", iptvName: "Loading (720p)", streamUrl: "https://stmv1.srvif.com/loadingtv/loadingtv/playlist.m3u8", description: "Animes, desenhos e cultura geek ao vivo." },
  { slug: "mr-bean-animado", name: "Mr. Bean Animado", category: "desenhos", kind: "hls", streamUrl: "https://amg00627-amg00627c23-samsung-au-4110.playouts.now.amagi.tv/playlist.m3u8", description: "Desenho do Mr. Bean 24h, sem diálogos." },
  { slug: "pocoyo-brasil", name: "Pocoyo Brasil", category: "desenhos", kind: "youtube", youtubeHandle: "PocoyoBrasil", description: "Pocoyo em português ao vivo." },
  { slug: "tres-palavrinhas", name: "3 Palavrinhas", category: "desenhos", kind: "youtube", youtubeHandle: "3Palavrinhas", description: "Músicas e desenhos infantis cristãos ao vivo." },
  { slug: "gospel-cartoon", name: "Gospel Cartoon", category: "desenhos", kind: "hls", iptvName: "Gospel Cartoon (360p)", streamUrl: "https://stmv1.srvif.com/gospelcartoon/gospelcartoon/playlist.m3u8", description: "Desenhos infantis cristãos 24h." },
  // ---- Documentários ----
  { slug: "bem-mais-tv", name: "Bem Mais TV", category: "documentarios", kind: "hls", iptvName: "Bem Mais TV (1080p)", streamUrl: "https://video09.logicahost.com.br/bemmaistv01/bemmaistv01/playlist.m3u8", description: "Cultura, educação e documentários." },
  { slug: "rede-minas", name: "Rede Minas", category: "documentarios", kind: "hls", iptvName: "Rede Minas (720p)", streamUrl: "https://8hzcavccys.zoeweb.tv/redeminas/ngrp:redeminas_all/playlist.m3u8", description: "TV pública mineira: cultura, documentários e jornalismo." },
  { slug: "tve-rs", name: "TVE RS", category: "documentarios", kind: "hls", iptvName: "TVE RS (1080p)", streamUrl: "https://streaming.procergs.com.br:8443/tve/stve/playlist.m3u8", description: "TV pública gaúcha: cultura e educação." },
  { slug: "tv-ufop", name: "TV UFOP", category: "documentarios", kind: "hls", iptvName: "TV UFOP (1080p)", streamUrl: "https://app.tvufop.com.br/hls/tvufop.m3u8", description: "Universidade Federal de Ouro Preto: ciência e cultura." },
  { slug: "petlovers", name: "Petlovers TV", category: "documentarios", kind: "hls", iptvName: "Petlovers TV (720p)", streamUrl: "https://video04.logicahost.com.br/petloverstv/petloverstv/playlist.m3u8", description: "Animais, natureza e vida pet." },
  { slug: "canal-rural", name: "Canal Rural", category: "documentarios", kind: "youtube", youtubeHandle: "CanalRural", description: "Agro, campo e natureza ao vivo." },
  { slug: "manual-do-mundo", name: "Manual do Mundo", category: "documentarios", kind: "youtube", youtubeHandle: "manualdomundo", description: "Ciência, curiosidades e documentários ao vivo." },
  { slug: "canal-fdr", name: "Canal FDR", category: "documentarios", kind: "hls", iptvName: "Canal FDR (1080p)", streamUrl: "https://v-us-01.wisestream.io/memfs/e4ade538-7924-4359-81ef-b9d4dd229e91.m3u8", description: "Educação e documentários ao vivo." },
  { slug: "istv", name: "ISTV", category: "documentarios", kind: "hls", iptvName: "ISTV (720p) [Not 24/7]", streamUrl: "https://stmv1.srvstm.com/sistema7933/sistema7933/playlist.m3u8", description: "TV educativa ao vivo." },
  { slug: "unisul-tv", name: "Unisul TV", category: "documentarios", kind: "hls", iptvName: "Unisul TV (720p)", streamUrl: "https://sitetv.brasilstream.com.br/hls/sitetv/index.m3u8?token=", description: "TV universitária catarinense: cultura e educação." },
  { slug: "tv-life-america", name: "TV Life America", category: "documentarios", kind: "hls", iptvName: "TV Life America (720p)", streamUrl: "https://streaming.cloudecast.com/hls/tvlifeamerica/index.m3u8", description: "Cultura e documentários ao vivo." },
  // ---- Música ----
  { slug: "trace-brazuca", name: "Trace Brazuca", category: "musica", kind: "hls", iptvName: "Trace Brazuca HD (1080p)", streamUrl: "https://cdn-uw2-prod.tsv2.amagi.tv/linear/amg01131-tracetv-tracebrazuca-samsungbr/playlist.m3u8", description: "Clipes de música brasileira 24h." },
  { slug: "kpoptv-play", name: "KpopTV Play", category: "musica", kind: "hls", iptvName: "KpopTV Play (720p)", streamUrl: "https://live.kpoptv.top/cdn/index.m3u8", description: "K-pop e cultura coreana ao vivo." },
  { slug: "on-fm", name: "ON FM", category: "musica", kind: "hls", iptvName: "ON FM (720p)", streamUrl: "https://5ce9406b73c33.streamlock.net/ONFM/livestream/playlist.m3u8", description: "Música e rádio ao vivo em vídeo." },
  { slug: "muzangala-tv", name: "Muzangala TV", category: "musica", kind: "hls", iptvName: "Muzangala TV (1080p)", streamUrl: "https://5cf4a2c2512a2.streamlock.net/tvmuzangala/tvmuzangala/playlist.m3u8", description: "Música angolana em português ao vivo." },
  { slug: "tv-cidade-musica", name: "TV Cidade", category: "musica", kind: "hls", iptvName: "TV Cidade", streamUrl: "https://stmv1.srvif.com/tvcidade/tvcidade/playlist.m3u8", description: "Clipes e música ao vivo." },
  // ---- Religiosos ----
  { slug: "tv-aparecida", name: "TV Aparecida", category: "religiosos", kind: "youtube", youtubeHandle: "TVAparecida", description: "Santuário Nacional de Aparecida ao vivo." },
  { slug: "cancao-nova", name: "Canção Nova", category: "religiosos", kind: "youtube", youtubeHandle: "cancaonova", description: "Programação católica ao vivo." },
  { slug: "boas-novas", name: "Boas Novas", category: "religiosos", kind: "hls", iptvName: "Boas Novas (1080p)", streamUrl: "https://cdn.jmvstream.com/w/LVW-9375/LVW9375_6i0wPBCHYc/playlist.m3u8", description: "Rede Boas Novas ao vivo." },
  { slug: "rede-gospel", name: "Rede Gospel", category: "religiosos", kind: "hls", iptvName: "Rede Gospel (1080p)", streamUrl: "https://cdn.live.br1.jmvstream.com/w/LVW-8719/LVW8719_AcLVAxWy5J/playlist.m3u8", description: "Programação gospel ao vivo." },
  { slug: "plenitude-tv", name: "Plenitude TV", category: "religiosos", kind: "hls", iptvName: "Plenitude TV (1080p)", streamUrl: "https://strv.painelvox.top/plenitude/plenitude/playlist.m3u8", description: "Cultos e programação cristã." },
  { slug: "rit-tv", name: "RIT TV", category: "religiosos", kind: "hls", iptvName: "RIT TV (1080p)", streamUrl: "https://acesso.ecast.site:3648/live/ritlive.m3u8", description: "Rede Internacional de Televisão ao vivo." },
  { slug: "tv-mana-brasil", name: "TV Mana Brasil", category: "religiosos", kind: "hls", iptvName: "TV Mana Brasil (1080p)", streamUrl: "https://w1.manasat.com/tvmana-brasil/smil:tvmana-brasil.smil/playlist.m3u8", description: "Programação cristã ao vivo." },
  { slug: "fonte-tv", name: "Fonte TV", category: "religiosos", kind: "hls", iptvName: "Fonte TV", streamUrl: "https://59fb88a1b1108.streamlock.net/fonte/_definst_/fontetv/chunklist_w1224511652.m3u8", description: "Programação cristã de Goiânia." },
  { slug: "tv-universal", name: "TV Universal", category: "religiosos", kind: "hls", iptvName: "TV Universal (480p)", streamUrl: "https://644398c.ha.azioncdn.net/primary/tvuniversal_480p.sdp/playlist.m3u8", description: "Programação da Igreja Universal ao vivo." },
  { slug: "impd-tv", name: "IMPD TV", category: "religiosos", kind: "hls", iptvName: "IMPD TV Worldwide (1080p)", streamUrl: "https://igrejamundial.nuvemplay.live/hls/stream.m3u8", description: "Igreja Mundial do Poder de Deus ao vivo." },
  { slug: "kuriakos-tv", name: "Kuriakos TV", category: "religiosos", kind: "hls", iptvName: "Kuriakos TV (1080p)", streamUrl: "https://w1.manasat.com/ktv/smil:ktv.smil/playlist.m3u8", description: "Programação cristã em português ao vivo." },
  { slug: "tv-mana-1", name: "TV Mana 1", category: "religiosos", kind: "hls", iptvName: "TV Mana 1 (1080p)", streamUrl: "https://w1.manasat.com/tvmana-1/smil:tvmana-1.smil/playlist.m3u8", description: "Igreja Maná ao vivo." },
  { slug: "tv-mana-2", name: "TV Mana 2", category: "religiosos", kind: "hls", iptvName: "TV Mana 2 (1080p)", streamUrl: "https://w1.manasat.com/tvmana-2/smil:tvmana-2.smil/playlist.m3u8", description: "Igreja Maná ao vivo, segundo canal." },
  { slug: "tv-mana-mocambique", name: "TV Mana Moçambique", category: "religiosos", kind: "hls", iptvName: "TV Mana Mocambique (1080p)", streamUrl: "https://w2.manasat.com/tvmana-mz/smil:tvmana-mz.smil/playlist.m3u8", description: "Igreja Maná Moçambique ao vivo." },
  { slug: "kk-tv-angola", name: "KK TV Angola", category: "religiosos", kind: "hls", iptvName: "KK TV (1080p)", streamUrl: "https://w1.manasat.com/ktv-angola/smil:ktv-angola.smil/playlist.m3u8", description: "Programação cristã angolana ao vivo." },
  { slug: "rede-impacto-gospel", name: "Rede Impacto Gospel", category: "religiosos", kind: "hls", iptvName: "Rede Impacto Gospel TV (720p)", streamUrl: "https://radiosnet.site/hls/redeimpactogospeltv/redeimpactogospeltv.m3u8", description: "Programação gospel ao vivo." },
  { slug: "despertar-tv", name: "Despertar TV", category: "religiosos", kind: "hls", iptvName: "Despertar TV (720p)", streamUrl: "https://br.conectmy.com.br/DespertarTV/index.m3u8", description: "Programação cristã ao vivo." },
  { slug: "tv-maanaim", name: "TV Maanaim", category: "religiosos", kind: "hls", iptvName: "TV Maanaim (720p) [Not 24/7]", streamUrl: "https://cpbr.appflux.com.br:2000/hls/maranatalive1/maranatalive1.m3u8", description: "Igreja Cristã Maranata ao vivo." },
  { slug: "way-tv", name: "Way TV", category: "religiosos", kind: "hls", iptvName: "Way TV (1080p)", streamUrl: "https://wayonecloud.b-cdn.net/waytv/waytv1/playlist.m3u8", description: "Programação cristã portuguesa ao vivo." },
  { slug: "adb-tv", name: "ADB TV", category: "religiosos", kind: "hls", iptvName: "ADB TV (1080p)", streamUrl: "https://live-tv.waytv.pt/adbtv/adbtv/playlist.m3u8", description: "Assembleia de Deus (Portugal) ao vivo." },
  { slug: "tv-terceiro-anjo", name: "TV Terceiro Anjo", category: "religiosos", kind: "hls", iptvName: "TV Terceiro Anjo (360p)", streamUrl: "https://streamer1.streamhost.org/salive/GMI3anjoh/playlist.m3u8", description: "Programação adventista ao vivo." },
  // ---- Varredura 22/12/2026 (verificados ao vivo, CORS liberado) ----
  { slug: "araruna-tv", name: "Araruna TV", category: "abertos", kind: "hls", iptvName: "Araruna TV (614p)", streamUrl: "https://video05.logicahost.com.br/ararunatv/ararunatv/playlist.m3u8", description: "Emissora regional brasileira com programação geral e notícias locais." },
  { slug: "canal-25-jundiai", name: "Canal 25 Jundiaí", category: "abertos", kind: "hls", iptvName: "Canal 25 Jundiai (404p) [Not 24/7]", streamUrl: "https://stream01.msolutionbrasil.com.br/hls/canal25/live.m3u8", description: "Canal regional de Jundiaí (SP) com notícias e programação local." },
  { slug: "catve-fm", name: "Catve FM", category: "abertos", kind: "hls", iptvName: "Catve FM (720p) [Not 24/7]", streamUrl: "https://5b33b873179a2.streamlock.net:1443/radiocamera/livestream/playlist.m3u8", description: "Rádio TV da Catve, de Cascavel (PR), com estúdio ao vivo e notícias locais." },
  { slug: "com-brasil", name: "COM Brasil TV", category: "abertos", kind: "hls", iptvName: "COM Brasil (720p)", streamUrl: "https://dfr80qz435crc.cloudfront.net/EFGH/Amagi/NewCo/New_Brasil_BR/New_Brasil.m3u8", description: "Canal comunitário nacional: jornalismo, cultura, entrevistas e variedades." },
  { slug: "conecta-mais-tv", name: "Conecta Mais TV", category: "abertos", kind: "hls", iptvName: "Conecta Mais TV (720p)", streamUrl: "https://adylnet.streampool.net/10324/live/hls/Conecta/index.m3u8", description: "Canal regional brasileiro com jornalismo, entrevistas e variedades." },
  { slug: "conectv-brasil", name: "ConecTV Brasil", category: "abertos", kind: "hls", iptvName: "ConecTV Brasil (720p)", streamUrl: "https://stream01.msolutionbrasil.com.br/hls/conectv/live.m3u8", description: "Canal brasileiro de programação geral e conteúdo regional." },
  { slug: "conexao-tv", name: "Conexão TV", category: "abertos", kind: "hls", iptvName: "Conexao TV (720p)", streamUrl: "https://5a57bda70564a.streamlock.net/conexaotv/conexaotv.sdp/playlist.m3u8", description: "Emissora regional brasileira com programação geral e notícias locais." },
  { slug: "tv-brasil-oeste", name: "TV Brasil Oeste", category: "abertos", kind: "hls", iptvName: "TV Brasil Oeste (720p)", streamUrl: "https://5ad482a77183d.streamlock.net/operacaotbomt.com/operacaotbomt.com/playlist.m3u8", description: "Emissora regional do centro-oeste brasileiro com programação geral." },
  { slug: "tv-caravelas", name: "TV Caravelas", category: "abertos", kind: "hls", iptvName: "TV Caravelas (1080p)", streamUrl: "https://video09.logicahost.com.br/tvcaravelas/tvcaravelas/playlist.m3u8", description: "Emissora regional brasileira com programação geral e jornalismo local." },
  { slug: "tv-clube", name: "TV Clube", category: "abertos", kind: "hls", iptvName: "TV Clube (720p)", streamUrl: "https://5c483b9d1019c.streamlock.net/8186/8186/playlist.m3u8", description: "Emissora regional brasileira com programação geral." },
  { slug: "tv-curuca", name: "TV Curuçá", category: "abertos", kind: "hls", iptvName: "TV Curuca (360p)", streamUrl: "https://stmv1.srvif.com/tvcurucasp/tvcurucasp/playlist.m3u8", description: "Emissora regional brasileira com programação geral e conteúdo local." },
  { slug: "tv-guara", name: "TV Guará", category: "abertos", kind: "hls", iptvName: "TV Guara (720p) [Not 24/7]", streamUrl: "https://video02.logicahost.com.br/tvguara23/tvguara23/playlist.m3u8", description: "Emissora regional brasileira com programação geral e notícias locais." },
  { slug: "tv-mega-brejo", name: "TV Mega Brejo", category: "abertos", kind: "hls", iptvName: "TV Mega Brejo HD (1080i)", streamUrl: "https://video11.logicahost.com.br/megabrejo/megabrejo/playlist.m3u8", description: "Emissora regional brasileira com programação geral e notícias locais." },
  { slug: "tv-show-fortaleza", name: "TV Show Fortaleza", category: "abertos", kind: "hls", iptvName: "TV Show Fortaleza (720p)", streamUrl: "https://stmv8.samcast.com.br/raimundoanselmolimamororo1908/raimundoanselmolimamororo1908/playlist.m3u8", description: "Emissora regional de Fortaleza (CE) com variedades e programação local." },
  { slug: "tv-sul-bahia", name: "TV Sul Bahia", category: "abertos", kind: "hls", iptvName: "TV Sul Bahia (320p)", streamUrl: "https://live.cdn.upx.com/00046/myStream.sdp/playlist.m3u8", description: "Emissora regional do sul da Bahia com jornalismo e variedades." },
  { slug: "tvcom-maceio", name: "TVCOM Maceió", category: "abertos", kind: "hls", iptvName: "TVCOM Maceio (480p)", streamUrl: "https://srv5.zcast.com.br/tvcommaceio/tvcommaceio/playlist.m3u8", description: "Canal comunitário de Maceió (AL) com programação local." },
  { slug: "tvitape", name: "TVitapé", category: "abertos", kind: "hls", iptvName: "TVitape (720p)", streamUrl: "https://stream01.msolutionbrasil.com.br/hls/tvitape/live.m3u8", description: "Emissora regional brasileira com programação geral e notícias locais." },
  { slug: "mais-um-tv", name: "+MaisUm", category: "filmes", kind: "hls", iptvName: "+MaisUm", streamUrl: "https://stream.ichibansys.com:3230/hybrid/play.m3u8", description: "Filmes, séries e música em canal brasileiro gratuito." },
  { slug: "classique-tv", name: "Classique TV", category: "filmes", kind: "hls", iptvName: "Classique TV", streamUrl: "https://stmv1.srvif.com/classique/classique/playlist.m3u8", description: "Filmes clássicos em português." },
  { slug: "masterchef-brasil-runtime", name: "MasterChef Brasil (Runtime)", category: "filmes", kind: "hls", streamUrl: "https://amg00627-amg00627c9-runtime-latam-2613.playouts.now.amagi.tv/playlist/amg00627-banijayfast-masterchefbrazil-runtimelatam/playlist.m3u8", description: "Temporadas do MasterChef Brasil 24h, canal FAST." },
  { slug: "moviesphere-brasil", name: "MovieSphere Brasil", category: "filmes", kind: "hls", streamUrl: "https://cdn-uw2-prod.tsv2.amagi.tv/linear/amg00353-lionsgatestudio-moviespherebrazil-runtimelatam/playlist.m3u8", description: "Cinema Lionsgate em português, canal FAST gratuito." },
  { slug: "runtime-acao", name: "Runtime Ação", category: "filmes", kind: "hls", streamUrl: "https://stream.ads.ottera.tv/playlist.m3u8?network_id=2552", description: "Filmes de ação 24h do Runtime Brasil." },
  { slug: "runtime-brasil", name: "Runtime Brasil", category: "filmes", kind: "hls", streamUrl: "https://stream.ads.ottera.tv/playlist.m3u8?network_id=2153", description: "Filmes e séries dublados/legendados 24h, canal FAST Runtime no Brasil." },
  { slug: "runtime-cinespanto", name: "Runtime CinEspanto", category: "filmes", kind: "hls", streamUrl: "https://stream.ads.ottera.tv/playlist.m3u8?network_id=4865", description: "Suspense e terror 24h do Runtime Brasil." },
  { slug: "runtime-comedia", name: "Runtime Comédia", category: "filmes", kind: "hls", streamUrl: "https://stream.ads.ottera.tv/playlist.m3u8?network_id=2553", description: "Filmes de comédia 24h do Runtime Brasil." },
  { slug: "runtime-crime", name: "Runtime Crime", category: "filmes", kind: "hls", streamUrl: "https://stream.ads.ottera.tv/playlist.m3u8?network_id=4864", description: "Filmes e séries policiais 24h do Runtime Brasil." },
  { slug: "runtime-familia", name: "Runtime Família", category: "filmes", kind: "hls", streamUrl: "https://stream.ads.ottera.tv/playlist.m3u8?network_id=4866", description: "Filmes para toda a família 24h do Runtime Brasil." },
  { slug: "artv-portugal", name: "ARTV (Assembleia da República)", category: "jornais", kind: "hls", iptvName: "ARTV (720p) [Not 24/7]", streamUrl: "https://playout172.livextend.cloud/liveiframe/_definst_/liveartvabr/playlist.m3u8", description: "Canal da Assembleia da República de Portugal: sessões e debates parlamentares." },
  { slug: "canal-metropolitano-noticias", name: "Canal Metropolitano de Notícias", category: "jornais", kind: "hls", iptvName: "Canal Metropolitano de Noticias", streamUrl: "https://stmv5.samcast.com.br/claudio8701/claudio8701/playlist.m3u8", description: "Canal brasileiro de notícias metropolitanas e jornalismo regional." },
  { slug: "fala-litoral", name: "Fala Litoral", category: "jornais", kind: "hls", iptvName: "Fala Litoral (480p)", streamUrl: "https://5c483b9d1019c.streamlock.net/falalitoraltv/falalitoraltv/playlist.m3u8", description: "Jornalismo regional do litoral brasileiro com notícias locais." },
  { slug: "rede-sptv", name: "Rede SPTV", category: "jornais", kind: "hls", iptvName: "Rede SPTV (360p)", streamUrl: "https://video01.logicahost.com.br/websptv/websptv/playlist.m3u8", description: "Canal paulista de notícias e programação regional." },
  { slug: "tv-brics-portugues", name: "TV BRICS Português", category: "jornais", kind: "hls", iptvName: "TV BRICS Portuguese (1080p)", streamUrl: "https://porbrics.mediacdn.ru/cdn/brics/portuguese/playlist.m3u8", description: "Notícias e reportagens dos países do BRICS em português." },
  { slug: "tvnbn", name: "TV NBN", category: "jornais", kind: "hls", iptvName: "TVNBN (720p)", streamUrl: "https://cdn.jmvstream.com/w/LVW-8410/LVW8410_uiZOVm6vz1/playlist.m3u8", description: "Notícias e reportagens do Recôncavo baiano e do Brasil." },
  { slug: "gptv", name: "GPTV", category: "esportes", kind: "youtube", youtubeHandle: "GPTV", description: "Automobilismo 24h do Grande Prêmio: F1, WEC, IMSA e MotoGP com narração em português." },
  { slug: "babyfirst", name: "BabyFirst", category: "desenhos", kind: "hls", iptvName: "BabyFirst", streamUrl: "https://cdn.fast.jwp.services/v1/channel/1_jB6940Ei_TvhvIHDL/manifest.m3u8", description: "Programação para bebês e crianças pequenas." },
  { slug: "toon-googles-brasil", name: "Toon Googles Brasil", category: "desenhos", kind: "hls", streamUrl: "https://stream.ads.ottera.tv/playlist.m3u8?network_id=274", description: "Desenhos e animações infantis em português, canal FAST." },
  { slug: "rfptv", name: "RFPtv", category: "documentarios", kind: "hls", iptvName: "RFPtv (360p)", streamUrl: "https://video03.logicahost.com.br/rfptv/rfptv/playlist.m3u8", description: "Canal digital do folclore de Portugal: cultura popular, música e tradições." },
  { slug: "televisao-academica-mz", name: "Televisão Acadêmica (Moçambique)", category: "documentarios", kind: "hls", iptvName: "Televisao Academica (576i)", streamUrl: "https://stream-hls.castr-cdn.com/696393a1681ed8469d37aba8/live_9fb9b070eeea11f088034b4b9dd1fd84/index.m3u8", description: "Canal acadêmico moçambicano com educação, ciência e cultura." },
  { slug: "tv-comunitaria", name: "TV Comunitária", category: "documentarios", kind: "hls", iptvName: "TV Comunitaria (360p)", streamUrl: "https://5b7f3c45ab7c2.streamlock.net/8008/smil:8008.smil/playlist.m3u8?DVR=", description: "Canal comunitário brasileiro com cultura, debates e produção local." },
  { slug: "clubbing-tv-brasil", name: "Clubbing TV Brasil", category: "musica", kind: "hls", streamUrl: "https://stream.ads.ottera.tv/playlist.m3u8?network_id=609", description: "Música eletrônica e DJs 24h." },
  { slug: "lamore-rock-show", name: "Lamore Rock Show WebTV", category: "musica", kind: "hls", iptvName: "Lamore Rock Show WebTV", streamUrl: "https://a.cdni.live/rodrigo2364/rodrigo2364/playlist.m3u8", description: "Rock e shows em web TV brasileira." },
  { slug: "playtv", name: "PlayTV", category: "musica", kind: "hls", iptvName: "Play TV", streamUrl: "https://isaocorp.cloudecast.com/playtv/index.m3u8", description: "Música, games e cultura pop brasileira." },
  { slug: "qello-concerts", name: "Qello Concerts by Stingray", category: "musica", kind: "hls", iptvName: "Qello Concerts by Stingray", streamUrl: "https://lotus.stingray.com/manifest/qello-qello001-montreal/samsungtvplus/master.m3u8", description: "Shows e documentários musicais, do Samsung TV Plus Brasil." },
  { slug: "stingray-classica", name: "Stingray Classica", category: "musica", kind: "hls", iptvName: "Stingray Classica", streamUrl: "https://lotus.stingray.com/manifest/classica-cla008-montreal/samsungtvplus/master.m3u8", description: "Concertos, ópera e balé, do Samsung TV Plus Brasil." },
  { slug: "stingray-fado", name: "Stingray Fado Classics", category: "musica", kind: "hls", streamUrl: "https://lotus.stingray.com/manifest/ose-346ads-montreal/samsungtvplus/master.m3u8", description: "Clássicos do fado português 24h, canal Stingray." },
  { slug: "stingray-mpb", name: "Stingray MPB", category: "musica", kind: "hls", streamUrl: "https://lotus.stingray.com/manifest/ose-204ads-montreal/samsungtvplus/master.m3u8", description: "Música popular brasileira 24h, canal Stingray." },
  { slug: "tv-cafe-viola", name: "TV Café Viola", category: "musica", kind: "hls", streamUrl: "https://srv5.zcast.com.br/tvcafe/tvcafe/playlist.m3u8", description: "Moda de viola e música sertaneja de raiz (Goiânia)." },
  { slug: "angel-tv-portugues", name: "Angel TV Português", category: "religiosos", kind: "hls", iptvName: "Angel TV Portuguese", streamUrl: "https://janya-digimix.akamaized.net/vglive-sk-382409/portuese/ngrp:angelportuguese_all/playlist.m3u8", description: "Programação cristã em português 24h." },
  { slug: "rede-super", name: "Rede Super", category: "religiosos", kind: "hls", streamUrl: "https://tv02.zas.media:1936/redesuper/redesuper/playlist.m3u8", description: "TV cristã da Igreja Batista da Lagoinha." },
  { slug: "rede-seculo-21", name: "Rede Século 21", category: "religiosos", kind: "hls", streamUrl: "https://cdn.live.br1.jmvstream.com/w/LVW-19954/LVW19954_V2nXt9iI2m/master.m3u8", description: "TV católica brasileira, evangelização e família." },
  { slug: "rede-vida", name: "Rede Vida", category: "religiosos", kind: "hls", iptvName: "Rede Vida", streamUrl: "https://d12e4o88jd8gex.cloudfront.net/out/v1/cea3de0b76ac4e82ab8ee0fd3f17ce12/index.m3u8", description: "TV católica brasileira aberta, família e fé." },
  { slug: "tenda-tv", name: "Tenda TV", category: "religiosos", kind: "hls", streamUrl: "https://tv02.zas.media:1936/tendatv/tendatv/playlist.m3u8", description: "Programação cristã brasileira." },
  { slug: "tv-pai-eterno", name: "TV Pai Eterno", category: "religiosos", kind: "hls", iptvName: "TV Pai Eterno", streamUrl: "https://video09.logicahost.com.br/paieterno/paieterno/playlist.m3u8", description: "TV católica do Santuário do Divino Pai Eterno (GO)." },
  { slug: "cuquin-portugues", name: "Cuquin em Português", category: "desenhos", kind: "youtube", youtubeHandle: "cuquinportugues", description: "Desenhos educativos do Cuquin ao vivo em português." },
  { slug: "soldadinhos-de-deus", name: "Soldadinhos de Deus (LBV)", category: "desenhos", kind: "youtube", youtubeHandle: "soldadinhosdedeusdalbv", description: "Histórias de Jesus em desenho animado ao vivo, da LBV." },
  { slug: "turminha-do-galileu", name: "Turminha do Galileu", category: "desenhos", kind: "youtube", youtubeHandle: "turminhadogalileuoficial", description: "Desenhos bíblicos infantis e músicas cristãs ao vivo 24h." },
  { slug: "toon-mania-portugues", name: "Toon Mania Português", category: "desenhos", kind: "youtube", youtubeHandle: "ToonMania-DesenhosAnimados", description: "Desenhos animados infantis dublados ao vivo." },
  { slug: "canal-gol-brasil", name: "Canal GoLBrasil", category: "esportes", kind: "youtube", youtubeHandle: "canalgolbrasil", description: "Futebol ao vivo grátis: copas, ligas internacionais e futsal." },
  { slug: "uol-esporte", name: "UOL Esporte", category: "esportes", kind: "youtube", youtubeHandle: "UOLEsporte", description: "Notícias e debates de esporte ao vivo do UOL." },
  { slug: "o-tempo-sports", name: "O Tempo Sports", category: "esportes", kind: "youtube", youtubeHandle: "otemposports", description: "Futebol mineiro e brasileiro ao vivo, do jornal O Tempo." },
  { slug: "catve-master-tv", name: "Catve Master TV", category: "abertos", kind: "hls", iptvName: "Catve Master TV (720p) [Not 24/7]", streamUrl: "https://5b33b873179a2.streamlock.net:1443/mastertv/livestream/playlist.m3u8", description: "TV de Cascavel (PR) ao vivo." },
  { slug: "chroma-tv", name: "Chroma TV", category: "abertos", kind: "hls", iptvName: "Chroma TV (480p)", streamUrl: "https://5c483b9d1019c.streamlock.net/8054/8054/playlist.m3u8", description: "Entretenimento brasileiro: programas, webséries e videoclipes." },
  { slug: "eutv", name: "EUTV", category: "abertos", kind: "hls", iptvName: "EUTV (1080p)", streamUrl: "https://srt01.logicahost.com.br/kc_eutv/index.m3u8", description: "TV brasileira para a família: informação e entretenimento." },
  { slug: "sic-tv-parecis", name: "SIC TV", category: "abertos", kind: "hls", iptvName: "SIC TV (720p)", streamUrl: "https://parecisfmlive.brasilstream.com.br/hls/parecisfmlive/index.m3u8", description: "TV e rádio de Parecis (RO) ao vivo." },
  { slug: "tv-aldeia", name: "TV Aldeia", category: "abertos", kind: "hls", iptvName: "TV Aldeia (720p)", streamUrl: "https://stmv1.samcast.com.br/giovane7843/giovane7843/playlist.m3u8", description: "Emissora pública do Acre, afiliada à TV Brasil." },
  { slug: "tv-alternativa", name: "TV Alternativa", category: "abertos", kind: "hls", iptvName: "TV Alternativa (410p)", streamUrl: "https://stmv5.samcast.com.br/wagner7919/wagner7919/playlist.m3u8", description: "Variedades e entretenimento brasileiro ao vivo." },
  { slug: "tv-sao-raimundo", name: "TV São Raimundo", category: "abertos", kind: "hls", iptvName: "TV Sao Raimundo (268p)", streamUrl: "https://stmv1.voxtvhd.com.br/9030/9030/playlist.m3u8", description: "TV regional brasileira ao vivo." },
  { slug: "tv-latinasat", name: "TVLatinaSat", category: "abertos", kind: "hls", iptvName: "TVLatinaSat (720p)", streamUrl: "https://www.latinasat.com.br/hls/live/stream/index.m3u8", description: "Programação brasileira via satélite ao vivo." },
  { slug: "uma-tv", name: "UMA TV", category: "abertos", kind: "hls", iptvName: "UMA TV", streamUrl: "https://umatv.nuvemplay.live/hls/stream.m3u8", description: "Entretenimento brasileiro ao vivo." },
  { slug: "tvideonens", name: "TVideoNews", category: "jornais", kind: "hls", iptvName: "TVideoNews (720p) [Not 24/7]", streamUrl: "https://video01.logicahost.com.br/tvideonews/tvideonews/playlist.m3u8", description: "Notícias ao vivo em web TV brasileira." },
  { slug: "tv-mais-pet", name: "TV+Pet", category: "documentarios", kind: "hls", iptvName: "TV+Pet", streamUrl: "https://stmv5.samcast.com.br/tvmaispet6354/tvmaispet6354/playlist.m3u8", description: "Mundo pet: cuidados, histórias e animais." },
  { slug: "radio-sines", name: "Rádio Sines", category: "musica", kind: "hls", iptvName: "Radio Sines (720p)", streamUrl: "https://load-balancer.azotosolutions.com/cdnedge19/smil:live19.smil/playlist.m3u8", description: "Rádio de Sines (Portugal) com imagem ao vivo." },
  { slug: "stingray-romance-latino", name: "Stingray Romance Latino", category: "musica", kind: "hls", iptvName: "Stingray Romance Latino (1080p)", streamUrl: "https://lotus.stingray.com/manifest/ose-202ads-montreal/samsungtvplus/master.m3u8", description: "Baladas e romance latino 24h, canal Stingray." },
  { slug: "stingray-latin-pop", name: "Stingray Today's Latin Pop", category: "musica", kind: "hls", iptvName: "Stingray Today's Latin Pop (1080p)", streamUrl: "https://lotus.stingray.com/manifest/ose-190ads-montreal/samsungtvplus/master.m3u8", description: "Pop latino atual 24h, canal Stingray." },
  { slug: "mana-igreja-online", name: "Mana Igreja Online", category: "religiosos", kind: "hls", iptvName: "Mana Igreja Online (1080p) [Not 24/7]", streamUrl: "https://w1.manasat.com/igrejaonline/smil:igrejaonline.smil/playlist.m3u8", description: "Cultos e programação cristã em português ao vivo." },
];

const channelSchema = z.object({
  slug: z.string(),
  number: z.number(),
  name: z.string(),
  category: z.enum(["abertos", "filmes", "jornais", "esportes", "desenhos", "documentarios", "musica", "religiosos"]),
  kind: z.enum(["hls", "youtube"]),
  description: z.string(),
  streamUrl: z.string().nullable(),
  youtubeVideoId: z.string().nullable(),
  liveTitle: z.string().nullable(),
  status: z.enum(["on_air", "off_air", "unknown", "error"]),
  checkedAt: z.string().nullable(),
  favorite: z.boolean(),
});

type ChannelOut = z.infer<typeof channelSchema>;

async function loadChannels(ctx: Ctx): Promise<ChannelOut[]> {
  const db = ctx.db<typeof schema>();
  const [statuses, favs] = await Promise.all([
    db.select().from(schema.channelStatus),
    db.select().from(schema.favorites),
  ]);
  const bySlug = new Map(statuses.map((s) => [s.slug, s]));
  const favSet = new Set(favs.map((f) => f.slug));
  return CATALOG.map((def, i) => {
    const st = bySlug.get(def.slug);
    return {
      slug: def.slug,
      number: i + 2,
      name: def.name,
      category: def.category,
      kind: def.kind,
      description: def.description,
      streamUrl: st?.streamUrl ?? def.streamUrl ?? null,
      youtubeVideoId: st?.youtubeVideoId ?? null,
      liveTitle: st?.liveTitle ?? null,
      status: st?.status ?? "unknown",
      checkedAt: st?.checkedAt ? st.checkedAt.toISOString() : null,
      favorite: favSet.has(def.slug),
    };
  });
}

async function fetchText(url: string, timeoutMs = 12000): Promise<{ ok: boolean; status: number; text: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; SinthTV/1.0)" },
      redirect: "follow",
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch {
    return { ok: false, status: 0, text: "" };
  } finally {
    clearTimeout(timer);
  }
}

interface CheckResult {
  status: "on_air" | "off_air" | "error";
  streamUrl: string | null;
  youtubeVideoId: string | null;
  liveTitle: string | null;
}

async function checkChannel(def: ChannelDef, iptvUrls: Map<string, string>, previousUrl: string | null): Promise<CheckResult> {
  if (def.kind === "hls") {
    const fromPlaylist = def.iptvName ? iptvUrls.get(def.iptvName) : undefined;
    const candidates = [...new Set([fromPlaylist, previousUrl ?? undefined, def.streamUrl].filter((u): u is string => !!u && u.startsWith("https://")))];
    for (const url of candidates) {
      const res = await fetchText(url);
      if (res.ok && res.text.includes("#EXTM3U")) {
        return { status: "on_air", streamUrl: url, youtubeVideoId: null, liveTitle: null };
      }
    }
    return { status: "error", streamUrl: previousUrl ?? def.streamUrl ?? null, youtubeVideoId: null, liveTitle: null };
  }
  // YouTube: resolve o live atual do canal oficial e confirma embed liberado.
  const page = await fetchText(`https://www.youtube.com/@${def.youtubeHandle}/live`, 15000);
  if (!page.ok) return { status: "error", streamUrl: null, youtubeVideoId: null, liveTitle: null };
  const isLive = page.text.includes('"isLive":true') || page.text.includes('"isLiveNow":true');
  const videoId = page.text.match(/"videoId":"([\w-]{11})"/)?.[1] ?? null;
  const title = page.text.match(/<title>([^<]+)<\/title>/)?.[1]?.replace(/ - YouTube$/, "") ?? null;
  if (!isLive || !videoId) {
    return { status: "off_air", streamUrl: null, youtubeVideoId: null, liveTitle: null };
  }
  const oembed = await fetchText(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
  );
  if (!oembed.ok) {
    // Live existe mas o dono bloqueou embed: não toca na tela, marca fora do ar aqui.
    return { status: "off_air", streamUrl: null, youtubeVideoId: null, liveTitle: title };
  }
  return { status: "on_air", streamUrl: null, youtubeVideoId: videoId, liveTitle: title };
}

async function saveCheck(ctx: Ctx, slug: string, result: CheckResult) {
  const db = ctx.db<typeof schema>();
  const values = {
    slug,
    status: result.status,
    streamUrl: result.streamUrl,
    youtubeVideoId: result.youtubeVideoId,
    liveTitle: result.liveTitle,
    checkedAt: new Date(),
  };
  await db
    .insert(schema.channelStatus)
    .values(values)
    .onConflictDoUpdate({ target: schema.channelStatus.slug, set: values });
}

async function fetchIptvUrls(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const playlists = await Promise.all([
    fetchText("https://iptv-org.github.io/iptv/countries/br.m3u", 20000),
    fetchText("https://iptv-org.github.io/iptv/languages/por.m3u", 20000),
  ]);
  for (const res of playlists) {
    if (!res.ok) continue;
    let currentName: string | null = null;
    for (const line of res.text.split("\n")) {
      if (line.startsWith("#EXTINF")) {
        const idx = line.lastIndexOf(",");
        currentName = idx >= 0 ? line.slice(idx + 1).trim() : null;
      } else if (line.startsWith("https://") && currentName) {
        if (!map.has(currentName)) map.set(currentName, line.trim());
        currentName = null;
      }
    }
  }
  return map;
}

export const Actions = {
  listChannels: defineAction({
    description: "Lista a grade curada da Sinth TV com status de verificação, favoritos e preferências do telespectador.",
    request: z.object({}),
    response: z.object({
      channels: z.array(channelSchema),
      prefs: z.object({
        lastSlug: z.string().nullable(),
        volume: z.number(),
        muted: z.boolean(),
      }),
      lastCheckedAt: z.string().nullable(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [channels, prefRows] = await Promise.all([
        loadChannels(ctx),
        db.select().from(schema.prefs).where(eq(schema.prefs.id, 1)),
      ]);
      const pref = prefRows[0];
      const checked = channels.map((c) => c.checkedAt).filter((v): v is string => !!v).sort();
      return {
        channels,
        prefs: {
          lastSlug: pref?.lastSlug ?? null,
          volume: pref?.volume ?? 0.8,
          muted: (pref?.muted ?? 0) === 1,
        },
        lastCheckedAt: checked.length ? (checked[checked.length - 1] ?? null) : null,
      };
    },
  }),

  refreshChannels: defineAction({
    description: "Reverifica todos os canais da grade: atualiza URLs HLS pela playlist pública, testa cada stream e resolve o live atual dos canais oficiais do YouTube.",
    request: z.object({}),
    response: z.object({
      checked: z.number(),
      onAir: z.number(),
      offAir: z.number(),
      errors: z.number(),
      checkedAt: z.string(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [iptvUrls, statuses] = await Promise.all([
        fetchIptvUrls(),
        db.select().from(schema.channelStatus),
      ]);
      const prev = new Map(statuses.map((s) => [s.slug, s.streamUrl]));
      let onAir = 0;
      let offAir = 0;
      let errors = 0;
      const batchSize = 16;
      for (let i = 0; i < CATALOG.length; i += batchSize) {
        const slice = CATALOG.slice(i, i + batchSize);
        const results = await Promise.all(
          slice.map(async (def) => ({ def, result: await checkChannel(def, iptvUrls, prev.get(def.slug) ?? null) })),
        );
        for (const { def, result } of results) {
          if (result.status === "on_air") onAir += 1;
          else if (result.status === "off_air") offAir += 1;
          else errors += 1;
          await saveCheck(ctx, def.slug, result);
        }
      }
      ctx.invalidateQueries();
      return { checked: CATALOG.length, onAir, offAir, errors, checkedAt: new Date().toISOString() };
    },
  }),

  resolveChannel: defineAction({
    description: "Verifica um canal específico agora (stream HLS ou live atual do YouTube) e devolve o canal atualizado para sintonizar.",
    request: z.object({ slug: z.string().min(1).max(80) }),
    response: z.object({ channel: channelSchema.nullable() }),
    async handler(ctx, args) {
      const def = CATALOG.find((c) => c.slug === args.slug);
      if (!def) return { channel: null };
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.channelStatus).where(eq(schema.channelStatus.slug, def.slug));
      const result = await checkChannel(def, new Map(), rows[0]?.streamUrl ?? null);
      await saveCheck(ctx, def.slug, result);
      ctx.invalidateQueries();
      const channels = await loadChannels(ctx);
      return { channel: channels.find((c) => c.slug === def.slug) ?? null };
    },
  }),

  toggleFavorite: defineAction({
    description: "Marca ou desmarca um canal como favorito.",
    request: z.object({ slug: z.string().min(1).max(80) }),
    response: z.object({ slug: z.string(), favorite: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.favorites).where(eq(schema.favorites.slug, args.slug));
      let favorite: boolean;
      if (rows.length) {
        await db.delete(schema.favorites).where(eq(schema.favorites.slug, args.slug));
        favorite = false;
      } else {
        await db.insert(schema.favorites).values({ slug: args.slug });
        favorite = true;
      }
      ctx.invalidateQueries();
      return { slug: args.slug, favorite };
    },
  }),

  savePrefs: defineAction({
    description: "Salva último canal sintonizado, volume e mudo para a TV ligar como foi desligada.",
    request: z.object({
      lastSlug: z.string().max(80).nullable(),
      volume: z.number().min(0).max(1),
      muted: z.boolean(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const values = { id: 1, lastSlug: args.lastSlug, volume: args.volume, muted: args.muted ? 1 : 0 };
      await db.insert(schema.prefs).values(values).onConflictDoUpdate({ target: schema.prefs.id, set: values });
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
