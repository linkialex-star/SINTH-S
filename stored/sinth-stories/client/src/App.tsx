import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { REGISTRY, type RegistryItem } from "./registry";

const FIELDS = actionFields<typeof Actions>();

type Story = ApiResponse<typeof api, "listStories">["stories"][number];
type Status = Story["status"];

const AUTHORS = [
  "Freud", "Winnicott", "Bauman", "Ferenczi", "Foucault", "Goffman",
  "Piaget", "Henri Wallon", "Erik Erikson", "Lacan", "Adler",
];

const STATUS_LABEL: Record<Status, string> = {
  ideia: "Ideia",
  rascunho: "Rascunho",
  aguardando: "Aguardando aprovação",
  aprovado: "Aprovado",
  postado: "Postado",
  descartado: "Descartado",
};
const STATUS_ORDER: Status[] = ["ideia", "rascunho", "aguardando", "aprovado", "postado", "descartado"];
// Módulos da marca Sinth: cada status é um bloco de cor pontual.
const STATUS_COLOR: Record<Status, string> = {
  ideia: "var(--border)",
  rascunho: "var(--dim)",
  aguardando: "var(--text)",
  aprovado: "var(--teal)",
  postado: "var(--text)",
  descartado: "var(--border)",
};
const STATUS_SHORT: Record<Status, string> = { ...STATUS_LABEL, aguardando: "Aguardando" };

const QA_ITEMS: { key: string; label: string; hint: string }[] = [
  { key: "dimensoes-duracao", label: "1080 × 1920 e 15,000 s exatos", hint: "Conferido no arquivo final (ffprobe), imagem estática, sem animação nem zoom." },
  { key: "audio-audivel", label: "Áudio presente e audível, nível medido", hint: "Médio entre −25 e −12 dB, pico abaixo de 0 dB. Silêncio reprova a peça." },
  { key: "imagem-olhada", label: "Imagem final aberta e olhada", hint: "Citação legível, sem corte, nada invadindo as zonas seguras do Instagram." },
  { key: "tipografia-ano", label: "Tipografia na faixa e autor + ano (4 dígitos)", hint: "Leve, branca, à esquerda; tamanho conforme as linhas; “- Autor (AAAA)”." },
  { key: "capa-real", label: "Capa real do álbum no canto inferior direito", hint: "Quadrado pequeno com título e artista. Nada de quadrado vazio ou capa inventada." },
  { key: "coracao-assinatura", label: "Coração pequeno âmbar/laranja e @alexcorrea.psi discreto", hint: "Coração no canto inferior esquerdo, nunca rosa grande; assinatura visível no rodapé." },
  { key: "anti-repeticao", label: "Anti-repetição conferida no registro", hint: "Citação, música, fundo e motivo/composição novos; termos buscados anotados." },
  { key: "coerencia", label: "Coerência citação ↔ fundo ↔ música", hint: "Cada ligação justificável em uma frase; música acompanha raciocínio e emoção." },
  { key: "tom-masculinidade", label: "Suavidade, masculinidade do branding, zero autoajuda tóxica", hint: "Protagonista masculino sensível; sem drama exagerado, sem frase de coach." },
];

// ---------- marca Sinth ----------
// Símbolo modular: blocos de cantos arredondados que conectam e separam,
// com um módulo teal — a partir da referência de marca enviada pelo Alex.
function SinthMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <rect x="4" y="4" width="26" height="26" rx="5" fill="currentColor" />
      <path d="M52 4h30a14 14 0 0 1 14 14v30H70V30H52Z" fill="currentColor" />
      <path d="M38 34c9 0 14 5 14 12v4c0 6 4 10 10 10 7 0 12 5 12 13 0 9-6 14-15 14H40V74h16c4 0 6-2 6-6s-2-6-6-6c-10 0-16-6-16-15v-2c0-7-1-11-2-11Z" fill="currentColor" transform="translate(-6 2) scale(0.94)" />
      <path d="M4 52h26v18h18v26H18A14 14 0 0 1 4 82Z" fill="currentColor" />
      <rect x="70" y="70" width="26" height="26" rx="5" fill="var(--teal)" />
    </svg>
  );
}

function StatusModule({ status }: { status: Status }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm whitespace-nowrap">
      <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: STATUS_COLOR[status] }} />
      {STATUS_SHORT[status]}
    </span>
  );
}

// ---------- anti-repetição ----------
function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}
const STOP = new Set("de da do das dos e a o as os um uma uns umas em no na nos nas com sem por para que se ao aos à às seu sua seus suas ele ela fundo musica story".split(" "));
function tokens(s: string): Set<string> {
  return new Set(norm(s).split(" ").filter((w) => w.length > 3 && !STOP.has(w)));
}
function overlap(a: Set<string>, b: Set<string>): number {
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n;
}

export type RepeatAlert = { kind: string; text: string };

function checkRepetition(
  input: { quote: string; musicArtist: string; musicTrack: string; motif: string },
  queue: Story[],
  excludeId?: number,
): RepeatAlert[] {
  const alerts: RepeatAlert[] = [];
  const q = norm(input.quote);
  const qTokens = tokens(input.quote);
  if (q.length >= 12) {
    for (const r of REGISTRY) {
      const rq = norm(r.quote);
      if (rq.includes(q) || q.includes(rq) || (qTokens.size >= 4 && overlap(qTokens, tokens(r.quote)) >= Math.ceil(qTokens.size * 0.7))) {
        alerts.push({ kind: "Citação", text: `Parecida com a do registro ${r.code} (${r.date}, ${r.author || "sem autor"}): ${r.quote}` });
      }
    }
    for (const s of queue) {
      if (s.id === excludeId) continue;
      if (norm(s.quote) === q || (qTokens.size >= 4 && overlap(qTokens, tokens(s.quote)) >= Math.ceil(qTokens.size * 0.7))) {
        alerts.push({ kind: "Citação", text: `Parecida com um Story da fila (${s.author}${s.year ? `, ${s.year}` : ""} — ${STATUS_LABEL[s.status]}): “${s.quote}”` });
      }
    }
  }
  const artist = norm(input.musicArtist);
  const track = norm(input.musicTrack);
  if (track.length >= 3) {
    for (const r of REGISTRY) {
      const m = norm(r.musica);
      if (m.includes(track) && (artist.length < 3 || m.includes(artist.split(" ")[0] ?? ""))) {
        alerts.push({ kind: "Música", text: `Já usada no registro ${r.code} (${r.date}): ${r.musica}` });
      }
    }
    for (const s of queue) {
      if (s.id === excludeId || !s.musicTrack) continue;
      if (norm(s.musicTrack) === track) {
        alerts.push({ kind: "Música", text: `Mesma faixa de um Story da fila (${s.author} — ${STATUS_LABEL[s.status]}): ${s.musicArtist} · ${s.musicTrack}` });
      }
    }
  } else if (artist.length >= 3) {
    const sameArtist = REGISTRY.filter((r) => norm(r.musica).includes(artist.split(" ")[0] ?? ""));
    if (sameArtist.length > 0) {
      alerts.push({ kind: "Música", text: `${input.musicArtist} já aparece ${sameArtist.length}× no registro — evite o mesmo artista em Stories seguidos.` });
    }
  }
  const mTokens = tokens(input.motif);
  if (mTokens.size >= 4) {
    for (const r of REGISTRY) {
      const shared = overlap(mTokens, tokens(r.fundo));
      if (shared >= 4) {
        alerts.push({ kind: "Motivo/fundo", text: `Motivo parecido com o registro ${r.code} (${r.date}): fundo de ${r.fundo}.` });
      }
    }
    for (const s of queue) {
      if (s.id === excludeId || !s.motif) continue;
      if (overlap(mTokens, tokens(s.motif)) >= 4) {
        alerts.push({ kind: "Motivo/fundo", text: `Motivo parecido com o Story da fila de ${s.author} (${STATUS_LABEL[s.status]}): ${s.motif}` });
      }
    }
    if (/folhagem|folhas verdes|folha verde/.test(norm(input.motif))) {
      alerts.push({ kind: "Motivo/fundo", text: "Folhagem verde escura em close já foi usada em dezenas de Stories de 2025 — o manual manda evitar." });
    }
    if (/de costas/.test(norm(input.motif)) && /cidade/.test(norm(input.motif))) {
      alerts.push({ kind: "Motivo/fundo", text: "Esquema “homem de costas + cidadezinha com luzes quentes” já repetido (Bandura, Winnicott, Bauman) — não ecoar em Stories consecutivos." });
    }
  }
  return alerts.slice(0, 8);
}

