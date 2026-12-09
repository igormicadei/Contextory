# Lançamento v0.17.0

## Inicie uma conversa pelo Contextory

Abra Ferramentas > Agentes em um projeto local confiável e envie uma mensagem ao Codex, Claude Code ou IBM Bob. Acompanhe as respostas, envie outra mensagem, interrompa a execução ou responda a uma solicitação de permissão na aba. Cada conversa usa as ferramentas do Contextory no projeto selecionado.

[Leia o guia de configuração dos agentes](user-guide.md)

## Redija notas de lançamento com um agente

Em Versões e lançamentos, selecione Preparar versão com agente para abrir uma mensagem editável. Envie a mensagem para pedir uma sugestão de versão, notas de lançamento e verificações para o projeto selecionado.

## Verificação dos runtimes nativos

Os runtimes instalados do Codex e do Claude Code concluíram mensagens e continuações com modelos simulados localmente. O editor IBM Bob passou no teste de integração. O Bob Shell chegou à etapa de autenticação do ACP. A resposta de um modelo autenticado do Bob ainda precisa ser verificada.

## Instale e verifique

1. Baixe contextory-workspace-0.17.0.vsix e o arquivo .sha256 correspondente na release v0.17.0 do GitHub.
2. Compare o SHA-256 do pacote com o checksum fornecido.
3. Escolha Extensões > Instalar do VSIX, selecione o pacote e recarregue o editor.

[Baixe a versão 0.17.0](https://github.com/igormicadei/Contextory/releases/tag/v0.17.0)

## Fontes

- src/extension.ts
- src/webview/agent-runs.ts
- src/webview/versions.ts
- src/providers/interaction/runs.ts
- src/providers/interaction/codex.ts
- src/providers/interaction/claude.ts
- src/providers/interaction/bob.ts
- tests/integration/agent-interaction.test.ts
- tests/ui/agent-runs.spec.ts
- scripts/agent-dispatch-smoke.ts
- tests/host/smoke.cjs

