# Sinth TV — APK Android

App Android da Sinth TV para celular e Android TV. **One Core. Infinite Directions.**

- Pacote: `com.sinth.tv` · versão 1.0.0 · Android 7.0+ (API 24)
- Grade: **108 canais gratuitos** da Sinth TV — **89 HLS** tocando dentro do app e **19 lives oficiais do YouTube** embutidas (2 de evento, CazéTV e Band Jornalismo, só têm live em dia de transmissão).
- Dashboard com busca, categorias, favoritos (estrela) e continuar assistindo; player em tela cheia com zapping por setas/CH do controle remoto e Voltar para a grade.

## Instalar

1. Copie `sinth-tv.apk` para o celular/TV (WhatsApp, Drive, pendrive…).
2. Abra o arquivo e, quando o Android pedir, permita **instalar apps de fontes desconhecidas** para o app que abriu o arquivo (Arquivos/Chrome).
3. Toque em **Instalar** e depois **Abrir**. O Android pode mostrar aviso de app não verificado — é esperado: é um APK de teste assinado com chave debug, fora da Play Store.

Na Android TV, use um gerenciador de arquivos (ex.: Send files to TV / File Commander) para abrir o APK; a navegação funciona com o D-pad do controle.

## Limitações honestas

- APK de teste (debug), não publicado na Play Store.
- Streams gratuitos podem sair do ar ou mudar de URL; a grade é a foto de 2026-12-22 da Sinth TV. Para atualizar, regenerar `app/assets/channels.json` e rodar `./build.sh`.
- Canais do YouTube tocam no player oficial embutido; alguns podem bloquear incorporação no futuro.
- Player HLS via WebView + hls.js embutido (sem dependências externas em tempo de execução além dos próprios streams).

## Código e build

- Fonte: `app/src/com/sinth/tv/MainActivity.java`, manifesto em `app/AndroidManifest.xml`, grade em `app/assets/channels.json`, logomarca recortada do arquivo oficial em `app/assets/` e ícone em `app/res/drawable/ic_launcher.png`.
- Recompilar: `./build.sh` (usa JDK 17 + Android SDK 34 em `tools/`, baixados para este projeto; gera e assina `sinth-tv.apk`).
