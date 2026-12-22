import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Church,
  Clapperboard,
  Earth,
  History,
  LayoutGrid,
  Maximize,
  Minus,
  Music2,
  Newspaper,
  Plus,
  Power,
  Rabbit,
  RefreshCw,
  Search,
  Settings,
  Star,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Hls from "hls.js";
import { api, type ApiResponse } from "./api";
import sinthSymbol from "./assets/sinth-symbol.png";
import sinthWordmark from "./assets/sinth-wordmark.png";
import sinthLockup from "./assets/sinth-lockup.png";

type Channel = ApiResponse<typeof api, "listChannels">["channels"][number];
type Section = Channel["category"] | "favoritos";
type Panel = "guide" | "settings" | null;

/* Índice da grade. Oito seções, nomes secos, como num jornal. */
const SECTIONS: { id: Section; label: string }[] = [
  { id: "abertos", label: "Canais abertos" },
  { id: "filmes", label: "Filmes" },
  { id: "jornais", label: "Jornais" },
  { id: "esportes", label: "Esportes" },
  { id: "desenhos", label: "Desenhos" },
  { id: "documentarios", label: "Documentários" },
  { id: "musica", label: "Música" },
  { id: "religiosos", label: "Religiosos" },
];

const SECTION_LABEL: Record<Section, string> = {
  abertos: "Canais abertos",
  filmes: "Filmes",
  jornais: "Jornais",
  esportes: "Esportes",
  desenhos: "Desenhos",
  documentarios: "Documentários",
  musica: "Música",
  religiosos: "Religiosos",
  favoritos: "Favoritos",
};


/* Um ícone preciso por seção, no traço fino dos aparelhos. */
const SECTION_ICON: Record<Section, typeof Tv> = {
  abertos: Tv,
  filmes: Clapperboard,
  jornais: Newspaper,
  esportes: Trophy,
  desenhos: Rabbit,
  documentarios: Earth,
  musica: Music2,
  religiosos: Church,
  favoritos: Star,
};

/* Seleção da casa: oito canais escolhidos à mão, um de cada mundo da
   grade. Não é recomendação algorítmica; é a primeira página do guia. */
const SELECTION = [
  "cultura-fast",
  "tv-brasil",
  "cnn-brasil",
  "cindie-tv",
  "red-bull-tv",
  "trace-brazuca",
  "rede-minas",
  "loading-tv",
];

/* Logomarca oficial da Sinth: recortes do arquivo original enviado
   pelo usuário (símbolo, símbolo+sinth, marca completa com slogan),
   sem redesenho nem deformação — só fundo transparente tirado dos
   próprios pixels. Sobre fundo preto, inverte para branco. */
function SinthMark({ size = 22, invert = false }: { size?: number; invert?: boolean }) {
  return (
    <img
      src={sinthSymbol}
      alt=""
      aria-hidden
      style={{ height: size }}
      className={`w-auto shrink-0 ${invert ? "invert" : ""}`}
    />
  );
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/* ---------------- Players (tudo toca dentro da tela) ---------------- */

function HlsPlayer({
  url,
  volume,
  muted,
  onError,
}: {
  url: string;
  volume: number;
  muted: boolean;
  onError: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const errorRef = useRef(onError);
  errorRef.current = onError;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setPlaying(false);
    let hls: Hls | null = null;
    let retried = false;
    const tryPlay = () => {
      video.play().catch(() => {
        video.muted = true;
        video.play().catch(() => {});
      });
    };
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = url;
      video.addEventListener("loadedmetadata", tryPlay);
    } else if (Hls.isSupported()) {
      hls = new Hls({ capLevelToPlayerSize: true, maxBufferLength: 20 });
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, tryPlay);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !retried) {
          retried = true;
          hls?.startLoad();
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !retried) {
          retried = true;
          hls?.recoverMediaError();
        } else {
          errorRef.current();
        }
      });
    } else {
      errorRef.current();
    }
    return () => {
      video.removeEventListener("loadedmetadata", tryPlay);
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [url]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
    if (!muted) video.play().catch(() => {});
  }, [volume, muted]);

  return (
    <>
      <video
        ref={videoRef}
        className="video-in absolute inset-0 h-full w-full bg-black object-contain"
        autoPlay
        muted={muted}
        playsInline
        onPlaying={() => setPlaying(true)}
        aria-label="Tela da TV"
      />
      {!playing && <Tuning />}
    </>
  );
}

function YoutubePlayer({
  videoId,
  title,
  volume,
  muted,
}: {
  videoId: string;
  title: string;
  volume: number;
  muted: boolean;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);

  const send = useCallback((func: string, args: unknown[] = []) => {
    frameRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func, args }),
      "https://www.youtube.com",
    );
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => {
      send("setVolume", [Math.round(volume * 100)]);
      send(muted ? "mute" : "unMute");
      send("playVideo");
    }, 600);
    return () => clearTimeout(t);
  }, [loaded, volume, muted, send]);

  const src =
    `https://www.youtube.com/embed/${videoId}` +
    `?autoplay=1&mute=1&controls=0&rel=0&playsinline=1&modestbranding=1&enablejsapi=1`;

  return (
    <>
      <iframe
        ref={frameRef}
        key={videoId}
        src={src}
        title={title}
        className="video-in absolute inset-0 h-full w-full bg-black"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        onLoad={() => setLoaded(true)}
      />
      {!loaded && <Tuning />}
    </>
  );
}

/* Enquanto sintoniza: preto, a marca e uma palavra. Nada de chuvisco. */
function Tuning() {
  return (
    <div className="screen-in absolute inset-0 flex flex-col items-center justify-center gap-5 bg-black text-white">
      <SinthMark size={44} invert />
      <span
        aria-hidden
        className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-white/80"
      />
      <p className="text-[15px] text-white/55">Sintonizando…</p>
    </div>
  );
}

