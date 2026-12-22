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
