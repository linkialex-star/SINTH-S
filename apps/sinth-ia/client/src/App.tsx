// Sinth IA — conversa dentro da página, material Apple/Samsung na tinta
// da marca: respiro, tipografia precisa, superfícies suaves com
// profundidade sutil e a logomarca oficial recortada do arquivo, sem
// redesenho. A conversa é o herói; histórico, fontes e tom ficam
// presentes sem poluir.

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();
import lockupUrl from "./assets/sinth-lockup.png";
import symbolUrl from "./assets/sinth-symbol.png";

type Message = ApiResponse<typeof api, "getConversation">["messages"][number];
type Tone = "direto" | "equilibrado" | "criativo" | "tecnico";

const TONES: { value: Tone; label: string; hint: string }[] = [
  { value: "direto", label: "Direto", hint: "curto, sem rodeio" },
  { value: "equilibrado", label: "Equilibrado", hint: "clareza com profundidade" },
  { value: "criativo", label: "Criativo", hint: "ângulos inesperados" },
  { value: "tecnico", label: "Técnico", hint: "mecanismo e precisão" },
];

const SUGGESTIONS: { label: string; prompt: string }[] = [
  {
    label: "Entender",
    prompt: "Explique um conceito difícil de um jeito simples, com um exemplo.",
  },
  {
    label: "Escrever",
    prompt: "Me ajude a escrever um texto curto e bem feito.",
  },
  {
    label: "Criar",
    prompt: "Crie uma ideia original para um projeto e por onde começar.",
  },
  {
    label: "Decidir",
    prompt: "Compare duas opções e me ajude a decidir.",
  },
];

function loadTone(): Tone {
  try {
    const saved = localStorage.getItem("sinth-ia-tone");
    if (saved === "direto" || saved === "criativo" || saved === "tecnico") return saved;
  } catch {
    /* sem armazenamento */
  }
  return "equilibrado";
}