function fmtDate(iso: string | null): string {
  if (!iso) return "";
  const [y = "", m = "", d = ""] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function Alerts({ alerts, title }: { alerts: RepeatAlert[]; title: string }) {
  if (alerts.length === 0) return null;
  return (
    <div role="alert" className="mt-4 border border-[var(--alert)] bg-[var(--surface2)] p-3 text-sm">
      <p className="font-medium text-[var(--alert)]">{title}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {alerts.map((a, i) => <li key={i}><strong>{a.kind}:</strong> {a.text}</li>)}
      </ul>
    </div>
  );
}

// ---------- app ----------
type Tab = "fila" | "biblioteca" | "novo" | "calendario" | "registro" | "manual";

export function App() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("fila");
  const [moreOpen, setMoreOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editing, setEditing] = useState<Story | null>(null);
  const storiesQ = useQuery({ queryKey: ["stories"], queryFn: () => api.listStories({}) });
  const stories = storiesQ.data?.stories ?? [];
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["stories"] });
  const selected = stories.find((s) => s.id === selectedId) ?? null;


  const moreTabs: { id: Tab; label: string }[] = [
    { id: "calendario", label: "Calendário" },
    { id: "registro", label: "Registro anti-repetição" },
    { id: "manual", label: "Manual de branding" },
  ];
  const moreCurrent = moreTabs.find((t) => t.id === tab);
  const go = (t: Tab) => { setTab(t); setMoreOpen(false); };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 sm:px-6">
        <header className="flex items-center gap-2.5 pt-5">
          <SinthMark size={24} />
          <h1 className="text-lg tracking-tight">
            <span className="sinth-wordmark">sinth</span>{" "}
            <span className="text-[var(--dim)]">stories</span>
          </h1>
          <span className="ml-auto text-sm text-[var(--dim)]">@alexcorrea.psi</span>
        </header>

        <nav aria-label="Seções" className="sticky top-0 z-10 -mx-4 mt-4 bg-[var(--bg)]/95 px-4 backdrop-blur sm:-mx-6 sm:px-6">
          <div className="flex items-center gap-5 border-b border-[var(--border)]">
            {(["fila", "biblioteca"] as Tab[]).map((t) => (
              <button key={t} type="button" aria-pressed={tab === t} onClick={() => go(t)}
                className={`-mb-px border-b-2 py-3 text-base capitalize ${tab === t ? "border-[var(--text)] font-medium" : "border-transparent text-[var(--dim)]"}`}>
                {t}
              </button>
            ))}
            <span className="ml-auto flex items-center gap-4">
              <button type="button" aria-expanded={moreOpen} aria-pressed={Boolean(moreCurrent)}
                onClick={() => setMoreOpen((o) => !o)}
                className={`py-3 text-base ${moreCurrent ? "font-medium" : "text-[var(--dim)]"}`}>
                {moreCurrent ? moreCurrent.label.split(" ")[0] : "Mais"}
              </button>
              <button type="button" onClick={() => { setEditing(null); go("novo"); }}
                className="rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-medium text-[var(--on-accent)]">
                + Novo
              </button>
            </span>
          </div>
          {moreOpen && (
            <div className="border-b border-[var(--border)] py-1">
              {moreTabs.map((t) => (
                <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => go(t.id)}
                  className={`flex w-full items-center justify-between py-2.5 text-left text-base ${tab === t.id ? "font-medium" : "text-[var(--dim)]"}`}>
                  {t.label}
                  <span aria-hidden="true">→</span>
                </button>
              ))}
            </div>
          )}
        </nav>

        {storiesQ.isPending && <p className="py-12 text-[var(--dim)]">Carregando a fila…</p>}
        {storiesQ.error && (
          <div role="alert" className="py-12">
            <p className="text-[var(--alert)]">Não foi possível carregar a fila.</p>
            <button type="button" onClick={() => storiesQ.refetch()}
              className="mt-3 rounded-lg bg-[var(--accent)] px-5 py-2 font-medium text-[var(--on-accent)]">
              Tentar de novo
            </button>
          </div>
        )}

        {!storiesQ.isPending && !storiesQ.error && tab === "fila" && (
          <Queue
            stories={stories}
            selected={selected}
            onSelect={(s) => setSelectedId(s?.id ?? null)}
            onEdit={(s) => { setEditing(s); setTab("novo"); }}
            onNew={() => { setEditing(null); setTab("novo"); }}
            invalidate={invalidate}
          />
        )}
        {!storiesQ.isPending && tab === "biblioteca" && <Library stories={stories} />}
        {!storiesQ.isPending && tab === "novo" && (
          <StoryForm
            key={editing?.id ?? "new"}
            editing={editing}
            queue={stories}
            onDone={() => { setEditing(null); setTab("fila"); invalidate(); }}
            onCancel={() => { setEditing(null); setTab("fila"); }}
          />
        )}
        {!storiesQ.isPending && tab === "calendario" && (
          <Calendar stories={stories} invalidate={invalidate} onSelect={(s) => { setSelectedId(s.id); setTab("fila"); }} />
        )}
        {tab === "registro" && <Registry />}
        {tab === "manual" && <Manual />}

        <footer className="mt-14 flex items-center gap-2 border-t border-[var(--border)] pt-4 text-sm text-[var(--dim)]">
          <SinthMark size={16} />
          <span><span className="sinth-wordmark text-[var(--text)]">sinth</span> stories</span>
          <span className="ml-auto">@alexcorrea.psi</span>
        </footer>
      </main>
    </div>
  );
}

