import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, fileToBase64 } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Conversation =
  ApiResponse<typeof api, "listConversations">["conversations"][number];
type Panel = Conversation["panels"][number];

/* ---------------------------------- cast ---------------------------------- */

const CAST_ORDER = [
  "O ADM",
  "O Confuso",
  "A Animada",
  "O Filósofo",
  "A Sarcástica",
  "O Empolgado",
  "O Sumido",
  "A Dramática",
];

/* Sinth module accents only: teal, blue, violet, ink. */
const CAST_ACCENTS = ["#0e9594", "#2563eb", "#6d4bd8", "#0a0a0c"];

function castAccent(name: string): string {
  const index = CAST_ORDER.indexOf(name);
  return CAST_ACCENTS[(index < 0 ? 0 : index) % CAST_ACCENTS.length] ?? "#0e9594";
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/* ---------------------------------- brand --------------------------------- */

/** The Sinth mark: modular blocks forming an S — connect, separate, evolve. */
function SinthMark({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">
      <rect x="3" y="3" width="11" height="11" />
      <path d="M27 3h13a5 5 0 0 1 5 5v13H34V14H27V3Z" />
      <path d="M31.5 17.5c-2.2-2.6-5.4-3.9-8.7-3.4-4.9.8-8 4.6-7.6 9.2.4 4.2 3.6 6.6 8 8.1 3 .9 4.3 2 4.1 3.7-.2 2-2.4 3.2-5 2.9-2.2-.3-4.1-1.4-5.5-3.2l-4.6 4.4c2.4 3 6 4.8 10 5 6 .3 10.4-3.4 10.8-8.7.4-4.6-2.7-7.4-7.4-8.9-2.9-1-4.1-2-3.9-3.7.2-1.9 2.3-3 4.8-2.7 1.9.2 3.6 1.1 4.9 2.6l.1-5.3Z" />
      <path d="M3 27h11v7h7v11H8a5 5 0 0 1-5-5V27Z" />
      <rect x="34" y="34" width="11" height="11" fill="var(--teal)" />
    </svg>
  );
}

function Brand() {
  return (
    <span className="flex items-center gap-2">
      <SinthMark className="h-6 w-6" />
      <span className="text-xl leading-none font-medium tracking-tight">sinth</span>
      <span className="text-sm text-[var(--dim)]">conversas</span>
    </span>
  );
}

/* ---------------------------------- icons --------------------------------- */

const ICON_PATHS: Record<string, string> = {
  plus: "M12 5v14M5 12h14",
  x: "M6 6l12 12M18 6 6 18",
  refresh: "M20 12a8 8 0 1 1-2.3-5.6M20 3v5h-5",
  chevronLeft: "m14.5 5.5-6 6.5 6 6.5",
  chevronRight: "m9.5 5.5 6 6.5-6 6.5",
  arrowLeft: "M20 12H5m0 0 6-6m-6 6 6 6",
  arrowRight: "M4 12h15m0 0-6-6m6 6-6 6",
};

function Icon({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name] ?? ""} />
    </svg>
  );
}

/* --------------------------------- helpers -------------------------------- */

function todayLocal(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/* ------------------------------ speech bubble ----------------------------- */

function Bubble({ speaker, text }: { speaker: string; text: string }) {
  if (!speaker) {
    return (
      <p className="font-display py-1 text-center text-[15px] text-[var(--dim)] italic">
        {text}
      </p>
    );
  }
  const right = CAST_ORDER.indexOf(speaker) % 2 === 1;
  return (
    <div className={`flex ${right ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[88%] border border-[var(--text)] bg-[var(--paper)] px-4 py-2.5 ${
          right ? "rounded-2xl rounded-br-[4px]" : "rounded-2xl rounded-bl-[4px]"
        }`}
      >
        <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.16em] uppercase">
          <span
            className="inline-block h-2 w-2 shrink-0"
            style={{ backgroundColor: castAccent(speaker) }}
            aria-hidden="true"
          />
          {speaker}
        </p>
        <p className="mt-0.5 text-base leading-snug whitespace-pre-wrap">{text}</p>
      </div>
    </div>
  );
}

/* ----------------------------------- app ---------------------------------- */

type FormState = { mode: "add" } | { mode: "edit"; conversation: Conversation };

