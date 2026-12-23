import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import { Bookmark, ChevronRight, House, Minus, Plus, Search, X } from "lucide-react";
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import mapaReserva from "./assets/mapa-reserva.png";
import terraTexture from "./assets/terra.jpg";
import sinthSimbolo from "./assets/sinth-simbolo.png";
import sinthWordmark from "./assets/sinth-wordmark.png";
import sinthLockup from "./assets/sinth-lockup.png";

const FIELDS = actionFields<typeof Actions>();

type Camera = ApiResponse<typeof api, "listCameras">["cameras"][number];
type Category = Camera["category"];
type Continent = Camera["continent"];

const CATEGORY_LABEL: Record<Category, string> = {
  clima: "clima",
  cidade: "cidade",
  aeroporto: "aeroporto",
  montanha: "montanha",
  rodovia: "rodovia",
  radio: "rádio",
  natureza: "natureza",
  praia: "praia",
  animal: "vida selvagem",
  hotel: "hotel",
  rua: "rua",
  empresa: "empresa",
  posto: "posto",
  outra: "outra",
};

const CONTINENT_LABEL: Record<Continent, string> = {
  "america-do-sul": "América do Sul",
  "america-do-norte": "América do Norte",
  europa: "Europa",
  africa: "África",
  asia: "Ásia",
  oceania: "Oceania",
};

const CONTINENT_ORDER: Continent[] = [
  "america-do-sul",
  "america-do-norte",
  "europa",
  "africa",
  "asia",
  "oceania",
];

// Curadoria de destaques: lugares que uma pessoa escolheria para abrir
// o atlas. Se um sair do ar, o próximo da lista assume.
const HIGHLIGHT_KEYS = [
  "copacabana",
  "times square",
  "torre eiffel",
  "shibuya",
  "maasai mara",
  "sydney",
  "veneza",
  "niagara",
  "monte fuji",
  "cataratas vitoria",
];

function fmtCoord(lat: number | null, lng: number | null): string {
  if (lat == null || lng == null) return "—";
  const la = `${Math.abs(lat).toFixed(2).replace(".", ",")}° ${lat < 0 ? "S" : "N"}`;
  const lo = `${Math.abs(lng).toFixed(2).replace(".", ",")}° ${lng < 0 ? "O" : "L"}`;
  return `${la}, ${lo}`;
}

function fmtKm(km: number | null): string {
  if (km == null) return "—";
  return `${km.toFixed(0)} km`;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function youtubeId(url: string): string | null {
  const m = url.match(
    /(?:youtube\.com\/(?:watch\?v=|live\/|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/,
  );
  return m?.[1] ?? null;
}

/**
 * Logomarca oficial da Sinth — arquivo original enviado pelo Alex
 * (workspace/user/files/108376_10_1zwu.png), apenas recortado com o
 * fundo branco tornado transparente. Sem redesenho, sem deformação:
 * cada recorte mantém a proporção exata do original (altura fixa,
 * largura automática). No modo escuro, inverte para branco.
 */
function SinthMark({ className = "h-8 w-auto" }: { className?: string }) {
  return (
    <img
      src={sinthSimbolo}
      alt=""
      aria-hidden
      width={402}
      height={420}
      className={`sinth-logo ${className}`}
    />
  );
}

/** Assinatura: símbolo e "sinth" itálica, ambos do arquivo original. */
function SinthSignature({ suffix }: { suffix?: string }) {
  return (
    <span className="inline-flex items-end gap-2.5 leading-none">
      <SinthMark className="h-9 w-auto shrink-0" />
      <img
        src={sinthWordmark}
        alt="sinth"
        width={406}
        height={127}
        className="sinth-logo h-[27px] w-auto shrink-0"
      />
      {suffix && (
        <span className="pb-[1px] text-[22px] font-medium leading-none tracking-tight text-[var(--dim)]">
          {suffix}
        </span>
      )}
    </span>
  );
}

function HlsPlayer({ src, title }: { src: string; title: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    setError(false);
    setReady(false);
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
      const onError = () => setError(true);
      video.addEventListener("error", onError);
      return () => video.removeEventListener("error", onError);
    }
    let destroyed = false;
    let hls: { destroy: () => void } | null = null;
    import("hls.js")
      .then(({ default: Hls }) => {
        if (destroyed || !ref.current) return;
        if (!Hls.isSupported()) {
          setError(true);
          return;
        }
        const instance = new Hls();
        hls = instance;
        instance.loadSource(src);
        instance.attachMedia(ref.current);
        instance.on(Hls.Events.ERROR, (_e, data) => {
          if (data.fatal) setError(true);
        });
      })
      .catch(() => setError(true));
    return () => {
      destroyed = true;
      hls?.destroy();
    };
  }, [src, retry]);
  if (error) {
    return (
      <div>
        <div className="flex aspect-video w-full items-center justify-center rounded-[24px] bg-black px-6 shadow-[0_24px_60px_rgba(0,0,0,0.28)]">
          <p className="serif-it text-lg text-white/70">sem sinal, por enquanto.</p>
        </div>
        <button
          type="button"
          onClick={() => setRetry((v) => v + 1)}
          className="press mt-3 rounded-full bg-[var(--surface2)] px-4 py-1.5 text-sm font-semibold"
        >
          tentar de novo
        </button>
      </div>
    );
  }
  return (
    <div>
      <video
        ref={ref}
        title={title}
        controls
        autoPlay
        muted={muted}
        playsInline
        onPlaying={() => setReady(true)}
        onCanPlay={() => setReady(true)}
        className="aspect-video w-full rounded-[24px] bg-black shadow-[0_24px_60px_rgba(0,0,0,0.28)]"
      />
      <div className="mt-3 flex items-center justify-between px-1">
        <p className="flex items-center gap-2 text-sm text-[var(--dim)]">
          <span className={`live-dot h-2 w-2 rounded-full ${ready ? "bg-[var(--live)]" : "bg-[var(--dim)]"}`} aria-hidden />
          {ready ? "ao vivo · transmissão direta" : "conectando…"}
        </p>
        <button
          type="button"
          onClick={() => {
            const next = !muted;
            setMuted(next);
            if (ref.current) ref.current.muted = next;
          }}
          aria-pressed={!muted}
          className="press rounded-full bg-[var(--surface2)] px-4 py-1.5 text-sm font-semibold"
        >
          {muted ? "ligar o som" : "desligar o som"}
        </button>
      </div>
    </div>
  );
}

function SnapshotPlayer({ src, title }: { src: string; title: string }) {
  const [tick, setTick] = useState(0);
  const [error, setError] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 15000);
    return () => clearInterval(t);
  }, []);
  if (error) {
    return (
      <div>
        <div className="flex aspect-video w-full items-center justify-center rounded-[24px] bg-black px-6 shadow-[0_24px_60px_rgba(0,0,0,0.28)]">
          <p className="serif-it text-lg text-white/70">sem sinal, por enquanto.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(false);
            setTick((v) => v + 1);
          }}
          className="press mt-3 rounded-full bg-[var(--surface2)] px-4 py-1.5 text-sm font-semibold"
        >
          tentar de novo
        </button>
      </div>
    );
  }
  const sep = src.includes("?") ? "&" : "?";
  return (
    <img
      src={`${src}${sep}t=${tick}`}
      alt={`Imagem ao vivo de ${title}`}
      onError={() => setError(true)}
      className="aspect-video w-full rounded-[24px] bg-black object-cover shadow-[0_24px_60px_rgba(0,0,0,0.28)]"
    />
  );
}

