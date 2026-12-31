# Lançamento v0.19.1

## Enfileire solicitações independentes e direcione a tarefa atual

Use `$add-queue <solicitação>` em um hook confiável do Codex ou Claude Code, ou Solicitações > + Nova solicitação, para preparar outro trabalho enquanto o chat atual continua. Comece com `$priority` para manter a mensagem neste chat.

Após as revisões, uma solicitação pronta continua em um chat nativo visível ou hook confiável de conclusão.

[Leia o guia do fluxo de solicitações](user-guide.md)

## Adicione o contexto opcional do Lattix

Quando disponível, a conexão opcional com o Lattix adiciona metadados e observações de dependências da pasta vinculada. A documentação continua útil sem ele.

[Leia o guia de configuração do Lattix](user-guide.md)

## Audite arquivos gerados e conclua releases com limpeza

Auditorias incluem pastas iniciadas por ponto e separam fixtures reutilizáveis de artefatos por execução. A conclusão verifica VSIX e checksum no GitHub, mantém o par estável mais recente localmente e limpa o build próprio; releases antigas ficam no GitHub.

Downloads anteriores conferem tamanho e SHA-256 pela CLI do GitHub. Planos de release preservam o fingerprint revisado da documentação ao editar versões.

[Leia o fluxo de build e armazenamento](contributing.md)

## Instale e verifique

1. Compare o SHA-256 do pacote com o checksum fornecido.
2. Instale o VSIX em Extensões e recarregue o editor.

[Baixe a versão 0.19.1](https://github.com/igormicadei/Contextory/releases/tag/v0.19.1)

## Fontes

- src/webview/intake.ts
- src/hooks/launcher.ts
- src/service/lattix.ts
- src/storage/disk-usage.mts
- src/releases/manager.ts
- src/releases/docs-fingerprint.ts
- src/releases/github-download.ts
- scripts/verify-release.mjs
- scripts/retain-release.mjs
- tests/integration/releases.test.ts

