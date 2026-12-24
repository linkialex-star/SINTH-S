# Sinth TapAway

Puzzle Android nativo, parte do ecossistema Sinth-S.

- Identidade Swiss Design: fundo branco, grade pontilhada e setas finas em segmentos geométricos arco-íris.
- Abertura 3D leve com perspectiva.
- **60 fases geradas com solução garantida:** construção reversa a partir de uma ordem de saída válida; tabuleiro 5×5→9×9 e 6→18 setas.
- Dica (mostra seta livre), desfazer, reiniciar, seletor de fases desbloqueadas, estrelas, recorde por fase e progresso salvos no aparelho.
- Som e vibração ao liberar/bloquear; seta bloqueada treme e o bloqueador pisca.
- Toque com resposta visual: a seta pulsa ao ser selecionada; quando liberada, desloca-se para fora do tabuleiro e desaparece. Setas bloqueadas também dão retorno visual.
- Sem vidas; pontuação combina movimentos e tempo.
- Ao iniciar (e pelo botão "Verificar atualização"), consulta as releases `tapaway-*` no GitHub e só oferece versão numericamente maior que a instalada, com download direto do APK; a instalação continua dependendo da confirmação do Android.

## Build
JDK 17, Android SDK 35 e Gradle 8.9+: `gradle :app:assembleRelease`.

## Atualizações Android
- O CI incrementa `versionCode` e `versionName` em cada execução e publica o APK em uma GitHub Release `tapaway-v0.1.N`.
- O app compara a tag publicada com sua versão instalada e abre o download do APK quando há atualização.
- O Android exige que a nova versão tenha a **mesma chave de assinatura** da versão instalada. Configure uma keystore permanente nos secrets do repositório: `TAPAWAY_KEYSTORE_BASE64`, `TAPAWAY_KEYSTORE_PASSWORD`, `TAPAWAY_KEY_ALIAS` e `TAPAWAY_KEY_PASSWORD`.
- Se esses secrets não estiverem configurados, o workflow gera uma chave temporária. Esse APK não poderá atualizar por cima de uma instalação assinada com outra chave; será necessário desinstalar a versão antiga (perdendo dados locais) antes de instalar, até que a assinatura permanente seja estabelecida.

## Página pública
https://linkialex-star.github.io/SINTH-S/tapaway/

## Página jogável
A página pública também é o jogo completo no navegador (mesmas fases e regras, recorde local): https://linkialex-star.github.io/SINTH-S/tapaway/
