# Sinth TapAway

Puzzle de setas coloridas, parte do ecossistema Sinth-S. Android nativo e página jogável com as mesmas regras.

- Visual na linguagem dos jogos de setas de referência (Arrow Puzzle, Arrows, Amaze GO!): tabuleiro escuro elegante, setas grandes e grossas com brilho por cor, HUD simples de fase/corações/combo/movimentos — arte e identidade próprias Sinth.
- **100 fases com dificuldade crescente e solução garantida:** construção reversa a partir de uma ordem de saída válida, com viés de bloqueio em cadeia; tabuleiro 5×5→14×14, 4→40 setas, capítulos Aquecimento → Lenda. Gerador provado resolvendo as 100 fases.
- 3 corações por fase (tocar em seta bloqueada custa um e mostra o bloqueador), combo com escala musical ascendente, dica com linha de saída, desfazer, reiniciar, seletor de fases desbloqueadas, estrelas, recorde e progresso salvos.
- Efeitos cinematográficos: seta saindo com rastro de luz e partículas, anel de impacto, celebração ao limpar a grade, transição entre fases, som e vibração; movimento reduzido respeitado na web.
- **Controles por toque:** toque para liberar; pinça para ampliar/reduzir e arraste para mover o tabuleiro ampliado (web e Android). Roda do mouse também controla o zoom no navegador.
- Abertura Android em perspectiva 3D, saudação “Olá, Carla! Bem-vinda.” e ícone próprio do aplicativo.
- Módulo de atualização: consulta as releases `tapaway-*` no GitHub, compara versões numericamente e oferece o APK mais recente, com download direto.

## Build
JDK 17, Android SDK 35 e Gradle 8.9+: `gradle :app:assembleRelease`.

## Atualizações Android
- O CI incrementa `versionCode` e `versionName` em cada execução e publica o APK em uma GitHub Release `tapaway-v0.1.N`.
- O Android exige a **mesma chave de assinatura** da versão instalada. O workflow atual usa chave temporária enquanto a keystore permanente não for configurada; por isso, o APK publicado compila e instala, mas não garante atualização por cima de uma instalação anterior. Configure a keystore permanente nos secrets `TAPAWAY_KEYSTORE_BASE64`, `TAPAWAY_KEYSTORE_PASSWORD`, `TAPAWAY_KEY_ALIAS` e `TAPAWAY_KEY_PASSWORD`; sem eles, o workflow assina com chave temporária e a atualização por cima pode ser recusada, exigindo desinstalar a antiga uma única vez.

## Página pública e jogável
https://linkialex-star.github.io/SINTH-S/tapaway/
