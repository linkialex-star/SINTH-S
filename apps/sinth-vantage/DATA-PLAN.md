# Data Plan

## Context provenance
- `Crie um sistema, em forma de página, que encontra empresas estão distribuindo amostras grátis de produtos, desde livros, produtos de beleza, equipamentos, qualquer coisa, eu quero um lugar centralizado pra pegar esses brindes, vai se chamar "Sinth Vantage", construa eficiência, porquê tem que checar se tem brinde mesmo, se é apenas click-bait e filtrar.` (verbatim request; define o produto: busca centralizada + verificação anti-click-bait + filtro)
- Refresh trigger do handoff: `cron: daily` (varredura diária agendada + botão manual de atualizar)
- Usuário comunica em português, timezone America/Sao_Paulo (USER.md); UI inteira em pt-BR, foco Brasil.
- `Organize os projetos por lista, intuitiva, e faça a revisão de projeto por projeto, aprimorando cada um, dentro do universo Sinth, inclusive uniformizado a marca.` + referências enviadas pelo usuário (2026-12-22): marca Sinth = símbolo modular geométrico (S de blocos, acentos teal/azul/roxo pontuais) + "sinth" minúscula em sans limpa; direção editorial minimalista preto/branco, tipografia grande, números grandes, linhas finas, alto contraste. Aplicado: lista numerada intuitiva, veredito como módulo de cor, sem excesso de informação; verificação anti-click-bait inalterada.

## Tested sources
### ctx.tool.web_search (busca web gerenciada, language_code pt)
**Used by**: `refreshOffers` (varredura por categoria), população inicial via post_submit_action
**Test command**: `bun /opt/muse/assets/spaces/ts-runtime/dist/probe-ctx.js < /tmp/probe-vantage.ts` com queries de beleza/brindes/livros; e `/tmp/probe-vantage4.ts` com pet/equipamentos/alimentos
**Sample output**: O Boticário — 800 mil miniaturas Egeo Juicy Mood 10ml, sem compra, cadastro Beautybox, retirada em loja, até 5 jan 2027 (belezareviews.com.br, ellasmagazine.com.br, portalg.com.br); Maggi/Nestlé — kit surpresa gratuito 4 produtos, entrega em todo o Brasil via Eu Quero Nestlé (portalg.com.br); Sanavita — brinde só em compras acima de R$219 até 22 dez 2026 (sanavita.com.br, condicional); Global Editora — até 2 livros/mês p/ parceiros selecionados, inscrições até 15 dez 2026 (expirado em 21 dez); Quatree da Sorte — 'concorra a um ano de ração' (sorteio disfarçado); REDMAGIC teste de tablet (br.redmagic.gg); Brooks teste gratuito de tênis SP. Cada resultado traz title/url/source/snippet/published_at.
**Processing**: 8 queries por categoria (beleza, alimentos, livros, pet, casa/limpeza, saúde, equipamentos/tecnologia, geral Brasil) com mês/ano correntes injetados; dedupe por URL normalizada e por empresa+produto; snippets vão para inferência classificar; URLs copiadas byte a byte dos resultados, nunca reconstruídas.

### ctx.inference.complete (classificação/veredito)
**Used by**: `refreshOffers` (extração tipada + veredito por oferta)
**Test command**: `bun /opt/muse/assets/spaces/ts-runtime/dist/probe-ctx.js < /tmp/probe-vantage3.ts`
**Sample output**: Boticário → verdict `real` score 9; Sanavita → `condicional` com redFlag 'Exige compra acima de R$219'; Global Editora → `expirado` score 0 'Prazo encerrado em 15 dez 2026'.
**Processing**: schema zod com verdict (real|condicional|clickbait|expirado), score 0-100 explicitado no prompt, evidence, redFlags, requisitos, prazo, como pegar, categoria, custo (grátis total/frete/compra/seleção). Guardrails determinísticos no código por cima da inferência: prazo < hoje ⇒ expirado; 'sorteio/concorra' sem entrega garantida ⇒ clickbait/condicional; exigência de compra ⇒ nunca 'real'; score < 45 ⇒ fora da lista principal (aba Filtrados).

## Long-term data behavior
- **Refresh policy**: diária via cron (trigger do handoff) + botão 'Varrer agora'; `refreshData` do SDK — falha mantém ofertas salvas e registra erro no RefreshStatusLine em pt-BR. População inicial: post_submit_action chama a mesma varredura.
- **Growth**: upsert por URL normalizada (first_seen preservado, last_seen/checked_at atualizados); ofertas expiradas saem da lista principal e ficam na aba Filtrados; poda de expiradas antigas (>60 dias) na varredura.
- **Ordering**: lista principal por score desc, depois prazo mais próximo; 'encerrando em breve' destacado.
- **Time semantics**: prazos são datas (America/Sao_Paulo); checked_at/as_of são instantes exibidos no fuso do usuário.
- **Estado do usuário**: salvo / já peguei / descartado por oferta, preservado entre varreduras (upsert não sobrescreve). Adição manual de oferta pelo usuário marcada como 'não verificada'.