/** Render leve do texto da resposta: parágrafos, listas, negrito e código. */
function renderRich(text: string): ReactNode[] {
  const blocks = text.split(/```/);
  return blocks.map((block, bi) => {
    if (bi % 2 === 1) {
      const code = block.replace(/^[a-zA-Z0-9_-]*\n/, "");
      return (
        <pre
          key={bi}
          className="my-3 overflow-x-auto rounded-2xl bg-[var(--surface-soft)] p-4 font-mono text-[13px] leading-relaxed whitespace-pre-wrap"
        >
          {code.trim()}
        </pre>
      );
    }
    return block
      .split(/\n{2,}/)
      .filter((p) => p.trim())
      .map((para, pi) => {
        const lines = para.split("\n").filter((l) => l.trim());
        const isList = lines.every((l) => /^\s*[-*•]\s+/.test(l));
        if (isList && lines.length > 1) {
          return (
            <ul key={`${bi}-${pi}`} className="my-2 space-y-1.5">
              {lines.map((line, li) => (
                <li key={li} className="pl-5 -indent-5">
                  — {renderInline(line.replace(/^\s*[-*•]\s+/, ""))}
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={`${bi}-${pi}`} className="my-2.5 first:mt-0 last:mb-0">
            {lines.map((line, li) => (
              <span key={li}>
                {li > 0 && <br />}
                {renderInline(line.replace(/^#{1,6}\s+/, ""))}
              </span>
            ))}
          </p>
        );
      });
  });
}

function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded-md bg-[var(--surface-soft)] px-1.5 py-0.5 font-mono text-[0.9em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function ArrowUpIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 19V5m0 0-6 6m6-6 6 6"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m5 12.5 4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GlobeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Símbolo oficial sobre superfície branca, como ícone de produto. */
function SymbolTile({ size = "h-9 w-9", img = "h-6 w-6" }: { size?: string; img?: string }) {
  return (
    <span
      className={`grid ${size} shrink-0 place-items-center rounded-[11px] bg-white shadow-[0_1px_4px_rgba(0,0,0,0.08)] ring-1 ring-black/5`}
    >
      <img src={symbolUrl} alt="" className={`${img} object-contain`} />
    </span>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [tone, setTone] = useState<Tone>(loadTone);
  const [useWeb, setUseWeb] = useState(false);
  const [panel, setPanel] = useState<"none" | "conversas" | "config">("none");
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const conversations = useQuery({
    queryKey: ["conversations"],
    queryFn: () => api.listConversations({}),
  });
  const conversation = useQuery({
    queryKey: ["conversation", conversationId],
    queryFn: () =>
      conversationId === null
        ? Promise.resolve({ conversation: null, messages: [] as Message[] })
        : api.getConversation({ conversationId }),
  });

  const messages = conversation.data?.messages ?? [];
  const sending = pendingText !== null;
  const toneLabel = TONES.find((t) => t.value === tone)?.label ?? "Equilibrado";

  useEffect(() => {
    if (messages.length === 0 && !sending) return;
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, sending, conversationId]);

  // Compositor cresce com o texto, até um teto — sem saltos.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    void queryClient.invalidateQueries({ queryKey: ["conversation"] });
  };

  const send = useMutation({
    mutationFn: (text: string) =>
      api.sendMessage({ conversationId, text, tone, useWeb }),
    onSuccess: (result) => {
      setConversationId(result.conversationId);
      queryClient.setQueryData(["conversation", result.conversationId], {
        conversation: { id: result.conversationId, title: "" },
        messages: result.messages,
      });
      setNotice(
        result.ok
          ? result.webFailed
            ? "A busca na web falhou; a resposta veio sem ela."
            : null
          : result.error,
      );
      invalidate();
    },
    onError: () =>
      setNotice("Não consegui enviar. Verifique a conexão e tente de novo."),
    onSettled: () => setPendingText(null),
  });

  const retry = useMutation({
    mutationFn: () => {
      if (conversationId === null) throw new Error("sem conversa");
      return api.retryReply({ conversationId, tone, useWeb });
    },
    onSuccess: (result) => {
      queryClient.setQueryData(["conversation", result.conversationId], {
        conversation: { id: result.conversationId, title: "" },
        messages: result.messages,
      });
      setNotice(result.ok ? null : result.error);
      invalidate();
    },
    onError: () => setNotice("Não consegui tentar de novo agora."),
  });

  const remove = useMutation({
    mutationFn: (id: number) => api.deleteConversation({ conversationId: id }),
    onSuccess: (_r, id) => {
      if (id === conversationId) setConversationId(null);
      invalidate();
    },
    onError: () => setNotice("Não consegui apagar a conversa."),
  });

  const clearAll = useMutation({
    mutationFn: () => api.clearAll({}),
    onSuccess: () => {
      setConversationId(null);
      setPanel("none");
      invalidate();
    },
    onError: () => setNotice("Não consegui limpar as conversas."),
  });

  function sendText(raw: string) {
    const text = raw.trim();
    if (!text || sending) return;
    setDraft("");
    setNotice(null);
    setPendingText(text);
    send.mutate(text);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    sendText(draft);
  }

  function newConversation() {
    setConversationId(null);
    setPanel("none");
    setNotice(null);
    textareaRef.current?.focus();
  }

  function chooseTone(next: Tone) {
    setTone(next);
    try {
      localStorage.setItem("sinth-ia-tone", next);
    } catch {
      /* sem armazenamento */
    }
  }

  async function copyMessage(message: Message) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setNotice("Não consegui copiar neste aparelho.");
    }
  }

  const lastIsUser =
    messages.length > 0 && messages[messages.length - 1]?.role === "user";
  const showRetry = lastIsUser && !sending && !retry.isPending;

  const pillBase =
    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition active:scale-[0.97] sm:px-3.5 sm:text-sm";
  const pillSoft = "bg-white text-[var(--text)] shadow-[0_1px_4px_rgba(0,0,0,0.06)] ring-1 ring-black/5";
  const pillActive = "bg-[var(--ink)] text-white";

  return (
    <div className="flex h-dvh flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* Cabeçalho em vidro fosco: marca, nome e três ações em pílulas */}
      <header className="pt-safe sticky top-0 z-20 bg-[var(--bg)]/75 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2.5 px-4 py-3 sm:px-6">
          <SymbolTile />
          <span className="text-[17px] font-semibold tracking-tight whitespace-nowrap">
            <span className="italic">sinth</span> ia
          </span>
          <nav className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-label="Nova conversa"
              onClick={newConversation}
              className={`${pillBase} ${pillActive}`}
            >
              <PlusIcon />
              Nova
            </button>
            <button
              type="button"
              aria-expanded={panel === "conversas"}
              onClick={() => setPanel(panel === "conversas" ? "none" : "conversas")}
              className={`${pillBase} ${panel === "conversas" ? pillActive : pillSoft}`}
            >
              Conversas
            </button>
            <button
              type="button"
              aria-expanded={panel === "config"}
              onClick={() => setPanel(panel === "config" ? "none" : "config")}
              className={`${pillBase} ${panel === "config" ? pillActive : pillSoft}`}
            >
              Ajustes
            </button>
          </nav>
        </div>

        {panel !== "none" && (
          <div className="mx-auto w-full max-w-3xl px-4 pb-4 sm:px-6">
            <div className="sinth-rise overflow-hidden rounded-[24px] bg-white shadow-[0_12px_40px_rgba(0,0,0,0.08)] ring-1 ring-black/5">
              {panel === "conversas" && (
                <div className="max-h-[50vh] overflow-y-auto p-2">
                  {conversations.isPending && (
                    <p className="px-3 py-3 text-sm text-[var(--dim)]">Carregando…</p>
                  )}
                  {conversations.data?.conversations.length === 0 && (
                    <p className="px-3 py-3 text-sm text-[var(--dim)]">
                      Nenhuma conversa ainda. A primeira começa abaixo.
                    </p>
                  )}
                  <ul>
                    {conversations.data?.conversations.map((conv) => (
                      <li
                        key={conv.id}
                        className="flex items-center gap-2 rounded-2xl px-3 py-1 transition hover:bg-[var(--bg)]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setConversationId(conv.id);
                            setPanel("none");
                            setNotice(null);
                          }}
                          className={`min-w-0 flex-1 truncate py-2 text-left text-[15px] ${
                            conv.id === conversationId ? "font-semibold" : ""
                          }`}
                        >
                          {conv.title}
                        </button>
                        <span className="shrink-0 text-xs text-[var(--dim)]">
                          {new Date(conv.updated_at).toLocaleDateString("pt-BR", {
                            day: "2-digit",
                            month: "short",
                          })}
                        </span>
                        <button
                          type="button"
                          aria-label={`Apagar conversa ${conv.title}`}
                          onClick={() => remove.mutate(conv.id)}
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-lg text-[var(--dim)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--text)]"
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {panel === "config" && (
                <div className="p-5">
                  <p className="text-[13px] font-semibold tracking-wide text-[var(--dim)] uppercase">
                    Tom da Sinth IA
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {TONES.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={tone === option.value}
                        onClick={() => chooseTone(option.value)}
                        className={`rounded-2xl px-4 py-3 text-left transition active:scale-[0.98] ${
                          tone === option.value
                            ? "bg-[var(--ink)] text-white"
                            : "bg-[var(--bg)] text-[var(--text)]"
                        }`}
                      >
                        <span className="flex items-center justify-between text-[15px] font-semibold">
                          {option.label}
                          {tone === option.value && <CheckIcon />}
                        </span>
                        <span
                          className={`mt-0.5 block text-[13px] ${
                            tone === option.value ? "text-white/70" : "text-[var(--dim)]"
                          }`}
                        >
                          {option.hint}
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
                    A Sinth IA responde dentro desta página, por um serviço de
                    IA integrado. Com “web” ligado junto ao campo, ela pesquisa
                    antes de responder e mostra as fontes. As conversas ficam
                    guardadas aqui até você apagá-las.
                  </p>
                  <button
                    type="button"
                    onClick={() => clearAll.mutate()}
                    disabled={clearAll.isPending}
                    className="mt-3 rounded-full bg-[var(--bg)] px-4 py-2 text-sm font-medium transition active:scale-[0.97] disabled:opacity-50"
                  >
                    Apagar todas as conversas
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Conversa — o herói */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <main className="mx-auto w-full max-w-3xl px-4 pb-6 sm:px-6">
          {messages.length === 0 && !sending ? (
            <div className="flex flex-col items-center pt-6 pb-8 text-center sm:pt-8">
              <div className="sinth-rise rounded-[28px] bg-white px-8 py-5 sm:rounded-[32px] sm:px-10 sm:py-6 shadow-[0_20px_50px_rgba(0,0,0,0.07)] ring-1 ring-black/5">
                <img
                  src={lockupUrl}
                  alt="Sinth — One Core. Infinite Directions."
                  className="w-[76px] object-contain sm:w-32"
                />
              </div>
              <h1
                className="sinth-rise mt-8 text-[34px] leading-[1.08] font-semibold tracking-[-0.02em] text-balance sm:mt-8 sm:text-[44px]"
                style={{ animationDelay: "80ms" }}
              >
                Pergunte qualquer coisa.
              </h1>
              <p
                className="sinth-rise mt-3 max-w-sm text-[15px] leading-relaxed text-[var(--dim)] sm:max-w-md sm:text-[17px]"
                style={{ animationDelay: "160ms" }}
              >
                Eu sou a Sinth IA. Penso, escrevo, explico e crio com você —
                aqui mesmo, sem sair da Sinth.
              </p>
              <div
                className="sinth-rise mt-7 grid w-full max-w-xl grid-cols-2 gap-2 text-left sm:mt-7 sm:gap-2.5"
                style={{ animationDelay: "240ms" }}
              >
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion.label}
                    type="button"
                    onClick={() => sendText(suggestion.prompt)}
                    className="rounded-[20px] bg-white p-3.5 text-left shadow-[0_2px_12px_rgba(0,0,0,0.04)] ring-1 ring-black/5 sm:rounded-[22px] sm:p-4 transition hover:shadow-[0_6px_20px_rgba(0,0,0,0.07)] active:scale-[0.98]"
                  >
                    <span className="text-[12px] font-semibold tracking-wide text-[var(--dim)] uppercase">
                      {suggestion.label}
                    </span>
                    <span className="mt-1 block text-[13px] leading-snug font-medium sm:text-[15px]">
                      {suggestion.prompt}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-9 py-8">
              {messages.map((message) =>
                message.role === "user" ? (
                  <article key={message.id} className="sinth-rise flex justify-end">
                    <div className="w-fit max-w-[88%] rounded-[26px] rounded-br-lg bg-[var(--ink)] px-5 py-3.5 text-[16px] leading-relaxed whitespace-pre-wrap text-white shadow-[0_4px_16px_rgba(16,16,24,0.18)] sm:max-w-[75%]">
                      {message.content}
                    </div>
                  </article>
                ) : (
                  <article key={message.id} className="sinth-rise">
                    <div className="mb-3 flex items-center gap-2.5">
                      <SymbolTile size="h-7 w-7" img="h-[18px] w-[18px]" />
                      <span className="text-[13px] font-semibold tracking-tight">
                        <span className="italic">sinth</span> ia
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyMessage(message)}
                        className="ml-auto rounded-full bg-white px-3 py-1 text-[12px] font-medium text-[var(--dim)] ring-1 ring-black/5 transition active:scale-[0.97]"
                      >
                        {copiedId === message.id ? "copiado" : "copiar"}
                      </button>
                    </div>
                    <div className="text-[17px] leading-[1.65] tracking-[-0.005em]">
                      {renderRich(message.content)}
                    </div>
                    {message.sources.length > 0 && (
                      <div className="mt-4 flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-[12px] font-semibold tracking-wide text-[var(--dim)] uppercase">
                          Fontes
                        </span>
                        {message.sources.map((source) => (
                          <a
                            key={source.url}
                            href={source.url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full bg-white px-3 py-1.5 text-[13px] font-medium ring-1 ring-black/5 transition hover:ring-black/15"
                          >
                            {source.source ?? source.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </article>
                ),
              )}

              {sending && pendingText && (
                <>
                  <article className="sinth-rise flex justify-end">
                    <div className="w-fit max-w-[88%] rounded-[26px] rounded-br-lg bg-[var(--ink)] px-5 py-3.5 text-[16px] leading-relaxed whitespace-pre-wrap text-white shadow-[0_4px_16px_rgba(16,16,24,0.18)] sm:max-w-[75%]">
                      {pendingText}
                    </div>
                  </article>
                  <div className="sinth-rise flex items-center gap-3">
                    <span className="sinth-thinking">
                      <SymbolTile size="h-7 w-7" img="h-[18px] w-[18px]" />
                    </span>
                    <span className="sinth-shimmer text-[15px] font-medium">
                      {useWeb ? "Pesquisando e pensando…" : "Pensando…"}
                    </span>
                  </div>
                </>
              )}

              {retry.isPending && (
                <div className="sinth-rise flex items-center gap-3">
                  <span className="sinth-thinking">
                    <SymbolTile size="h-7 w-7" img="h-[18px] w-[18px]" />
                  </span>
                  <span className="sinth-shimmer text-[15px] font-medium">
                    Tentando de novo…
                  </span>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Compositor flutuante */}
      <footer className="pb-safe sticky bottom-0 bg-gradient-to-t from-[var(--bg)] via-[var(--bg)]/85 to-transparent">
        <div className="mx-auto w-full max-w-3xl px-4 pt-4 pb-4 sm:px-6">
          {(notice || showRetry) && (
            <div
              role="status"
              className="sinth-rise mb-3 flex items-center gap-3 rounded-[20px] bg-white px-4 py-3 text-sm shadow-[0_8px_28px_rgba(0,0,0,0.07)] ring-1 ring-black/5"
            >
              <span className="flex-1">
                {notice ?? "A última mensagem ficou sem resposta."}
              </span>
              {showRetry && (
                <button
                  type="button"
                  onClick={() => retry.mutate()}
                  className="shrink-0 rounded-full bg-[var(--ink)] px-3.5 py-1.5 text-[13px] font-semibold text-white transition active:scale-[0.97]"
                >
                  Tentar de novo
                </button>
              )}
            </div>
          )}
          <form
            onSubmit={submit}
            className="flex items-end gap-2 rounded-[28px] bg-white p-2 shadow-[0_12px_36px_rgba(0,0,0,0.09)] ring-1 ring-black/5"
          >
            <label htmlFor="sinth-ia-input" className="sr-only">
              Sua mensagem para a Sinth IA
            </label>
            <textarea
              id="sinth-ia-input"
              ref={textareaRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  submit(event);
                }
              }}
              rows={1}
              {...FIELDS.sendMessage.text}
              placeholder="Escreva para a Sinth…"
              className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-3.5 py-2 text-[16px] outline-none placeholder:text-[var(--dim)]"
            />
            <button
              type="button"
              aria-pressed={useWeb}
              aria-label="Pesquisar na web antes de responder"
              onClick={() => setUseWeb(!useWeb)}
              className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition active:scale-[0.97] ${
                useWeb
                  ? "bg-[var(--ink)] text-white"
                  : "bg-[var(--surface-soft)] text-[var(--dim)]"
              }`}
            >
              <GlobeIcon />
              web
            </button>
            <button
              type="submit"
              aria-label="Enviar mensagem"
              disabled={sending || !draft.trim()}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--ink)] text-white transition active:scale-[0.94] disabled:opacity-25"
            >
              <ArrowUpIcon />
            </button>
          </form>
          <p className="mt-2.5 text-center text-xs text-[var(--dim)]">
            Tom {toneLabel.toLowerCase()}
            {useWeb ? " · web ligada: pesquisa antes de responder" : ""}
            <span className="hidden sm:inline"> · Enter envia, Shift+Enter quebra a linha</span>
          </p>
        </div>
      </footer>
    </div>
  );
}
