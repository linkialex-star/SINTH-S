# Registro de inicialização — Sinth WebOS

A coleta automática de diagnóstico de sessão foi desativada para não adicionar trabalho ao carregamento normal do sistema.

O boot continua exibindo no painel **Logs do Sistema** as mensagens reais recebidas pela serial do kernel Debian, além dos eventos essenciais do desktop. Para consultar uma falha:

1. Abra **Logs do Sistema**.
2. Selecione **Boot/kernel**.
3. Exporte o registro em texto pelo próprio aplicativo.

Nenhuma rotina de diagnóstico é executada automaticamente na entrada. Uma coleta técnica adicional só deverá ser ativada temporariamente quando uma falha específica exigir dados que não estejam no registro normal.

## Histórico
- 2026-12-24 — removida a instrumentação temporária que escrevia eventos no `localStorage` durante o carregamento do kernel e dos chunks.
