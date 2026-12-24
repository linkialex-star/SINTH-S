# Diagnóstico temporário de sessão — Sinth WebOS

Este diretório guarda os relatórios técnicos de inicialização do Sinth WebOS.

## Coleta ativada

O carregador registra no navegador, em `localStorage`, os eventos da sessão:
- navegador, plataforma, idioma, dimensões da tela e recursos básicos;
- início do boot, manifesto e carregamento do kernel/initramfs;
- resposta HTTP de cada chunk, tamanho recebido, duração e divergências;
- erros JavaScript, rejeições não tratadas, mudanças de conectividade;
- confirmação ou falha do boot.

A coleta **não registra** comandos digitados no terminal, conteúdo de arquivos, cookies, tokens ou senhas.

## Como gerar o relatório

1. Abra https://linkialex-star.github.io/SINTH-S/webos/.
2. Aguarde o erro ou a conclusão do boot. Não limpe os dados do navegador.
3. Toque em **Copiar diagnóstico**, botão técnico no canto inferior direito.
4. Cole o JSON integral na conversa de suporte.

O relatório será revisado e então salvo aqui como `session-<id>.json`, junto com a análise e a correção correspondente. O navegador não possui permissão para gravar diretamente no GitHub; por isso a transferência do relatório é feita explicitamente pelo usuário.

## Estado

- Instrumentação temporária habilitada.
- Relatório de sessão real: aguardando primeira coleta.