function Player({ cam }: { cam: Camera }) {
  if (cam.streamKind === "youtube") {
    const id = youtubeId(cam.streamUrl);
    if (id) {
      return (
        <iframe
          title={`Ao vivo: ${cam.name}`}
          src={`https://www.youtube.com/embed/${id}?autoplay=1&mute=1&playsinline=1&rel=0`}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          className="aspect-video w-full rounded-[24px] bg-black shadow-[0_24px_60px_rgba(0,0,0,0.28)]"
        />
      );
    }
  }
  if (cam.streamKind === "imagem") {
    return <SnapshotPlayer src={cam.streamUrl} title={cam.name} />;
  }
  return <HlsPlayer src={cam.streamUrl} title={cam.name} />;
}

/* ------------------------------------------------------------------ */
/* Globo terrestre: WebGL puro, projeção ortográfica estilo Google     */
/* Earth — arrastar gira, roda/pinça aproxima, ponto abre a câmera.    */
/* ------------------------------------------------------------------ */

type FlyTarget = { lat: number; lng: number; zoom: number; key: number };

const VERT = `
attribute vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uLat0;
uniform float uLng0;
uniform sampler2D uTex;
uniform float uHasTex;
const float PI = 3.141592653589793;
void main(){
  vec2 p = (gl_FragCoord.xy - uCenter) / uRadius;
  float r2 = dot(p, p);
  if (r2 > 1.0) {
    // Atmosfera em duas camadas: halo largo e difuso + borda luminosa.
    float d = sqrt(r2) - 1.0;
    float halo = exp(-d * 2.4) * 0.16;
    float rim = exp(-d * 9.0) * 0.55;
    vec3 glowCol = vec3(0.16, 0.45, 0.95) * halo + vec3(0.35, 0.65, 1.0) * rim;
    gl_FragColor = vec4(glowCol, clamp(halo + rim, 0.0, 1.0));
    return;
  }
  float rho = sqrt(r2);
  float c = asin(clamp(rho, 0.0, 1.0));
  float lat; float lng;
  if (rho < 0.0001) {
    lat = uLat0; lng = uLng0;
  } else {
    lat = asin(clamp(cos(c) * sin(uLat0) + (p.y * sin(c) * cos(uLat0)) / rho, -1.0, 1.0));
    lng = uLng0 + atan(p.x * sin(c), rho * cos(uLat0) * cos(c) - p.y * sin(uLat0) * sin(c));
  }
  vec2 uv = vec2((lng + PI) / (2.0 * PI), 0.5 - lat / PI);
  vec3 col = uHasTex > 0.5 ? texture2D(uTex, uv).rgb : vec3(0.04, 0.10, 0.22);
  float z = sqrt(1.0 - r2);
  vec3 n = vec3(p.x, p.y, z);
  vec3 light = normalize(vec3(-0.55, 0.45, 0.75));
  float ndl = dot(n, light);
  // Luz suave com terminador quente, como fim de tarde visto de órbita.
  float diff = 0.68 + 0.44 * smoothstep(-0.25, 0.9, ndl);
  float terminator = pow(1.0 - abs(ndl), 6.0);
  col = col * diff + vec3(0.95, 0.55, 0.28) * terminator * 0.10;
  // Brilho especular discreto e escurecimento de borda (limb darkening).
  vec3 refl = reflect(-light, n);
  float spec = pow(max(refl.z, 0.0), 42.0) * 0.10;
  col += vec3(0.75, 0.85, 1.0) * spec;
  col *= 0.80 + 0.20 * z;
  // Fresnel atmosférico na borda.
  float fres = pow(1.0 - z, 2.8);
  col += vec3(0.28, 0.52, 1.0) * fres * 0.42;
  // Gradação cinematográfica leve: sombras teal, saturação contida.
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, 1.07);
  col += vec3(-0.008, 0.014, 0.022) * (1.0 - luma);
  gl_FragColor = vec4(col, 1.0);
}
`;

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function wrapLng(lng: number): number {
  let v = lng;
  while (v > 180) v -= 360;
  while (v < -180) v += 360;
  return v;
}

type GlobeControls = {
  zoomIn: () => void;
  zoomOut: () => void;
  home: () => void;
};

