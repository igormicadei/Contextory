# Release v0.14.0

## Abra as ferramentas do workspace em abas do editor

Documentation, Knowledge, Versions, History, Code map e Architecture abrem em abas reutilizáveis do editor do VS Code a partir de Tools. As abas acompanham o projeto selecionado. Grupos largos colocam a navegação e os detalhes ao lado do conteúdo. Grupos estreitos empilham os mesmos controles.

[Conheça a interface](walkthroughs.md)

## Preserve os dados do Contextory ao mover um projeto

Renomeie ou mova uma pasta dentro do mesmo perfil do VS Code para preservar o ID do projeto, o conhecimento, o trabalho rastreado, os artefatos e o índice de código. Para um projeto existente, abra-o uma vez no caminho original com esta atualização e aguarde a conexão do Contextory. Depois, feche o workspace, mova a pasta inteira, incluindo .contextory-local/editor-project, e reabra no mesmo perfil.

A configuração nativa e Rebuild Agent Hooks removem entradas obsoletas do Contextory e mantêm um hook gerenciado por evento compatível. Hooks e configurações personalizados são preservados. O cliente nativo pode pedir uma nova revisão de confiança para o caminho atualizado.

[Consulte o guia do workspace e de recuperação](user-guide.md)

## Instale e verifique

1. Baixe contextory-workspace-0.14.0.vsix e seu .sha256 correspondente na release v0.14.0 do GitHub.
2. Compare o SHA-256 do pacote com o checksum correspondente.
3. Escolha Extensions > Install from VSIX, instale o pacote e recarregue o editor e as integrações nativas quando solicitado.

[Baixe a release 0.14.0](https://github.com/igormicadei/Contextory/releases/tag/v0.14.0)

## Fontes

- src/extension.ts
- src/webview/tools.ts
- media/sidebar.css
- src/storage/project-location.ts
- src/storage/ledger.ts
- src/service/server.ts
- src/providers/registration.ts
- src/providers/recovery.ts
- tests/ui/tools.spec.ts
- tests/integration/service.test.ts
- tests/integration/registration.test.ts
- tests/host/workspace.cjs

