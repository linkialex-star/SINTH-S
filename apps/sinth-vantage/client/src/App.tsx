import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshStatusLine } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import {
  ArrowUpRight,
  Ban,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import sinthSymbol from "./assets/sinth-symbol.png";
import sinthLockup from "./assets/sinth-lockup.png";

const FIELDS = actionFields<typeof Actions>();
type Offer = ApiResponse<typeof api, "listOffers">["offers"][number];
type Verdict = Offer["verdict"];
type Category = Offer["category"];
type Tab = "vale" | "condicional" | "filtrados" | "meus";
type View = "lista" | "detalhe" | "arquivo";

const CATEGORY_LABEL: Record<Category, string> = {
  beleza: "Beleza",
  alimentos: "Alimentos",
  livros: "Livros",
  pet: "Pet",
  casa: "Casa",
  saude: "Saúde",
  equipamentos: "Equipamentos",
  outros: "Outros",
};

/* Veredito = um módulo de cor da marca. O resto é neutro. */
const VERDICT_META: Record<Verdict, { label: string; module: string }> = {
  real: { label: "Brinde real", module: "var(--module-teal)" },
  condicional: { label: "Condicional", module: "var(--module-blue)" },
  clickbait: { label: "Click-bait", module: "var(--red)" },
  expirado: { label: "Expirado", module: "var(--red)" },
  nao_verificado: { label: "Não verificado", module: "var(--module-purple)" },
};

const COST_LABEL: Record<Offer["costType"], string> = {
  gratis_total: "Grátis",
  frete: "Paga frete",
  compra: "Exige compra",
  selecao: "Por seleção",
  sorteio: "É sorteio",
  desconhecido: "Custo a conferir",
};

const LIST_META: Record<Tab, { nav: string; title: string }> = {
  vale: { nav: "Vale pegar", title: "Vale pegar." },
  condicional: { nav: "Condicional", title: "Condicional." },
  filtrados: { nav: "Filtrados", title: "Ficou de fora." },
  meus: { nav: "Meus", title: "Meus brindes." },
};

const TABS: Tab[] = ["vale", "condicional", "filtrados", "meus"];

/** Logomarca oficial Sinth: arquivo original enviado pelo usuário,
    recortado sem deformar proporções nem redesenhar. */
function SinthMark({ size = 26 }: { size?: number }) {
  return (
    <img
      src={sinthSymbol}
      alt="Sinth"
      height={size}
      style={{ height: size, width: "auto" }}
      className="sinth-logo shrink-0"
    />
  );
}

function deadlineInfo(deadline: string | null): { label: string; urgent: boolean } {
  if (!deadline) return { label: "Sem prazo informado", urgent: false };
  const end = new Date(`${deadline}T23:59:59`);
  const days = Math.ceil((end.getTime() - Date.now()) / 86400000);
  const fmt = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" }).format(
    new Date(`${deadline}T12:00:00`),
  );
  if (days < 0) return { label: `Encerrou em ${fmt}`, urgent: false };
  if (days === 0) return { label: "Encerra hoje", urgent: true };
  if (days === 1) return { label: "Encerra amanhã", urgent: true };
  return { label: `Até ${fmt}`, urgent: days <= 7 };
}

type Group = { heading: string; note?: string; offers: Offer[] };

/** Agrupa com intenção: cada lista responde a uma pergunta diferente. */
function groupOffers(tab: Tab, list: Offer[]): Group[] {
  if (tab === "condicional") {
    const order: { key: Offer["costType"]; heading: string; note: string }[] = [
      { key: "compra", heading: "Pede compra", note: "O brinde vem depois de gastar" },
      { key: "frete", heading: "Pede o frete", note: "Produto grátis, entrega paga" },
      { key: "selecao", heading: "Pede seleção", note: "Inscrição não garante recebimento" },
      { key: "sorteio", heading: "Pede sorte", note: "Poucos ganham" },
      { key: "desconhecido", heading: "Condição a conferir", note: "A fonte não deixou claro" },
      { key: "gratis_total", heading: "Sem custo, com condição", note: "Restrito a um público" },
    ];
    return order
      .map((g) => ({ heading: g.heading, note: g.note, offers: list.filter((o) => o.costType === g.key) }))
      .filter((g) => g.offers.length > 0);
  }
  if (tab === "filtrados") {
    return [
      {
        heading: "Sorteio disfarçado",
        note: "Vendido como grátis, entregue a poucos",
        offers: list.filter((o) => o.verdict === "clickbait"),
      },
      {
        heading: "Já encerrou",
        note: "O prazo passou antes da varredura",
        offers: list.filter((o) => o.verdict === "expirado"),
      },
    ].filter((g) => g.offers.length > 0);
  }
  if (tab === "meus") {
    const manual = list.filter((o) => o.origin === "manual");
    const peguei = list.filter((o) => o.origin !== "manual" && o.userState === "peguei");
    const salvos = list.filter((o) => o.origin !== "manual" && o.userState === "salvo");
    return [
      { heading: "Adicionados por você", note: "Ainda não verificados", offers: manual },
      { heading: "Salvos para depois", offers: salvos },
      { heading: "Já peguei", offers: peguei },
    ].filter((g) => g.offers.length > 0);
  }
  const seen: Category[] = [];
  for (const o of list) if (!seen.includes(o.category)) seen.push(o.category);
  return seen.map((c) => ({
    heading: CATEGORY_LABEL[c],
    offers: list.filter((o) => o.category === c),
  }));
}

