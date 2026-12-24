# Sinth TapAway

Puzzle Android nativo, parte do ecossistema Sinth-S.

- Identidade Swiss Design: fundo branco, grade pontilhada e setas finas em segmentos geométricos arco-íris.
- Abertura 3D leve com perspectiva.
- Dez tabuleiros iniciais artesanais.
- Toque para liberar setas; caminho bloqueado não consome vida.
- Zoom por pinça e navegação por arraste.
- Sem vidas; pontuação combina movimentos e tempo.
- Consulta GitHub Releases ao iniciar e avisa quando há versão nova.

## Build
JDK 17, Android SDK 35 e Gradle 8.9+: `gradle :app:assembleRelease`.

## Página pública
https://linkialex-star.github.io/SINTH-S/tapaway/

O Android exige confirmação do usuário para instalar APK atualizado. A distribuição inicial usa assinatura de teste gerada no CI; uma chave de assinatura privada permanente será necessária para atualizações compatíveis entre versões.