## Rejected approaches
- **Tried**: depender só de blogs agregadores de 'amostras grátis'
  **Why rejected**: são a principal fonte de click-bait (sorteio disfarçado, app com tarefas, prazo vencido); entram como sinal, mas o veredito exige empresa identificável + mecânica + prazo nos snippets, e a aba Filtrados mostra o que foi barrado e por quê.
- **Tried**: prometer 'brinde garantido'
  **Why rejected**: verificação é por sinais da fonte (empresa, mecânica, prazo, custo); UI mostra evidências e bandeiras vermelhas e linka a fonte oficial para resgate — sem enviar dados pessoais do usuário a terceiros.

## Imagery
Sem slots de imagem: é uma mesa de triagem de dados; identidade visual por tipografia, selos de veredito e ícones Lucide. Favicon de fonte não é usado (URL externa não possuída).

## Design (2026-12-22, revisão anti-genérico)
Pedido do usuário: design sofisticado de marca, edição humana, sem elementos generalistas de IA, sem listas longas sem função nem informação sobreposta; plataformas unificadas na proposta Sinth. Sistema compartilhado: editorial preto/branco, símbolo modular como assinatura, tipografia precisa (Archivo + Playfair itálica + IBM Plex Mono), linhas finas, muito vazio, um acento teal pontual. Proibido: cartões, badges, estatísticas decorativas, score em destaque, gradientes, grão/vinheta cinematográficos (removidos), pills.
Vantage como edição curada: cabeçalho de jornal (fio grosso, assinatura, data, índice numerado das 4 listas), manchete sans+serifada, um destaque com critério visível (maior confiança), resto agrupado com intenção — vale pegar por categoria; condicional pelo que pede (compra/frete/seleção/sorte/conf. a conferir); filtrados pelo motivo (sorteio disfarçado / já encerrou, motivo na linha); meus por estado. Detalhe como página editorial (standfirst serifado, ficha empresa/custo/prazo/onde, como pegar, CTA reto) e verificação em seção própria ao final (evidência, bandeiras, requisitos, fonte, confiança em texto). Adicionar/método/varredura no "arquivo". Anti-click-bait e varredura inalterados.
Logomarca oficial enviada pelo usuário em 2026-12-22 (workspace/user/files/108376_10_1zwu.png): símbolo modular preto — quadrado superior esquerdo, L arredondado superior direito, S ondulado central sólido, L arredondado inferior esquerdo, quadrado inferior direito — "sinth" minúscula em itálico e slogan "One Core. Infinite Directions." Reconstruída em SVG fiel (currentColor, sem quadrado teal inventado), wordmark itálico no cabeçalho e assinatura com slogan no rodapé.
Correção (usuário: "Você deformou a logomarca"): proibido redesenhar/reinterpretar. A marca na página é o arquivo original recortado — client/src/assets/sinth-symbol.png (símbolo, cabeçalho) e sinth-lockup.png (símbolo+sinth+slogan, rodapé) — sem deformar proporções; só o fundo branco virou transparência e, no tema escuro, a cor inverte via CSS. Nenhum SVG redesenhado.

## Design (2026-12-22, referência Apple/Samsung)
Pedido do usuário: "Veja o Design da Apple, da Samsung, eles são sofisticados sem deixar informações importantes de fora. Tente seguir essa tendência." Vantage migrado da edição de jornal para linguagem de produto: superfície cinza-clara (#f5f5f7; escuro preto/#1c1c1e), cartões brancos de cantos grandes (24–28px) com sombra quase invisível, tipografia do sistema com hierarquia forte (título 40–56 semibold, tracking apertado), barra superior translúcida com blur, controle segmentado em pílula para as quatro listas, listas agrupadas estilo iOS (um cartão, divisórias finas, chevron), botões em pílula, busca em campo arredondado, chips de categoria e interruptor. Informação importante sempre à vista: destaque com empresa/custo/prazo; linha com empresa + custo/prazo ou motivo do filtro; detalhe com fichas empresa/custo/prazo/onde, "como pegar", verificação completa e CTA principal fixo translúcido na base. Acento único: teal da marca. Logomarca original fiel (arquivo recortado, sem redesenho) e anti-click-bait/varredura inalterados.