export function App() {
  const queryClient = useQueryClient();
  const offersQuery = useQuery({ queryKey: ["offers"], queryFn: () => api.listOffers({}) });
  const [view, setView] = useState<View>("lista");
  const [tab, setTab] = useState<Tab>("vale");
  const [detailId, setDetailId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category | "todas">("todas");
  const [onlyFree, setOnlyFree] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [archiveAddOpen, setArchiveAddOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [undoId, setUndoId] = useState<number | null>(null);
  const autoRefreshed = useRef(false);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["offers"] });

  const refresh = useMutation({
    mutationFn: (_manual: boolean) => api.refreshOffers({}),
    onSuccess: (_r, manual) => {
      if (manual) setNotice("Varredura pronta. A seleção foi refeita.");
    },
    onError: (_e, manual) => {
      if (manual) setNotice("A varredura falhou; mostrando a última seleção salva.");
    },
    onSettled: invalidate,
  });

  const setState = useMutation({
    mutationFn: (args: { id: number; state: Offer["userState"] }) => api.setUserState(args),
    onError: () => setNotice("Não consegui salvar essa marcação. Tente de novo."),
    onSettled: invalidate,
  });

  const deleteOffer = useMutation({
    mutationFn: (id: number) => api.deleteOffer({ id }),
    onSuccess: () => setNotice("Oferta removida."),
    onError: () => setNotice("Não consegui remover a oferta."),
    onSettled: invalidate,
  });

  const offers = useMemo(() => offersQuery.data?.offers ?? [], [offersQuery.data]);
  const status = offersQuery.data?.status;

  useEffect(() => {
    if (!offersQuery.data || autoRefreshed.current || refresh.isPending) return;
    const asOf = offersQuery.data.status.asOf;
    const stale = !asOf || Date.now() - new Date(asOf).getTime() > 26 * 3600 * 1000;
    if (stale) {
      autoRefreshed.current = true;
      refresh.mutate(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offersQuery.data]);

  const active = offers.filter((o) => o.userState !== "descartado");
  const counts: Record<Tab, number> = {
    vale: active.filter((o) => o.verdict === "real").length,
    condicional: active.filter((o) => o.verdict === "condicional").length,
    filtrados: active.filter((o) => o.verdict === "clickbait" || o.verdict === "expirado").length,
    meus: offers.filter(
      (o) => o.userState === "salvo" || o.userState === "peguei" || o.origin === "manual",
    ).length,
  };

  const tabList = useMemo(
    () =>
      offers.filter((o) => {
        if (tab === "vale") return o.verdict === "real" && o.userState !== "descartado";
        if (tab === "condicional") return o.verdict === "condicional" && o.userState !== "descartado";
        if (tab === "filtrados")
          return (o.verdict === "clickbait" || o.verdict === "expirado") && o.userState !== "descartado";
        return o.userState === "salvo" || o.userState === "peguei" || o.origin === "manual";
      }),
    [offers, tab],
  );

  const filtersActive = search.trim() !== "" || category !== "todas" || onlyFree;

  const visible = useMemo(() => {
    let list = tabList;
    if (onlyFree) list = list.filter((o) => o.costType === "gratis_total");
    if (category !== "todas") list = list.filter((o) => o.category === category);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((o) => `${o.title} ${o.company} ${o.description}`.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) => b.score - a.score);
  }, [tabList, category, search, onlyFree]);

  const detail = detailId !== null ? offers.find((o) => o.id === detailId) : undefined;
  const detailIndex = detail ? visible.findIndex((o) => o.id === detail.id) : -1;
  const prevOffer = detailIndex > 0 ? visible[detailIndex - 1] : undefined;
  const nextOffer =
    detailIndex >= 0 && detailIndex < visible.length - 1 ? visible[detailIndex + 1] : undefined;

  function clearFilters() {
    setSearch("");
    setCategory("todas");
    setOnlyFree(false);
  }

  function openList(next: Tab) {
    setTab(next);
    setView("lista");
    window.scrollTo({ top: 0 });
  }

  function openDetail(offer: Offer) {
    setDetailId(offer.id);
    setView("detalhe");
    window.scrollTo({ top: 0 });
  }

  function mark(offer: Offer, state: Offer["userState"], message: string) {
    setState.mutate({ id: offer.id, state });
    setNotice(message);
    setUndoId(state === "descartado" ? offer.id : null);
    if (state === "descartado") setView("lista");
  }

  const intro: Record<Tab, string> = {
    vale:
      counts.vale === 1
        ? "Um brinde passou na verificação. Sem compra, sem sorteio."
        : `${counts.vale} brindes passaram na verificação. Sem compra, sem sorteio.`,
    condicional:
      counts.condicional === 1
        ? "Uma oferta existe, mas pede algo em troca."
        : `${counts.condicional} ofertas existem, mas pedem algo em troca.`,
    filtrados:
      counts.filtrados === 1
        ? "Uma oferta foi barrada na verificação. O motivo está na linha."
        : `${counts.filtrados} ofertas foram barradas na verificação. O motivo está em cada linha.`,
    meus: "O que você salvou, já pegou ou adicionou por conta própria.",
  };

  const groupedList = filtersActive || tab !== "vale" ? visible : visible.slice(1);
  const featured = !filtersActive && tab === "vale" ? visible[0] : undefined;
  const categoriesPresent = (Object.keys(CATEGORY_LABEL) as Category[]).filter((c) =>
    offers.some((o) => o.category === c),
  );

  return (
    <div className="min-h-dvh-safe bg-[var(--bg)] pb-safe text-[var(--text)]">
      {/* Barra superior translúcida: marca e duas ações, nada mais. */}
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--glass)] pt-safe backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between px-5 sm:px-8">
          <button
            type="button"
            onClick={() => openList("vale")}
            aria-label="Sinth Vantage — voltar para a seleção principal"
            className="press flex items-center gap-2"
          >
            <SinthMark size={24} />
            <span className="text-[17px] font-semibold tracking-tight">vantage</span>
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => refresh.mutate(true)}
              disabled={refresh.isPending}
              aria-label="Varrer agora em busca de novos brindes"
              className="press flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-[var(--dim)] disabled:opacity-60"
            >
              <RefreshCw size={15} className={refresh.isPending ? "animate-spin" : ""} aria-hidden />
              {refresh.isPending ? "Varrendo…" : "Varrer"}
            </button>
            <button
              type="button"
              onClick={() => {
                setArchiveAddOpen(false);
                setView(view === "arquivo" ? "lista" : "arquivo");
                window.scrollTo({ top: 0 });
              }}
              aria-pressed={view === "arquivo"}
              className={`press rounded-full px-3 py-1.5 text-sm ${
                view === "arquivo" ? "font-semibold" : "font-medium text-[var(--dim)]"
              }`}
            >
              Arquivo
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-5 pb-16 sm:px-8">
        {notice && (
          <div
            role="status"
            className="rise mt-5 flex items-center justify-between gap-3 rounded-2xl bg-[var(--invert-bg)] px-4 py-3 text-sm text-[var(--invert-text)] shadow-[var(--shadow-lift)]"
          >
            <span>{notice}</span>
            <span className="flex shrink-0 items-center gap-1">
              {undoId !== null && (
                <button
                  type="button"
                  className="flex items-center gap-1 rounded-full px-2 py-1 font-semibold"
                  onClick={() => {
                    setState.mutate({ id: undoId, state: "novo" });
                    setUndoId(null);
                    setNotice("Oferta restaurada.");
                  }}
                >
                  <RotateCcw size={14} aria-hidden /> Desfazer
                </button>
              )}
              <button
                type="button"
                aria-label="Fechar aviso"
                className="rounded-full p-1.5 opacity-70"
                onClick={() => setNotice("")}
              >
                <X size={15} aria-hidden />
              </button>
            </span>
          </div>
        )}

        {view === "lista" && (
          <section key={`lista-${tab}`} aria-label={LIST_META[tab].nav} className="rise">
            <div className="pt-10 sm:pt-14">
              <h1 className="text-[40px] leading-[1.05] font-semibold tracking-[-0.022em] sm:text-[56px]">
                {LIST_META[tab].title}
              </h1>
              <p className="mt-3 max-w-lg text-[17px] leading-relaxed text-[var(--dim)]">{intro[tab]}</p>
              {status?.asOf && (
                <p className="mt-2 text-[13px] text-[var(--dim)]">
                  Última varredura{" "}
                  {new Intl.DateTimeFormat("pt-BR", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  }).format(new Date(status.asOf))}
                </p>
              )}
            </div>

            {/* Controle segmentado: as quatro listas. */}
            <nav aria-label="Listas" className="mt-8">
              <div className="grid grid-cols-4 gap-1 rounded-full bg-[var(--fill)] p-1">
                {TABS.map((key) => {
                  const isActive = tab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => openList(key)}
                      aria-current={isActive ? "page" : undefined}
                      aria-label={`${LIST_META[key].nav}, ${counts[key]} ofertas`}
                      className={`press rounded-full px-1 py-2 text-[13px] whitespace-nowrap sm:text-sm ${
                        isActive
                          ? "bg-[var(--surface)] font-semibold shadow-[0_1px_4px_rgba(0,0,0,0.12)]"
                          : "font-medium text-[var(--dim)]"
                      }`}
                    >
                      {LIST_META[key].nav}
                      <span aria-hidden className="ml-1 hidden text-[11px] font-medium text-[var(--dim)] sm:inline">
                        {counts[key]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>

            {/* Busca e filtro, fechados por padrão. */}
            <div className="mt-4">
              <button
                type="button"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen(!filtersOpen)}
                className="press flex items-center gap-1.5 rounded-full px-2 py-2 text-sm font-medium text-[var(--link)]"
              >
                <Search size={15} aria-hidden />
                Buscar e filtrar
                {filtersActive && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[var(--module-teal)]" />}
                <ChevronDown
                  size={15}
                  className={`transition-transform duration-300 ${filtersOpen ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {filtersOpen && (
                <div className="rise mt-2 rounded-[24px] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
                  <div className="flex items-center gap-2 rounded-full bg-[var(--fill)] px-4">
                    <Search size={16} className="shrink-0 text-[var(--dim)]" aria-hidden />
                    <input
                      aria-label="Buscar oferta ou empresa"
                      placeholder="Empresa ou produto"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full bg-transparent py-2.5 text-[15px] outline-none placeholder:text-[var(--dim)]"
                    />
                    {search && (
                      <button
                        type="button"
                        aria-label="Limpar busca"
                        onClick={() => setSearch("")}
                        className="shrink-0 rounded-full p-1 text-[var(--dim)]"
                      >
                        <X size={15} aria-hidden />
                      </button>
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar por categoria">
                    <FilterChip
                      label="Todas"
                      active={category === "todas"}
                      onClick={() => setCategory("todas")}
                    />
                    {categoriesPresent.map((c) => (
                      <FilterChip
                        key={c}
                        label={CATEGORY_LABEL[c]}
                        active={category === c}
                        onClick={() => setCategory(category === c ? "todas" : c)}
                      />
                    ))}
                  </div>
                  <div className="mt-5 flex items-center justify-between gap-4">
                    <span id="only-free-label" className="text-[15px] font-medium">
                      Só R$ 0, sem compra
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={onlyFree}
                      aria-labelledby="only-free-label"
                      onClick={() => setOnlyFree(!onlyFree)}
                      className={`press relative h-8 w-[52px] shrink-0 rounded-full transition-colors duration-300 ${
                        onlyFree ? "bg-[var(--module-teal)]" : "bg-[var(--surface-alt)]"
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`absolute top-0.5 h-7 w-7 rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.25)] transition-all duration-300 ${
                          onlyFree ? "left-[22px]" : "left-0.5"
                        }`}
                      />
                    </button>
                  </div>
                  {filtersActive && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-4 text-sm font-medium text-[var(--link)]"
                    >
                      Limpar filtros
                    </button>
                  )}
                </div>
              )}
            </div>

            {offersQuery.isPending && (
              <p className="py-24 text-center text-[17px] text-[var(--dim)]">Carregando a seleção…</p>
            )}
            {offersQuery.isError && (
              <p className="py-24 text-center text-[15px] text-[var(--red)]">
                Não consegui carregar as ofertas.{" "}
                <button type="button" className="font-semibold" onClick={() => offersQuery.refetch()}>
                  Tentar de novo
                </button>
              </p>
            )}

            {!offersQuery.isPending && !offersQuery.isError && visible.length === 0 && (
              <div className="py-24 text-center">
                <p className="text-[24px] font-semibold tracking-tight">Nada aqui, por enquanto.</p>
                <p className="mx-auto mt-2 max-w-xs text-[15px] leading-relaxed text-[var(--dim)]">
                  {filtersActive
                    ? "Nenhuma oferta passa nesse filtro."
                    : tab === "meus"
                      ? "Salve um brinde da seleção, ou adicione um que você encontrou."
                      : refresh.isPending
                        ? "A varredura está rodando."
                        : "Varra agora para procurar brindes novos."}
                </p>
                {filtersActive ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="press mt-6 rounded-full bg-[var(--accent)] px-6 py-3 text-[15px] font-semibold text-[var(--on-accent)]"
                  >
                    Limpar filtros
                  </button>
                ) : tab === "meus" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveAddOpen(true);
                      setView("arquivo");
                      window.scrollTo({ top: 0 });
                    }}
                    className="press mt-6 rounded-full bg-[var(--accent)] px-6 py-3 text-[15px] font-semibold text-[var(--on-accent)]"
                  >
                    Adicionar um brinde
                  </button>
                ) : (
                  !refresh.isPending && (
                    <button
                      type="button"
                      onClick={() => refresh.mutate(true)}
                      className="press mt-6 rounded-full bg-[var(--accent)] px-6 py-3 text-[15px] font-semibold text-[var(--on-accent)]"
                    >
                      Varrer agora
                    </button>
                  )
                )}
              </div>
            )}

            {featured && <FeaturedOffer offer={featured} onOpen={() => openDetail(featured)} />}

            {groupedList.length > 0 &&
              groupOffers(tab, groupedList).map((group) => (
                <section key={group.heading} aria-label={group.heading} className="mt-12">
                  <div className="flex flex-wrap items-baseline gap-x-3 px-1">
                    <h2 className="text-[22px] font-semibold tracking-tight">{group.heading}</h2>
                    {group.note && <p className="text-sm text-[var(--dim)]">{group.note}</p>}
                  </div>
                  <ul className="mt-3 divide-y divide-[var(--border)] overflow-hidden rounded-[24px] bg-[var(--surface)] shadow-[var(--shadow-card)]">
                    {group.offers.map((offer) => (
                      <OfferRow key={offer.id} offer={offer} tab={tab} onOpen={() => openDetail(offer)} />
                    ))}
                  </ul>
                </section>
              ))}
          </section>
        )}

        {view === "detalhe" &&
          (detail ? (
            <OfferDetail
              key={detail.id}
              offer={detail}
              onBack={() => setView("lista")}
              onMark={mark}
              onDelete={(o) => {
                deleteOffer.mutate(o.id);
                setView("lista");
              }}
              prev={prevOffer}
              next={nextOffer}
              onNavigate={openDetail}
            />
          ) : (
            <section className="pt-6">
              <BackButton onClick={() => setView("lista")} />
              <p className="py-24 text-center text-[17px] text-[var(--dim)]">
                Essa oferta saiu da seleção.
              </p>
            </section>
          ))}

        {view === "arquivo" && (
          <ArchiveScreen
            addOpen={archiveAddOpen}
            setAddOpen={setArchiveAddOpen}
            status={status}
            refresh={refresh}
            onAdded={(msg) => {
              setNotice(msg);
              invalidate();
              openList("meus");
            }}
          />
        )}

        <footer className="mt-20 border-t border-[var(--border)] pt-8 pb-4">
          <img
            src={sinthLockup}
            alt="sinth — One Core. Infinite Directions."
            width={130}
            style={{ width: 130, height: "auto" }}
            className="sinth-logo"
          />
          <p className="mt-4 max-w-md text-[13px] leading-relaxed text-[var(--dim)]">
            Sinth Vantage — curadoria anti-click-bait. Antes de informar CPF ou endereço, confira as
            regras na página oficial.
          </p>
        </footer>
      </main>
    </div>
  );
}

function FilterChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`press rounded-full px-4 py-2 text-sm ${
        active
          ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]"
          : "bg-[var(--fill)] font-medium text-[var(--dim)]"
      }`}
    >
      {label}
    </button>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press -ml-2 flex items-center gap-0.5 rounded-full px-2 py-2 text-[15px] font-medium text-[var(--link)]"
    >
      <ChevronLeft size={18} aria-hidden /> Seleção
    </button>
  );
}

/** O destaque: um só cartão grande, com o essencial à vista. */
function FeaturedOffer({ offer, onOpen }: { offer: Offer; onOpen: () => void }) {
  const deadline = deadlineInfo(offer.deadline);
  return (
    <article
      aria-label={`Destaque: ${offer.title}`}
      className="mt-8 rounded-[28px] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-8"
    >
      <p className="flex items-center gap-2 text-[13px] font-semibold tracking-wide text-[var(--signal)] uppercase">
        <span aria-hidden className="h-2 w-2 rounded-full bg-[var(--module-teal)]" />
        Destaque da seleção
      </p>
      <button type="button" onClick={onOpen} className="mt-3 text-left" aria-label={`Ver detalhes de ${offer.title}`}>
        <h2 className="text-[28px] leading-[1.12] font-semibold tracking-[-0.02em] sm:text-[34px]">
          {offer.title}
        </h2>
      </button>
      <p className="mt-3 max-w-xl text-[17px] leading-relaxed text-[var(--dim)]">{offer.description}</p>

      <dl className="mt-6 grid grid-cols-3 gap-4">
        <Spec label="Empresa" value={offer.company} />
        <Spec label="Custo" value={COST_LABEL[offer.costType]} />
        <Spec label="Prazo" value={deadline.label} urgent={deadline.urgent} />
      </dl>

      <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
        <a
          href={offer.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="press flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-6 py-3 text-[15px] font-semibold text-[var(--on-accent)]"
        >
          Pegar o brinde <ArrowUpRight size={16} aria-hidden />
        </a>
        <button
          type="button"
          onClick={onOpen}
          className="press flex items-center gap-0.5 rounded-full px-2 py-2 text-[15px] font-medium text-[var(--link)]"
        >
          Como pegar <ChevronRight size={16} aria-hidden />
        </button>
        {offer.userState === "peguei" && (
          <span className="text-sm font-semibold text-[var(--signal)]">Já peguei</span>
        )}
        {offer.userState === "salvo" && <span className="text-sm font-semibold">Salvo</span>}
      </div>
    </article>
  );
}

function Spec({ label, value, urgent }: { label: string; value: string; urgent?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] font-medium tracking-wide text-[var(--dim)] uppercase">{label}</dt>
      <dd
        className={`mt-1 text-[15px] leading-snug font-semibold ${urgent ? "text-[var(--red)]" : ""}`}
        title={value}
      >
        {value}
      </dd>
    </div>
  );
}

