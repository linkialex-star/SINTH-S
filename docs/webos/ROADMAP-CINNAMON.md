# Sinth WebOS — plano técnico Cinnamon

**Documento de execução:** 23/12/2026  
**Escopo exclusivo:** `docs/webos/` e os workflows/testes diretamente ligados ao WebOS. Não alterar XCAPE, Sinth Tag, Sinth WebOS original em outras pastas nem projetos irmãos.

## Objetivo

Evoluir o Sinth WebOS para um desktop Linux completo, usando **Cinnamon real como ambiente desktop**, integrado ao kernel Debian 13 amd64 e ao Terminal já existente. O Cinnamon não será apenas imitado por HTML: o alvo é executar os componentes reais do ambiente (Cinnamon Shell, Muffin, GTK, D-Bus e applets/extensões compatíveis), com os pacotes instalados por APT/dpkg.

A identidade visual Sinth permanece intacta: petróleo, preto, azul-claro, branco e cinza; papel de parede espacial, tipografia, ícones e linguagem visual atuais. O tema GTK/Cinnamon deverá adaptar os componentes reais à identidade Sinth, não redesenhar a marca.

## Diagnóstico técnico de partida

- O guest atual é Debian 13 Trixie amd64, com kernel Linux real em v86_64/WebAssembly.
- O Terminal já conversa com o kernel pela serial e usa APT/dpkg reais.
- A área de trabalho atual é um shell JavaScript próprio. Embora tenha referências visuais ao Linux Mint, **ainda não é uma sessão Cinnamon**.
- O guest atual tem RAM configurada de forma conservadora (256–768 MB). Cinnamon + Muffin + GTK + D-Bus + Xorg exigem uma prova de conceito de memória, renderização e desempenho antes de definir o mínimo suportado.
- No navegador, o CPU do aparelho executa o WebAssembly, mas o guest continua sendo uma máquina x86-64 emulada. O navegador não concede acesso irrestrito à GPU, discos, USB ou demais dispositivos. Usar o aparelho como motor principal significa otimizar WebAssembly/WebGL e APIs Web disponíveis; acesso nativo completo exige um runtime local autorizado, não pode ser prometido por uma página web isolada.

## Arquitetura-alvo

1. **Camada Linux:** Debian 13 amd64, kernel, init, rede e APT/dpkg reais.
2. **Camada gráfica real:** provar Xorg ou servidor X compatível, D-Bus, GTK 3/4, Muffin e Cinnamon Shell dentro do guest. A renderização será apresentada no navegador por uma ponte gráfica (prova de conceito com VNC/noVNC ou alternativa tecnicamente validada).
3. **Integração Sinth:** manter o visual Sinth; adaptar tema GTK, ícones, cursores, fontes e painel sem copiar assets proprietários. O Terminal continuará sendo o mesmo guest Linux e deverá compartilhar usuário, filesystem, processos, pacotes e permissões com o desktop.
4. **Loja de software:** separar claramente:
   - pacotes Debian instaláveis de verdade via APT/dpkg;
   - aplicações gráficas Linux que só serão marcadas como executáveis quando o ambiente gráfico conseguir iniciá-las;
   - applets/extensões Cinnamon instalados no diretório e formato oficiais do Cinnamon, com compatibilidade/assinatura/origem exibidas;
   - aplicações WebOS nativas, identificadas como tais, sem apresentá-las como pacotes Linux.
5. **Persistência e backup:** salvar configurações, arquivos do usuário, lista de pacotes explicitamente instalados, applets/extensões, preferências do desktop e layout do painel em um arquivo de sessão versionado. Na restauração, validar o arquivo, restaurar dados/configurações e reinstalar pacotes pelos repositórios configurados. Não embutir credenciais, chaves privadas ou o sistema-base inteiro no backup.
6. **Hardware e recursos:** detectar cores, memória, tela, toque, bateria, conectividade e APIs disponíveis; dimensionar RAM/threads e qualidade gráfica de acordo com o aparelho; reduzir DPR/efeitos em dispositivos modestos; usar armazenamento persistente do navegador quando disponível. USB, arquivos locais e GPU só podem ser usados pelas APIs/permissões efetivamente concedidas.

## Cronograma de execução

As datas são metas de engenharia, não declarações de funcionalidade concluída. Cada etapa só avança depois dos critérios de aceite.