function Globe({
  cameras,
  selectedId,
  home,
  fly,
  controlsRef,
  onSelect,
  onUnavailable,
}: {
  cameras: Camera[];
  selectedId: number | null;
  home: { lat: number; lng: number };
  fly: FlyTarget | null;
  controlsRef: { current: GlobeControls | null };
  onSelect: (id: number) => void;
  onUnavailable: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const rotatingRef = useRef(true);
  const stateRef = useRef({
    lat: -17,
    lng: -47,
    zoom: 1,
    anim: null as null | {
      fromLat: number;
      fromLng: number;
      fromZoom: number;
      toLat: number;
      toLng: number;
      toZoom: number;
      // Recuo de zoom no meio do voo (arco estilo Google Earth).
      arc: number;
      start: number;
      dur: number;
    },
    dragging: false,
    velLat: 0,
    velLng: 0,
    lastInteract: 0,
    reduced:
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
  const dataRef = useRef({ cameras, selectedId, home, onSelect, onUnavailable });
  dataRef.current = { cameras, selectedId, home, onSelect, onUnavailable };

  function flyTo(lat: number, lng: number, zoom: number) {
    const s = stateRef.current;
    // Voo cinematográfico: duração e recuo proporcionais à distância —
    // longe, a câmera sobe, atravessa e desce sobre o ponto.
    const dLat = clamp(lat, -78, 78) - s.lat;
    const dLng = wrapLng(lng - s.lng);
    const dist = Math.hypot(dLat, dLng);
    s.velLat = 0;
    s.velLng = 0;
    s.anim = {
      fromLat: s.lat,
      fromLng: s.lng,
      fromZoom: s.zoom,
      toLat: clamp(lat, -78, 78),
      toLng: s.lng + dLng,
      toZoom: clamp(zoom, 0.72, 3.4),
      arc: clamp(dist / 160, 0, 1) * 0.5,
      start: performance.now(),
      dur: s.reduced ? 1 : clamp(720 + dist * 11, 760, 2400),
    };
    s.lastInteract = performance.now();
  }

  useEffect(() => {
    if (fly) flyTo(fly.lat, fly.lng, fly.zoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fly?.key]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const glCanvas = glCanvasRef.current;
    const overlay = overlayRef.current;
    if (!wrap || !glCanvas || !overlay) return;
    const gl = glCanvas.getContext("webgl", {
      alpha: true,
      antialias: true,
    }) as WebGLRenderingContext | null;
    const ctx2d = overlay.getContext("2d");
    if (!gl || !ctx2d) {
      dataRef.current.onUnavailable();
      return;
    }

    function compile(type: number, src: string): WebGLShader | null {
      const sh = gl!.createShader(type);
      if (!sh) return null;
      gl!.shaderSource(sh, src);
      gl!.compileShader(sh);
      if (!gl!.getShaderParameter(sh, gl!.COMPILE_STATUS)) return null;
      return sh;
    }
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    const program = gl.createProgram();
    if (!vs || !fs || !program) {
      dataRef.current.onUnavailable();
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      dataRef.current.onUnavailable();
      return;
    }
    gl.useProgram(program);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const aPos = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const uni = (name: string) => gl.getUniformLocation(program, name);
    const uRes = uni("uRes");
    const uCenter = uni("uCenter");
    const uRadius = uni("uRadius");
    const uLat0 = uni("uLat0");
    const uLng0 = uni("uLng0");
    const uHasTex = uni("uHasTex");

    const tex = gl.createTexture();
    let hasTex = 0;
    const img = new Image();
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      hasTex = 1;
    };
    img.onerror = () => dataRef.current.onUnavailable();
    img.src = terraTexture;

    let width = 0;
    let height = 0;
    let dpr = 1;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      for (const canvas of [glCanvas, overlay]) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const project = (
      lat: number,
      lng: number,
      viewLat: number,
      viewLng: number,
      radius: number,
    ) => {
      const rad = Math.PI / 180;
      const phi = lat * rad;
      const phi0 = viewLat * rad;
      const dLambda = (lng - viewLng) * rad;
      const cosc =
        Math.sin(phi0) * Math.sin(phi) +
        Math.cos(phi0) * Math.cos(phi) * Math.cos(dLambda);
      const x = Math.cos(phi) * Math.sin(dLambda);
      const y =
        Math.cos(phi0) * Math.sin(phi) -
        Math.sin(phi0) * Math.cos(phi) * Math.cos(dLambda);
      return {
        sx: width / 2 + x * radius,
        sy: height / 2 - y * radius,
        cosc,
      };
    };

    let raf = 0;
    let lastFrame = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const s = stateRef.current;
      const dt = Math.min(64, now - lastFrame);
      lastFrame = now;
      if (s.anim) {
        const t = clamp((now - s.anim.start) / s.anim.dur, 0, 1);
        // Smootherstep: partida e chegada macias, travessia fluida.
        const e = t * t * t * (t * (t * 6 - 15) + 10);
        s.lat = s.anim.fromLat + (s.anim.toLat - s.anim.fromLat) * e;
        s.lng = wrapLng(s.anim.fromLng + (s.anim.toLng - s.anim.fromLng) * e);
        const zoomBase =
          s.anim.fromZoom + (s.anim.toZoom - s.anim.fromZoom) * e;
        s.zoom = Math.max(0.62, zoomBase - Math.sin(Math.PI * t) * s.anim.arc);
        if (t >= 1) s.anim = null;
      } else if (
        !s.dragging &&
        !s.reduced &&
        (Math.abs(s.velLng) > 0.4 || Math.abs(s.velLat) > 0.4)
      ) {
        // Inércia ao soltar o arrasto, desacelerando como uma câmera real.
        s.lng = wrapLng(s.lng + (s.velLng * dt) / 1000);
        s.lat = clamp(s.lat + (s.velLat * dt) / 1000, -78, 78);
        const decay = Math.exp(-dt / 420);
        s.velLng *= decay;
        s.velLat *= decay;
      } else if (
        rotatingRef.current &&
        !s.reduced &&
        now - s.lastInteract > 6000
      ) {
        s.lng = wrapLng(s.lng + dt * 0.0016);
      }
      const radius = Math.min(width, height) * 0.44 * s.zoom;

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uRes, glCanvas.width, glCanvas.height);
      gl.uniform2f(uCenter, glCanvas.width / 2, glCanvas.height / 2);
      gl.uniform1f(uRadius, radius * dpr);
      gl.uniform1f(uLat0, (s.lat * Math.PI) / 180);
      gl.uniform1f(uLng0, (s.lng * Math.PI) / 180);
      gl.uniform1f(uHasTex, hasTex);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Pontos das câmeras (módulos quadrados) + casa (Nepomuceno).
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx2d.clearRect(0, 0, width, height);
      const { cameras: cams, selectedId: selId, home: homePos } = dataRef.current;
      const homeP = project(homePos.lat, homePos.lng, s.lat, s.lng, radius);
      if (homeP.cosc > 0.08) {
        ctx2d.strokeStyle = "#f4f4f1";
        ctx2d.lineWidth = 2;
        ctx2d.strokeRect(homeP.sx - 6, homeP.sy - 6, 12, 12);
        ctx2d.fillStyle = "#f4f4f1";
        ctx2d.fillRect(homeP.sx - 2, homeP.sy - 2, 4, 4);
      }
      for (const cam of cams) {
        if (cam.lat == null || cam.lng == null) continue;
        const p = project(cam.lat, cam.lng, s.lat, s.lng, radius);
        if (p.cosc <= 0.02) continue;
        const isSel = cam.id === selId;
        const size = isSel ? 9 : 5;
        const alpha = clamp(0.35 + p.cosc, 0, 1);
        ctx2d.globalAlpha = alpha;
        // Papel para todas; o acento teal só marca a escolhida e as guardadas.
        ctx2d.fillStyle = isSel || cam.favorite ? "#2bd9c0" : "#f4f4f1";
        ctx2d.fillRect(p.sx - size / 2, p.sy - size / 2, size, size);
        ctx2d.strokeStyle = "rgba(5,7,10,0.85)";
        ctx2d.lineWidth = 1.2;
        ctx2d.strokeRect(p.sx - size / 2, p.sy - size / 2, size, size);
        ctx2d.globalAlpha = 1;
        if (isSel) {
          // Anéis de foco expandindo, como o enquadramento de uma câmera.
          if (!stateRef.current.reduced) {
            for (const phase of [0, 0.5]) {
              const t = ((now / 1800 + phase) % 1 + 1) % 1;
              ctx2d.globalAlpha = (1 - t) * 0.55;
              ctx2d.strokeStyle = "#f4f4f1";
              ctx2d.lineWidth = 1.5;
              ctx2d.beginPath();
              ctx2d.arc(p.sx, p.sy, 11 + t * 16, 0, Math.PI * 2);
              ctx2d.stroke();
            }
            ctx2d.globalAlpha = 1;
          }
          ctx2d.strokeStyle = "#f4f4f1";
          ctx2d.lineWidth = 2;
          ctx2d.beginPath();
          ctx2d.arc(p.sx, p.sy, 11, 0, Math.PI * 2);
          ctx2d.stroke();
        }
      }
    };
    raf = requestAnimationFrame(frame);

    // Interação: arrastar gira, pinça/roda aproxima, toque abre câmera.
    const pointers = new Map<number, { x: number; y: number }>();
    let downAt: { x: number; y: number; t: number } | null = null;
    let moved = 0;
    let pinchDist = 0;
    let lastMoveT = 0;
    const s = stateRef.current;

    const onPointerDown = (e: PointerEvent) => {
      overlay.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      s.dragging = true;
      s.velLat = 0;
      s.velLng = 0;
      lastMoveT = performance.now();
      if (pointers.size === 1) {
        downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
        moved = 0;
      }
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        if (a && b) pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
      s.anim = null;
      s.lastInteract = performance.now();
    };
    const onPointerMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved += Math.abs(dx) + Math.abs(dy);
      s.lastInteract = performance.now();
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        if (a && b && pinchDist > 0) {
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          s.zoom = clamp(s.zoom * (dist / pinchDist), 0.72, 3.4);
          pinchDist = dist;
        }
        return;
      }
      const radius = Math.min(width, height) * 0.44 * s.zoom;
      const degPerPx = 57.3 / Math.max(60, radius);
      s.lng = wrapLng(s.lng - dx * degPerPx);
      s.lat = clamp(s.lat + dy * degPerPx, -78, 78);
      const now = performance.now();
      const dtMs = Math.max(8, now - lastMoveT);
      lastMoveT = now;
      // Velocidade suavizada para a inércia ao soltar (graus/segundo).
      s.velLng = s.velLng * 0.55 + ((-dx * degPerPx) / dtMs) * 1000 * 0.45;
      s.velLat = s.velLat * 0.55 + ((dy * degPerPx) / dtMs) * 1000 * 0.45;
    };
    const onPointerUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size === 0) s.dragging = false;
      s.lastInteract = performance.now();
      if (
        downAt &&
        moved < 7 &&
        performance.now() - downAt.t < 450 &&
        pointers.size === 0
      ) {
        const rect = overlay.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const radius = Math.min(width, height) * 0.44 * s.zoom;
        let best: { id: number; d: number } | null = null;
        for (const cam of dataRef.current.cameras) {
          if (cam.lat == null || cam.lng == null) continue;
          const p = project(cam.lat, cam.lng, s.lat, s.lng, radius);
          if (p.cosc <= 0.05) continue;
          const d = Math.hypot(p.sx - px, p.sy - py);
          if (d < 22 && (!best || d < best.d)) best = { id: cam.id, d };
        }
        if (best) dataRef.current.onSelect(best.id);
      }
      if (pointers.size === 0) downAt = null;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      s.anim = null;
      s.lastInteract = performance.now();
      s.zoom = clamp(s.zoom * Math.exp(-e.deltaY * 0.0012), 0.72, 3.4);
    };
    overlay.addEventListener("pointerdown", onPointerDown);
    overlay.addEventListener("pointermove", onPointerMove);
    overlay.addEventListener("pointerup", onPointerUp);
    overlay.addEventListener("pointercancel", onPointerUp);
    overlay.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      overlay.removeEventListener("pointerdown", onPointerDown);
      overlay.removeEventListener("pointermove", onPointerMove);
      overlay.removeEventListener("pointerup", onPointerUp);
      overlay.removeEventListener("pointercancel", onPointerUp);
      overlay.removeEventListener("wheel", onWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const zoomBy = (factor: number) => {
    const s = stateRef.current;
    // Zoom dos botões também é voo curto e suave, não um salto.
    flyTo(s.lat, s.lng, s.zoom * factor);
  };

  controlsRef.current = {
    zoomIn: () => zoomBy(1.35),
    zoomOut: () => zoomBy(0.74),
    home: () => flyTo(home.lat, home.lng, 1.15),
  };

  return (
    <div
      ref={wrapRef}
      className="settle relative h-[60vh] max-h-[700px] min-h-[380px] w-full touch-none overflow-hidden bg-black outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
      tabIndex={0}
      role="application"
      aria-label="Globo terrestre com câmeras ao vivo. Arraste para girar, use os botões para aproximar, toque num ponto para abrir a câmera. Setas do teclado giram o globo."
      onKeyDown={(e) => {
        const s = stateRef.current;
        s.lastInteract = performance.now();
        if (e.key === "ArrowLeft") s.lng = wrapLng(s.lng - 12);
        else if (e.key === "ArrowRight") s.lng = wrapLng(s.lng + 12);
        else if (e.key === "ArrowUp") s.lat = clamp(s.lat + 8, -78, 78);
        else if (e.key === "ArrowDown") s.lat = clamp(s.lat - 8, -78, 78);
        else if (e.key === "+" || e.key === "=") zoomBy(1.25);
        else if (e.key === "-") zoomBy(0.8);
        else return;
        e.preventDefault();
      }}
    >
      <canvas ref={glCanvasRef} className="absolute inset-0" aria-hidden />
      <canvas
        ref={overlayRef}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
        aria-hidden
      />
    </div>
  );
}

