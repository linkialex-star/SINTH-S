# Sinth WebOS + Sinth OS

Página do Sinth WebOS no site Sinth: desktop original embutido de [sinth-core/xcape](https://github.com/sinth-core/xcape) e, abaixo, a área de trabalho com o **Terminal** do Sinth OS.

- **No ar:** https://linkialex-star.github.io/SINTH-S/webos/
- **Desktop original:** https://sinth-core.github.io/xcape/sinth-webos/desktop.html
- **Cópia no Xcape:** `sinth-webos/sinth-os/` no repositório sinth-core/xcape

## Sinth OS — terminal com kernel Linux real (atualização de 23/12/2026)

O Sinth WebOS ganhou um **terminal de verdade**: o **Sinth OS 1.0 (WebOS
Edition)**, ambiente **Debian GNU/Linux 13 (trixie), amd64**, instalado com debootstrap minbase e rodando sobre o kernel
kernel Linux amd64 empacotado pelo Debian num PC x86-64 emulado em WebAssembly (v86_64) dentro
do navegador. Não é shell simulado: o que se digita vai para a serial do
kernel.

- **Onde abrir:** ícone **Terminal** na área de trabalho ou no dock da página
  do Sinth WebOS — no site Sinth
  (https://linkialex-star.github.io/SINTH-S/webos/) e na cópia deste
  repositório em [`sinth-os/`](sinth-os/index.html). O
  [desktop original](desktop.html) segue intacto ao lado.
- **Sistema:** base Debian 13, usuário `xcape@sinth`, bash, sudo sem senha,
  MOTD em português e `help`/`man`. Ferramentas essenciais pré-instaladas:
  bash, coreutils, nano, curl, wget, iproute2, procps, htop, less,
  tar/xz/zip/unzip, make, gcc, g++, Python 3 e util-linux.
- **Pacotes:** `apt` e `dpkg` nativos do Debian. `sudo apt update`, `sudo apt install`, `sudo apt remove` e `sudo apt upgrade` usam os repositórios oficiais Debian. A loja inclui 22 apps WebOS, mais de 70 pacotes sugeridos e pesquisa do catálogo APT.
- **Desktop com comportamento Linux:** janela arrastável,
  minimizar/maximizar/fechar, foco captura o teclado, **Ctrl+Alt+T** abre o
  terminal, **Alt+Tab** alterna, **Super** abre, Alt+F4/F10, Ctrl+C
  interrompe (SIGINT), **Ctrl+Shift+C/V** copia/cola, seleção com mouse.
- **Validação automatizada no navegador** (Playwright/Chromium):
  Playwright verifica o boot x86-64, comandos Linux comuns, `apt-get update`,
  instalação/remoção de pacote real e os comandos `help`/`man`.

### Limites honestos

- Pacotes gráficos Debian podem ser instalados, mas não abrem em janelas do WebOS até integrar um servidor gráfico. O navegador do desktop é uma webview do navegador anfitrião, não o binário Firefox do guest.

- Primeiro boot baixa kernel + initramfs Debian 13 amd64 (tamanho verificado no manifesto) (kernel + initramfs em chunks) e guarda em
  cache via service worker; o boot leva alguns segundos.
- A sessão vive na memória: recarregar a página reinicia o sistema, sem
  persistência ainda. Emulador x86-64, 768 MB de RAM no perfil automático (1 GB selecionável).
- A rede online do guest passa pelo navegador (CORS): o repositórios oficiais Debian
  dependem do relay e da conectividade; sites externos podem falhar conforme o destino.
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

## Desktop estilo Linux Mint (atualização de 23/12/2026, madrugada)

A página virou o próprio sistema em tela cheia: **desktop estilo Linux Mint
(Cinnamon)** em programação web — área de trabalho com ícones, painel inferior
só do sistema (Menu, programas fixados, janelas abertas, rede, tela cheia e
relógio com calendário), menu principal com busca e energia
(bloquear/reiniciar/desligar) e janelas que arrastam, redimensionam,
minimizam, maximizam e fecham. **Sem barra para outros projetos Sinth.**

Programas funcionais: **Terminal** (kernel Linux real, `sudo apt update`
funcionando), **Arquivos** e **Editor de Texto** (guardados neste navegador),
**Calculadora**, **Configurações** (papel de parede, memória do guest, tela
cheia, hardware detectado) e **Sobre o Sistema** (kernel, hardware e limites
honestos). Atalhos: `Ctrl+Alt+T`, `Super`, `Alt+Tab`, `Alt+F4`, `Alt+F10`.
Hardware: RAM do guest em perfil automático de 768 MB (1 GB selecionável), detecção de
núcleos/memória/toque/rede/bateria/armazenamento e teclas extras no Terminal
para celular. Limite: o navegador não entrega USB/disco/GPU reais — o Linux
roda em PC x86 emulado.

## Atualização 2026-12-23 — Loja, Firefox, boot e sessão
- **Loja de Apps** funcional: apps do desktop instaláveis (Desenho, Cronômetro, Conversor, Gerador de Senhas, Notas Adesivas, Jogo da Memória) e pacotes do sistema instalados no Linux real pelo repositórios oficiais Debian.
- **Firefox** é o navegador padrão do sistema (ícone, janela própria, links do sistema abrem nele; páginas que proíbem incorporação abrem pelo botão ↗).
- O **kernel carrega na inicialização**, durante a tela de carregamento com barra de progresso — o Terminal abre com o sistema pronto.
- **Salvar sessão** (menu e área de trabalho) exporta `sinth-webos-xcape.config` com personalizações, apps instalados e arquivos; **Importar sessão** restaura de um `.config`.
- **Área de Trabalho Remota**: cliente VNC real (noVNC) — conecte num servidor via websockify (`wss://…`); testado contra servidor VNC real.
- **USB e Arquivos**: reconhecimento de dispositivos via WebUSB e abertura de arquivos/pastas do aparelho (File System Access), com fallback honesto onde o navegador não expõe.
- **Gerenciador do Sistema**: uso de recursos ao vivo (kernel guest, memória da página, janelas, armazenamento, bateria) e hardware detectado.

## Atualização 2026-12-23 — o básico de um Linux, manual e loja com categorias
- **Serviços/init**: tela de carregamento mostra a última linha do boot; app **Serviços** com estado real, processos (`ps`), uptime e init lidos ao vivo do guest.
- **Usuários e permissões**: app **Usuários** lê `id`, `/etc/passwd` e grupos do guest; criar/remover usuário e dar/tirar sudo (grupo `wheel`) de verdade (vale na sessão; recarregar reinicia o guest).
- **Rede**: app **Rede** com conectividade do navegador, teste real de IP público e DNS, e rede do guest (`ip addr`, rotas, `/etc/resolv.conf`); ícone de rede do painel abre o app.
- **Logs do Sistema**: eventos do desktop, boot/kernel (serial) e `dmesg` do guest, com filtros e download `.txt`.
- **Atualizações**: verificar e aplicar pelo repositórios oficiais Debian (`sudo apt update` + `apt upgrade`) no Linux real.
- **Identidade visual Sinth**: paleta azul petróleo, preto, azul claro, branco e cinza, cantos quadrados, barra de tarefas fina com **Iniciar**, papel de parede próprio “Sinth WebOS”, tela de login elaborada em vidro petróleo e seletor de sessão Petróleo/Grafite/Gelo — sem citações a outros sistemas.
- **Login/sessão**: tela de login do usuário **xcape** ao ligar, com opção “entrar direto na próxima vez” (também em Configurações); bloquear/desbloquear mantém o Linux rodando atrás. Sudo sem senha — nenhuma senha inventada.
- **Dispositivos**: USB (WebUSB), arquivos/pastas do aparelho, câmera/microfone/saída de áudio enumerados, armazenamento e bateria — limites do navegador declarados.
- **Manual do sistema**: app **Help** navegável com busca (15 tópicos) e o mesmo manual no Terminal — `help`, `help <topico>`, `man <topico>` (páginas em `/usr/share/sinth/manual.txt`, instaladas no guest na inicialização a partir de `manual.txt`/`sinth-help.sh` desta pasta).
- **Loja de Apps**: busca de apps e pacotes, categorias (Produtividade, Criatividade, Utilidades, Sistema e Terminal, Jogos e Diversão) com **10 sugestões instaláveis em cada uma** — novos mini-apps funcionais (Tarefas, Pomodoro, Relógio Mundial, Contador de Palavras, Paleta de Cores, Piano, Metrônomo, Dados, Emojis, Base64/URL, Formatador JSON, Hash SHA-256, UUID, Pedra-Papel-Tesoura, Adivinhe o Número, Teste de Reação) e pacotes do sistema pelo repositórios oficiais Debian.

## Atualização 2026-12-23 — tema único Petróleo, espaço e loading cinematográfico
- **Tema único Petróleo**: seletor Grafite/Gelo removido; sessões antigas migram sozinhas. **Barra de tarefas fina** (34px, 36px no celular) com Iniciar, sem esticar em tema antigo salvo.
- **Fundo do desktop**: imagem de espaço profundo (`wallpaper.svg`, nebulosa petróleo e Via Láctea) com “Sinth WebOS” discreto.
- **Abertura 3D memorável (v14)**: arte WebGL real, sem CDN — uma singularidade explode sobre fundo preto, ~16 mil partículas orbitam em profundidade e cristalizam nas letras **SINTH / WEB OS** (o nome nasce da matéria, não é texto colado), com dois anéis orbitais atravessando a cena pela frente e por trás, nebulosa volumétrica em shader, câmera com dolly lento, slogan surgindo e barra branca fina acompanhando o boot real do kernel. No celular a contagem de partículas e o DPR são reduzidos para rodar liso; sem WebGL, degrada para arte 2D elegante; com movimento reduzido, mostra a cena já formada.


## Migração para 64 bits — Debian 13 Trixie

O terminal agora usa a arquitetura **amd64/x86-64**, com Debian 13 Trixie (stable) e kernel Linux amd64 empacotado pelo próprio Debian. O motor v86 original não executa kernels de 64 bits; por isso a compilação foi migrada para o projeto v86_64, que mantém a API JavaScript compatível e adiciona long mode x86-64. O emulador e BIOS são compilados/empacotados no workflow do projeto. A loja mantém apps WebOS e instala pacotes Debian reais com apt/dpkg no guest. Os aplicativos gráficos nativos do Debian exigem um servidor gráfico no guest; o desktop WebOS não transforma automaticamente um pacote CLI em uma janela gráfica.


## Próxima fase — Cinnamon real, loja Linux e recuperação de sessão

**Status em 23/12/2026:** o desktop atual é um shell próprio com identidade Sinth; ainda não executa uma sessão Cinnamon real. Não confundir semelhança visual com integração do ambiente Cinnamon.

O plano de execução, cronograma de 24 a 30/12, critérios de aceite, arquitetura, limites de hardware e diário técnico estão em [ROADMAP-CINNAMON.md](ROADMAP-CINNAMON.md). A meta é integrar Cinnamon Shell/Muffin/GTK/D-Bus ao mesmo Debian 13 amd64 usado pelo Terminal, preservar integralmente a identidade visual Sinth, instalar pacotes via APT/dpkg e oferecer applets Cinnamon reais. A loja deverá distinguir pacotes Linux, applets e aplicativos WebOS, sem camuflar um tipo como outro.

**Persistência:** a próxima fase também prevê um arquivo de sessão versionado para recuperar configurações, arquivos do usuário, pacotes e applets instalados. A restauração deverá reinstalar pacotes pelos repositórios e validar o backup antes de alterar o sistema.

**Hardware:** a página usa o processador do aparelho para executar WebAssembly, mas o Linux guest continua emulado. O navegador só libera hardware por APIs e permissões específicas; aceleração GPU nativa e acesso irrestrito a dispositivos não serão anunciados sem implementação e teste reais.


## Execução inicial — 23/12/2026

- Adicionado o aplicativo **Desktop Cinnamon (experimental)**. Ele usa o `screen_container` oficial do v86_64 para apresentar a saída VGA do mesmo guest Debian, com captura de teclado/mouse ao focar a janela. Não é uma tela HTML que desenha um desktop falso.
- O launcher oferece instalação via APT dos pacotes reais `cinnamon-core`, Xorg, driver VESA/fbdev, D-Bus, Xinit, Xterm e Mesa; o botão de início tenta abrir `cinnamon-session` no mesmo guest. A instalação exige abrir o Terminal primeiro. A janela e o fluxo foram adicionados, mas **a sessão Cinnamon ainda precisa passar pelo teste real de boot/renderização** antes de ser considerada funcional.
- A loja agora inclui os pacotes Debian do Cinnamon/Muffin/Nemo e componentes X11. O catálogo os identifica como pacotes Debian reais, não como mini-apps WebOS.
- O perfil automático de memória passa a reservar até **1 GB** para aparelhos não móveis com 8 GB detectados e 8 núcleos; há opção manual de 1 GB. Celulares continuam no perfil conservador.
- O backup passa para formato v2: consulta `apt-mark showmanual`, exporta a seleção de pacotes Debian junto às configurações, arquivos e notas. Na importação, pergunta se deve reinstalar os pacotes por APT, em lotes. O teste E2E agora exporta um backup com `tree`, remove o pacote e valida a reinstalação por importação.
- O cache do script e do service worker foi atualizado para evitar que o navegador continue usando o JavaScript anterior.

**Limites ainda abertos:** Cinnamon usa compositor e stack gráfica pesados; o guest não tem passthrough de GPU. O driver VESA pode exigir renderização por software, com desempenho limitado. A lista de pacotes do backup não inclui o sistema-base, configurações dconf completas nem o conteúdo de applets de terceiros. A restauração desses itens permanece como tarefa posterior. O applet manager e a instalação de applets Cinnamon reais ainda não estão implementados.