| Data-alvo | Etapa | Entrega verificável |
|---|---|---|
| 24/12/2026 | A. Prova de viabilidade gráfica | Relatório reproduzível de Xorg/servidor gráfico, D-Bus, GTK e Muffin no guest; consumo real de RAM/CPU; decisão documentada sobre Cinnamon Shell no v86_64. |
| 25–26/12/2026 | B. Cinnamon real | Boot de uma sessão Cinnamon real, menu/painel/janelas e terminal compartilhando o mesmo guest. Se o emulador bloquear a sessão, parar e documentar a limitação; não substituir por uma imitação e chamar de Cinnamon. |
| 27/12/2026 | C. Loja e applets | Catálogo APT pesquisável; instalar, remover e verificar pacotes; catálogo separado de applets Cinnamon com metadados, dependências e compatibilidade; validar ao menos três applets reais. |
| 28/12/2026 | D. Sessão e backup | Exportar/importar arquivo versionado com configurações, arquivos do usuário, lista de pacotes e applets; teste em sessão limpa e verificação de integridade. |
| 29/12/2026 | E. Hardware e desempenho | Perfis automático/econômico/desempenho; telemetria real; limites por memória/cores; teste em desktop e celular; fallback visual sem alterar a identidade. |
| 30/12/2026 | F. Validação e publicação | Testes automatizados de boot, terminal, apt, Cinnamon, applets, backup/restore, responsividade e regressão visual; publicar somente o que passar. |

## Critérios de aceite obrigatórios

- [ ] Identidade visual Sinth preservada; nenhuma mudança de paleta, wallpaper, marca ou linguagem visual sem autorização.
- [ ] Cinnamon Shell real identificado pela versão e processo em execução; não basta uma interface parecida.
- [ ] Muffin, GTK e D-Bus inicializados sem erro fatal.
- [ ] Terminal conectado ao mesmo guest: `uname -m`, `id`, `ps`, `apt` e filesystem confirmam o mesmo sistema.
- [ ] Loja instala e remove pacotes Debian reais; registra resultado e erro do APT.
- [ ] Applets Cinnamon são extensões reais, com origem, versão, compatibilidade e dependências; não confundir com widgets HTML.
- [ ] Backup exportado e importado em uma sessão limpa; pacotes reinstalados por APT e preferências restauradas.
- [ ] Recursos medidos no aparelho; nenhuma alegação de acesso direto a hardware que o navegador não conceda.
- [ ] Testes de regressão garantem que os aplicativos e controles atuais do Sinth não desapareçam.

## Notas de engenharia e decisões

- Não instalar o metapacote completo do Cinnamon no build-base antes da prova gráfica: ele pode multiplicar o tamanho do initramfs e exceder a RAM disponível.
- Não aumentar RAM do guest por estimativa fixa. Medir boot, memória residente, renderização e estabilidade; reservar memória para navegador e aparelho anfitrião.
- Não prometer aceleração GPU nativa no guest emulado. WebGL acelera a apresentação no host, mas não equivale a passthrough de GPU para Linux.
- Não usar armazenamento local simples como único backup. Preferir OPFS/IndexedDB para persistência automática e arquivo exportável para cópia/recuperação manual; detectar quota e falhas.
- O backup deve guardar manifesto de pacotes e versões/origens, não cache APT nem binários duplicados do Debian. Reinstalação reproduzível depende de repositórios disponíveis.
- Applets são código executável de terceiros: exibir fonte, versão, permissões/capacidades e pedir confirmação antes de instalar.
- Não executar comandos de instalação arbitrários vindos de pesquisa ou metadados da loja. APT deve receber nomes de pacotes validados e resolver dependências.
- A loja deve distinguir explicitamente “Instalado”, “Disponível no repositório”, “Compatível com Cinnamon”, “Instalável, mas sem suporte gráfico” e “Aplicativo WebOS”.
- O modo de recuperação deve validar versão do formato, checksum, tamanho e conteúdo antes de alterar o sistema.

## Diário de execução

| Data | Registro |
|---|---|
| 23/12/2026 | Confirmado Debian 13 Trixie amd64 no manifesto publicado. Build do kernel/rootfs concluído; testes de navegador ainda em execução no momento desta nota. |
| 23/12/2026 | Diagnóstico: shell atual é JavaScript próprio, não Cinnamon real. Iniciada especificação para integrar o ambiente Cinnamon de verdade sem trocar a identidade Sinth. |
