# Sinth — site público (GitHub Pages)

Port estático com paridade máxima: cada plataforma é o **código real do app**
compilado para o navegador (não uma versão resumida), com a camada de
servidor substituída por dados embutidos + `localStorage`. Layout, funções e
efeitos cinematográficos são os mesmos do serviço completo.

| Rota | Plataforma | O que funciona no estático |
|---|---|---|
| `/` | Página Sinth | Capa editorial completa, tiles com mini-interfaces, efeitos cinematográficos, índice das sete plataformas |
| `/tv/` | Sinth TV | Dashboard imersiva, dock de vidro fosco, guia com busca/categorias, favoritos, zapping, 183 canais tocando na página (156 HLS + 27 lives oficiais do YouTube) |
| `/vantage/` | Sinth Vantage | Radar completo com veredito, score, evidências, red flags, requisitos, prazo e como pegar; salvar/já peguei/descartar no navegador. 25 ofertas verificadas |
| `/cam/` | Sinth Cam | Globo terrestre interativo (arrastar, zoom, pontos clicáveis, voo até a câmera), 242 câmeras verificadas tocando na página, curadoria e índice completo |
| `/radio/` | Sinth Radio | Player herói, Lado A/B, grade das 14 faixas, a seguir e ajustes; toca os MP3 do aparelho (áudios fora do repo público) |
| `/record/` | Sinth Record | Estúdio completo no navegador: descrever, letra, estilos, variações, biblioteca local e rascunho procedural; música cantada por IA é do serviço completo |
| `/ia/` | Sinth IA | Conversa com histórico, tom e sugestões no navegador; a resposta de IA é do serviço completo, rotulado sem fingimento |
| `/webos/` | Sinth WebOS | Área de trabalho Beta 1.0 com janelas e programas, embutida do projeto original (sinth-core/xcape) e abrindo em tela cheia |
| `/tapaway/` | Sinth TapAway | Página de boas-vindas e download do APK Android; versão publicada consultada nas Releases do GitHub |

O GitHub Pages só entrega arquivos estáticos: backend, banco compartilhado,
contas, varreduras diárias e geração por IA continuam no serviço completo de
cada plataforma (código em `apps/`). Favoritos, histórico e ajustes ficam no
navegador de cada visitante. Nenhuma senha, token ou chave está nestas
páginas. A logomarca oficial vai embutida como data URI a partir do arquivo
original, sem redesenho nem deformação.

Publicado em **https://linkialex-star.github.io/SINTH-S/**
(Settings → Pages → Deploy from a branch → main → /docs).
