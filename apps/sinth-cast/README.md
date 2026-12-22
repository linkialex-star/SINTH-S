# Sinth Cast — app Roku TV

Canal Roku com a grade gratuita da Sinth TV: **89 canais HLS** em 8 categorias
(Canais Abertos, Filmes, Jornalismo, Esportes, Desenhos, Documentários, Música, Religiosos),
navegação por controle remoto, favoritos e player em tela cheia.
Slogan da casa: *One Core. Infinite Directions.*

## Arquivos
- `preview.html` — prévia navegável 16:9 para visualizar e testar no navegador
  (setas + Enter, Esc volta, F favorito; os streams tocam dentro da prévia).
- `sinth-cast.m3u` — lista M3U com os 89 canais HLS (tvg-id, tvg-chno, group-title).
- `sinth-cast-roku.zip` — pacote do canal Roku pronto para sideload.
- `roku/` — código-fonte BrightScript/SceneGraph (manifest, components, data, images).
- `channels.json` — a mesma grade em JSON.

## O que ficou fora, e por quê
A Sinth TV tem 108 canais. **19 são lives do YouTube** e não entram em M3U nem
tocam direto no player da Roku (YouTube exige o app oficial): TV Brasil, DiaTV,
CNN Brasil, Jovem Pan News, Record News, UOL, TV Senado, Canal Gov,
Band Jornalismo, ge tv, TNT Sports Brasil, CazéTV, ESPN Brasil, Pocoyo Brasil,
3 Palavrinhas, Canal Rural, Manual do Mundo, TV Aparecida e Canção Nova.
Nenhuma URL foi inventada; só entraram canais gratuitos/legais já curados na Sinth TV.

## Instalar na Roku (modo desenvolvedor / sideload)
1. Na Roku, com o controle, aperte nesta sequência: **Home 3x, Cima 2x, Direita,
   Esquerda, Direita, Esquerda, Direita**. Abre a tela de desenvolvedor.
2. Ative o modo desenvolvedor, aceite os termos e crie uma senha de desenvolvedor.
   Anote o **endereço IP** que a Roku mostra (ex.: 192.168.0.10).
3. No computador/celular na mesma rede Wi-Fi, abra no navegador: `http://IP-DA-ROKU`
   (ex.: http://192.168.0.10). Usuário: `rokudev`, senha: a que você criou.
4. Na página de upload, escolha **`sinth-cast-roku.zip`** e clique em
   **Install / Upload**. O Sinth Cast abre na TV ao terminar.
5. Para atualizar depois, é só repetir o upload com um zip novo (substitui o anterior).

> Observação: sideload é para teste/desenvolvimento. Publicar na loja oficial da
> Roku é outro processo (conta de desenvolvedor Roku, revisão e certificação).

## Dashboard e controles no app
- **Início**: continuar assistindo (último canal), vistos recentemente, destaques,
  favoritos e fileiras por categoria · **Buscar** por nome/categoria ·
  **Favoritos** · **Guia completo** agrupado · categorias no trilho lateral
- Setas: navegar · **OK**: assistir em tela cheia · **Voltar**: retorna
- No canal: **Cima/Baixo** (ou CH +/−) zapeiam · **Play/Pause** pausa ·
  **OK** mostra o cartão do canal · **Voltar** retorna à grade
- **\*** (options): marca/desmarca favorito — favoritos, último canal e
  recentes ficam salvos na Roku (registry)
- A grade vem da lista `sinth-cast.m3u` embutida no app (89 canais HLS);
  descrições em `data/channels.json`

## Limitações honestas
- O teste final só acontece numa Roku física; aqui foram validados a lista, o
  pacote e a prévia com streams reais.
- Streams gratuitos podem sair do ar ou mudar de URL; a grade se atualiza
  regerando a lista a partir da Sinth TV.