/* ---------------- A TV ----------------
   A tela é o canal. Não há barras, cartões nem ícones: só uma linha de
   texto impresso sobre a imagem, como os comandos gravados num aparelho,
   que some quando ninguém mexe. O guia é uma página de papel. */

export function App() {
  const queryClient = useQueryClient();
  const data = useQuery({ queryKey: ["channels"], queryFn: () => api.listChannels({}) });
  const channels = useMemo(() => data.data?.channels ?? [], [data.data]);

  const [currentSlug, setCurrentSlug] = useState<string | null>(null);
  const [power, setPower] = useState(true);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [section, setSection] = useState<Section | null>(null);
  const [search, setSearch] = useState("");
  const [chromeVisible, setChromeVisible] = useState(true);
  const [chromeHeld, setChromeHeld] = useState(false);
  const [activity, setActivity] = useState(0);
  const [identVisible, setIdentVisible] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorSlug, setErrorSlug] = useState<string | null>(null);
  const [resolving, setResolving] = useState<string | null>(null);
  const [previousSlug, setPreviousSlug] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [typedDigits, setTypedDigits] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [openingKey, setOpeningKey] = useState(0);
  const [dipKey, setDipKey] = useState(0);
  const initialized = useRef(false);
  const lastActivity = useRef(0);
  const identTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const digitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channelsRef = useRef<Channel[]>([]);
  channelsRef.current = channels;
  const rootRef = useRef<HTMLDivElement>(null);

  const current = channels.find((c) => c.slug === currentSlug) ?? channels[0] ?? null;
  const previous = channels.find((c) => c.slug === previousSlug) ?? null;
  const favorites = channels.filter((c) => c.favorite);
  const selection = SELECTION.map((slug) => channels.find((c) => c.slug === slug)).filter(
    (c): c is Channel => !!c,
  );
  const recents = history
    .filter((slug) => slug !== current?.slug)
    .map((slug) => channels.find((c) => c.slug === slug))
    .filter((c): c is Channel => !!c)
    .slice(0, 5);

  const searching = search.trim().length > 0;
  const searchResults = useMemo(
    () =>
      searching
        ? channels.filter((c) => c.name.toLowerCase().includes(search.trim().toLowerCase()))
        : [],
    [channels, search, searching],
  );
  const sectionChannels = useMemo(
    () =>
      section === "favoritos"
        ? favorites
        : section
          ? channels.filter((c) => c.category === section)
          : [],
    [channels, section, favorites],
  );

  const wake = useCallback(() => {
    const now = Date.now();
    if (now - lastActivity.current > 400) {
      lastActivity.current = now;
      setActivity((a) => a + 1);
    }
    setChromeVisible(true);
  }, []);

  /* Os comandos somem sozinhos. Com o guia aberto, foco num comando ou
     som ainda mudo, ficam — a pessoa precisa achar o "ativar som". */
  useEffect(() => {
    if (panel || chromeHeld || !power || muted || !chromeVisible) return;
    const t = setTimeout(() => setChromeVisible(false), 4200);
    return () => clearTimeout(t);
  }, [activity, panel, chromeHeld, power, muted, chromeVisible]);

  /* Identidade do canal ao sintonizar, como a vinheta curta de uma
     emissora: aparece, fica três segundos, sai. */
  const showIdent = useCallback(() => {
    setIdentVisible(true);
    if (identTimer.current) clearTimeout(identTimer.current);
    identTimer.current = setTimeout(() => setIdentVisible(false), 3200);
  }, []);

  const resolve = useMutation({
    mutationFn: (slug: string) => api.resolveChannel({ slug }),
    onSettled: () => {
      setResolving(null);
      queryClient.invalidateQueries({ queryKey: ["channels"] });
    },
    onError: () => {},
  });

  const refresh = useMutation({
    mutationFn: () => api.refreshChannels({}),
    onSuccess: (r) => {
      setNotice(`Grade verificada. ${r.onAir} de ${r.checked} canais no ar.`);
      queryClient.invalidateQueries({ queryKey: ["channels"] });
    },
    onError: () => setNotice("Não consegui verificar a grade agora."),
  });

  const favorite = useMutation({
    mutationFn: (slug: string) => api.toggleFavorite({ slug }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["channels"] }),
    onError: () => {},
  });

  const savePrefs = useMutation({
    mutationFn: (p: { lastSlug: string | null; volume: number; muted: boolean }) =>
      api.savePrefs(p),
    onError: () => {},
  });
  const savePrefsRef = useRef(savePrefs.mutate);
  savePrefsRef.current = savePrefs.mutate;

  // Liga no último canal, com o volume salvo (som começa mudo: o navegador exige um toque).
  useEffect(() => {
    if (initialized.current || !data.data || channels.length === 0) return;
    initialized.current = true;
    setVolume(data.data.prefs.volume);
    const last = channels.find((c) => c.slug === data.data.prefs.lastSlug);
    const fallback =
      channels.find((c) => c.slug === "cultura-fast" && c.status !== "error") ??
      channels.find((c) => c.kind === "hls" && c.status === "on_air") ??
      channels[0];
    const start = last ?? fallback;
    setCurrentSlug(start?.slug ?? null);
    if (start) setHistory([start.slug]);
    showIdent();
  }, [data.data, channels, showIdent]);

  // Salva preferências (debounce).
  useEffect(() => {
    if (!initialized.current || !currentSlug) return;
    const t = setTimeout(
      () => savePrefsRef.current({ lastSlug: currentSlug, volume, muted }),
      700,
    );
    return () => clearTimeout(t);
  }, [currentSlug, volume, muted]);

  const maybeResolve = useCallback(
    (channel: Channel) => {
      if (channel.kind !== "youtube") return;
      const stale =
        !channel.youtubeVideoId ||
        !channel.checkedAt ||
        Date.now() - new Date(channel.checkedAt).getTime() > 45 * 60 * 1000;
      if (stale && resolving !== channel.slug) {
        setResolving(channel.slug);
        resolve.mutate(channel.slug);
      }
    },
    [resolve, resolving],
  );

  const tune = useCallback(
    (channel: Channel) => {
      if (!power) setOpeningKey((k) => k + 1);
      else if (currentSlug && currentSlug !== channel.slug) setDipKey((k) => k + 1);
      setPower(true);
      setErrorSlug(null);
      setCurrentSlug((cur) => {
        if (cur && cur !== channel.slug) setPreviousSlug(cur);
        return channel.slug;
      });
      setHistory((h) => [channel.slug, ...h.filter((s) => s !== channel.slug)].slice(0, 8));
      wake();
      showIdent();
      maybeResolve(channel);
    },
    [maybeResolve, wake, showIdent, power, currentSlug],
  );

  const zap = useCallback(
    (dir: 1 | -1) => {
      if (channels.length === 0 || !current) return;
      const idx = channels.findIndex((c) => c.slug === current.slug);
      const next = channels[(idx + dir + channels.length) % channels.length] ?? channels[0];
      if (next) tune(next);
    },
    [channels, current, tune],
  );

  const changeVolume = useCallback(
    (delta: number) => {
      setVolume((v) => {
        const next = Math.min(1, Math.max(0, Math.round((v + delta) * 20) / 20));
        if (next > 0) setMuted(false);
        return next;
      });
      wake();
    },
    [wake],
  );

  const goFullscreen = useCallback(() => {
    rootRef.current?.requestFullscreen?.().catch(() => {});
  }, []);

  const recall = useCallback(() => {
    if (previous) tune(previous);
  }, [previous, tune]);

  const openGuide = useCallback(() => {
    setSection(null);
    setSearch("");
    setPanel("guide");
    wake();
  }, [wake]);

  // Digitar o número do canal no teclado, como num controle remoto.
  const typeDigit = useCallback(
    (digit: string) => {
      wake();
      setTypedDigits((prev) => {
        const next = (prev + digit).slice(-3);
        if (digitTimer.current) clearTimeout(digitTimer.current);
        digitTimer.current = setTimeout(() => {
          const target = channelsRef.current.find((c) => c.number === Number(next));
          setTypedDigits("");
          if (target) tune(target);
        }, 1200);
        return next;
      });
    },
    [tune, wake],
  );

  // Controle remoto no teclado: ↑↓ canal, ←→ volume, números sintonizam,
  // M mudo, G guia, F tela cheia, L volta ao canal anterior.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") {
        if (e.key === "Escape") setPanel(null);
        return;
      }
      if (/^[0-9]$/.test(e.key)) typeDigit(e.key);
      else if (e.key.toLowerCase() === "l") recall();
      else if (e.key === "ArrowUp") zap(1);
      else if (e.key === "ArrowDown") zap(-1);
      else if (e.key === "ArrowRight") changeVolume(0.05);
      else if (e.key === "ArrowLeft") changeVolume(-0.05);
      else if (e.key === "Escape") setPanel(null);
      else if (e.key.toLowerCase() === "m") {
        setMuted((m) => !m);
        wake();
      } else if (e.key.toLowerCase() === "g") {
        if (panel === "guide") setPanel(null);
        else openGuide();
      } else if (e.key.toLowerCase() === "f") goFullscreen();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zap, changeVolume, goFullscreen, wake, typeDigit, recall, panel, openGuide]);

  const retryCurrent = () => {
    if (!current) return;
    setErrorSlug(null);
    setRetryKey((k) => k + 1);
    setResolving(current.slug);
    resolve.mutate(current.slug);
  };

  const watch = (channel: Channel) => {
    tune(channel);
    setPanel(null);
  };

  const lastChecked = data.data?.lastCheckedAt
    ? new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo",
      }).format(new Date(data.data.lastCheckedAt))
    : null;

  const onAirCount = channels.filter((c) => c.status === "on_air").length;
  const chromeShown = chromeVisible || panel !== null;

  return (
    <div
      ref={rootRef}
      onPointerMove={wake}
      onPointerDown={wake}
      onFocusCapture={() => {
        setChromeHeld(true);
        setChromeVisible(true);
      }}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setChromeHeld(false);
          wake();
        }
      }}
      className={`relative h-dvh w-full select-none overflow-hidden bg-black text-white ${
        chromeShown ? "" : "cursor-none"
      }`}
    >
      {/* ------- A tela é o herói: só o canal, de ponta a ponta ------- */}
      <div className="absolute inset-0" aria-label="Televisão">
        {!power ? (
          <div className="screen-in absolute inset-0 flex flex-col items-center justify-center gap-10 bg-black px-6 text-white">
            <img
              src={sinthLockup}
              alt="sinth — One Core. Infinite Directions."
              className="w-[180px] invert"
            />
            <button
              type="button"
              aria-label="Ligar a TV"
              onClick={() => {
                setOpeningKey((k) => k + 1);
                setPower(true);
                wake();
                showIdent();
              }}
              className="press flex items-center gap-2 rounded-full bg-white px-6 py-3 text-[15px] font-semibold text-black shadow-lg shadow-white/10"
            >
              <Power size={17} strokeWidth={2.2} aria-hidden />
              Ligar
            </button>
          </div>
        ) : data.isPending || !current ? (
          <Tuning />
        ) : errorSlug === current.slug ? (
          <OffAir
            channel={current}
            label="Sem sinal neste canal."
            onRetry={retryCurrent}
            onNext={() => zap(1)}
          />
        ) : current.kind === "hls" && current.streamUrl ? (
          <HlsPlayer
            key={`${current.slug}-${retryKey}-${current.streamUrl}`}
            url={current.streamUrl}
            volume={volume}
            muted={muted}
            onError={() => setErrorSlug(current.slug)}
          />
        ) : current.kind === "youtube" && current.youtubeVideoId ? (
          <YoutubePlayer
            key={`${current.slug}-${retryKey}`}
            videoId={current.youtubeVideoId}
            title={`${current.name} ao vivo`}
            volume={volume}
            muted={muted}
          />
        ) : (
          <OffAir
            channel={current}
            label={resolving === current.slug ? "Sintonizando…" : "Fora do ar agora."}
            onRetry={resolving === current.slug ? undefined : retryCurrent}
            onNext={resolving === current.slug ? undefined : () => zap(1)}
          />
        )}
      </div>

      {/* Abertura e troca de canal: um respiro de preto, preciso. */}
      {power && dipKey > 0 && (
        <div
          key={`dip-${dipKey}`}
          aria-hidden
          className="cine-dip pointer-events-none absolute inset-0 z-[25] bg-black opacity-0"
        />
      )}
      {power && (
        <div
          key={`opening-${openingKey}`}
          aria-hidden
          className="cine-opening pointer-events-none absolute inset-0 z-[26] bg-black opacity-0"
        />
      )}

      {power && !panel && (
        <>
          {/* Assinatura em vidro fosco, como a marca num aparelho. */}
          <div
            aria-hidden
            className={`glass pointer-events-none absolute left-4 top-4 z-30 flex items-center gap-2 rounded-full py-2 pl-3 pr-3.5 transition-all duration-500 sm:left-6 sm:top-6 ${
              chromeShown ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0"
            }`}
          >
            <SinthMark size={17} invert />
            <span className="text-[15px] font-semibold lowercase tracking-tight">tv</span>
          </div>

          {previous && (
            <button
              type="button"
              onClick={recall}
              aria-label={`Voltar a ${previous.name}`}
              className={`glass press absolute right-4 top-4 z-30 flex max-w-[46vw] items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium text-white transition-all duration-500 sm:right-6 sm:top-6 ${
                chromeShown ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0"
              }`}
            >
              <History size={15} strokeWidth={2.2} aria-hidden className="shrink-0" />
              <span className="truncate">{previous.name}</span>
            </button>
          )}

          {typedDigits && (
            <p
              aria-live="polite"
              className="glass pointer-events-none absolute right-4 top-16 z-30 rounded-2xl px-4 py-2 font-mono text-3xl font-medium leading-none text-white sm:right-6"
            >
              {typedDigits}
            </p>
          )}

          {/* Identidade do canal ao sintonizar: cartão de vidro com o
              essencial — número, nome, categoria e o que está no ar. */}
          <div
            aria-live="polite"
            className={`pointer-events-none absolute bottom-36 left-4 z-30 max-w-[min(420px,calc(100vw-2rem))] transition-all duration-500 sm:bottom-28 sm:left-6 ${
              identVisible && current
                ? "translate-y-0 opacity-100"
                : "translate-y-3 opacity-0"
            }`}
          >
            {current && (
              <div className="glass rounded-[22px] px-5 py-4">
                <p className="flex items-center gap-2 text-[13px] font-medium text-white/65">
                  <span className="font-mono">Canal {pad(current.number)}</span>
                  <span aria-hidden className="h-1 w-1 rounded-full bg-white/40" />
                  <span>{SECTION_LABEL[current.category]}</span>
                  {current.status === "off_air" && (
                    <>
                      <span aria-hidden className="h-1 w-1 rounded-full bg-white/40" />
                      <span>fora do ar</span>
                    </>
                  )}
                </p>
                <p className="mt-1 truncate text-[28px] font-semibold leading-tight tracking-tight">
                  {current.name}
                </p>
                {(current.liveTitle || current.description) && (
                  <p className="mt-0.5 line-clamp-1 text-[15px] text-white/70">
                    {current.liveTitle ?? current.description}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Dock de comandos: vidro fosco flutuante, ícones precisos,
              some sozinho quando ninguém mexe. */}
          <div className="absolute inset-x-0 bottom-0 z-30">
            <div className="pb-safe flex justify-center px-3 pb-3 sm:pb-5">
              <nav
                aria-label="Comandos da TV"
                className={`glass flex max-w-full items-center gap-1 rounded-full p-1.5 transition-all duration-500 ${
                  chromeShown
                    ? "translate-y-0 opacity-100"
                    : "pointer-events-none translate-y-4 opacity-0"
                }`}
              >
                <button
                  type="button"
                  onClick={openGuide}
                  aria-expanded={panel === "guide"}
                  className="press flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2.5 text-[15px] font-semibold text-black sm:px-4"
                >
                  <LayoutGrid size={17} strokeWidth={2.2} aria-hidden />
                  Guia
                </button>

                <span aria-hidden className="mx-0.5 h-6 w-px bg-white/20" />

                <span className="flex items-center" aria-label="Trocar de canal">
                  <button
                    type="button"
                    aria-label="Canal anterior"
                    onClick={() => zap(-1)}
                    className="press rounded-full p-2 text-white hover:bg-white/10 sm:p-2.5"
                  >
                    <Minus size={18} strokeWidth={2.2} aria-hidden />
                  </button>
                  <span
                    className="min-w-7 text-center font-mono text-[15px] font-medium"
                    aria-live="polite"
                    aria-label={current ? `Canal ${current.number}` : undefined}
                  >
                    {current ? pad(current.number) : "––"}
                  </span>
                  <button
                    type="button"
                    aria-label="Próximo canal"
                    onClick={() => zap(1)}
                    className="press rounded-full p-2 text-white hover:bg-white/10 sm:p-2.5"
                  >
                    <Plus size={18} strokeWidth={2.2} aria-hidden />
                  </button>
                </span>

                <span aria-hidden className="mx-0.5 h-6 w-px bg-white/20" />

                {muted ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMuted(false);
                      wake();
                    }}
                    className="press flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-2.5 text-[14px] font-semibold text-white hover:bg-white/10 sm:px-3 sm:text-[15px]"
                  >
                    <VolumeX size={18} strokeWidth={2.2} aria-hidden />
                    <span>
                      <span className="hidden sm:inline">Ativar </span>
                      <span className="sm:hidden">Som</span>
                      <span className="hidden sm:inline">som</span>
                    </span>
                  </button>
                ) : (
                  <span className="flex items-center" aria-label="Som">
                    <button
                      type="button"
                      aria-label="Silenciar"
                      onClick={() => {
                        setMuted(true);
                        wake();
                      }}
                      className="press rounded-full p-2 text-white hover:bg-white/10 sm:p-2.5"
                    >
                      <Volume2 size={18} strokeWidth={2.2} aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label="Diminuir volume"
                      onClick={() => changeVolume(-0.1)}
                      className="press rounded-full p-2 text-white/80 hover:bg-white/10"
                    >
                      <Minus size={16} strokeWidth={2.2} aria-hidden />
                    </button>
                    <span
                      className="min-w-7 text-center font-mono text-[13px] text-white/85"
                      aria-live="polite"
                      aria-label={`Volume ${Math.round(volume * 100)}`}
                    >
                      {Math.round(volume * 100)}
                    </span>
                    <button
                      type="button"
                      aria-label="Aumentar volume"
                      onClick={() => changeVolume(0.1)}
                      className="press rounded-full p-2 text-white/80 hover:bg-white/10"
                    >
                      <Plus size={16} strokeWidth={2.2} aria-hidden />
                    </button>
                  </span>
                )}

                <span aria-hidden className="mx-0.5 h-6 w-px bg-white/20" />

                <button
                  type="button"
                  aria-label="Tela cheia"
                  onClick={goFullscreen}
                  className="press rounded-full p-2 text-white hover:bg-white/10 sm:p-2.5"
                >
                  <Maximize size={18} strokeWidth={2.2} aria-hidden />
                </button>
              </nav>
            </div>
          </div>
        </>
      )}

      {/* ------- O guia: folha clara sobre a tela, listas agrupadas,
          título grande, busca em cápsula, seções com contagem.
          A informação importante está presente; a lista completa
          nunca aparece crua. ------- */}
      {panel && power && (
        <div
          role="dialog"
          aria-label={panel === "guide" ? "Guia de canais" : "Ajustes"}
          className="guide-in absolute inset-0 z-50 overflow-y-auto bg-[#f5f5f7] text-[#1d1d1f] sm:inset-4 sm:rounded-[28px] sm:shadow-2xl sm:shadow-black/60"
        >
          <div className="pt-safe">
            <div className="pb-safe">
              <div className="mx-auto w-full max-w-3xl px-5 pb-14 pt-5 sm:px-8 sm:pt-7">
                <header className="flex items-center justify-between gap-4">
                  <p className="flex items-end gap-2">
                    <img src={sinthWordmark} alt="sinth" className="h-11 w-auto" />
                    <span className="pb-0.5 text-[17px] font-semibold lowercase tracking-tight">
                      tv
                    </span>
                  </p>
                  <button
                    type="button"
                    aria-label="Fechar"
                    onClick={() => setPanel(null)}
                    className="press flex h-9 w-9 items-center justify-center rounded-full bg-black/[0.06] text-black/60 hover:bg-black/10"
                  >
                    <X size={18} strokeWidth={2.4} aria-hidden />
                  </button>
                </header>

                {panel === "settings" ? (
                  <SettingsPage
                    current={current}
                    previous={previous}
                    channelCount={channels.length}
                    onAirCount={onAirCount}
                    lastChecked={lastChecked}
                    notice={notice}
                    refreshing={refresh.isPending}
                    onRefresh={() => refresh.mutate()}
                    onFavorite={(slug) => favorite.mutate(slug)}
                    onRecall={() => {
                      recall();
                      setPanel(null);
                    }}
                    onBack={() => setPanel("guide")}
                    onPowerOff={() => {
                      setPanel(null);
                      setPower(false);
                    }}
                  />
                ) : (
                  <>
                    <h1 className="mt-6 text-[34px] font-bold leading-tight tracking-tight">
                      Guia
                    </h1>
                    <p className="mt-1 text-[15px] text-black/55">
                      {channels.length} canais gratuitos em português
                      {onAirCount > 0 ? ` · ${onAirCount} no ar agora` : ""}
                    </p>

                    <label className="relative mt-5 block">
                      <span className="sr-only">Buscar canal</span>
                      <Search
                        size={18}
                        strokeWidth={2.2}
                        aria-hidden
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-black/40"
                      />
                      <input
                        aria-label="Buscar canal"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar canal"
                        className="w-full select-text rounded-full bg-black/[0.06] py-2.5 pl-10 pr-10 text-[17px] [outline:none] placeholder:text-black/40 focus:bg-black/[0.08]"
                      />
                      {search && (
                        <button
                          type="button"
                          aria-label="Limpar busca"
                          onClick={() => setSearch("")}
                          className="press absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/15 text-white"
                        >
                          <X size={14} strokeWidth={2.6} aria-hidden />
                        </button>
                      )}
                    </label>

                    {searching ? (
                      <section aria-label="Resultado da busca" className="mt-8">
                        <h2 className="px-1 text-[13px] font-medium text-black/50">
                          {searchResults.length === 1
                            ? "1 canal encontrado"
                            : `${searchResults.length} canais encontrados`}
                        </h2>
                        {searchResults.length === 0 ? (
                          <p className="mt-10 text-center text-[17px] text-black/50">
                            Nenhum canal com esse nome na grade.
                          </p>
                        ) : (
                          <ChannelList
                            list={searchResults}
                            currentSlug={current?.slug}
                            onWatch={watch}
                            onFavorite={(slug) => favorite.mutate(slug)}
                          />
                        )}
                      </section>
                    ) : section ? (
                      <section aria-label={SECTION_LABEL[section]} className="mt-7">
                        <button
                          type="button"
                          onClick={() => setSection(null)}
                          className="press -ml-1 flex items-center gap-0.5 text-[17px] font-medium text-[#0e7c6b]"
                        >
                          <ChevronLeft size={20} strokeWidth={2.4} aria-hidden />
                          Guia
                        </button>
                        <h2 className="mt-2 text-[34px] font-bold leading-tight tracking-tight">
                          {SECTION_LABEL[section]}
                        </h2>
                        <p className="mt-1 text-[15px] text-black/55">
                          {sectionChannels.length === 1
                            ? "1 canal"
                            : `${sectionChannels.length} canais`}
                        </p>
                        {sectionChannels.length === 0 ? (
                          <p className="mt-10 text-center text-[17px] text-black/50">
                            Nenhum favorito ainda. Toque na estrela de um canal para
                            guardá-lo aqui.
                          </p>
                        ) : (
                          <ChannelList
                            hideSection
                            list={sectionChannels}
                            currentSlug={current?.slug}
                            onWatch={watch}
                            onFavorite={(slug) => favorite.mutate(slug)}
                          />
                        )}
                      </section>
                    ) : (
                      <>
                        {current && (
                          <section
                            aria-label="Assistindo agora"
                            className="mt-7 rounded-[24px] bg-black p-6 text-white shadow-xl shadow-black/20"
                          >
                            <p className="flex items-center gap-2 text-[13px] font-medium text-white/55">
                              <span
                                aria-hidden
                                className="h-2 w-2 rounded-full bg-[#2fbf9f]"
                              />
                              Agora · Canal {pad(current.number)} ·{" "}
                              {SECTION_LABEL[current.category]}
                            </p>
                            <p className="mt-2 text-[30px] font-semibold leading-tight tracking-tight">
                              {current.name}
                            </p>
                            <p className="mt-1.5 line-clamp-2 max-w-xl text-[15px] leading-relaxed text-white/65">
                              {current.liveTitle ?? current.description}
                            </p>
                            <p className="mt-5 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => favorite.mutate(current.slug)}
                                aria-pressed={current.favorite}
                                className="press flex items-center gap-1.5 rounded-full bg-white/12 px-4 py-2 text-[15px] font-medium text-white hover:bg-white/20"
                              >
                                <Star
                                  size={16}
                                  strokeWidth={2.2}
                                  aria-hidden
                                  fill={current.favorite ? "currentColor" : "none"}
                                />
                                {current.favorite ? "Nos favoritos" : "Favoritar"}
                              </button>
                              {previous && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    recall();
                                    setPanel(null);
                                  }}
                                  className="press flex items-center gap-1.5 rounded-full bg-white/12 px-4 py-2 text-[15px] font-medium text-white hover:bg-white/20"
                                >
                                  <History size={16} strokeWidth={2.2} aria-hidden />
                                  Voltar a {previous.name}
                                </button>
                              )}
                            </p>
                          </section>
                        )}

                        {favorites.length > 0 && (
                          <GuideGroup title="Favoritos">
                            <ChannelList
                              list={favorites}
                              currentSlug={current?.slug}
                              onWatch={watch}
                              onFavorite={(slug) => favorite.mutate(slug)}
                            />
                          </GuideGroup>
                        )}

                        {recents.length > 0 && (
                          <GuideGroup title="Vistos agora há pouco">
                            <ChannelList
                              list={recents}
                              currentSlug={current?.slug}
                              onWatch={watch}
                              onFavorite={(slug) => favorite.mutate(slug)}
                            />
                          </GuideGroup>
                        )}

                        <GuideGroup
                          title="Uma seleção"
                          subtitle="Oito canais para começar, um de cada seção."
                        >
                          <ChannelList
                            list={selection}
                            currentSlug={current?.slug}
                            onWatch={watch}
                            onFavorite={(slug) => favorite.mutate(slug)}
                          />
                        </GuideGroup>

                        <nav aria-label="Seções da grade" className="mt-9">
                          <h2 className="px-1 text-[20px] font-semibold tracking-tight">
                            Seções
                          </h2>
                          <ul className="mt-3 grid grid-cols-2 gap-3">
                            {SECTIONS.map((s) => {
                              const Icon = SECTION_ICON[s.id];
                              const count = channels.filter(
                                (c) => c.category === s.id,
                              ).length;
                              return (
                                <li key={s.id}>
                                  <button
                                    type="button"
                                    onClick={() => setSection(s.id)}
                                    className="press relative flex w-full flex-col items-start gap-3 rounded-[20px] bg-white p-4 text-left shadow-sm shadow-black/[0.04] hover:shadow-md hover:shadow-black/[0.06]"
                                  >
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f5f5f7] text-black/70">
                                      <Icon size={19} strokeWidth={2} aria-hidden />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block text-[16px] font-semibold leading-snug tracking-tight">
                                        {s.label}
                                      </span>
                                      <span className="block text-[13px] text-black/50">
                                        {count} canais
                                      </span>
                                    </span>
                                    <ChevronRight
                                      size={17}
                                      strokeWidth={2.4}
                                      aria-hidden
                                      className="absolute right-3.5 top-4 text-black/30"
                                    />
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </nav>
                      </>
                    )}

                    <footer className="mt-10">
                      <button
                        type="button"
                        onClick={() => setPanel("settings")}
                        className="press flex w-full items-center gap-3 rounded-[20px] bg-white p-4 text-left shadow-sm shadow-black/[0.04]"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f5f5f7] text-black/70">
                          <Settings size={19} strokeWidth={2} aria-hidden />
                        </span>
                        <span className="flex-1">
                          <span className="block text-[16px] font-semibold tracking-tight">
                            Ajustes
                          </span>
                          <span className="block text-[13px] text-black/50">
                            Grade, verificação e teclado
                            {lastChecked ? ` · verificada em ${lastChecked}` : ""}
                          </span>
                        </span>
                        <ChevronRight
                          size={17}
                          strokeWidth={2.4}
                          aria-hidden
                          className="text-black/30"
                        />
                      </button>
                      <p className="mt-8 text-center text-[13px] font-medium text-black/40">
                        One Core. Infinite Directions.
                      </p>
                    </footer>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function GuideGroup({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="mt-9">
      <h2 className="px-1 text-[20px] font-semibold tracking-tight">{title}</h2>
      {subtitle && <p className="mt-0.5 px-1 text-[14px] text-black/50">{subtitle}</p>}
      {children}
    </section>
  );
}

/* Lista agrupada: cartão branco, fios internos recuados, número em
   pastilha, nome e contexto (categoria, estado) sem poluir. */
function ChannelList({
  list,
  currentSlug,
  hideSection = false,
  onWatch,
  onFavorite,
}: {
  list: Channel[];
  currentSlug?: string;
  hideSection?: boolean;
  onWatch: (channel: Channel) => void;
  onFavorite: (slug: string) => void;
}) {
  return (
    <ul className="mt-3 overflow-hidden rounded-[20px] bg-white shadow-sm shadow-black/[0.04]">
      {list.map((c, i) => {
        const active = c.slug === currentSlug;
        const off = c.status === "off_air" || c.status === "error";
        return (
          <li key={c.slug} className="relative flex items-center">
            {i > 0 && (
              <span aria-hidden className="absolute left-[68px] right-0 top-0 h-px bg-black/[0.07]" />
            )}
            <button
              type="button"
              onClick={() => onWatch(c)}
              aria-label={`Assistir ${c.name}, canal ${c.number}`}
              aria-current={active ? "true" : undefined}
              className="flex min-w-0 flex-1 items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-black/[0.03] active:bg-black/[0.05]"
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] font-mono text-[14px] font-medium ${
                  active ? "bg-black text-white" : "bg-[#f5f5f7] text-black/60"
                }`}
              >
                {pad(c.number)}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={`block truncate text-[17px] leading-snug tracking-tight ${
                    off && !active ? "text-black/40" : "font-medium text-[#1d1d1f]"
                  } ${active ? "font-semibold" : ""}`}
                >
                  {c.name}
                </span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-black/50">
                  {active ? (
                    <>
                      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[#0e7c6b]" />
                      Assistindo agora
                    </>
                  ) : off ? (
                    "Fora do ar agora"
                  ) : hideSection ? (
                    "No ar"
                  ) : (
                    SECTION_LABEL[c.category]
                  )}
                </span>
              </span>
            </button>
            <button
              type="button"
              aria-label={c.favorite ? `Remover ${c.name} dos favoritos` : `Favoritar ${c.name}`}
              aria-pressed={c.favorite}
              onClick={() => onFavorite(c.slug)}
              className={`press mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                c.favorite ? "text-[#0e7c6b]" : "text-black/25 hover:text-black/45"
              }`}
            >
              <Star
                size={19}
                strokeWidth={2}
                aria-hidden
                fill={c.favorite ? "currentColor" : "none"}
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* Ajustes: grupos inset com rótulo e valor, como nos aparelhos. */
function SettingsPage({
  current,
  previous,
  channelCount,
  onAirCount,
  lastChecked,
  notice,
  refreshing,
  onRefresh,
  onFavorite,
  onRecall,
  onBack,
  onPowerOff,
}: {
  current: Channel | null;
  previous: Channel | null;
  channelCount: number;
  onAirCount: number;
  lastChecked: string | null;
  notice: string;
  refreshing: boolean;
  onRefresh: () => void;
  onFavorite: (slug: string) => void;
  onRecall: () => void;
  onBack: () => void;
  onPowerOff: () => void;
}) {
  return (
    <div className="mt-6">
      <button
        type="button"
        onClick={onBack}
        className="press -ml-1 flex items-center gap-0.5 text-[17px] font-medium text-[#0e7c6b]"
      >
        <ChevronLeft size={20} strokeWidth={2.4} aria-hidden />
        Guia
      </button>
      <h1 className="mt-2 text-[34px] font-bold leading-tight tracking-tight">Ajustes</h1>

      {current && (
        <section aria-label="Canal atual" className="mt-8">
          <h2 className="px-1 text-[13px] font-medium text-black/50">Canal atual</h2>
          <div className="mt-2 rounded-[20px] bg-white p-5 shadow-sm shadow-black/[0.04]">
            <p className="flex items-baseline gap-3">
              <span className="font-mono text-[14px] text-black/45">{pad(current.number)}</span>
              <span className="text-[22px] font-semibold tracking-tight">{current.name}</span>
            </p>
            <p className="mt-1 text-[14px] text-black/55">
              {SECTION_LABEL[current.category]}
              {current.liveTitle ? ` · ${current.liveTitle}` : ""}
            </p>
            <p className="mt-2.5 text-[15px] leading-relaxed text-black/65">
              {current.description}
            </p>
            <p className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onFavorite(current.slug)}
                aria-pressed={current.favorite}
                className="press flex items-center gap-1.5 rounded-full bg-black/[0.06] px-4 py-2 text-[15px] font-medium hover:bg-black/10"
              >
                <Star
                  size={16}
                  strokeWidth={2.2}
                  aria-hidden
                  fill={current.favorite ? "currentColor" : "none"}
                  className={current.favorite ? "text-[#0e7c6b]" : ""}
                />
                {current.favorite ? "Nos favoritos" : "Favoritar"}
              </button>
              {previous && (
                <button
                  type="button"
                  onClick={onRecall}
                  className="press flex items-center gap-1.5 rounded-full bg-black/[0.06] px-4 py-2 text-[15px] font-medium hover:bg-black/10"
                >
                  <History size={16} strokeWidth={2.2} aria-hidden />
                  Voltar a {previous.name}
                </button>
              )}
            </p>
          </div>
        </section>
      )}

      <section aria-label="Grade de canais" className="mt-8">
        <h2 className="px-1 text-[13px] font-medium text-black/50">Grade</h2>
        <div className="mt-2 overflow-hidden rounded-[20px] bg-white shadow-sm shadow-black/[0.04]">
          <SettingRow label="Canais gratuitos em português" value={String(channelCount)} />
          <SettingRow label="No ar agora" value={String(onAirCount)} />
          <SettingRow label="Última verificação" value={lastChecked ?? "—"} />
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="press flex w-full items-center gap-2.5 px-5 py-3.5 text-left text-[16px] font-medium text-[#0e7c6b] disabled:text-black/35"
          >
            <RefreshCw
              size={17}
              strokeWidth={2.2}
              aria-hidden
              className={refreshing ? "animate-spin" : ""}
            />
            {refreshing ? "Verificando canais…" : "Verificar a grade agora"}
          </button>
        </div>
        <p className="mt-2 px-1 text-[13px] leading-relaxed text-black/50">
          Todos os canais tocam dentro da tela. Canal que sai do ar aparece marcado no guia;
          a verificação renova os sinais.
        </p>
        {notice && (
          <p role="status" className="mt-2 px-1 text-[14px] font-medium text-black/65">
            {notice}
          </p>
        )}
      </section>

      <section aria-label="Teclado" className="mt-8">
        <h2 className="px-1 text-[13px] font-medium text-black/50">Teclado</h2>
        <div className="mt-2 overflow-hidden rounded-[20px] bg-white shadow-sm shadow-black/[0.04]">
          <SettingRow label="Trocar de canal" value="↑ ↓" mono />
          <SettingRow label="Volume" value="← →" mono />
          <SettingRow label="Sintonizar pelo número" value="0–9" mono />
          <SettingRow label="Abrir o guia" value="G" mono />
          <SettingRow label="Silenciar" value="M" mono />
          <SettingRow label="Tela cheia" value="F" mono />
          <SettingRow label="Voltar ao canal anterior" value="L" mono last />
        </div>
      </section>

      <section aria-label="Aparelho" className="mt-8">
        <h2 className="px-1 text-[13px] font-medium text-black/50">Aparelho</h2>
        <div className="mt-2 overflow-hidden rounded-[20px] bg-white shadow-sm shadow-black/[0.04]">
          <button
            type="button"
            onClick={onPowerOff}
            className="press flex w-full items-center gap-2.5 px-5 py-3.5 text-left text-[16px] font-medium text-[#d70015]"
          >
            <Power size={17} strokeWidth={2.2} aria-hidden />
            Desligar a TV
          </button>
        </div>
      </section>

      <p className="mt-10 text-center text-[13px] font-medium text-black/40">
        One Core. Infinite Directions.
      </p>
    </div>
  );
}

function SettingRow({
  label,
  value,
  mono = false,
  last = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  last?: boolean;
}) {
  return (
    <div className="relative flex items-center justify-between gap-4 px-5 py-3.5">
      {!last && (
        <span aria-hidden className="absolute bottom-0 left-5 right-0 h-px bg-black/[0.07]" />
      )}
      <span className="text-[16px] tracking-tight">{label}</span>
      <span className={`shrink-0 text-[15px] text-black/50 ${mono ? "font-mono" : ""}`}>
        {value}
      </span>
    </div>
  );
}

function OffAir({
  channel,
  label,
  onRetry,
  onNext,
}: {
  channel: Channel;
  label: string;
  onRetry?: () => void;
  onNext?: () => void;
}) {
  return (
    <div className="screen-in absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black px-6 text-center text-white">
      <p className="text-[13px] font-medium text-white/45">
        Canal {pad(channel.number)} · {SECTION_LABEL[channel.category]}
      </p>
      <p className="text-[32px] font-semibold leading-tight tracking-tight">{channel.name}</p>
      <p className="text-[15px] text-white/55">{label}</p>
      {(onRetry || onNext) && (
        <p className="mt-6 flex flex-wrap justify-center gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="press flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-[15px] font-semibold text-black"
            >
              <RefreshCw size={16} strokeWidth={2.2} aria-hidden />
              Tentar de novo
            </button>
          )}
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              className="press rounded-full bg-white/12 px-5 py-2.5 text-[15px] font-medium text-white hover:bg-white/20"
            >
              Próximo canal
            </button>
          )}
        </p>
      )}
    </div>
  );
}
