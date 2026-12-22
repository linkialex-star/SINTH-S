# Data Plan

## Fontes externas

- **ACE-Step 1.5 via Hugging Face Space (ZeroGPU)** — motor de IA cantada.
  - Space: `Yfc-daniel/Ace-Step-1.5-Demo`, descoberto e verificado em 2026-12-20 via
    https://huggingface.co/api/spaces/Yfc-daniel/Ace-Step-1.5-Demo
    (sdk gradio 6.2.0, modelo `ACE-Music/Ace-Step1.5`, licença MIT, host público).
  - Host da API: https://yfc-daniel-ace-step-1-5-demo.hf.space
  - Schema verificado ao vivo em `/gradio_api/info` e `/config` (Gradio 6.2.0; dependência
    `generate` com `fn_index` 1). O caminho `POST /gradio_api/call/generate` responde 404
    neste Space (confirmado em 2026-12-21); o fluxo usado é o protocolo de fila:
    `POST /gradio_api/queue/join` com `{data, event_data, fn_index, trigger_id, session_hash}`
    e `Authorization: Bearer <token>`, depois SSE em
    `GET /gradio_api/queue/data?session_hash=…&event_id=…` até `msg=process_completed`
    (`output.data` = 4 áudios FileData + texto de status). `data` = [caption, lyrics,
    instrumental, duration, batch_size numérico 1..4 (string é recusada no process_completed), seed, thinking, bpm, keyscale,
    timesignature]. Download dos arquivos também com Authorization (só para o host do Space).
  - Autenticação: token gratuito da conta Hugging Face do próprio usuário (tipo Read),
    criado em https://huggingface.co/settings/tokens, colado uma vez na aba Motor IA,
    guardado nas configurações da plataforma e nunca devolvido ao cliente (mascarado).
    A geração consome a cota gratuita ZeroGPU dessa conta. Sem rotação de contas/IP/abas
    anônimas: cota esgotada ou fila cheia geram mensagem clara e nova tentativa manual.
  - Teste de conexão usa `GET https://huggingface.co/api/whoami-v2` com o token e
    `/gradio_api/info` do Space.
  - O áudio gerado é baixado pelo backend e guardado como blob próprio da plataforma
    (`ai-audio/…`), com a música salva na biblioteca (letra, caption e parâmetros).
  - **Motor principal desde 2026-12-21: Space oficial `ACE-Music/Ace-Step-v1.5`**
    (redirect de `ACE-Step/Ace-Step-v1.5`; verificado via
    https://huggingface.co/api/spaces/ACE-Music/Ace-Step-v1.5 — gradio 6.2.0,
    hardware zero-a10g, host https://ace-music-ace-step-v1-5.hf.space).
    Endpoint `/generation_wrapper` (`fn_index` 77 em `/config`), 49 parâmetros
    posicionais verificados em `/gradio_api/info`, incluindo `reference_audio`
    (índice 14), `src_audio` (17), `audio_cover_strength` (22) e `task_type`
    text2music/cover/repaint (23); retorna 8 áudios + detalhes/status.
    Gravação de voz do usuário sobe via `POST /gradio_api/upload?upload_id=…`
    (multipart `files`, com Authorization) e entra como FileData.
    O demo simples continua como reserva selecionável, sem áudio de referência.
  - Cota: reset imediato (ECONNRESET em ~0s) ao entrar na fila da GPU é tratado
    como cota ZeroGPU esgotada (observado em 2026-12-21 após gerações longas);
    a interface avisa e oferece nova tentativa manual ou versão mais curta.

- **Projeto pronto “Mundo Cheio”** — letra exata fornecida pelo usuário em 2026-12-20,
  salva como projeto de IA pela ação `ensureMundoCheioProject` (pós-submit). Sem token,
  fica aguardando; com token, tenta gerar no ACE-Step. `[Final]` vira `[Outro]` apenas
  no envio ao modelo; a letra exibida/salva é a original.

## Dados do usuário

Biblioteca, histórico, vozes (análise acústica + gravações em blobs `voice-takes/…`,
vários trechos por perfil, dataset LoRA exportável em ZIP com manifesto), estilos
próprios, referências, fila de projetos de IA e token do Hugging Face vivem no
banco/blobs da própria plataforma.
Presets "no seu estilo" derivam dos gêneros das músicas que o usuário enviou (Enfrentar,
Solavanco, Cogito Ergo Sum, Viajaram em Mim, Dipirona no Telhado, Garapa do Vô Zé,
Amor de Quatro Patas, Mundo por Dentro, Lies on the Wire), como captions editáveis —
são régua de qualidade, não estilo único: há biblioteca ampla de estilos (pop, rock,
MPB, bossa, sertanejo, forró, funk, trap, eletrônico, lo-fi, balada, gospel, samba,
reggae, metal, jazz, infantil, dance em inglês) e mistura ponderada de até 3 estilos
virando caption do ACE-Step, tudo pelo motor IA.

- **Contas e login Google** — diretórios isolados por `account_id` (músicas, vozes,
  gravações, estilos, referências, jobs e token HF por conta). Acesso só com sessão
  emitida pelo servidor (hash SHA-256 em `account_sessions`): conta principal apenas
  para o viewer dono autenticado pela plataforma (`ctx.viewer.isOwner`) ou login
  Google verificado; visitante compartilhado recebe conta própria vazia. Login
  Google usa Google Identity Services no cliente e verificação do ID token via
  POST em https://oauth2.googleapis.com/tokeninfo (aud/iss/exp/sub); exige Client
  ID OAuth criado pelo usuário no Google Cloud Console, salvo na tela de contas
  com passo a passo. Primeiro login Google vincula a conta principal sem perda.


## Marca Sinth (2026-12-22)

Identidade uniformizada no universo Sinth a partir das referências do usuário:
símbolo modular geométrico (S de blocos com cantos arredondados, módulos que
conectam/separam/evoluem, acento teal pontual) + "sinth" minúscula em sans
limpa; direção editorial minimalista preto/branco, tipografia grande, espaço
vazio, números grandes, linhas finas, alto contraste, acentos teal/azul/roxo
pontuais. Navegação como lista numerada (01 Criar … 05 Motor IA) e projetos
(biblioteca) como lista indexada. Sem mudança de dados, token, contas ou motor.

## Simplificação UX (2026-12-22)

Tela inicial só descrever + letra + gerar (+ player ao ouvir). Estilo, ideia
aleatória, instrumental, duração, variações, motor/rascunho, voz na criação e
caption vivem em "Opções avançadas"; Estúdio/Vozes/Motor/Projetos são abas
discretas; conta recolhida numa linha; status de som só aparece com problema;
"Mundo Cheio" e histórico fora da tela de criar (Motor/Projetos). Conta
principal exige viewer dono ou vínculo Google verificado — sessão solta de
visitante nunca acessa dados/token da conta 1.

## Efeitos cinematográficos (2026-12-22)

Camada visual sutil, sem mudança de dados/token/contas/funções: fade de
abertura com letterbox que se recolhe, grão de filme levíssimo (opacidade
0,03, sem capturar toque), vinheta só nas bordas, marca revelada como
título, respiro de luz discreto no botão durante a geração, transição
suave ao trocar de aba e ao abrir o player/detalhes, zoom lentíssimo
contido na capa expandida. `prefers-reduced-motion` desliga o movimento
e esconde o letterbox.

## Edição editorial e logomarca oficial (2026-12-22)

Redesign contra a "cara de IA": sem cartões, badges, pílulas, degradês,
visualizador ou elementos sobrepostos; preto/branco, linhas finas, muito
vazio, um acento teal pontual. Criar é o centro (pauta numerada
descrever/letra/gerar); presets, estilos e clima viraram seletores em vez
de paredes de chips; listas só onde têm função (índice de projetos, fila,
perfis), com ações recolhidas; capas procedurais viraram composição
modular da marca. Logomarca oficial enviada pelo usuário
(workspace/user/files/108376_10_1zwu.png) usada do arquivo original,
sem redesenho: recortes exatos de símbolo, wordmark e marca completa
(com slogan "One Core. Infinite Directions.") em client/src/assets/,
apenas com o branco convertido em transparência e o preto no branco
da página para o fundo escuro, proporções intactas.
Sem mudança de dados, token, contas ou motor.

## Direção Apple/Samsung (2026-12-22)

Pedido do usuário: sofisticação tipo Apple/Samsung, sem deixar
informação importante de fora. Sistema visual refeito como
instrumento premium (GarageBand/Logic/One UI): preto profundo,
superfícies em camadas com cantos generosos, navegação em controle
segmentado, campos preenchidos, pílulas, sliders de instrumento,
player flutuante com blur e movimento preciso e curto. Na tela
Criar, o essencial fica sempre visível: estado do motor/token sob o
título e lista agrupada acionável (Motor, Estilo, Duração e
variações, Voz) com valores atuais, abrindo o lugar certo ao tocar.
Logomarca original fiel, dados, token, contas e funções intactos.