/** Linha de índice: número, cidade, nome em itálico, distância. Nada além. */
function CameraRow({
  cam,
  index,
  selected,
  onChoose,
}: {
  cam: Camera;
  index: number;
  selected: boolean;
  onChoose: (id: number) => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onChoose(cam.id)}
        aria-pressed={selected}
        aria-label={`Assistir ${cam.name}, ${cam.city}, ${cam.country}`}
        className={`press group flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left hover:bg-[var(--surface)] ${
          selected ? "bg-[var(--surface)] shadow-[0_8px_24px_rgba(0,0,0,0.08)]" : ""
        }`}
      >
        <span className="w-6 shrink-0 font-mono text-[11px] text-[var(--dim)]">
          {pad(index + 1)}
        </span>
        <span
          className={`live-dot h-2 w-2 shrink-0 rounded-full ${
            selected ? "bg-[var(--live)]" : "bg-[var(--border)]"
          }`}
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span
            className={`block truncate text-base leading-snug ${
              selected ? "font-bold" : "font-semibold"
            }`}
          >
            {cam.city}
          </span>
          <span className="serif-it block truncate text-sm leading-snug text-[var(--dim)]">
            {cam.name}
            {cam.origin === "usuario" ? " — sua" : ""}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-mono text-[11px] text-[var(--dim)]">
            {fmtKm(cam.distanceKm)}
          </span>
          <span className="block text-[11px] text-[var(--dim)]">{cam.country}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--dim)] opacity-50 transition group-hover:opacity-100" aria-hidden />
      </button>
    </li>
  );
}

