# Data Plan

## Context provenance
- `Eu quero criar a Sinth IA, ela pode usar o serviço de uma outra IA pra funcionar, mas tem que funcionar dentro fo site, e insira a Sinth IA dentro do conjunto de ferramentas da Sinth.` (verbatim request)
- `Essa é a logomarca e slogan da Sinth` + arquivo `workspace/user/files/108376_10_1zwu.png` (marca oficial: símbolo modular, "sinth" itálica, slogan "One Core. Infinite Directions." — recorte fiel, nunca redesenhar/deformar; Alex já corrigiu uma deformação antes)
- Direção acumulada da conversa: design editorial sofisticado de marca, preto/branco, minimalista, sem cara de IA genérica, função básica na frente, configurações em lugar discreto.
- `Veja o Desing da Apple, da Samsung, eles são sofisticados sem deixar informações importantes de fora. Tente seguir essa tendência.` (2026-12-22) — edição Apple Intelligence/Galaxy AI: conversa como herói, tipografia sans precisa, respiro, vidro fosco e superfícies suaves, movimento contido; histórico/fontes/tom presentes sem poluir; logomarca original fiel sobre superfícies brancas.

## Tested sources
### ctx.inference.complete (motor de IA integrado, roda no servidor da própria página)
**Used by**: ação `sendMessage` (resposta real da Sinth IA dentro da página)
**Test command**: `bun /opt/muse/assets/spaces/ts-runtime/dist/probe-ctx.js < /tmp/probe-inference.ts` com schema `{reply: string}` e system prompt de personalidade em português
**Sample output**: `{"reply":"Sou a Sinth IA, a assistente da plataforma Sinth, criada para te ajudar de forma direta e prática."}` em ~2,7s
**Processing**: system prompt fixo com personalidade própria da Sinth IA (português brasileiro, direta, honesta sobre limites), histórico recente da conversa como contexto, tom configurável pelo usuário. Falha do serviço = erro honesto na tela com opção de tentar de novo, nunca resposta fingida.

### ctx.tool.web_search (busca na web opcional)
**Used by**: ação `sendMessage` quando o usuário liga "pesquisar na web" (discreto, junto ao compositor/configurações)
**Test command**: `bun /opt/muse/assets/spaces/ts-runtime/dist/probe-ctx.js < /tmp/probe-search.ts` — `ctx.tool.web_search("notícias tecnologia hoje Brasil")`
**Sample output**: `content.results[]` com title/url/source/snippet reais (ex.: my2cents.ai, notícia de 22/12/2026)
**Processing**: resultados entram como contexto da inferência e as fontes usadas são listadas sob a resposta com links reais. Desligado por padrão para conversa comum ser rápida.

### Logomarca oficial (arquivo do usuário)
**Used by**: tela inicial (lockup completo) e topo discreto (só símbolo)
**Test command**: `gm identify` → JPEG 1080x1350; PIL bbox da tinta = (333,358)-(747,1021)
**Processing**: recortes por PIL a partir do arquivo original, sem redesenho nem deformação de proporção: lockup completo e símbolo isolado, salvos em `client/src/assets/` e importados. Fundo branco do arquivo casa com o fundo branco editorial da página.

## Long-term data behavior
- **Refresh policy**: nenhuma; conversa é sob demanda do usuário.
- **Growth**: conversas e mensagens persistem no banco do artefato; usuário pode apagar conversa e limpar tudo nas configurações discretas.
- **Ordering**: conversas por última atividade; mensagens cronológicas.
- **Time semantics**: instantes de criação exibidos no fuso do visitante, discretos.

## Rejected approaches
- **Tried**: API pública gratuita de LLM de terceiros (Hugging Face etc.)
  **Why rejected**: o motor integrado `ctx.inference` já é "o serviço de outra IA por trás", verificado funcionando de ponta a ponta, sem chave, sem cota frágil de terceiros e sem risco de burlar limites. Mais confiável dentro da página.
- **Tried**: redesenhar a marca em SVG/código
  **Why rejected**: Alex já rejeitou deformação da logomarca; só recorte fiel do arquivo original.
