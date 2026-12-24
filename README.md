# Sinth

**One Core. Infinite Directions.**

Ecossistema Sinth — nove plataformas unificadas sob uma só marca, mais os apps
de TV e os projetos guardados. Cópia completa do projeto e de suas
dependências de código, feita em 2026-12-22.

![Logomarca Sinth](brand/sinth-logo.png)

## Site público

A página inicial do Módulo Sinth, com as nove plataformas adaptadas para o
navegador, está em [`docs/`](docs/README.md) pronta para o GitHub Pages:
**https://linkialex-star.github.io/SINTH-S/**

Para publicar: **Settings → Pages → Deploy from a branch → main → /docs**.
O que o Pages não executa (backend, varreduras, IA cantada, resposta da
Sinth IA) continua no serviço completo e está rotulado em cada página.

## Estrutura

| Pasta | Projeto | O que é |
|---|---|---|
| `apps/sinth-home` | Página Sinth | Capa editorial do ecossistema, com as nove ferramentas |
| `apps/sinth-tv` | Sinth TV | 183 canais gratuitos em português tocando dentro da tela |
| `apps/sinth-vantage` | Sinth Vantage | Radar de amostras e brindes grátis verificados — 25 ofertas (anti-click-bait) |
| `apps/sinth-cam` | Sinth Cam | Globo com 242 câmeras públicas ao vivo do mundo todo |
| `apps/sinth-radio` | Sinth Radio | Rádio com as músicas do Alex e estreias da Sinth Record |
| `apps/sinth-record` | Sinth Record | Plataforma própria de criação de músicas com IA cantada |
| `apps/sinth-ia` | Sinth IA | Assistente conversacional dentro da própria página |
| `docs/webos/` | Sinth WebOS + Sinth OS | Área de trabalho web (desktop original em [sinth-core/xcape](https://github.com/sinth-core/xcape), embutido) e terminal com kernel Linux real — Sinth OS 1.0, distro leve estilo Termux; notas em `docs/webos/README.md` |
| `apps/sinth-cast` | Sinth Cast | App Roku TV + lista M3U (89 canais HLS da Sinth TV) |
| `apps/sinth-tv-apk` | Sinth TV APK | App Android da Sinth TV (celular e Android TV) |
| `apps/sinth-tapaway/` | Sinth TapAway | Puzzle Android de setas, com página pública em [tapaway/](https://linkialex-star.github.io/SINTH-S/tapaway/) |
| `stored/sinth-stories` | Sinth Stories | Fila e biblioteca de Stories de citações (guardado) |
| `stored/sinth-conversas` | Sinth Conversas | Tirinhas anonimizadas de conversas (guardado) |
| `brand/` | Marca | Logomarca oficial (arquivo original, sem redesenho) |

## Como rodar

- **Plataformas web (TV, Vantage, Cam, Record, IA, Stories, Conversas):**
  apps TypeScript/React (Bun) criados no runtime de Spaces do Muse.
  Cada pasta traz `client/`, `server/`, `drizzle/` (migrações), `package.json`
  e `bun.lock`. Para desenvolver fora desse runtime é preciso adaptar o
  `@hatch/space-sdk` e as dependências `file:` locais apontadas no
  `package.json` (pacotes vendorizados do runtime, não incluídos aqui) para
  os equivalentes públicos do npm (ex.: `hls.js`, `lucide-react`).
  Build: `bun install && bun run build` em cada pasta.
- **Página Sinth e Sinth Radio:** HTML estático — abra `index.html` ou sirva
  a pasta com qualquer servidor estático. As faixas da rádio estão em
  `apps/sinth-radio/assets/tracks/`.
- **Sinth Cast (Roku):** veja `apps/sinth-cast/README.md` — prévia
  navegável (`preview.html`), lista `sinth-cast.m3u` e pacote
  `sinth-cast-roku.zip` para sideload em modo desenvolvedor.
- **Sinth TV APK:** veja `apps/sinth-tv-apk/README.md` — APK debug pronto
  (`sinth-tv.apk`) e fonte Android em `app/`, recompilável com `./build.sh`
  (requer JDK 17 + Android SDK 34).

## O que NÃO está aqui (de propósito)

- Tokens, senhas, chaves e sessões — inclusive o token do Hugging Face usado
  pela Sinth Record, que fica só na conta do dono.
- Bancos de dados vivos (`app.db`) e blobs de dados dos Spaces.
- `node_modules`, caches, builds intermediários e SDKs baixados.
- Keystore de assinatura do APK.

## Marca

A logomarca em `brand/sinth-logo.png` é o arquivo oficial. Não redesenhar,
não deformar proporções — usar recortes fiéis do original.

## Licença

Código e marca © Alex Corrêa de Souza. Todos os direitos reservados, salvo
indicação contrária. Streams de canais/câmeras pertencem às respectivas
emissoras e fontes públicas; a Sinth apenas organiza canais gratuitos e
legais já disponíveis publicamente.

## Binários fora deste envio

Esta cópia foi enviada pelo conector oficial do GitHub, que só aceita
arquivos de texto UTF-8. Os 64 arquivos binários do projeto (16 MP3,
46 imagens, `sinth-tv.apk` e `sinth-cast-roku.zip`) ficaram fora e estão
listados em [`BINARIOS.md`](BINARIOS.md). Todo o código, textos, listas
(M3U/JSON) e documentação estão aqui.

---

## Sinth OS — terminal com kernel Linux real (atualização de 23/12/2026)

O Sinth WebOS ganhou um **terminal de verdade**: o **Sinth OS 1.0 (WebOS
Edition)**, distro própria e leve, estilo Termux, rodando sobre um **kernel
Linux real (7.3.10-0-virt)** num PC x86 emulado em WebAssembly (v86) dentro
do navegador. Não é shell simulado: o que se digita vai para a serial do
kernel.

- **Onde abrir:** ícone **Terminal** na área de trabalho ou no dock da página
  do Sinth WebOS — no site Sinth
  (https://linkialex-star.github.io/SINTH-S/webos/) e na cópia deste
  repositório em [`sinth-os/`](sinth-os/index.html). O
  [desktop original](desktop.html) segue intacto ao lado.
- **Sistema:** base Alpine, usuário `xcape@sinth`, bash, sudo sem senha,
  MOTD em português, `neofetch`/`sinthfetch`, `help`. Ferramentas Linux
  esperadas pré-instaladas (89 pacotes): coreutils/busybox, nano, curl,
  iproute2, procps, htop, jq, less, tar/xz/zip/unzip, make, util-linux.
- **Pacotes:** `pkg` estilo Termux e `sudo apt update` / `apt install` de
  verdade, instalando pacotes reais (.apk assinados) do repositório Sinth
  curado (34 pacotes: git, openssh, tmux, tree, strace, rsync, wget,
  sqlite, lua, socat…), servido pela própria página via service worker. A
  camada `apt` traduz a sintaxe para o gerenciador real (apk) — declarado
  no `apt --help`, não disfarçado.
- **Desktop com comportamento Linux:** janela arrastável,
  minimizar/maximizar/fechar, foco captura o teclado, **Ctrl+Alt+T** abre o
  terminal, **Alt+Tab** alterna, **Super** abre, Alt+F4/F10, Ctrl+C
  interrompe (SIGINT), **Ctrl+Shift+C/V** copia/cola, seleção com mouse.
- **Evidência de teste** (mesma imagem publicada, emulador em Node):
  `uname` → `Linux sinth 7.3.10-0-virt … i686`;
  `sudo apt update` → `OK: 123 distinct packages available`;
  `pkg install tree` instalou e rodou.

### Limites honestos

- Primeiro boot baixa ~22 MB (kernel + initramfs em chunks) e guarda em
  cache via service worker; o boot leva alguns segundos.
- A sessão vive na memória: recarregar a página reinicia o sistema, sem
  persistência ainda. Emulador x86 32-bit, 512 MB de RAM.
- A rede online do guest passa pelo navegador (CORS): o repositório Sinth
  sempre funciona; sites externos podem falhar conforme o destino.
- Nada é instalado no aparelho do visitante. Nenhuma senha ou chave
  privada faz parte desta publicação — a chave de assinatura do
  repositório de pacotes nunca é publicada.

### Histórico

- **23/12/2026** — Sinth OS 1.0: terminal com kernel Linux real publicado
  no site Sinth e copiado para este repositório (`sinth-webos/sinth-os/`),
  com estas notas nos dois lugares.
- Antes, o terminal do desktop era um shell virtual demonstrativo,
  restrito ao workspace — substituído em função pelo Sinth OS, sem apagar
  o desktop original.
