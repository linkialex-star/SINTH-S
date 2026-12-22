# Data Plan

## Context provenance
- `Quero criar um espaço sobre: projeto Postagem no Story Instagram` (verbatim request)
- Parent handoff specifies in Portuguese: production panel for @alexcorrea.psi quotation Stories, persistent state, queue/status, guided new Story with anti-repetition alerts, per-piece QA checklist gating approval, branding manual, searchable anti-repetition registry, simple posting calendar; dark cinematic petrol/black + amber visual.
- `~/workspace/instagram/stories/BRANDING.md` (manual v2.0, 269 lines, read in full): 11 rules, corrections (masculinity of branding, anti-repetition incl. motif, music embedded in approval piece), typography measures, format 1080x1920/15.000s, QA section 10, delivery protocol, allowed authors (Freud, Winnicott, Bauman, Ferenczi, Foucault, Goffman, Piaget, Henri Wallon, Erik Erikson, Lacan, Adler), pieces produced (Winnicott 1963 approved, Bauman 2010 draft with repeated-motif caveat, Foucault 1976 posted 17/12/2026 with Fleetwood Mac · The Chain; Chico Buarque · Apesar de Você still available).
- `~/workspace/instagram/stories/REGISTRO.md` (145 lines, read in full): inventory of 111 quotation Stories (101 current model + 10 older) from 648 archived, with quote/author/background/music per item; existing repetitions noted (Gorillaz · Sleeping Powder, Milton Nascimento · Quem Sabe Isso Quer Dizer Amor, dark green foliage background overused).
- Current queue state from handoff + files: Winnicott (1963) approved awaiting posting (Don McLean · Vincent); Bauman (2010) draft not approved awaiting decision on redoing repeated-motif background (Elis Regina & Tom Jobim · Águas de Março); Foucault (1976) posted 17/12/2026 (Fleetwood Mac · The Chain); Lacan (1961) “Amar é dar o que não se tem”, suggested music Salvador Sobral · Amar pelos Dois, awaiting approval, not published.

## Tested sources
### Local branding manual and registry files
**Used by**: seed action (queue), static registry dataset bundled in client, Manual tab content, QA checklist criteria, anti-repetition checks
**Test command**: `muse.read ~/workspace/instagram/stories/BRANDING.md` and `muse.read ~/workspace/instagram/stories/REGISTRO.md`
**Sample output**: BRANDING v2.0 with sections 0–13; REGISTRO entries `000 | 2026-12-10 | "A ansiedade é a distância entre o agora e o depois." (Friederich Salomon Perls) | fundo: ampulheta... | música: The Waterboys · It's All Gone` through `100`, plus `E00`–`E10` older items.
**Processing**: Registry parsed at build time from REGISTRO.md into a typed static dataset (code, date, quote, author, background, music) shipped in the client bundle for search and anti-repetition matching; queue's 4 real pieces seeded once via an idempotent post-submit action (only when table empty) with exact quotes/music/motifs/status from the files and handoff. Manual tab presents the manual's rules organized faithfully (11 rules, corrections, format, typography, authors, background, music, coherence, signature/heart/anti-repetition, production flow, QA, delivery).

## Long-term data behavior
- **Refresh policy**: None; no external/live data. Registry is the 17/12/2026 inventory snapshot, labeled as such; new pieces enter the queue and are included in anti-repetition checks.
- **Growth**: User adds/edits/deletes Stories; each keeps author, year, quote, concept, background/motif, music, justification, status, QA checklist state, planned date, notes.
- **Ordering**: Queue grouped/filterable by status and author; calendar shows planned dates in a week view.
- **Time semantics**: Planned/posted dates are plain calendar dates (America/Sao_Paulo context), no times except Foucault's recorded posting date 17/12/2026.

## Rejected approaches
- **Tried**: Decorative showcase page.
  **Why rejected**: Handoff explicitly requires a production tool with saved state.
- **Tried**: Seeding queue rows in migration SQL.
  **Why rejected**: Seed via idempotent post-submit action instead, only when empty, so user edits are never overwritten.

## Sinth brand uniformization (2026-12-22)
- User supplied design references with the request to review each project inside the Sinth universe and uniformize the brand: modular geometric "S" symbol (rounded-corner blocks that connect/separate/evolve, punctual teal/blue/purple accents) + lowercase "sinth" in a clean sans; minimalist black/white editorial direction, large typography, empty space, large numbers, thin lines, high contrast.
- Applied to this project only as presentation: renamed display to "Sinth Stories", black/white editorial theme (light + dark), modular mark recreated as inline SVG, numbered list organization for queue/tabs/manual/QA, status shown as brand modules. Story branding rules, queue data and the 111-item registry were not changed.

## Biblioteca / arquivo de postados (2026-12-22)
- Pedido: biblioteca de Stories já postados, por data e gênero — um arquivo.
- Fonte: os mesmos 111 itens reais do registro anti-repetição (inventário de 17/12/2026, `client/src/registry.ts`, gerado de `~/workspace/instagram/stories/REGISTRO.md`), mais os Stories da fila marcados como postados que ainda não constam do registro (ex.: Foucault, postado em 17/12/2026), deduplicados por citação normalizada.
- Gênero = autor normalizado a partir do campo real do registro (variantes agrupadas: Freud/Sigmund Freud/adaptado; Winnicott/D. W. Winnicott; Perls/Fritz Perls; Nietzsche; Goffman; Skinner; Alex Corrêa/inspirado em Lacan). Nenhum tema ou data inventado; item postado sem data cai no grupo honesto "Sem data". O autor original de cada item continua exibido como consta no registro.
- Organização: alternância Por data (agrupado por mês/ano, recentes ou antigos primeiro) e Por gênero (agrupado por autor, maior acervo primeiro); busca em citação/autor/fundo/música e filtros por ano, mês e gênero. Fila, QA, manual e anti-repetição intactos.

## Simplificação (2026-12-22)
- Pedido: portais poluídos, muita informação na mesma tela; design minimalista para facilitar o UX, marca própria sem cara de IA genérica; funções básicas na frente e informações avançadas/configurações em lugares específicos e discretos; nada sobreposto.
- Aplicado ao Sinth Stories: tela inicial só com Fila e Biblioteca (+ Novo) e um "Mais" discreto com Calendário, Registro anti-repetição e Manual de branding. Sem título gigante, contadores, números editoriais nem QA nas linhas da fila — cada linha mostra citação, autor e status. No detalhe, só música e ação principal (aprovar/postar/editar); detalhes da peça, checklist de QA e outras ações ficam recolhidos em seções próprias. Filtros da fila e da biblioteca recolhidos atrás de "Filtrar"; formulário novo mostra autor/ano/citação/música, com conceito/fundo/ligações/data/notas em "Detalhes da peça". Biblioteca mantém busca e organização por data/gênero; proveniência do arquivo (111 + postados da fila) dentro do painel de filtros. Dados, regras de branding, QA com trava de aprovação e anti-repetição intactos; status em monocromático com teal só no aprovado.