// ---------- fila: só a lista ----------
function Queue({ stories, selected, onSelect, onEdit, onNew, invalidate }: {
  stories: Story[];
  selected: Story | null;
  onSelect: (s: Story | null) => void;
  onEdit: (s: Story) => void;
  onNew: () => void;
  invalidate: () => void;
}) {
  const [statusFilter, setStatusFilter] = useState<Status | "todos">("todos");
  const [authorFilter, setAuthorFilter] = useState("todos");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const authors = useMemo(() => [...new Set(stories.map((s) => s.author))].sort(), [stories]);
  const visible = stories.filter(
    (s) => (statusFilter === "todos" || s.status === statusFilter) && (authorFilter === "todos" || s.author === authorFilter),
  );
  const hasFilter = statusFilter !== "todos" || authorFilter !== "todos";

  return (
    <section aria-label="Fila de Stories">
      <div className="flex items-center justify-end gap-4 pt-3">
        {hasFilter && (
          <button type="button" className="text-sm text-[var(--dim)] underline underline-offset-4"
            onClick={() => { setStatusFilter("todos"); setAuthorFilter("todos"); }}>
            limpar filtro
          </button>
        )}
        <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}
          className="text-sm text-[var(--dim)]">
          Filtrar{hasFilter ? " ·" : ""}
        </button>
      </div>

      {filtersOpen && (
        <div className="flex flex-wrap items-center gap-2 pb-4 pt-1">
          <button type="button" aria-pressed={statusFilter === "todos"} onClick={() => setStatusFilter("todos")}
            className={`rounded-full px-3.5 py-1.5 text-sm ${statusFilter === "todos" ? "bg-[var(--accent)] font-medium text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
            Todos
          </button>
          {STATUS_ORDER.map((st) => (
            <button key={st} type="button" aria-pressed={statusFilter === st}
              onClick={() => setStatusFilter(statusFilter === st ? "todos" : st)}
              className={`rounded-full px-3.5 py-1.5 text-sm ${statusFilter === st ? "bg-[var(--accent)] font-medium text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {STATUS_LABEL[st]}
            </button>
          ))}
          <select aria-label="Filtrar por autor" value={authorFilter} onChange={(e) => setAuthorFilter(e.target.value)}
            className="ml-auto rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text)]">
            <option value="todos">Autor</option>
            {authors.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
      )}

      {visible.length === 0 && (
        <div className="border-t border-[var(--border)] py-14 text-center">
          <p className="text-[var(--dim)]">{stories.length === 0 ? "Nenhum Story na fila." : "Nenhum Story neste filtro."}</p>
          <button type="button" onClick={onNew}
            className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2 font-medium text-[var(--on-accent)]">
            + Novo Story
          </button>
        </div>
      )}

      <ol className="border-t border-[var(--border)]">
        {visible.map((s) => {
          const active = selected?.id === s.id;
          return (
            <li key={s.id} className="border-b border-[var(--border)]">
              <button type="button" onClick={() => onSelect(active ? null : s)} aria-expanded={active}
                aria-label={`${active ? "Fechar" : "Abrir"} Story de ${s.author}: ${s.quote}`}
                className="flex w-full items-start justify-between gap-4 py-5 text-left">
                <span className="min-w-0">
                  <span className="quote-serif block text-xl leading-snug sm:text-2xl">“{s.quote}”</span>
                  <span className="mt-1.5 block text-sm text-[var(--dim)]">
                    {s.author}{s.year ? ` (${s.year})` : ""}
                    {s.plannedDate && s.status === "aprovado" && <> · {fmtDate(s.plannedDate)}</>}
                    {s.postedDate && s.status === "postado" && <> · {fmtDate(s.postedDate)}</>}
                  </span>
                </span>
                <span className="shrink-0 pt-1.5"><StatusModule status={s.status} /></span>
              </button>
              {active && (
                <StoryDetail story={s} queue={stories} onEdit={() => onEdit(s)} onClose={() => onSelect(null)} invalidate={invalidate} />
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---------- detalhe: ação principal; QA e detalhes recolhidos ----------
function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group border-t border-[var(--border)]">
      <summary className="flex cursor-pointer list-none items-center justify-between py-3.5 text-base [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden="true" className="text-lg leading-none text-[var(--dim)] transition-transform group-open:rotate-45">+</span>
      </summary>
      <div className="pb-5">{children}</div>
    </details>
  );
}

function StoryDetail({ story, queue, onEdit, onClose, invalidate }: {
  story: Story; queue: Story[]; onEdit: () => void; onClose: () => void; invalidate: () => void;
}) {
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const alerts = useMemo(() => checkRepetition(story, queue, story.id), [story, queue]);
  const qaComplete = QA_ITEMS.every((i) => story.checklist.includes(i.key));

  const setStatus = useMutation({
    mutationFn: (status: Status) => api.setStatus({ id: story.id, status }),
    onSuccess: (_d, status) => { setNotice(`Status atualizado: ${STATUS_LABEL[status]}.`); invalidate(); },
    onError: (e) => setNotice(e instanceof Error ? e.message : "Não foi possível mudar o status."),
  });
  const setChecklist = useMutation({
    mutationFn: (checklist: string[]) =>
      api.setChecklist({ id: story.id, checklist: checklist as ("dimensoes-duracao")[] }),
    onSuccess: invalidate,
    onError: () => setNotice("Não foi possível salvar o checklist."),
  });
  const del = useMutation({
    mutationFn: () => api.deleteStory({ id: story.id }),
    onSuccess: () => { invalidate(); onClose(); },
    onError: () => setNotice("Não foi possível excluir."),
  });

  const toggleQa = (key: string, checked: boolean) => {
    const next = checked ? [...story.checklist, key] : story.checklist.filter((k) => k !== key);
    setChecklist.mutate(next);
  };

  const primary: { status: Status; label: string; blocked: boolean } | null =
    story.status === "aprovado"
      ? { status: "postado", label: "Marcar como postado", blocked: false }
      : story.status === "descartado"
        ? { status: "rascunho", label: "Voltar para rascunho", blocked: false }
        : story.status === "postado"
          ? null
          : { status: "aprovado", label: "Aprovar esta peça", blocked: !qaComplete };

  return (
    <article aria-label={`Detalhe do Story de ${story.author}`} className="pb-6">
      <p className="text-sm text-[var(--dim)]">
        {story.musicArtist || story.musicTrack
          ? <>{story.musicArtist} · {story.musicTrack}</>
          : "Música ainda não definida"}
        {story.plannedDate && story.status === "aprovado" && <> · planejado para {fmtDate(story.plannedDate)}</>}
      </p>

      <Alerts alerts={alerts} title="Anti-repetição" />

      <div className="flex flex-wrap items-center gap-2 py-4">
        {primary && (
          <button type="button" disabled={primary.blocked || setStatus.isPending}
            onClick={() => setStatus.mutate(primary.status)}
            aria-label={primary.label}
            className={`rounded-full bg-[var(--accent)] px-5 py-2 font-medium text-[var(--on-accent)] ${primary.blocked ? "cursor-not-allowed opacity-40" : ""}`}>
            {primary.label}
          </button>
        )}
        <button type="button" onClick={onEdit} className="rounded-full border border-[var(--border)] px-5 py-2">Editar</button>
        {primary?.status === "aprovado" && !qaComplete && (
          <span className="text-sm text-[var(--dim)]">QA {story.checklist.length}/{QA_ITEMS.length} — complete para aprovar</span>
        )}
        {story.status === "aprovado" && (
          <span className="text-sm text-[var(--dim)]">Publicar: arte limpa + adesivo de música no Instagram.</span>
        )}
      </div>
      {notice && <p role="status" className="pb-3 text-sm text-[var(--dim)]">{notice}</p>}

      <Disclosure title="Detalhes da peça">
        <div className="flex gap-5">
          <div aria-hidden="true" className="hidden w-28 shrink-0 flex-col justify-between bg-[#0a0f14] p-3 text-white min-[420px]:flex" style={{ aspectRatio: "9 / 16" }}>
            <div>
              <p className="quote-serif text-sm leading-snug">“{story.quote}”</p>
              <p className="mt-1.5 text-[10px] text-white/70">- {story.author}{story.year ? ` (${story.year})` : ""}</p>
            </div>
            <div className="flex items-end justify-between gap-1 text-[10px] text-white/70">
              <span style={{ color: "#e8a33d" }}>♥</span>
              <span className="underline underline-offset-2">@alexcorrea.psi</span>
            </div>
          </div>
          <dl className="grid min-w-0 flex-1 grid-cols-1 gap-x-6 gap-y-4 text-sm">
            {story.concept && <div><dt className="text-[var(--dim)]">Conceito / emoção</dt><dd className="mt-0.5">{story.concept}</dd></div>}
            {story.motif && <div><dt className="text-[var(--dim)]">Fundo / motivo</dt><dd className="mt-0.5">{story.motif}</dd></div>}
            {story.justification && <div><dt className="text-[var(--dim)]">Ligações citação ↔ fundo ↔ música</dt><dd className="mt-0.5">{story.justification}</dd></div>}
            {story.notes && <div><dt className="text-[var(--dim)]">Notas</dt><dd className="mt-0.5">{story.notes}</dd></div>}
            {!story.concept && !story.motif && !story.justification && !story.notes && (
              <p className="text-[var(--dim)]">Sem detalhes registrados. Use Editar para completar.</p>
            )}
          </dl>
        </div>
      </Disclosure>

      <Disclosure title={qaComplete ? "QA completo" : `QA · ${story.checklist.length}/${QA_ITEMS.length}`}>
        <p className="pb-2 text-sm text-[var(--dim)]">Aprovação é da peça exata — “Ok” não é aprovação.</p>
        <ol className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {QA_ITEMS.map((item) => (
            <li key={item.key}>
              <label className="flex cursor-pointer items-start gap-3 py-3">
                <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#0d9488]"
                  checked={story.checklist.includes(item.key)}
                  onChange={(e) => toggleQa(item.key, e.target.checked)}
                  aria-label={item.label} />
                <span>
                  <span className="block text-sm">{item.label}</span>
                  <span className="block text-xs text-[var(--dim)]">{item.hint}</span>
                </span>
              </label>
            </li>
          ))}
        </ol>
      </Disclosure>

      <Disclosure title="Outras ações">
        <div className="flex flex-wrap gap-2">
          {STATUS_ORDER.filter((st) => st !== story.status && st !== primary?.status).map((st) => {
            const blocked = (st === "aprovado" && !qaComplete) || (st === "postado" && story.status !== "aprovado");
            return (
              <button key={st} type="button" disabled={blocked || setStatus.isPending}
                onClick={() => setStatus.mutate(st)}
                aria-label={`Mudar status para ${STATUS_LABEL[st]}`}
                className={`rounded-full border border-[var(--border)] px-4 py-2 text-sm ${blocked ? "cursor-not-allowed opacity-40" : ""}`}>
                {STATUS_LABEL[st]}
              </button>
            );
          })}
          {!confirmDelete ? (
            <button type="button" onClick={() => setConfirmDelete(true)} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm text-[var(--alert)]">Excluir</button>
          ) : (
            <span className="flex items-center gap-2 text-sm">
              Excluir de vez?
              <button type="button" onClick={() => del.mutate()} className="rounded-full bg-[#7a2e1d] px-4 py-2 text-white">Sim, excluir</button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-full border border-[var(--border)] px-4 py-2">Cancelar</button>
            </span>
          )}
        </div>
      </Disclosure>
    </article>
  );
}

// ---------- novo / editar ----------
function StoryForm({ editing, queue, onDone, onCancel }: {
  editing: Story | null; queue: Story[]; onDone: () => void; onCancel: () => void;
}) {
  const [author, setAuthor] = useState(editing?.author ?? "Freud");
  const [year, setYear] = useState(editing?.year ? String(editing.year) : "");
  const [quote, setQuote] = useState(editing?.quote ?? "");
  const [concept, setConcept] = useState(editing?.concept ?? "");
  const [motif, setMotif] = useState(editing?.motif ?? "");
  const [musicArtist, setMusicArtist] = useState(editing?.musicArtist ?? "");
  const [musicTrack, setMusicTrack] = useState(editing?.musicTrack ?? "");
  const [justification, setJustification] = useState(editing?.justification ?? "");
  const [plannedDate, setPlannedDate] = useState(editing?.plannedDate ?? "");
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [error, setError] = useState("");

  const alerts = useMemo(
    () => checkRepetition({ quote, musicArtist, musicTrack, motif }, queue, editing?.id),
    [quote, musicArtist, musicTrack, motif, queue, editing?.id],
  );

  const save = useMutation({
    mutationFn: async () => {
      const fields = {
        author, year: year ? Number(year) : null, quote, concept, motif,
        musicArtist, musicTrack, justification,
        plannedDate: plannedDate || null, notes,
      };
      if (editing) return await api.updateStory({ id: editing.id, ...fields });
      return await api.createStory({ ...fields, status: "rascunho" });
    },
    onSuccess: onDone,
    onError: (e) => setError(e instanceof Error ? e.message : "Não foi possível salvar."),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!quote.trim()) { setError("Escreva a citação — conferida em fonte confiável, sem inventar atribuição."); return; }
    if (year && !/^\d{4}$/.test(year)) { setError("O ano vai com quatro dígitos: (1971), nunca (71)."); return; }
    setError("");
    save.mutate();
  };

  const inputCls = "mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)]";
  const labelCls = "block text-sm text-[var(--dim)]";

  return (
    <form onSubmit={submit} aria-label={editing ? "Editar Story" : "Novo Story"} className="py-6">
      <h2 className="text-2xl font-semibold tracking-tight">{editing ? `Editar — ${editing.author}` : "Novo Story"}</h2>

      <div className="mt-6 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_140px]">
          <label className={labelCls}>Autor
            <select aria-label="Autor" value={author} onChange={(e) => setAuthor(e.target.value)} className={inputCls}>
              {AUTHORS.map((a) => <option key={a} value={a}>{a}</option>)}
              {editing && !AUTHORS.includes(editing.author) && <option value={editing.author}>{editing.author}</option>}
            </select>
          </label>
          <label className={labelCls}>Ano
            <input {...FIELDS.createStory.year} aria-label="Ano da citação" placeholder="1963" value={year}
              onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))} className={inputCls} />
          </label>
        </div>
        <label className={labelCls}>Citação
          <textarea {...FIELDS.createStory.quote} aria-label="Citação" rows={3} value={quote} onChange={(e) => setQuote(e.target.value)}
            placeholder="Texto exato, conferido em fonte confiável." className={inputCls} />
        </label>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className={labelCls}>Música — artista
            <input {...FIELDS.createStory.musicArtist} aria-label="Artista da música" value={musicArtist} onChange={(e) => setMusicArtist(e.target.value)} className={inputCls} />
          </label>
          <label className={labelCls}>Música — faixa
            <input {...FIELDS.createStory.musicTrack} aria-label="Faixa da música" value={musicTrack} onChange={(e) => setMusicTrack(e.target.value)} className={inputCls} />
          </label>
        </div>
      </div>

      <Alerts alerts={alerts} title="Anti-repetição: confira antes de salvar" />
      {(quote.trim() || musicTrack.trim() || motif.trim()) && alerts.length === 0 && (
        <p role="status" className="mt-4 flex items-center gap-2 text-sm text-[var(--ok)]">
          <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: "var(--teal)" }} />
          Nada parecido no registro nem na fila.
        </p>
      )}

      <div className="mt-6">
        <Disclosure title="Detalhes da peça">
          <div className="space-y-4">
            <label className={labelCls}>Conceito / emoção
              <input {...FIELDS.createStory.concept} aria-label="Conceito e emoção" value={concept} onChange={(e) => setConcept(e.target.value)}
                placeholder="O que a citação diz e faz sentir, em uma frase." className={inputCls} />
            </label>
            <label className={labelCls}>Fundo / motivo visual
              <textarea {...FIELDS.createStory.motif} aria-label="Fundo e motivo visual" rows={2} value={motif} onChange={(e) => setMotif(e.target.value)}
                placeholder="Uma metáfora visual; topo escuro e calmo; protagonista masculino sensível." className={inputCls} />
            </label>
            <label className={labelCls}>Ligações citação ↔ fundo ↔ música
              <textarea {...FIELDS.createStory.justification} aria-label="Justificativa das ligações" rows={3} value={justification} onChange={(e) => setJustification(e.target.value)}
                placeholder="Uma frase para cada ligação." className={inputCls} />
            </label>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className={labelCls}>Data planejada
                <input aria-label="Data planejada" type="date" value={plannedDate} onChange={(e) => setPlannedDate(e.target.value)} className={inputCls} />
              </label>
              <label className={labelCls}>Notas
                <input {...FIELDS.createStory.notes} aria-label="Notas" value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
              </label>
            </div>
          </div>
        </Disclosure>
      </div>

      {error && <p role="alert" className="mt-4 text-sm text-[var(--alert)]">{error}</p>}
      <div className="mt-6 flex flex-wrap gap-2">
        <button type="submit" disabled={save.isPending} className="rounded-full bg-[var(--accent)] px-6 py-2.5 font-medium text-[var(--on-accent)]">
          {editing ? "Salvar" : "Salvar como rascunho"}
        </button>
        <button type="button" onClick={onCancel} className="rounded-full border border-[var(--border)] px-6 py-2.5">Cancelar</button>
      </div>
    </form>
  );
}