export function App() {
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: ["conversations"],
    queryFn: () => api.listConversations({}),
  });
  const conversations = useMemo(() => list.data?.conversations ?? [], [list.data]);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [notice, setNotice] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetRef = useRef<number | null>(null);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["conversations"] });
  const fail = (prefix: string) => (error: Error) =>
    setNotice(`${prefix} ${error.message}`);

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.deleteConversation({ id }),
    onSuccess: () => {
      setSelectedId(null);
      setNotice("Episódio excluído.");
    },
    onError: fail("Não consegui excluir."),
    onSettled: invalidate,
  });

  const uploadMutation = useMutation({
    mutationFn: async ({ panelId, file }: { panelId: number; file: File }) => {
      const { dataBase64, mimeType } = await fileToBase64(file);
      return api.uploadPanelImage({ panelId, dataBase64, mimeType });
    },
    onSuccess: () => setNotice("Ilustração guardada no quadro."),
    onError: fail("Não consegui anexar a imagem."),
    onSettled: invalidate,
  });

  const generatePanelMutation = useMutation({
    mutationFn: (panelId: number) => api.generatePanelImage({ panelId }),
    onSuccess: () => setNotice("Quadro ilustrado."),
    onError: fail("A ilustração não saiu desta vez."),
    onSettled: invalidate,
  });

  const generateEpisodeMutation = useMutation({
    mutationFn: (id: number) => api.generateEpisodeImages({ id }),
    onSuccess: (result) =>
      setNotice(
        result.remaining > 0
          ? `${result.generated} quadros ilustrados — ainda faltam ${result.remaining}.`
          : "Episódio todo ilustrado.",
      ),
    onError: fail("A ilustração não saiu desta vez."),
    onSettled: invalidate,
  });

  const removeImageMutation = useMutation({
    mutationFn: (panelId: number) => api.removePanelImage({ panelId }),
    onSuccess: () => setNotice("Ilustração removida do quadro."),
    onError: fail("Não consegui remover a ilustração."),
    onSettled: invalidate,
  });

  const selectedIndex = conversations.findIndex((c) => c.id === selectedId);
  const selected = selectedIndex >= 0 ? conversations[selectedIndex] : undefined;
  const nextEpisode =
    selectedIndex >= 0 ? conversations[selectedIndex + 1] : undefined;

  function pickImage(panelId: number) {
    uploadTargetRef.current = panelId;
    fileInputRef.current?.click();
  }

  function onFileChosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    const panelId = uploadTargetRef.current;
    event.target.value = "";
    if (file && panelId != null) uploadMutation.mutate({ panelId, file });
  }

  const busyPanelId =
    (generatePanelMutation.isPending ? generatePanelMutation.variables : null) ??
    (uploadMutation.isPending ? uploadMutation.variables?.panelId : null) ??
    (removeImageMutation.isPending ? removeImageMutation.variables : null);

  function openEpisode(id: number) {
    setSelectedId(id);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        aria-label="Escolher arquivo de ilustração"
        onChange={onFileChosen}
      />

      <main className="mx-auto w-full max-w-2xl px-5 pb-20 sm:px-8">
        {notice && !form && (
          <p
            role="status"
            className="mt-5 flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3 text-sm"
          >
            {notice}
            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() => setNotice("")}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center text-[var(--dim)]"
            >
              <Icon name="x" className="h-4 w-4" />
            </button>
          </p>
        )}

        {form ? (
          <ConversationForm
            key={form.mode === "edit" ? `edit-${form.conversation.id}` : "add"}
            initial={form.mode === "edit" ? form.conversation : null}
            onClose={() => setForm(null)}
            onSaved={(message, conversationId) => {
              setForm(null);
              setNotice(message);
              if (conversationId != null) setSelectedId(conversationId);
              invalidate();
            }}
          />
        ) : list.isPending ? (
          <div className="pt-8">
            <Brand />
            <p className="py-24 text-center text-[var(--dim)]">Abrindo…</p>
          </div>
        ) : list.error ? (
          <div className="pt-8">
            <Brand />
            <div className="py-24 text-center">
              <p className="font-display text-2xl">Não consegui abrir os quadrinhos.</p>
              <button
                type="button"
                onClick={() => list.refetch()}
                className="mt-5 inline-flex items-center gap-2 bg-[var(--text)] px-5 py-2.5 font-bold text-[var(--bg)]"
              >
                <Icon name="refresh" className="h-4 w-4" /> Tentar de novo
              </button>
            </div>
          </div>
        ) : selected ? (
          <Reader
            key={selected.id}
            conversation={selected}
            episodeNumber={selectedIndex + 1}
            nextEpisode={nextEpisode}
            busyPanelId={busyPanelId}
            illustratingEpisode={
              generateEpisodeMutation.isPending &&
              generateEpisodeMutation.variables === selected.id
            }
            deleting={deleteMutation.isPending}
            onBack={() => setSelectedId(null)}
            onOpenNext={nextEpisode ? () => openEpisode(nextEpisode.id) : undefined}
            onEdit={() => setForm({ mode: "edit", conversation: selected })}
            onDelete={() => deleteMutation.mutate(selected.id)}
            onPickImage={pickImage}
            onGeneratePanel={(panelId) => generatePanelMutation.mutate(panelId)}
            onGenerateEpisode={() => generateEpisodeMutation.mutate(selected.id)}
            onRemoveImage={(panelId) => removeImageMutation.mutate(panelId)}
          />
        ) : (
          <Shelf
            conversations={conversations}
            onOpen={openEpisode}
            onAdd={() => setForm({ mode: "add" })}
          />
        )}
      </main>
    </div>
  );
}