/** Linha da lista agrupada: título, empresa e o dado que decide. */
function OfferRow({ offer, tab, onOpen }: { offer: Offer; tab: Tab; onOpen: () => void }) {
  const deadline = deadlineInfo(offer.deadline);
  const filtered = tab === "filtrados";
  const reason = filtered ? offer.redFlags[0] : undefined;
  const verdict = VERDICT_META[offer.verdict];

  const subtitle = reason ? (
    <>
      {offer.company} · <span className="text-[var(--red)]">{reason}</span>
    </>
  ) : (
    <>
      {offer.company}
      {tab === "condicional" && <> · {COST_LABEL[offer.costType]}</>}
      {" · "}
      <span className={deadline.urgent ? "font-semibold text-[var(--red)]" : ""}>{deadline.label}</span>
      {offer.userState === "peguei" && (
        <span className="font-semibold text-[var(--signal)]"> · Já peguei</span>
      )}
      {offer.userState === "salvo" && offer.origin !== "manual" && tab !== "meus" && (
        <span className="font-semibold"> · Salvo</span>
      )}
      {offer.origin === "manual" && <> · Não verificado</>}
    </>
  );

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Ver detalhes de ${offer.title}`}
        className="row-press flex w-full items-center gap-3 px-5 py-4 text-left"
      >
        <span
          aria-hidden
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ background: verdict.module }}
        />
        <span className="min-w-0 flex-1">
          <span
            className={`line-clamp-2 text-[16px] leading-snug font-semibold ${
              filtered ? "text-[var(--dim)]" : ""
            }`}
          >
            {offer.title}
          </span>
          <span className="mt-0.5 block text-sm leading-relaxed text-[var(--dim)]">{subtitle}</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-[var(--dim)] opacity-60" aria-hidden />
      </button>
    </li>
  );
}

/** Detalhe: o essencial primeiro, a verificação logo abaixo,
    e a ação principal sempre ao alcance do polegar. */
function OfferDetail({
  offer,
  onBack,
  onMark,
  onDelete,
  prev,
  next,
  onNavigate,
}: {
  offer: Offer;
  onBack: () => void;
  onMark: (offer: Offer, state: Offer["userState"], message: string) => void;
  onDelete: (offer: Offer) => void;
  prev: Offer | undefined;
  next: Offer | undefined;
  onNavigate: (offer: Offer) => void;
}) {
  const verdict = VERDICT_META[offer.verdict];
  const deadline = deadlineInfo(offer.deadline);
  const ctaLabel =
    offer.verdict === "real" ? "Pegar o brinde" : offer.verdict === "condicional" ? "Ver a oferta" : "Ver a fonte";

  const meta: { label: string; value: string; urgent?: boolean }[] = [
    { label: "Empresa", value: offer.company },
    { label: "Custo", value: COST_LABEL[offer.costType] },
    { label: "Prazo", value: deadline.label, urgent: deadline.urgent },
    { label: "Onde", value: offer.region },
  ];

  return (
    <article aria-label={offer.title} className="rise pt-4">
      <BackButton onClick={onBack} />

      <p className="mt-4 flex items-center gap-2 text-[13px] font-semibold tracking-wide uppercase">
        <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: verdict.module }} />
        <span style={{ color: verdict.module }}>{verdict.label}</span>
        <span className="font-medium text-[var(--dim)] normal-case">· {CATEGORY_LABEL[offer.category]}</span>
      </p>

      <h1 className="mt-3 text-[32px] leading-[1.1] font-semibold tracking-[-0.022em] sm:text-[42px]">
        {offer.title}
      </h1>
      <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-[var(--dim)]">{offer.description}</p>

      <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {meta.map((m) => (
          <div key={m.label} className="rounded-[20px] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)]">
            <dt className="text-[12px] font-medium tracking-wide text-[var(--dim)] uppercase">{m.label}</dt>
            <dd className={`mt-1 text-[15px] leading-snug font-semibold ${m.urgent ? "text-[var(--red)]" : ""}`}>
              {m.value}
            </dd>
          </div>
        ))}
      </dl>

      <section
        aria-label="Como pegar"
        className="mt-4 rounded-[28px] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-7"
      >
        <h2 className="text-[20px] font-semibold tracking-tight">Como pegar</h2>
        <p className="mt-3 text-[16px] leading-[1.7] whitespace-pre-line">{offer.howTo}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <ActionPill
            active={offer.userState === "salvo"}
            onClick={() =>
              onMark(
                offer,
                offer.userState === "salvo" ? "novo" : "salvo",
                offer.userState === "salvo" ? "Removido dos salvos." : "Salvo em “Meus brindes”.",
              )
            }
            icon={
              offer.userState === "salvo" ? (
                <BookmarkCheck size={16} aria-hidden />
              ) : (
                <Bookmark size={16} aria-hidden />
              )
            }
            label={offer.userState === "salvo" ? "Salvo" : "Salvar para depois"}
          />
          <ActionPill
            active={offer.userState === "peguei"}
            onClick={() =>
              onMark(
                offer,
                offer.userState === "peguei" ? "novo" : "peguei",
                offer.userState === "peguei" ? "Voltou para a fila." : "Boa. Marcado como já pego.",
              )
            }
            icon={<Check size={16} aria-hidden />}
            label="Já peguei"
          />
          {offer.origin === "manual" ? (
            <ActionPill
              onClick={() => onDelete(offer)}
              icon={<Trash2 size={16} aria-hidden />}
              label="Remover"
            />
          ) : (
            <ActionPill
              onClick={() => onMark(offer, "descartado", "Oferta descartada.")}
              icon={<Ban size={16} aria-hidden />}
              label="Descartar"
            />
          )}
        </div>
      </section>

      <section
        aria-label="A verificação"
        className="mt-4 rounded-[28px] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-7"
      >
        <h2 className="text-[20px] font-semibold tracking-tight">A verificação</h2>
        <p className="mt-3 text-[16px] leading-[1.7]">{offer.evidence}</p>

        <div className="mt-7 grid gap-7 sm:grid-cols-2">
          <div>
            <h3 className="text-[13px] font-semibold tracking-wide text-[var(--dim)] uppercase">
              Bandeiras vermelhas
            </h3>
            {offer.redFlags.length > 0 ? (
              <ul className="mt-3 space-y-2.5 text-[15px] leading-relaxed text-[var(--dim)]">
                {offer.redFlags.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <span aria-hidden className="mt-[8px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--red)]" />
                    {f}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[15px] text-[var(--dim)]">Nenhuma encontrada na fonte.</p>
            )}
          </div>
          <div>
            <h3 className="text-[13px] font-semibold tracking-wide text-[var(--dim)] uppercase">
              Quem pode, o que exige
            </h3>
            <p className="mt-3 text-[15px] leading-relaxed text-[var(--dim)]">{offer.requirements}</p>
          </div>
        </div>

        <p className="mt-8 border-t border-[var(--border)] pt-4 text-[13px] leading-relaxed text-[var(--dim)]">
          Fonte: {offer.sourceName} · Checado em{" "}
          {new Intl.DateTimeFormat("pt-BR", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          }).format(new Date(offer.checkedAt))}{" "}
          · Confiança {offer.score} de 100
        </p>
      </section>

      {(prev || next) && (
        <nav aria-label="Outras ofertas da seleção" className="mt-4 grid gap-3 sm:grid-cols-2">
          {prev ? (
            <button
              type="button"
              onClick={() => onNavigate(prev)}
              className="press rounded-[24px] bg-[var(--surface)] p-5 text-left shadow-[var(--shadow-card)]"
            >
              <span className="flex items-center gap-1 text-[13px] font-medium text-[var(--dim)]">
                <ChevronLeft size={15} aria-hidden /> Anterior
              </span>
              <span className="mt-1.5 block text-[16px] leading-snug font-semibold">{prev.title}</span>
            </button>
          ) : (
            <span className="hidden sm:block" />
          )}
          {next && (
            <button
              type="button"
              onClick={() => onNavigate(next)}
              className="press rounded-[24px] bg-[var(--surface)] p-5 text-left shadow-[var(--shadow-card)] sm:text-right"
            >
              <span className="flex items-center gap-1 text-[13px] font-medium text-[var(--dim)] sm:justify-end">
                Próximo <ChevronRight size={15} aria-hidden />
              </span>
              <span className="mt-1.5 block text-[16px] leading-snug font-semibold">{next.title}</span>
            </button>
          )}
        </nav>
      )}

      {/* Ação principal fixa, translúcida, ao alcance do polegar. */}
      <div className="h-28" aria-hidden />
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--glass)] backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto w-full max-w-3xl px-5 pt-3 pb-safe sm:px-8">
          <a
            href={offer.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="press mb-3 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3.5 text-[16px] font-semibold text-[var(--on-accent)]"
          >
            {ctaLabel} <ArrowUpRight size={17} aria-hidden />
          </a>
        </div>
      </div>
    </article>
  );
}

function ActionPill({
  active,
  onClick,
  icon,
  label,
}: {
  active?: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`press flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm ${
        active
          ? "bg-[var(--green-bg)] font-semibold text-[var(--signal)]"
          : "bg-[var(--fill)] font-medium text-[var(--dim)]"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

/** Arquivo: adicionar, método e varredura — fora da frente. */
function ArchiveScreen({
  addOpen,
  setAddOpen,
  status,
  refresh,
  onAdded,
}: {
  addOpen: boolean;
  setAddOpen: (v: boolean) => void;
  status: ApiResponse<typeof api, "listOffers">["status"] | undefined;
  refresh: { isPending: boolean; mutate: (manual: boolean) => void };
  onAdded: (msg: string) => void;
}) {
  const method: { verdict: Verdict; title: string; text: string }[] = [
    {
      verdict: "real",
      title: "Brinde real",
      text: "Empresa identificável, entrega a quem se cadastra, sem compra e sem sorteio, com prazo vigente.",
    },
    {
      verdict: "condicional",
      title: "Condicional",
      text: "O brinde existe, mas exige compra, frete, assinatura ou seleção de testadores.",
    },
    {
      verdict: "clickbait",
      title: "Click-bait",
      text: "Sorteio vendido como “grátis”, aplicativo de tarefas ou promessa sem mecânica clara.",
    },
    {
      verdict: "expirado",
      title: "Expirado",
      text: "O prazo de inscrição ou resgate já passou; sai da seleção automaticamente.",
    },
  ];

  return (
    <section aria-label="Arquivo" className="rise">
      <div className="pt-10 sm:pt-14">
        <h1 className="text-[40px] leading-[1.05] font-semibold tracking-[-0.022em] sm:text-[56px]">Arquivo.</h1>
        <p className="mt-3 max-w-lg text-[17px] leading-relaxed text-[var(--dim)]">
          Adicionar um brinde, o método da verificação e a varredura.
        </p>
      </div>

      <div className="mt-10 overflow-hidden rounded-[28px] bg-[var(--surface)] shadow-[var(--shadow-card)]">
        <button
          type="button"
          aria-expanded={addOpen}
          onClick={() => setAddOpen(!addOpen)}
          className="row-press flex w-full items-center justify-between px-6 py-5 text-left"
        >
          <span className="text-[17px] font-semibold">Adicionar um brinde que achei</span>
          <ChevronDown
            size={18}
            className={`text-[var(--dim)] transition-transform duration-300 ${addOpen ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
        {addOpen && (
          <div className="border-t border-[var(--border)] px-6 pt-5 pb-6">
            <AddOfferForm onDone={onAdded} />
          </div>
        )}
      </div>

      <section aria-label="Como a verificação decide" className="mt-12">
        <h2 className="px-1 text-[22px] font-semibold tracking-tight">Como a verificação decide</h2>
        <ul className="mt-3 divide-y divide-[var(--border)] overflow-hidden rounded-[24px] bg-[var(--surface)] shadow-[var(--shadow-card)]">
          {method.map((m) => (
            <li key={m.verdict} className="flex gap-3 px-5 py-4">
              <span
                aria-hidden
                className="mt-[7px] h-2 w-2 shrink-0 rounded-full"
                style={{ background: VERDICT_META[m.verdict].module }}
              />
              <div>
                <h3 className="text-[16px] font-semibold">{m.title}</h3>
                <p className="mt-0.5 max-w-md text-sm leading-relaxed text-[var(--dim)]">{m.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-label="A varredura"
        className="mt-4 rounded-[28px] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-7"
      >
        <h2 className="text-[20px] font-semibold tracking-tight">A varredura</h2>
        <p className="mt-2 max-w-md text-[15px] leading-relaxed text-[var(--dim)]">
          Todo dia pela manhã, a busca procura empresas distribuindo amostras e brindes no Brasil e cada
          oferta passa pela verificação antes de entrar na seleção.
        </p>
        <RefreshStatusLine
          status={status}
          mutation={refresh as never}
          locale="pt-BR"
          className="mt-3 text-[13px] text-[var(--dim)]"
          text={{
            refreshing: "Varrendo empresas e checando cada oferta…",
            updated: "Última varredura: {time}",
            lastUpdated: "Última varredura: {time}",
            failed: "A varredura falhou; mostrando a última seleção salva.",
            slow: "A varredura está demorando mais que o normal…",
          }}
        />
        <button
          type="button"
          onClick={() => refresh.mutate(true)}
          disabled={refresh.isPending}
          className="press mt-5 flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-[15px] font-semibold text-[var(--on-accent)] disabled:opacity-60"
        >
          <RefreshCw size={15} className={refresh.isPending ? "animate-spin" : ""} aria-hidden />
          {refresh.isPending ? "Varrendo…" : "Varrer agora"}
        </button>
      </section>
    </section>
  );
}

function AddOfferForm({ onDone }: { onDone: (msg: string) => void }) {
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState<Category>("outros");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const add = useMutation({
    mutationFn: () =>
      api.addOffer({
        title: title.trim(),
        company: company.trim(),
        url: url.trim(),
        category,
        note: note.trim(),
      }),
    onSuccess: () => onDone("Brinde adicionado em “Meus brindes”, como não verificado."),
    onError: (e) => setError(e instanceof Error ? e.message : "Não consegui salvar. Confira os campos."),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return setError("Dê um nome para a oferta.");
    if (!company.trim()) return setError("Informe a empresa.");
    if (!/^https?:\/\/\S+$/.test(url.trim())) return setError("Cole um link válido, começando com http.");
    setError("");
    add.mutate();
  }

  const inputCls =
    "w-full rounded-2xl bg-[var(--fill)] px-4 py-3 text-[15px] outline-none placeholder:text-[var(--dim)] focus:ring-2 focus:ring-[var(--module-teal)]";
  const labelCls = "mb-1.5 block text-[13px] font-semibold text-[var(--dim)]";
  return (
    <form onSubmit={submit} className="rise space-y-4">
      <div>
        <label htmlFor="add-title" className={labelCls}>
          O que é o brinde
        </label>
        <input
          id="add-title"
          {...FIELDS.addOffer.title}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex.: miniatura de perfume grátis"
          className={inputCls}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="add-company" className={labelCls}>
            Empresa
          </label>
          <input
            id="add-company"
            {...FIELDS.addOffer.company}
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Ex.: marca x"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="add-category" className={labelCls}>
            Categoria
          </label>
          <select
            id="add-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as Category)}
            className={inputCls}
          >
            {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="add-url" className={labelCls}>
          Link da oferta
        </label>
        <input
          id="add-url"
          {...FIELDS.addOffer.url}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://…"
          inputMode="url"
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor="add-note" className={labelCls}>
          Nota (opcional)
        </label>
        <input
          id="add-note"
          {...FIELDS.addOffer.note}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ex.: vi no Instagram, retirar na loja"
          className={inputCls}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-[var(--red)]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4 pt-1">
        <button
          type="submit"
          disabled={add.isPending}
          className="press flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-6 py-3 text-[15px] font-semibold text-[var(--on-accent)] disabled:opacity-60"
        >
          <Plus size={16} aria-hidden />
          {add.isPending ? "Salvando…" : "Adicionar"}
        </button>
        <p className="max-w-xs text-[13px] leading-relaxed text-[var(--dim)]">
          Entra como “não verificado” — confira as regras no link antes de informar seus dados.
        </p>
      </div>
    </form>
  );
}
