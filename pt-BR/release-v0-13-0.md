# Release v0.13.0

## Diagnosticar e corrigir configura??es de verifica??es

O diagn?stico de receitas identifica cada entrada e campo inv?lidos sem interromper a conex?o do servi?o nem descartar a ?ltima lista v?lida. A barra lateral e a Command Palette oferecem corre??o segura iniciada pelo usu?rio. Ela gera metadados somente quando s?o inequ?vocos, preserva execut?veis e argumentos informados, n?o apaga entradas nem executa verifica??es e deixa valores de comando incertos para revis?o manual.

Uma receita v?lida tem id ?nico, name e executable n?o vazios, args como array de strings e timeoutMs opcional inteiro entre 1000 e 1800000 milissegundos. Use Auto-fix safe issues ou Review settings para os valores amb?guos restantes.

## Rastrear branches Git e merges verificados

Pedidos e marcos recebem branches recuperáveis. Se os metadados Git de um marco estiverem ausentes após um merge anterior, a recuperação aceita somente seu commit de merge identificável exato e a base comum, sem alterar as referências existentes. Cada especificação registra um commit identificável e seu parent exato; remotos configurados recebem somente a referência pretendida e seu SHA exato é verificado. Merges exigem todos os filhos concluídos, worktree limpo e prontidão atual do agente para o HEAD enviado. O fluxo nunca usa force-push nem sobrescreve referências movidas.

## Registrar dispensas e cancelamentos com fidelidade

A dispensa de crit?rio registra motivo, agente, hor?rio e snapshot das fontes. Resultados associam cada crit?rio uma ?nica vez a evid?ncia aprovada atual ou a uma dispensa ativa; requisito dispensado nunca aparece como aprovado. Trabalho cancelado permanece distinto de trabalho conclu?do no progresso e nos relat?rios.

## Manter a continua??o da aprova??o limitada a sess?es suportadas

Respostas de aprova??o continuam vinculadas ao projeto, provedor, sess?o nativa e agente respons?vel registrados. Sess?es desconectadas, expiradas ou incompat?veis permanecem pendentes ou usam a recupera??o pela interface de Aprova??es. Testes de integra??o cobrem isolamento por sess?o exata e avisos de continua??o; esta qualifica??o n?o observou uma resposta autenticada de aprova??o ao vivo de um cliente nativo.

## Instale e verifique

1. Baixe contextory-workspace-0.13.0.vsix e seu .sha256 correspondente na release v0.13.0 do GitHub.
2. Compare o SHA-256 do pacote com o checksum correspondente.
3. Use Extensions > Install from VSIX, instale o pacote e recarregue o editor e as integra??es do agente nativo quando solicitado.

[Baixe a release 0.13.0](https://github.com/igormicadei/Contextory/releases/tag/v0.13.0)

## Fontes

- src/verification/recipe-validation.ts
- src/extension.ts
- src/webview/main.ts
- src/contracts/tools.ts
- src/core/workflow.ts
- src/core/report.ts
- src/git/request-workflow.ts
- src/releases/manager.ts
- tests/core/recipe-validation.test.ts
- tests/integration/recipe-configuration.test.ts
- tests/integration/request-git.test.ts
- tests/integration/approval-conversations.test.ts
- tests/integration/approval-policy.test.ts
- tests/ui/sidebar.spec.ts