// ---------- calendário ----------
function Calendar({ stories, invalidate, onSelect }: { stories: Story[]; invalidate: () => void; onSelect: (s: Story) => void }) {
  const [weekOffset, setWeekOffset] = useState(0);
  const [notice, setNotice] = useState("");
  const approved = stories.filter((s) => s.status === "aprovado");
  const unscheduled = approved.filter((s) => !s.plannedDate);
  const todayIso = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();

  const monday = useMemo(() => {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dow = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - dow + weekOffset * 7);
    return d;
  }, [weekOffset]);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return { d, iso };
  });
  const dayNames = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

  const setDate = useMutation({
    mutationFn: ({ story, date }: { story: Story; date: string | null }) =>
      api.updateStory({
        id: story.id, author: story.author, year: story.year, quote: story.quote,
        concept: story.concept, motif: story.motif, musicArtist: story.musicArtist,
        musicTrack: story.musicTrack, justification: story.justification,
        plannedDate: date, notes: story.notes,
      }),
    onSuccess: () => { setNotice("Data planejada salva."); invalidate(); },
    onError: () => setNotice("Não foi possível salvar a data."),
  });

  return (
    <section aria-label="Calendário de postagem" className="py-6">
      <h2 className="text-2xl font-semibold tracking-tight">Calendário</h2>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setWeekOffset((w) => w - 1)} aria-label="Semana anterior" className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm">← Anterior</button>
        <button type="button" onClick={() => setWeekOffset(0)} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm">Esta semana</button>
        <button type="button" onClick={() => setWeekOffset((w) => w + 1)} aria-label="Próxima semana" className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm">Próxima →</button>
        <p className="ml-auto text-sm text-[var(--dim)]">
          {days[0] ? fmtDate(days[0].iso) : ""} — {days[6] ? fmtDate(days[6].iso) : ""}
        </p>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-px border border-[var(--border)] bg-[var(--border)] sm:grid-cols-7">
        {days.map(({ d, iso }, i) => {
          const dayStories = approved.filter((s) => s.plannedDate === iso);
          const posted = stories.filter((s) => s.status === "postado" && s.postedDate === iso);
          return (
            <div key={iso} className="min-h-24 bg-[var(--bg)] p-2.5">
              <p className="flex items-center gap-1.5 text-xs text-[var(--dim)]">
                {iso === todayIso && <span aria-hidden="true" className="inline-block h-2 w-2 rounded-[2px]" style={{ background: "var(--teal)" }} />}
                {dayNames[i]} {String(d.getDate()).padStart(2, "0")}/{String(d.getMonth() + 1).padStart(2, "0")}
                {iso === todayIso && <span className="sr-only">(hoje)</span>}
              </p>
              {dayStories.map((s) => (
                <button key={s.id} type="button" onClick={() => onSelect(s)}
                  aria-label={`Story aprovado de ${s.author} planejado para ${fmtDate(iso)}`}
                  className="mt-2 block w-full bg-[var(--surface2)] p-2 text-left text-xs">
                  <span className="quote-serif block text-sm leading-snug">“{s.quote}”</span>
                  <span className="text-[var(--dim)]">{s.author}{s.year ? ` (${s.year})` : ""}</span>
                </button>
              ))}
              {posted.map((s) => (
                <p key={s.id} className="mt-2 border border-[var(--border)] p-2 text-xs">
                  <span className="font-medium">Postado</span> · {s.author}{s.year ? ` (${s.year})` : ""}
                </p>
              ))}
            </div>
          );
        })}
      </div>

      <h2 className="mt-8 text-xl font-semibold tracking-tight">Aprovados aguardando data</h2>
      {unscheduled.length === 0 && <p className="mt-1 text-sm text-[var(--dim)]">Nenhum aprovado sem data planejada.</p>}
      <ul className="mt-2 divide-y divide-[var(--border)] border-y border-[var(--border)]">
        {unscheduled.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
            <span className="min-w-0 flex-1 text-sm">
              <span className="quote-serif text-base">“{s.quote}”</span>{" "}
              <span className="text-[var(--dim)]">- {s.author}{s.year ? ` (${s.year})` : ""} · {s.musicArtist} · {s.musicTrack}</span>
            </span>
            <label className="flex items-center gap-2 text-sm text-[var(--dim)]">
              Postar em
              <input aria-label={`Data planejada para o Story de ${s.author}`} type="date"
                onChange={(e) => e.target.value && setDate.mutate({ story: s, date: e.target.value })}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-[var(--text)]" />
            </label>
          </li>
        ))}
      </ul>
      {notice && <p role="status" className="mt-3 text-sm text-[var(--dim)]">{notice}</p>}
    </section>
  );
}