function SectionHead({ title, note }: { title: string; note: string }) {
  return (
    <div className="px-3 pb-3">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-0.5 text-sm text-[var(--dim)]">{note}</p>
    </div>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const data = useQuery({
    queryKey: ["cameras"],
    queryFn: () => api.listCameras({}),
  });
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["cameras"] });

  const [selectedId, setSelectedId] = useState<number | null>(() => {
    try {
      const saved = Number(localStorage.getItem("sinth-cam:last"));
      return Number.isFinite(saved) && saved > 0 ? saved : null;
    } catch {
      return null;
    }
  });
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [search, setSearch] = useState("");
  const [showIndex, setShowIndex] = useState(false);
  const [globeUnavailable, setGlobeUnavailable] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [notice, setNotice] = useState("");
  const [fly, setFly] = useState<FlyTarget | null>(null);
  const playerRef = useRef<HTMLElement>(null);
  const globeControls = useRef<GlobeControls | null>(null);

  const refresh = useMutation({
    mutationFn: () => api.refreshCameras({}),
    onSuccess: ({ summary }) => setNotice(summary),
    onError: () => setNotice("Não deu para atualizar agora."),
    onSettled: invalidate,
  });
  const favorite = useMutation({
    mutationFn: (id: number) => api.toggleFavorite({ id }),
    onError: () => setNotice("Não foi possível atualizar o favorito."),
    onSettled: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.removeCamera({ id }),
    onSuccess: () => {
      setSelectedId(null);
      setNotice("Câmera removida.");
    },
    onError: () => setNotice("Não foi possível remover."),
    onSettled: invalidate,
  });

  const cameras = useMemo(() => {
    const rows = data.data?.cameras ?? [];
    return [...rows].sort(
      (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity),
    );
  }, [data.data]);
  const center = data.data?.center ?? { lat: -21.23421, lng: -45.23558 };
  const scan = data.data?.scan ?? null;
  const countries = useMemo(
    () => new Set(cameras.map((c) => c.country)).size,
    [cameras],
  );
  const selected =
    cameras.find((c) => c.id === selectedId) ?? cameras[0] ?? null;

  const visible = useMemo(() => {
    const q = normalize(search.trim());
    return cameras.filter((c) => {
      if (onlyFavorites && !c.favorite) return false;
      if (!q) return true;
      return normalize(`${c.name} ${c.city} ${c.country}`).includes(q);
    });
  }, [cameras, onlyFavorites, search]);

  const groups = useMemo(
    () =>
      CONTINENT_ORDER.map((continent) => ({
        continent,
        cams: visible.filter((c) => c.continent === continent),
      })).filter((g) => g.cams.length > 0),
    [visible],
  );

  // Curadoria da página: perto de casa (uma por cidade) e destaques.
  // A lista completa só aparece quando pedida — busca, guardadas, índice.
  const nearHome = useMemo(() => {
    const seen = new Set<string>();
    const picks: Camera[] = [];
    for (const cam of cameras) {
      if (seen.has(cam.city)) continue;
      seen.add(cam.city);
      picks.push(cam);
      if (picks.length === 5) break;
    }
    return picks;
  }, [cameras]);
  const highlights = useMemo(() => {
    const picks: Camera[] = [];
    for (const key of HIGHLIGHT_KEYS) {
      const cam = cameras.find(
        (c) =>
          normalize(`${c.name} ${c.city}`).includes(key) &&
          !picks.some((p) => p.id === c.id),
      );
      if (cam) picks.push(cam);
      if (picks.length === 6) break;
    }
    return picks;
  }, [cameras]);
  const indexOpen = showIndex || onlyFavorites || search.trim().length > 0;

  function choose(id: number, opts?: { fly?: boolean; scroll?: boolean }) {
    setSelectedId(id);
    try {
      localStorage.setItem("sinth-cam:last", String(id));
    } catch {
      // Sem persistência, a escolha vale para a sessão.
    }
    const cam = cameras.find((c) => c.id === id);
    if (opts?.fly && cam && cam.lat != null && cam.lng != null) {
      setFly({ lat: cam.lat, lng: cam.lng, zoom: 1.65, key: Date.now() });
    }
    if (opts?.scroll) {
      requestAnimationFrame(() =>
        playerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    }
  }

  function step(dir: 1 | -1) {
    const pool = visible.length > 0 ? visible : cameras;
    if (pool.length === 0 || !selected) return;
    const at = pool.findIndex((c) => c.id === selected.id);
    const next = pool[(at + dir + pool.length) % pool.length];
    if (next) choose(next.id, { fly: true });
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (target?.getAttribute("role") === "application") return;
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const scanTime = scan
    ? new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo",
      }).format(new Date(scan.checkedAt))
    : null;

  const textAction =
    "press inline-flex items-center gap-1.5 rounded-full bg-[var(--surface2)] px-4 py-2 text-sm font-semibold hover:opacity-80";
  const nearest = cameras[0] ?? null;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-6xl px-5 pb-16 sm:px-8">
        {/* Cabeçalho: assinatura oficial da Sinth e o slogan, com discrição. */}
        <header className="sticky top-0 z-40 -mx-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 bg-[color-mix(in_srgb,var(--bg)_76%,transparent)] px-5 py-3 backdrop-blur-xl backdrop-saturate-150 sm:-mx-8 sm:px-8">
          <p>
            <SinthSignature suffix="cam" />
          </p>
          <p className="flex items-center gap-4 pb-0.5 text-[12px] font-medium text-[var(--dim)]">
            {cameras.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="live-dot h-2 w-2 rounded-full bg-[var(--live)]" aria-hidden />
                {cameras.length} ao vivo · {countries} países
              </span>
            )}
            <span className="hidden sm:inline">One Core. Infinite Directions.</span>
          </p>
        </header>

        {data.isPending ? (
          <p className="py-32 text-center text-lg text-[var(--dim)]">
            abrindo o atlas…
          </p>
        ) : data.isError ? (
          <p className="py-32 text-center text-sm">
            Não foi possível carregar.{" "}
            <button
              type="button"
              className="font-semibold underline underline-offset-4"
              onClick={() => data.refetch()}
            >
              Tentar de novo
            </button>
          </p>
        ) : !selected ? (
          <p className="py-32 text-center text-lg text-[var(--dim)]">
            Nenhuma câmera no ar agora.
          </p>
        ) : (
          <>
            {/* Abertura: uma frase, muito vazio. */}
            <div className="px-2 pb-10 pt-12 text-center sm:pt-16">
              <h1 className="text-5xl font-semibold leading-[1.04] tracking-[-0.028em] sm:text-7xl">
                A Terra, agora.
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-[var(--dim)] sm:text-xl">
                Câmeras públicas ao vivo no mundo inteiro, a partir de
                Nepomuceno. Gire o globo, toque num ponto — a imagem abre aqui.
              </p>
              <dl className="mx-auto mt-10 grid max-w-2xl grid-cols-3 gap-4 text-center">
                <div className="flex flex-col">
                  <dt className="order-2 mt-1 block text-[13px] text-[var(--dim)]">câmeras ao vivo</dt>
                  <dd className="text-3xl font-semibold tracking-tight sm:text-4xl">{cameras.length}</dd>
                </div>
                <div className="flex flex-col">
                  <dt className="order-2 mt-1 block text-[13px] text-[var(--dim)]">países</dt>
                  <dd className="text-3xl font-semibold tracking-tight sm:text-4xl">{countries}</dd>
                </div>
                <div className="flex flex-col">
                  <dt className="order-2 mt-1 block text-[13px] text-[var(--dim)]">
                    a mais perto{nearest ? ` · ${nearest.city}` : ""}
                  </dt>
                  <dd className="text-3xl font-semibold tracking-tight sm:text-4xl">
                    {nearest ? fmtKm(nearest.distanceKm) : "—"}
                  </dd>
                </div>
              </dl>
            </div>

            {/* O globo como prancha: faixa preta de ponta a ponta,
                legenda e controles fora da imagem. */}
            <section
              aria-label="Globo de câmeras"
              className="relative overflow-hidden rounded-[28px] bg-black shadow-[0_32px_80px_rgba(0,0,0,0.35)] ring-1 ring-black/10"
            >
              {globeUnavailable ? (
                <img
                  src={mapaReserva}
                  alt="Mapa da região de Nepomuceno-MG"
                  className="h-72 w-full object-cover"
                  width={900}
                  height={620}
                />
              ) : (
                <Globe
                  cameras={cameras}
                  selectedId={selected.id}
                  home={center}
                  fly={fly}
                  controlsRef={globeControls}
                  onSelect={(id) => choose(id, { fly: true, scroll: true })}
                  onUnavailable={() => setGlobeUnavailable(true)}
                />
              )}
              {/* Informação essencial sobre o globo, em vidro fosco:
                  onde estamos e como mover — nada além. */}
              <div className="glass pointer-events-none absolute bottom-4 left-4 max-w-[calc(100%-11.5rem)] rounded-2xl px-4 py-3 text-white sm:max-w-[60%]">
                <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">
                  <span className="live-dot h-2 w-2 rounded-full bg-[var(--live)]" aria-hidden />
                  ao vivo · {CATEGORY_LABEL[selected.category]}
                </p>
                <p className="mt-0.5 text-base font-semibold leading-tight sm:text-lg">
                  {selected.city}
                </p>
                <p className="truncate text-[13px] text-white/70">
                  {selected.country} · {fmtKm(selected.distanceKm)}<span className="hidden sm:inline"> de Nepomuceno</span>
                </p>
              </div>
              {!globeUnavailable && (
                <div className="glass absolute bottom-4 right-4 flex items-center rounded-full p-1 text-white">
                  <button
                    type="button"
                    aria-label="Afastar"
                    className="flex h-10 w-10 items-center justify-center rounded-full"
                    onClick={() => globeControls.current?.zoomOut()}
                  >
                    <Minus className="h-5 w-5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label="Aproximar"
                    className="flex h-10 w-10 items-center justify-center rounded-full"
                    onClick={() => globeControls.current?.zoomIn()}
                  >
                    <Plus className="h-5 w-5" aria-hidden />
                  </button>
                  <span className="mx-1 h-6 w-px bg-white/20" aria-hidden />
                  <button
                    type="button"
                    aria-label="Voltar a Nepomuceno"
                    className="flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold"
                    onClick={() => globeControls.current?.home()}
                  >
                    <House className="h-4 w-4" aria-hidden />
                    <span className="hidden sm:inline">Nepomuceno</span>
                  </button>
                </div>
              )}
            </section>
            <p className="pt-3 text-center text-[13px] text-[var(--dim)]">
              Arraste para girar · pinça ou roda para aproximar · o quadrado
              vazado é Nepomuceno
            </p>

            {/* A câmera escolhida: imagem à esquerda, ficha à direita. */}
            <section
              ref={playerRef}
              aria-label="Câmera selecionada"
              className="mt-12 grid scroll-mt-6 gap-x-12 gap-y-6 lg:grid-cols-[1fr_300px]"
            >
              <div key={selected.id} className="settle order-2 lg:order-1">
                <Player cam={selected} />
              </div>
              <div key={`ficha-${selected.id}`} className="settle order-1 lg:order-2">
                <p className="inline-flex items-center gap-2 rounded-full bg-[var(--surface)] px-3 py-1 text-[12px] font-semibold text-[var(--dim)] shadow-[0_4px_16px_rgba(0,0,0,0.06)]">
                  <span className="live-dot h-2 w-2 rounded-full bg-[var(--live)]" aria-hidden />
                  Ao vivo · {CATEGORY_LABEL[selected.category]}
                </p>
                <h2 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-[-0.02em] sm:text-5xl">
                  {selected.city}
                </h2>
                <p className="mt-2 text-lg leading-snug text-[var(--dim)]">
                  {selected.name}
                </p>
                <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5 rounded-[24px] bg-[var(--surface)] p-5 shadow-[0_12px_36px_rgba(0,0,0,0.07)]">
                  <div>
                    <dt className="text-[12px] font-medium text-[var(--dim)]">País</dt>
                    <dd className="mt-0.5 font-semibold">{selected.country}</dd>
                  </div>
                  <div>
                    <dt className="text-[12px] font-medium text-[var(--dim)]">De Nepomuceno</dt>
                    <dd className="mt-0.5 font-semibold">{fmtKm(selected.distanceKm)}</dd>
                  </div>
                  <div>
                    <dt className="text-[12px] font-medium text-[var(--dim)]">Continente</dt>
                    <dd className="mt-0.5 font-semibold">{CONTINENT_LABEL[selected.continent]}</dd>
                  </div>
                  <div>
                    <dt className="text-[12px] font-medium text-[var(--dim)]">Coordenadas</dt>
                    <dd className="mt-0.5 font-mono text-[13px] font-medium">
                      {fmtCoord(selected.lat, selected.lng)}
                    </dd>
                  </div>
                </dl>
                <p className="mt-6 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    className={textAction}
                    onClick={() => step(-1)}
                  >
                    ← anterior
                  </button>
                  <button
                    type="button"
                    className={textAction}
                    onClick={() => step(1)}
                  >
                    próxima →
                  </button>
                  <button
                    type="button"
                    className={`${textAction} ${
                      selected.favorite
                        ? "bg-[var(--ink)] text-[var(--paper)]"
                        : ""
                    }`}
                    aria-pressed={selected.favorite}
                    onClick={() => favorite.mutate(selected.id)}
                  >
                    <Bookmark
                      className="h-4 w-4"
                      fill={selected.favorite ? "currentColor" : "none"}
                      aria-hidden
                    />
                    {selected.favorite ? "guardada" : "guardar"}
                  </button>
                  {selected.origin === "usuario" && (
                    <button
                      type="button"
                      className={`${textAction} text-[var(--live)] disabled:opacity-60`}
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(selected.id)}
                    >
                      remover
                    </button>
                  )}
                </p>
              </div>
            </section>

            {/* Curadoria, não catálogo: duas seleções curtas. */}
            {!indexOpen && (
              <section
                aria-label="Seleção de câmeras"
                className="mt-16 grid gap-x-12 gap-y-12 lg:grid-cols-2"
              >
                <div>
                  <SectionHead
                    title="Perto de casa"
                    note="as mais próximas de Nepomuceno"
                  />
                  <ul>
                    {nearHome.map((cam, i) => (
                      <CameraRow
                        key={cam.id}
                        cam={cam}
                        index={i}
                        selected={selected.id === cam.id}
                        onChoose={(id) => choose(id, { fly: true, scroll: true })}
                      />
                    ))}
                  </ul>
                </div>
                <div>
                  <SectionHead
                    title="Destaques do mundo"
                    note="uma seleção, sem pressa"
                  />
                  <ul>
                    {highlights.map((cam, i) => (
                      <CameraRow
                        key={cam.id}
                        cam={cam}
                        index={i}
                        selected={selected.id === cam.id}
                        onChoose={(id) => choose(id, { fly: true, scroll: true })}
                      />
                    ))}
                  </ul>
                </div>
              </section>
            )}

            {/* Procurar e o índice completo — só quando pedidos. */}
            <section aria-label="Procurar câmeras" className="mt-16">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex min-w-52 flex-1 items-center gap-2.5 rounded-full bg-[var(--surface2)] px-4 py-2.5">
                  <Search className="h-4 w-4 shrink-0 text-[var(--dim)]" aria-hidden />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Procurar cidade ou país"
                    aria-label="Buscar por cidade ou país"
                    className="w-full bg-transparent text-base outline-none placeholder:text-[var(--dim)]"
                  />
                </label>
                <p className="flex gap-2.5">
                  <button
                    type="button"
                    className={`${textAction} ${onlyFavorites ? "bg-[var(--ink)] text-[var(--paper)]" : ""}`}
                    aria-pressed={onlyFavorites}
                    onClick={() => setOnlyFavorites((v) => !v)}
                  >
                    guardadas
                  </button>
                  <button
                    type="button"
                    className={`${textAction} ${showIndex ? "bg-[var(--ink)] text-[var(--paper)]" : ""}`}
                    aria-expanded={showIndex}
                    onClick={() => setShowIndex((v) => !v)}
                  >
                    {showIndex ? "fechar o índice" : `índice completo · ${cameras.length}`}
                  </button>
                </p>
              </div>

              {indexOpen &&
                (visible.length === 0 ? (
                  <p className="py-10 text-center text-base text-[var(--dim)]">
                    {onlyFavorites && !search
                      ? "Nada guardado ainda — use “guardar” numa câmera."
                      : "Nada com esse nome, por enquanto."}
                  </p>
                ) : (
                  <div className="mt-8 grid gap-x-12 gap-y-10 md:grid-cols-2">
                    {groups.map(({ continent, cams }) => (
                      <div key={continent}>
                        <h3 className="px-3 text-lg font-semibold tracking-tight">
                          {CONTINENT_LABEL[continent]}
                          <span className="ml-2 text-sm font-medium text-[var(--dim)]">
                            {cams.length} ao vivo
                          </span>
                        </h3>
                        <ul className="mt-1">
                          {cams.map((cam, i) => (
                            <CameraRow
                              key={cam.id}
                              cam={cam}
                              index={i}
                              selected={selected.id === cam.id}
                              onChoose={(id) =>
                                choose(id, { fly: true, scroll: true })
                              }
                            />
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ))}
            </section>

            {/* Expediente: ajustes e sobre, num lugar só, sem pressa. */}
            <footer className="mt-20 rounded-[24px] bg-[var(--surface)] p-5 shadow-[0_12px_36px_rgba(0,0,0,0.06)] sm:p-6">
              <details>
                <summary className="cursor-pointer text-sm font-semibold">
                  ajustes e sobre
                </summary>
                <div className="mt-4 max-w-xl space-y-4 text-sm leading-relaxed text-[var(--dim)]">
                  <p>
                    {cameras.length} câmeras no ar em {countries} países
                    {scanTime && <>, conferidas em {scanTime}</>}. A varredura
                    diária verifica cada transmissão e procura câmeras novas
                    em Nepomuceno e no mundo.
                  </p>
                  {!scan?.foundInNepomuceno && (
                    <p>
                      Nepomuceno ainda não tem uma câmera pública que toque
                      aqui dentro. Até lá, ela é o ponto de partida — o
                      quadrado vazado no globo.
                    </p>
                  )}
                  <p className="flex flex-wrap gap-x-6 gap-y-2">
                    <button
                      type="button"
                      className={`${textAction} disabled:opacity-60`}
                      disabled={refresh.isPending}
                      onClick={() => refresh.mutate()}
                    >
                      {refresh.isPending ? "varrendo o mundo…" : "atualizar agora"}
                    </button>
                    <button
                      type="button"
                      className={textAction}
                      aria-expanded={showAdd}
                      onClick={() => setShowAdd((v) => !v)}
                    >
                      adicionar uma câmera
                    </button>
                  </p>
                  {notice && (
                    <p role="status" className="font-mono text-xs">
                      {notice}
                    </p>
                  )}
                  {showAdd && (
                    <AddCameraForm
                      onDone={(cam) => {
                        setShowAdd(false);
                        choose(cam.id, { fly: true, scroll: true });
                        setNotice(`“${cam.name}” entrou.`);
                        invalidate();
                      }}
                      onCancel={() => setShowAdd(false)}
                    />
                  )}
                </div>
              </details>
              {/* Assinatura completa, do arquivo original: símbolo,
                  "sinth" e o slogan, sem deformar as proporções. */}
              <div className="mt-10 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
                <img
                  src={sinthLockup}
                  alt="sinth — One Core. Infinite Directions."
                  width={416}
                  height={665}
                  className="sinth-logo h-28 w-auto"
                />
                <p className="font-mono text-[11px] text-[var(--dim)]">
                  sinth cam · Terra: Solar System Scope, CC BY 4.0
                  {globeUnavailable &&
                    " · mapa: © OpenStreetMap contributors"}
                </p>
              </div>
            </footer>
          </>
        )}
      </main>
    </div>
  );
}

function AddCameraForm({
  onDone,
  onCancel,
}: {
  onDone: (cam: Camera) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [city, setCity] = useState("Nepomuceno");
  const [country, setCountry] = useState("Brasil");
  const [continent, setContinent] = useState<Continent>("america-do-sul");
  const [url, setUrl] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [error, setError] = useState("");

  const add = useMutation({
    mutationFn: () =>
      api.addCamera({
        name: name.trim(),
        city: city.trim(),
        country: country.trim(),
        continent,
        url: url.trim(),
        lat: lat.trim() ? Number(lat.replace(",", ".")) : null,
        lng: lng.trim() ? Number(lng.replace(",", ".")) : null,
      }),
    onSuccess: ({ camera }) => onDone(camera),
    onError: (e) =>
      setError(
        e instanceof Error
          ? e.message
          : "Não foi possível salvar. Confira os campos.",
      ),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Dê um nome para a câmera.");
    if (!city.trim()) return setError("Informe a cidade.");
    if (!country.trim()) return setError("Informe o país.");
    const u = url.trim().toLowerCase();
    const playable =
      u.startsWith("https://") &&
      (u.includes("youtube.com") ||
        u.includes("youtu.be") ||
        u.includes(".m3u8") ||
        /\.(jpe?g|png|webp)(\?|$)/.test(u));
    if (!playable)
      return setError(
        "Só entra transmissão que toca aqui dentro: live do YouTube, stream .m3u8 ou imagem, sempre https.",
      );
    if ((lat.trim() && !lng.trim()) || (!lat.trim() && lng.trim()))
      return setError("Latitude e longitude andam juntas — é o ponto no globo.");
    setError("");
    add.mutate();
  }

  const inputCls =
    "w-full rounded-xl bg-[var(--surface2)] px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)]";
  return (
    <form
      onSubmit={submit}
      aria-label="Adicionar câmera"
      className="mt-4 border-t border-[var(--border)] pt-4 text-[var(--text)]"
    >
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-extrabold tracking-tight">
          <SinthMark className="h-5 w-auto" /> adicionar câmera
        </h2>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Fechar formulário"
          className="rounded-md p-1.5"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Live do YouTube, stream .m3u8 ou imagem https — toca aqui dentro.
        Com latitude e longitude, ela ganha um ponto no globo.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Nome
          <input
            {...FIELDS.addCamera.name}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Praça da Matriz"
            className={`${inputCls} mt-1 font-normal`}
          />
        </label>
        <label className="block text-sm font-semibold">
          Cidade
          <input
            {...FIELDS.addCamera.city}
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className={`${inputCls} mt-1 font-normal`}
          />
        </label>
        <label className="block text-sm font-semibold">
          País
          <input
            {...FIELDS.addCamera.country}
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className={`${inputCls} mt-1 font-normal`}
          />
        </label>
        <label className="block text-sm font-semibold">
          Continente
          <select
            value={continent}
            onChange={(e) => setContinent(e.target.value as Continent)}
            aria-label="Continente"
            className={`${inputCls} mt-1 font-normal`}
          >
            {CONTINENT_ORDER.map((c) => (
              <option key={c} value={c}>
                {CONTINENT_LABEL[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold sm:col-span-2">
          Link da transmissão
          <input
            {...FIELDS.addCamera.url}
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
            className={`${inputCls} mt-1 font-mono font-normal`}
          />
        </label>
        <label className="block text-sm font-semibold">
          Latitude (opcional)
          <input
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            inputMode="decimal"
            placeholder="-21,2342"
            aria-label="Latitude"
            className={`${inputCls} mt-1 font-mono font-normal`}
          />
        </label>
        <label className="block text-sm font-semibold">
          Longitude (opcional)
          <input
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            inputMode="decimal"
            placeholder="-45,2356"
            aria-label="Longitude"
            className={`${inputCls} mt-1 font-mono font-normal`}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-[var(--live)]">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={add.isPending}
        className="press mt-5 rounded-full bg-[var(--ink)] px-6 py-2.5 text-sm font-semibold text-[var(--paper)] disabled:opacity-60"
      >
        {add.isPending ? "Salvando…" : "Adicionar"}
      </button>
    </form>
  );
}