/* ---------------------------------- shelf --------------------------------- */
/* Só a lista. Criar episódio é um botão discreto no topo. */

function Shelf({
  conversations,
  onOpen,
  onAdd,
}: {
  conversations: Conversation[];
  onOpen: (id: number) => void;
  onAdd: () => void;
}) {
  return (
    <div className="pt-8 sm:pt-12">
      <header className="flex items-center justify-between border-b border-[var(--text)] pb-4">
        <Brand />
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--dim)] hover:text-[var(--text)]"
        >
          <Icon name="plus" className="h-4 w-4" />
          Novo episódio
        </button>
      </header>

      {conversations.length === 0 ? (
        <div className="py-24 text-center">
          <SinthMark className="mx-auto h-12 w-12" />
          <p className="font-display mt-5 text-2xl">Nenhum episódio ainda.</p>
          <button
            type="button"
            onClick={onAdd}
            className="mt-6 bg-[var(--text)] px-6 py-3 font-bold text-[var(--bg)]"
          >
            Criar o primeiro
          </button>
        </div>
      ) : (
        <nav aria-label="Episódios">
          <ol>
            {conversations.map((conversation, index) => (
              <li key={conversation.id} className="border-b border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => onOpen(conversation.id)}
                  aria-label={`Ler ${conversation.title}`}
                  className="flex w-full items-baseline gap-5 py-5 text-left"
                >
                  <span className="font-display w-10 shrink-0 text-2xl leading-none text-[var(--dim)]">
                    {pad(index + 1)}
                  </span>
                  <span className="font-display min-w-0 flex-1 text-[22px] leading-snug text-balance">
                    {conversation.title}
                  </span>
                  <Icon
                    name="arrowRight"
                    className="h-5 w-5 shrink-0 self-center text-[var(--dim)]"
                  />
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
    </div>
  );
}

/* ---------------------------------- reader -------------------------------- */
/* Só o quadrinho: título, quadro, falas, anterior/próximo.
   Editar, ilustrar e excluir moram em "Ajustes", fechado por padrão. */

function Reader({
  conversation,
  episodeNumber,
  nextEpisode,
  busyPanelId,
  illustratingEpisode,
  deleting,
  onBack,
  onOpenNext,
  onEdit,
  onDelete,
  onPickImage,
  onGeneratePanel,
  onGenerateEpisode,
  onRemoveImage,
}: {
  conversation: Conversation;
  episodeNumber: number;
  nextEpisode: Conversation | undefined;
  busyPanelId: number | null | undefined;
  illustratingEpisode: boolean;
  deleting: boolean;
  onBack: () => void;
  onOpenNext: (() => void) | undefined;
  onEdit: () => void;
  onDelete: () => void;
  onPickImage: (panelId: number) => void;
  onGeneratePanel: (panelId: number) => void;
  onGenerateEpisode: () => void;
  onRemoveImage: (panelId: number) => void;
}) {
  const panels = conversation.panels;
  const missingArt = panels.filter((p) => !p.imageUrl).length;
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const settingsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (settingsOpen) {
      settingsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [settingsOpen]);

  const currentPanel = panels[index];
  const isLast = index >= panels.length - 1;

  function goTo(next: number) {
    const track = trackRef.current;
    if (!track) return;
    const clamped = Math.max(0, Math.min(panels.length - 1, next));
    track.scrollTo({ left: clamped * track.clientWidth, behavior: "smooth" });
    setIndex(clamped);
  }

  function onScroll() {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const current = Math.round(track.scrollLeft / track.clientWidth);
    setIndex(Math.max(0, Math.min(panels.length - 1, current)));
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "ArrowRight") goTo(index + 1);
      if (event.key === "ArrowLeft") goTo(index - 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const settingButtonClass =
    "flex w-full items-center justify-between py-3.5 text-left text-[15px] font-medium disabled:opacity-50";

  return (
    <article className="pt-8 sm:pt-12">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 font-bold"
        >
          <Icon name="arrowLeft" className="h-5 w-5" />
          Índice
        </button>
        <button
          type="button"
          onClick={() => {
            setSettingsOpen((open) => !open);
            setConfirmingDelete(false);
          }}
          aria-expanded={settingsOpen}
          className="text-sm font-bold text-[var(--dim)] hover:text-[var(--text)]"
        >
          Ajustes
        </button>
      </div>

      <header className="flex items-baseline gap-4 pt-8">
        <span className="font-display shrink-0 text-4xl leading-none text-[var(--dim)]">
          {pad(episodeNumber)}
        </span>
        <h1 className="font-display text-3xl leading-[1.1] text-balance">
          {conversation.title}
        </h1>
      </header>

      <div
        ref={trackRef}
        onScroll={onScroll}
        aria-label={`Quadrinhos de ${conversation.title}`}
        className="mt-8 flex snap-x snap-mandatory items-start overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {panels.map((panel) => (
          <div key={panel.id} className="w-full shrink-0 snap-center px-px py-px">
            <ComicPanel
              panel={panel}
              episodeTitle={conversation.title}
              busy={busyPanelId === panel.id}
            />
          </div>
        ))}
      </div>

      <div className="mt-5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => goTo(index - 1)}
          disabled={index === 0}
          aria-label="Quadro anterior"
          className="inline-flex h-11 w-11 items-center justify-center border border-[var(--text)] disabled:opacity-25"
        >
          <Icon name="chevronLeft" className="h-6 w-6" />
        </button>
        <p
          className="text-sm text-[var(--dim)] tabular-nums"
          aria-live="polite"
          aria-label={`Quadro ${index + 1} de ${panels.length}`}
        >
          {index + 1} / {panels.length}
        </p>
        <button
          type="button"
          onClick={() => goTo(index + 1)}
          disabled={isLast}
          aria-label="Próximo quadro"
          className="inline-flex h-11 w-11 items-center justify-center bg-[var(--text)] text-[var(--bg)] disabled:opacity-25"
        >
          <Icon name="chevronRight" className="h-6 w-6" />
        </button>
      </div>

      {isLast && conversation.highlight.trim() && (
        <blockquote className="mt-12 border-y border-[var(--text)] py-7 text-center">
          <p className="font-display mx-auto max-w-xl text-[22px] leading-snug whitespace-pre-wrap text-balance italic">
            {conversation.highlight.trim()}
          </p>
        </blockquote>
      )}

      {isLast && nextEpisode && onOpenNext && (
        <button
          type="button"
          onClick={onOpenNext}
          className="mt-8 flex w-full items-baseline gap-5 border-b border-[var(--border)] py-5 text-left"
        >
          <span className="font-display w-10 shrink-0 text-2xl leading-none text-[var(--dim)]">
            {pad(episodeNumber + 1)}
          </span>
          <span className="font-display min-w-0 flex-1 text-[22px] leading-snug text-balance">
            {nextEpisode.title}
          </span>
          <Icon name="arrowRight" className="h-5 w-5 shrink-0 self-center" />
        </button>
      )}

      {settingsOpen && (
        <section
          ref={settingsRef}
          aria-label="Ajustes do episódio"
          className="mt-12 scroll-mt-6 border-t border-[var(--text)]"
        >
          <h2 className="pt-4 text-[11px] font-bold tracking-[0.18em] text-[var(--dim)] uppercase">
            Ajustes do episódio
          </h2>
          <div className="divide-y divide-[var(--border)]">
            <button type="button" onClick={onEdit} className={settingButtonClass}>
              Editar título e conversa
              <Icon name="arrowRight" className="h-4 w-4 text-[var(--dim)]" />
            </button>

            {missingArt > 0 && (
              <button
                type="button"
                onClick={onGenerateEpisode}
                disabled={illustratingEpisode}
                className={settingButtonClass}
              >
                {illustratingEpisode
                  ? "Ilustrando os quadros…"
                  : `Ilustrar ${missingArt} ${missingArt === 1 ? "quadro que falta" : "quadros que faltam"}`}
                <Icon name="arrowRight" className="h-4 w-4 text-[var(--dim)]" />
              </button>
            )}

            {currentPanel && (
              <>
                <button
                  type="button"
                  onClick={() => onGeneratePanel(currentPanel.id)}
                  disabled={busyPanelId === currentPanel.id}
                  className={settingButtonClass}
                >
                  {busyPanelId === currentPanel.id
                    ? "Desenhando…"
                    : currentPanel.imageUrl
                      ? `Gerar outra ilustração do quadro ${index + 1}`
                      : `Gerar ilustração do quadro ${index + 1}`}
                  <Icon name="arrowRight" className="h-4 w-4 text-[var(--dim)]" />
                </button>
                <button
                  type="button"
                  onClick={() => onPickImage(currentPanel.id)}
                  disabled={busyPanelId === currentPanel.id}
                  className={settingButtonClass}
                >
                  {`Anexar imagem ao quadro ${index + 1}`}
                  <Icon name="arrowRight" className="h-4 w-4 text-[var(--dim)]" />
                </button>
                {currentPanel.imageUrl && (
                  <button
                    type="button"
                    onClick={() => onRemoveImage(currentPanel.id)}
                    disabled={busyPanelId === currentPanel.id}
                    className={settingButtonClass}
                  >
                    {`Remover ilustração do quadro ${index + 1}`}
                    <Icon name="arrowRight" className="h-4 w-4 text-[var(--dim)]" />
                  </button>
                )}
              </>
            )}

            {confirmingDelete ? (
              <div className="py-4">
                <p className="text-[15px]">
                  Excluir “{conversation.title}” de vez, com todos os quadros?
                </p>
                <div className="mt-3 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="border border-[var(--text)] px-5 py-2.5 font-bold"
                  >
                    Manter
                  </button>
                  <button
                    type="button"
                    onClick={onDelete}
                    disabled={deleting}
                    className="bg-[#d92d20] px-5 py-2.5 font-bold text-white disabled:opacity-60"
                  >
                    {deleting ? "Excluindo…" : "Excluir"}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className={`${settingButtonClass} text-[#d92d20]`}
              >
                Excluir episódio
                <Icon name="arrowRight" className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>
      )}
    </article>
  );
}

function ComicPanel({
  panel,
  episodeTitle,
  busy,
}: {
  panel: Panel;
  episodeTitle: string;
  busy: boolean;
}) {
  return (
    <figure className="border border-[var(--text)] bg-[var(--paper)]">
      {panel.caption && (
        <figcaption className="font-display border-b border-[var(--text)] px-4 py-2.5 text-[15px] italic">
          {panel.caption}
        </figcaption>
      )}

      {panel.imageUrl ? (
        <img
          src={panel.imageUrl}
          alt={`Quadro ${panel.position + 1} de “${episodeTitle}”`}
          className="sinth-art aspect-[16/10] w-full object-cover"
          loading="lazy"
        />
      ) : (
        <div className="flex aspect-[16/10] flex-col items-center justify-center gap-3 bg-[var(--surface)] px-4 text-center">
          <SinthMark className="h-10 w-10 opacity-70" />
          <p className="text-sm text-[var(--dim)]">
            {busy ? "Desenhando o quadro…" : "Quadro sem ilustração — crie em Ajustes."}
          </p>
        </div>
      )}

      <div className="flex min-h-[120px] flex-col justify-center gap-2.5 border-t border-[var(--text)] px-4 py-4">
        {panel.dialogue.length > 0 ? (
          panel.dialogue.map((line, lineIndex) => (
            <Bubble key={lineIndex} speaker={line.speaker} text={line.text} />
          ))
        ) : (
          <p className="font-display text-center text-[var(--dim)] italic">
            (silêncio constrangedor)
          </p>
        )}
      </div>
    </figure>
  );
}

/* ---------------------------------- form ---------------------------------- */
/* Página própria, sem modal sobreposto. */

function ConversationForm({
  initial,
  onClose,
  onSaved,
}: {
  initial: Conversation | null;
  onClose: () => void;
  onSaved: (message: string, conversationId: number | null) => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [highlight, setHighlight] = useState(initial?.highlight ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [titleError, setTitleError] = useState("");
  const [formError, setFormError] = useState("");

  const save = useMutation({
    mutationFn: async () => {
      const fields = {
        date: initial?.date ?? todayLocal(),
        title: title.trim(),
        tags: initial?.tags ?? "",
        body,
        highlight,
      };
      return initial
        ? await api.updateConversation({ id: initial.id, ...fields })
        : await api.addConversation(fields);
    },
    onSuccess: (result) =>
      onSaved(
        initial ? "Episódio atualizado." : "Episódio criado, já anonimizado.",
        result.conversation.id,
      ),
    onError: (error) => setFormError(`Não consegui salvar. ${error.message}`),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setTitleError("Dê um título pro episódio.");
      return;
    }
    setTitleError("");
    setFormError("");
    save.mutate();
  }

  const inputClass =
    "w-full border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base outline-none placeholder:text-[var(--dim)] focus:border-[var(--text)]";
  const labelClass = "text-[11px] font-bold tracking-[0.18em] uppercase";

  return (
    <form onSubmit={submit} className="pt-8 sm:pt-12">
      <div className="flex items-center justify-between border-b border-[var(--text)] pb-4">
        <h2 className="font-display text-2xl">
          {initial ? "Editar episódio" : "Novo episódio"}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="text-sm font-bold text-[var(--dim)] hover:text-[var(--text)]"
        >
          Cancelar
        </button>
      </div>

      <p className="mt-4 text-sm text-[var(--dim)]">
        Ao salvar, os nomes viram personagens genéricos e telefones, e-mails e
        links são apagados.
      </p>

      <div className="mt-6 flex flex-col gap-6">
        <div>
          <label htmlFor="conv-title" className={labelClass}>
            Título
          </label>
          <input
            {...FIELDS.addConversation.title}
            id="conv-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="O apelido desse momento"
            className={`${inputClass} mt-1.5`}
          />
          {titleError && (
            <p className="mt-1 text-sm font-medium text-[#d92d20]">{titleError}</p>
          )}
        </div>

        <div>
          <label htmlFor="conv-body" className={labelClass}>
            A conversa
          </label>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Uma fala por linha, no formato{" "}
            <strong className="text-[var(--text)]">Nome: mensagem</strong>. Pode
            colar a exportação do WhatsApp.
          </p>
          <textarea
            {...FIELDS.addConversation.body}
            id="conv-body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder={"Nome: mensagem\nOutra pessoa: resposta"}
            rows={8}
            className={`${inputClass} mt-2 resize-y`}
          />
        </div>

        <div>
          <label htmlFor="conv-highlight" className={labelClass}>
            Melhor piada
          </label>
          <textarea
            {...FIELDS.addConversation.highlight}
            id="conv-highlight"
            value={highlight}
            onChange={(event) => setHighlight(event.target.value)}
            placeholder="A frase que fez todo mundo rir"
            rows={2}
            className={`${inputClass} mt-1.5 resize-y`}
          />
        </div>

        {formError && (
          <p
            role="alert"
            className="border border-[#d92d20] px-4 py-3 text-sm font-medium text-[#b42318]"
          >
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={save.isPending}
          className="bg-[var(--text)] py-3.5 text-base font-bold text-[var(--bg)] disabled:opacity-60"
        >
          {save.isPending
            ? "Guardando…"
            : initial
              ? "Salvar alterações"
              : "Virar quadrinho"}
        </button>
      </div>
    </form>
  );
}