// ---------- biblioteca: arquivo de Stories já postados ----------
// Fonte: os 111 itens reais do registro (inventário de 17/12/2026) + os
// postados da fila que ainda não constam dele. Gênero = autor normalizado
// a partir do campo real do registro; nenhuma data ou tema inventado.
type ArchiveItem = {
  key: string;
  code: string;
  date: string | null;
  quote: string;
  author: string;
  genre: string;
  fundo: string;
  musica: string;
  fromQueue: boolean;
};

function genreOf(author: string): string {
  const a = norm(author);
  if (!a || a.includes("sem autor")) return "Sem autor";
  if (a.includes("alex correa")) return "Alex Corrêa";
  if (a.includes("freud")) return "Freud";
  if (a.includes("winnicott")) return "Winnicott";
  if (a.includes("perls")) return "Perls";
  if (a.includes("nietzsche")) return "Nietzsche";
  if (a.includes("goffman")) return "Goffman";
  if (a.includes("skinner")) return "Skinner";
  if (a.includes("lacan")) return "Lacan";
  if (a.includes("ferenczi")) return "Ferenczi";
  if (a.includes("piaget")) return "Piaget";
  if (a.includes("rogers")) return "Carl Rogers";
  if (a.includes("frankl")) return "Viktor Frankl";
  if (a.includes("foucault")) return "Foucault";
  if (a.includes("bauman")) return "Bauman";
  if (a.includes("adler")) return "Adler";
  if (a.includes("wallon")) return "Henri Wallon";
  if (a.includes("erikson")) return "Erik Erikson";
  return author.replace(/,?\s*(adaptado|inspirado.*)$/i, "").trim() || "Sem autor";
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function Library({ stories }: { stories: Story[] }) {
  const [view, setView] = useState<"data" | "genero">("data");
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("todos");
  const [month, setMonth] = useState("todos");
  const [genre, setGenre] = useState("todos");
  const [newestFirst, setNewestFirst] = useState(true);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const archive = useMemo<ArchiveItem[]>(() => {
    const items: ArchiveItem[] = REGISTRY.map((r) => ({
      key: `registro-${r.code}`,
      code: r.code,
      date: r.date || null,
      quote: r.quote,
      author: r.author || "sem autor na legenda",
      genre: genreOf(r.author),
      fundo: r.fundo,
      musica: r.musica,
      fromQueue: false,
    }));
    const known = new Set(items.map((i) => norm(i.quote)));
    for (const s of stories) {
      if (s.status !== "postado" || known.has(norm(s.quote))) continue;
      items.push({
        key: `fila-${s.id}`,
        code: "fila",
        date: s.postedDate,
        quote: `“${s.quote}”`,
        author: s.year ? `${s.author} (${s.year})` : s.author,
        genre: genreOf(s.author),
        fundo: s.motif || "—",
        musica: [s.musicArtist, s.musicTrack].filter(Boolean).join(" · ") || "—",
        fromQueue: true,
      });
    }
    return items;
  }, [stories]);

  const years = useMemo(
    () => [...new Set(archive.map((i) => i.date?.slice(0, 4)).filter((y): y is string => Boolean(y)))].sort().reverse(),
    [archive],
  );
  const genres = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of archive) counts.set(i.genre, (counts.get(i.genre) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"));
  }, [archive]);

  const filtered = useMemo(() => {
    const q = norm(query);
    const list = archive.filter((i) => {
      if (year !== "todos" && i.date?.slice(0, 4) !== year) return false;
      if (month !== "todos" && i.date?.slice(5, 7) !== month) return false;
      if (genre !== "todos" && i.genre !== genre) return false;
      if (q && !norm(`${i.quote} ${i.author} ${i.genre} ${i.fundo} ${i.musica} ${i.code}`).includes(q)) return false;
      return true;
    });
    const byDate = (a: ArchiveItem, b: ArchiveItem) => {
      if (!a.date && !b.date) return 0;
      if (!a.date) return 1;
      if (!b.date) return -1;
      return newestFirst ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
    };
    return list.sort(byDate);
  }, [archive, query, year, month, genre, newestFirst]);

  const groups = useMemo(() => {
    const map = new Map<string, ArchiveItem[]>();
    for (const i of filtered) {
      const label = view === "genero"
        ? i.genre
        : i.date
          ? `${MONTHS[Number(i.date.slice(5, 7)) - 1] ?? ""} de ${i.date.slice(0, 4)}`
          : "Sem data";
      const arr = map.get(label) ?? [];
      arr.push(i);
      map.set(label, arr);
    }
    const entries = [...map.entries()];
    if (view === "genero") {
      entries.sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "pt-BR"));
    }
    return entries;
  }, [filtered, view]);

  const hasFilter = query || year !== "todos" || month !== "todos" || genre !== "todos";
  const selectCls = "w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)]";

  return (
    <section aria-label="Biblioteca de Stories já postados" className="py-5">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Buscar no arquivo" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar no arquivo…"
          className="min-w-40 flex-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-base" />
        <div className="flex rounded-full border border-[var(--border)] p-1" role="group" aria-label="Organizar o arquivo">
          {(["data", "genero"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={`rounded-full px-4 py-1.5 text-sm ${view === v ? "bg-[var(--accent)] font-medium text-[var(--on-accent)]" : "text-[var(--dim)]"}`}>
              {v === "data" ? "Por data" : "Por gênero"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-4 pt-3">
        <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}
          className="text-sm text-[var(--dim)]">
          Filtrar{hasFilter ? " ·" : ""}
        </button>
        {hasFilter && (
          <span role="status" className="flex items-center gap-3 text-sm text-[var(--dim)]">
            {filtered.length} {filtered.length === 1 ? "resultado" : "resultados"}
            <button type="button" className="underline underline-offset-4"
              onClick={() => { setQuery(""); setYear("todos"); setMonth("todos"); setGenre("todos"); }}>
              limpar
            </button>
          </span>
        )}
        {view === "data" && (
          <button type="button" onClick={() => setNewestFirst((n) => !n)}
            aria-label={newestFirst ? "Ordenar dos mais antigos para os mais recentes" : "Ordenar dos mais recentes para os mais antigos"}
            className="ml-auto text-sm text-[var(--dim)]">
            {newestFirst ? "Mais recentes ↓" : "Mais antigos ↓"}
          </button>
        )}
      </div>

      {filtersOpen && (
        <div className="pt-3">
          <div className="grid grid-cols-3 gap-2">
            <select aria-label="Filtrar por ano" value={year} onChange={(e) => setYear(e.target.value)} className={selectCls}>
              <option value="todos">Ano</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <select aria-label="Filtrar por mês" value={month} onChange={(e) => setMonth(e.target.value)} className={selectCls}>
              <option value="todos">Mês</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>
              ))}
            </select>
            <select aria-label="Filtrar por gênero (autor)" value={genre} onChange={(e) => setGenre(e.target.value)} className={selectCls}>
              <option value="todos">Gênero</option>
              {genres.map(([g, n]) => <option key={g} value={g}>{g} ({n})</option>)}
            </select>
          </div>
          <p className="pt-3 text-sm text-[var(--dim)]">
            {archive.length} Stories postados: 111 inventariados em 17/12/2026
            {archive.length > 111 ? ` e ${archive.length - 111} da fila desde então` : ""}.
            Gênero é o autor da citação, como consta no registro.
          </p>
        </div>
      )}

      {groups.length === 0 && (
        <p className="border-t border-[var(--border)] py-12 text-[var(--dim)]">
          Nada no arquivo com esses filtros. Limpe a busca para ver o acervo inteiro.
        </p>
      )}

      {groups.map(([label, items]) => (
        <div key={label} className="mt-8">
          <div className="flex items-baseline gap-3 border-b border-[var(--text)] pb-2">
            <h2 className="text-lg font-semibold tracking-tight capitalize">{label}</h2>
            <span className="ml-auto text-sm text-[var(--dim)]">{items.length}</span>
          </div>
          <ol>
            {items.map((item) => {
              const open = openKey === item.key;
              return (
                <li key={item.key} className="border-b border-[var(--border)]">
                  <button type="button" aria-expanded={open}
                    aria-label={`${open ? "Fechar" : "Abrir"} Story arquivado de ${item.author}: ${item.quote}`}
                    onClick={() => setOpenKey(open ? null : item.key)}
                    className="flex w-full items-start justify-between gap-4 py-4 text-left">
                    <span className="min-w-0">
                      <span className="quote-serif block text-lg leading-snug sm:text-xl">{item.quote}</span>
                      <span className="mt-1.5 block text-sm text-[var(--dim)]">
                        {item.author}
                        {view === "data" && item.genre !== item.author && <> · {item.genre}</>}
                        <span className="sm:hidden"> · {item.date ? fmtDate(item.date) : "sem data"}</span>
                      </span>
                    </span>
                    <span className="hidden pt-1 text-sm whitespace-nowrap text-[var(--dim)] sm:block">
                      {item.date ? fmtDate(item.date) : "sem data"}
                    </span>
                  </button>
                  {open && (
                    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 pb-5 text-sm sm:grid-cols-3">
                      <div><dt className="text-[var(--dim)]">Fundo</dt><dd className="mt-0.5">{item.fundo}</dd></div>
                      <div><dt className="text-[var(--dim)]">Música</dt><dd className="mt-0.5">{item.musica}</dd></div>
                      <div>
                        <dt className="text-[var(--dim)]">Arquivo</dt>
                        <dd className="mt-0.5">
                          {item.fromQueue ? "Postado a partir da fila" : `Registro ${item.code}`}
                          {item.date ? ` · ${fmtDate(item.date)}` : " · sem data registrada"}
                        </dd>
                      </div>
                    </dl>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}

// ---------- registro ----------
function Registry() {
  const [query, setQuery] = useState("");
  const [author, setAuthor] = useState("todos");
  const authors = useMemo(() => [...new Set(REGISTRY.map((r) => r.author).filter(Boolean))].sort(), []);
  const results = useMemo(() => {
    const q = norm(query);
    return REGISTRY.filter((r) => {
      if (author !== "todos" && r.author !== author) return false;
      if (!q) return true;
      return norm(`${r.quote} ${r.author} ${r.musica} ${r.fundo} ${r.code}`).includes(q);
    });
  }, [query, author]);

  return (
    <section aria-label="Registro anti-repetição" className="py-6">
      <h2 className="text-2xl font-semibold tracking-tight">Registro anti-repetição</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">111 Stories inventariados em 17/12/2026. O que está aqui não se repete.</p>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <input aria-label="Buscar no registro" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar citação, música, fundo…"
          className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base" />
        <select aria-label="Filtrar registro por autor" value={author} onChange={(e) => setAuthor(e.target.value)}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
          <option value="todos">Todos os autores</option>
          {authors.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      <p role="status" className="mt-3 text-sm text-[var(--dim)]">{results.length} {results.length === 1 ? "item" : "itens"}</p>
      <ul className="mt-1 divide-y divide-[var(--border)] border-t border-[var(--border)]">
        {results.map((r: RegistryItem) => (
          <li key={r.code} className="grid grid-cols-[3.5rem_1fr] gap-x-3 py-4 sm:grid-cols-[5rem_1fr] sm:gap-x-5">
            <span className="text-sm text-[var(--dim)]">{r.code}<span className="block text-xs">{fmtDate(r.date)}</span></span>
            <span className="min-w-0">
              <span className="quote-serif block text-lg leading-snug">{r.quote}{r.author ? <span className="text-sm text-[var(--dim)]"> ({r.author})</span> : null}</span>
              <span className="mt-1 block text-sm text-[var(--dim)]">Fundo: {r.fundo} · Música: {r.musica}</span>
            </span>
          </li>
        ))}
      </ul>
      {results.length === 0 && <p className="py-10 text-[var(--dim)]">Nada encontrado — sinal de que pode ser inédito. Confira também a fila.</p>}
    </section>
  );
}

// ---------- manual ----------
const MANUAL: { title: string; body: string[] }[] = [
  {
    title: "As 11 regras (17/12/2026)",
    body: [
      "1. Mesma tipografia, espaçamento e parágrafo; citação com nome e ano na escala de milhar.",
      "2. Tudo se comunica: o fundo com a citação e a citação com a música.",
      "3. A música é escolhida a partir do conteúdo da citação e exibida em quadrado pequeno com a capa do álbum no canto inferior direito.",
      "4. Autores da psicologia, por enquanto: Freud, Winnicott, Bauman, Ferenczi, Foucault, Goffman, Piaget, Wallon, Erikson, Lacan, Adler.",
      "5. Nada de autoajuda tóxica: nem na citação, nem na imagem, nem na música.",
      "6. Fundo com pessoas, natureza, cidade ou lugares, em harmonia com a citação, sem roubar a cena.",
      "7. A música acompanha o raciocínio e também a emoção da citação.",
      "8. Nada exageradamente dramático; preferir suavidade.",
      "9. @alexcorrea.psi no rodapé, discreto mas visível como marca.",
      "10. Sempre 15 segundos, imagem estática e música tocando.",
      "11. Estas regras incorporadas no manual técnico de branding (v2.0).",
    ],
  },
  {
    title: "Correções do Alex, com peso de regra",
    body: [
      "O branding tem a masculinidade dele: “eu sou feminino, mas nem tanto”. Protagonista masculino e sensível, sem composição romântica/feminina, sem mulher protagonista e sem coração rosa grande. O coração é pequeno, em âmbar/laranja, no canto inferior esquerdo.",
      "Ver todos os Stories e não repetir citação, foto ou música — e também não repetir motivo/composição (mesma pose + mesmo cenário + mesma paleta), nem em Stories consecutivos.",
      "A peça entregue para aprovação já vem com a música tocando e a capa real do álbum no canto. Sem música, não cumpre os critérios.",
      "“Ok” é reconhecimento, não aprovação. Nunca publicar, agendar ou trocar a peça sem aprovação expressa da peça exata.",
    ],
  },
  {
    title: "Formato e tipografia",
    body: [
      "Vertical 9:16, 1080 × 1920 px, vídeo de exatamente 15,000 s, imagem estática, texto fixo, música do início ao fim com fade-out suave no último 1,5 s. Sem animação de texto, sem zoom, sem cortes.",
      "Zonas seguras: nada importante nos 250 px do topo nem nos 220 px do rodapé do Instagram.",
      "Fonte sem serifa, branca, traço leve. Citação entre aspas, alinhada à esquerda, margem de 72 px, bloco começando a 350 px do topo, entrelinha de 1,15–1,2×.",
      "Tamanho fechado por extensão: até 3 linhas, 88–96 px; 4–5 linhas, 68–76 px; 6–8 linhas, 56–64 px. Se não couber, encurtar a citação — nunca encolher abaixo da faixa.",
      "Referência logo abaixo, 30–32 px, no formato “- Nome do Autor (AAAA)”, ano sempre com quatro dígitos. Citação e ano conferidos em fonte confiável; adaptação só marcada “(adaptado)”.",
    ],
  },
  {
    title: "Autores permitidos",
    body: [
      "Lista fechada até o Alex ampliar: Freud, Winnicott, Bauman, Ferenczi, Foucault, Goffman, Piaget, Henri Wallon, Erik Erikson, Lacan e Adler.",
      "Autores das referências antigas fora da lista (Perls, Bandura, Rogers, Frankl etc.) não entram em Story novo sem o Alex acrescentar.",
    ],
  },
  {
    title: "Fundo e música",
    body: [
      "Fundo: uma metáfora visual principal ligada ao texto; parte superior escura e calma para a citação; figura do centro para baixo e/ou para a direita. Paleta escura azulada/preta ou luz de amanhecer/entardecer, com destaque quente dourado/âmbar/laranja, com suavidade.",
      "Sem autoajuda tóxica na imagem: nada de pose de vitória, topo de montanha como “superação”, antes/depois ou estética de coach.",
      "Música escolhida pelo raciocínio e pela emoção da citação — preferir a metáfora do vínculo à correspondência literal do tema (calibragem: no Foucault, Fleetwood Mac · The Chain no lugar de Chico Buarque · Apesar de Você).",
      "Capa real do álbum em quadrado de 110–130 px no canto inferior direito, com título e artista logo abaixo. Proibido quadrado vazio, ícone genérico ou capa inventada.",
      "Publicação: subir a arte limpa (sem capa embutida) e adicionar a mesma música pelo adesivo do Instagram no app. A peça com música embutida é a peça completa de avaliação.",
    ],
  },
  {
    title: "Anti-repetição",
    body: [
      "Antes de escolher qualquer elemento, consultar o registro (111 Stories inventariados). Proibido repetir: citação, música, foto/fundo e motivo/composição.",
      "Evitar o mesmo artista em Stories seguidos e o fundo de folhagem verde escura em close, já usado em dezenas de Stories de 2025.",
      "Não ecoar as composições das referências: Bandura (homem de costas/cidade/rio/entardecer), Winnicott de 01/12 (criança/cosmos dourado), Perls (ampulheta).",
      "Autor pode voltar com outra citação. O que não volta é cada elemento nem a combinação.",
    ],
  },
  {
    title: "Fluxo de produção e QA",
    body: [
      "Conceito → anti-repetição → música e capa real → fundo → composição nas medidas → QA técnico obrigatório → apresentação com a justificativa das ligações → registro → publicação só após aprovação expressa.",
      "QA com evidência, não impressão: dimensões e duração no arquivo; áudio audível com nível medido (silêncio reprova); imagem final olhada; tipografia na faixa; capa real no canto; coração e assinatura; anti-repetição conferida; coerência justificável; zero autoajuda tóxica, suavidade e masculinidade na figura.",
      "Entrega na mesma mensagem: imagem final e vídeo de 15 s com música, nomeando cada arquivo, mais a arte limpa para o adesivo quando houver. Pedir a decisão de forma simples: aprovar ou ajustar.",
    ],
  },
];

function Manual() {
  return (
    <section aria-label="Manual de branding" className="py-6">
      <h2 className="text-2xl font-semibold tracking-tight">Manual de branding</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">v2.0 · 17/12/2026</p>
      <div className="mt-4 border-t border-[var(--border)]">
        {MANUAL.map((section, i) => (
          <details key={section.title} className="group border-b border-[var(--border)]">
            <summary className="flex cursor-pointer list-none items-center gap-4 py-4 text-lg font-medium tracking-tight [&::-webkit-details-marker]:hidden">
              <span aria-hidden="true" className="text-sm font-normal text-[var(--dim)]">{String(i + 1).padStart(2, "0")}</span>
              {section.title}
              <span aria-hidden="true" className="ml-auto text-lg leading-none text-[var(--dim)] transition-transform group-open:rotate-45">+</span>
            </summary>
            <ul className="space-y-2.5 pb-6 pl-10 text-[15px] leading-relaxed">
              {section.body.map((line, j) => <li key={j}>{line}</li>)}
            </ul>
          </details>
        ))}
      </div>
    </section>
  );
}
