# Sinth TapAway

Puzzle de setas coloridas, parte do ecossistema Sinth-S. Android nativo e página jogável com as mesmas regras e as mesmas fases.

- Cada seta é um **caminho com curvas** dentro de uma **grade pontilhada bem visível**: peças menores, próximas e encaixadas nas células vizinhas, na linguagem dos jogos de setas de referência (Arrow Puzzle, Arrows, Amaze GO!) — arte e identidade próprias Sinth.
- Ao tocar numa seta com o caminho livre, ela **desliza curvando pela grade** seguindo o próprio corpo até sair. Se estiver bloqueada, ela avança, **bate no bloqueador com impacto** e volta para o lugar, custando um coração.
- **100 fases com dificuldade crescente e solução garantida:** construção reversa a partir de uma ordem de saída válida, com viés de bloqueio em cadeia e distribuição pela grade; tabuleiro 7×7→13×13 cada vez mais cheio (50%→74% das células), capítulos Aquecimento → Lenda. Gerador provado resolvendo as 100 fases.
- **Conquistas acadêmicas:** ao concluir cada fase, o jogador conquista um título — de Iniciante a Dr. PhD em Setas, em 20 patamares com cinco graus cada (100 diplomas, um por fase, rejogar não duplica), com revelação cinematográfica ao fim da fase e galeria com as faltantes em silhueta, salvo no aparelho.
- 3 corações por fase, combo com escala musical ascendente, dica com linha de saída, desfazer, reiniciar, seletor de fases desbloqueadas, estrelas, recorde e progresso salvos.
- Efeitos de impacto: tremor de tela controlado, flash, faíscas explosivas, anéis de choque, textos de combo, celebração grande ao limpar a grade, som com punch e vibração; movimento reduzido respeitado na web.
- **Controles por toque:** toque para liberar; pinça para ampliar/reduzir e arraste para mover o tabuleiro ampliado (web e Android). Roda do mouse também controla o zoom no navegador.
- Abertura Android em perspectiva 3D com saudação de boas-vindas e ícone próprio do aplicativo.
- Módulo de atualização: consulta as releases `tapaway-*` no GitHub e só oferece versão numericamente maior que a instalada, com download direto do APK.

## Build
JDK 17, Android SDK 35 e Gradle 8.9+: `gradle :app:assembleRelease`.

## Atualizações Android
- O CI incrementa `versionCode` e `versionName` em cada execução e publica o APK em uma GitHub Release `tapaway-v0.1.N`.
- O Android exige a **mesma chave de assinatura** da versão instalada. Configure a keystore permanente nos secrets `TAPAWAY_KEYSTORE_BASE64`, `TAPAWAY_KEYSTORE_PASSWORD`, `TAPAWAY_KEY_ALIAS` e `TAPAWAY_KEY_PASSWORD`; sem eles, o workflow assina com chave temporária e a atualização por cima pode ser recusada, exigindo desinstalar a antiga uma única vez.

## Página pública e jogável
https://linkialex-star.github.io/SINTH-S/tapaway/
