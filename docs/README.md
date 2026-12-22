# Sinth — site público (GitHub Pages)

Versão estática publicável da página inicial do Módulo Sinth, com as seis
plataformas adaptadas para rodar no navegador:

| Rota | Plataforma | O que funciona no estático |
|---|---|---|
| `/` | Página Sinth | Capa editorial com as seis ferramentas |
| `/tv/` | Sinth TV | 108 canais tocando na página (89 HLS + 19 lives oficiais do YouTube), busca, categorias, favoritos e zapping |
| `/vantage/` | Sinth Vantage | Foto verificada da varredura de 22/12/2026, com veredito, score e fonte |
| `/cam/` | Sinth Cam | Seleção das câmeras públicas verificadas, tocando na página |
| `/radio/` | Sinth Radio | Grade das 14 faixas + player para os MP3 do aparelho (áudios fora do repo público) |
| `/record/` | Sinth Record | Projeto salvo no navegador + rascunho instrumental procedural; música cantada por IA é do serviço completo |
| `/ia/` | Sinth IA | Composer, tom e histórico local; a resposta de IA é do serviço completo |

O GitHub Pages só entrega arquivos estáticos: backend, banco, contas,
varreduras diárias e geração por IA continuam no serviço completo de cada
plataforma (código em `apps/`). Nenhuma senha, token ou chave está nestas
páginas. A logomarca oficial é binária e ficou fora do envio pelo conector;
a capa usa a assinatura tipográfica “sinth” sem redesenhar o símbolo.

## Publicar (passo único)

No GitHub, em **linkialex-star/SINTH-S**:

1. **Settings → Pages**
2. Em **Build and deployment → Source**, escolha **Deploy from a branch**
3. Branch: **main**, pasta: **/docs** → **Save**

O endereço público fica **https://linkialex-star.github.io/SINTH-S/**
(a primeira publicação pode levar alguns minutos).
