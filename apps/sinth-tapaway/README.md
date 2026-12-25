# Sinth TapAway

Puzzle de setas finas em labirinto, parte do ecossistema Sinth-S. Android nativo e página jogável com as mesmas regras.

- **Visual limpo, sem néon:** fundo claro e sóbrio, setas finas de traço limpo em cores contidas (tinta, terracota, teal, mostarda, ardósia, ameixa) sobre grade pontilhada bem visível. Sem brilho/glow.
- **Desempenho:** efeitos leves e contados, grade pré-renderizada, um único laço de animação e desenho só quando algo se move — saída e batida suaves no celular, movimento reduzido respeitado.
- **Tutorial simples e único** na fase 1; da fase 2 em diante já é **nível difícil e avançando difícil**: tabuleiros grandes (12×12 até ~20×20), muitas setas (dezenas por fase), peças em curva encaixadas preenchendo a forma.
- **Padrões de desenho como labirinto:** cada fase forma um desenho reconhecível com as setas — coração, estrela, espiral, losango, coroa, ondas, labirinto e outros — com solução garantida por construção reversa, provada resolvendo as 100 fases.
- Ao tocar numa seta com o caminho livre, ela desliza curvando pela grade até sair. Bloqueada, avança, bate no bloqueador e volta, custando um coração.
- **Conquistas acadêmicas:** um título por fase, de Iniciante a Dr. PhD em Setas (100 diplomas, rejogar não duplica), com revelação ao fim da fase e galeria com as faltantes em silhueta, salvo no aparelho.
- 3 corações por fase, combo, dica com linha de saída, desfazer, reiniciar, seletor de fases desbloqueadas, estrelas, recorde e progresso salvos.
- **Controles por toque:** toque para liberar; pinça para ampliar/reduzir e arraste para mover o tabuleiro ampliado (web e Android). Roda do mouse também controla o zoom no navegador.
- Módulo de atualização: consulta as releases `tapaway-*` no GitHub e só oferece versão numericamente maior que a instalada, com download direto do APK.

## Build
JDK 17, Android SDK 35 e Gradle 8.9+: `gradle :app:assembleRelease`.

## Atualizações Android
- O CI incrementa `versionCode` e `versionName` em cada execução e publica o APK em uma GitHub Release `tapaway-v0.1.N`.
- O Android exige a **mesma chave de assinatura** da versão instalada. Configure a keystore permanente nos secrets `TAPAWAY_KEYSTORE_BASE64`, `TAPAWAY_KEYSTORE_PASSWORD`, `TAPAWAY_KEY_ALIAS` e `TAPAWAY_KEY_PASSWORD`; sem eles, o workflow assina com chave temporária e a atualização por cima pode ser recusada, exigindo desinstalar a antiga uma única vez.

## Correção de fechamento ao mudar de fase
- A revelação da conquista desenhava os raios com `RadialGradient` de raio 0 no primeiro quadro (`progress = 0`), o que lança `IllegalArgumentException: radius must be > 0` e fecha o app ao concluir/mudar de fase. O desenho agora ignora raio zero e garante raio mínimo positivo. Na web, a revelação agendada é cancelada se outra fase carregar antes.

## Página pública e jogável
https://linkialex-star.github.io/SINTH-S/tapaway/
