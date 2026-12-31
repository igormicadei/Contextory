# Lançamento v0.19.3

## Resumo da versão

O Contextory adiciona skips auditados apenas para testes, esclarece o histórico de releases e preserva o histórico das branches ao recuperar merges concluídos de milestones. Também atualiza as orientações de release e limpeza para downloads atuais e documentação Lattix.

## Ignore testes elegíveis com trilha de auditoria

Uma pessoa pode habilitar a opção de ignorar uma receita de verificação específica, classificada como teste. Cada skip exige um motivo e os critérios afetados, e registra o autor, o horário, o fingerprint da receita e o snapshot da fonte. O critério ignorado continua explicitamente dispensado. Evidências atuais podem acompanhar a dispensa como contexto, mas não contam como aprovação. Verificações de documentação, segurança, integridade, migração, release e armazenamento continuam obrigatórias.

## Consulte o histórico com horários claros

Os detalhes das versões mantêm a relação exata de commits Git e os metadados de auditoria. A visualização Versões e releases separa o horário da tag anotada do momento em que a tag remota exata é verificada. As notas descrevem resultados visíveis ao usuário em linguagem natural; identificadores de commits e branches ficam nos metadados estruturados.

## Recupere merges concluídos de milestones sem mover refs

A sincronização agora procura um merge existente e exato da milestone antes de tentar uma recuperação genérica por fast-forward. Quando faltam metadados anteriores no ledger, ela os restaura sem alterar as refs da milestone nem da branch da solicitação.

## Mantenha releases e limpezas recuperáveis

As instruções de release mantêm os links de download da versão atual e a documentação Lattix alinhados a cada release. O planejador preserva uma página de versão existente quando o resumo informado corresponde e para antes de sobrescrever notas divergentes. As orientações de limpeza distinguem relatórios de disco somente para leitura, permissões normais de gravação e gates de revisão do Contextory; após verificar a publicação e sem revisões pendentes, o comando documentado de limpeza não exige aprovação adicional do Contextory. Elas orientam os agentes a usar um checkout isolado quando o editor ou ledger compartilhado precisa permanecer aberto. A referência Lattix cobre o contexto opcional do projeto e as orientações visuais da interface; esta release não altera o comportamento nem a configuração do Lattix.

## Instale e verifique

1. Baixe contextory-workspace-0.19.3.vsix e o arquivo .sha256 da release no GitHub e confira o checksum SHA-256.
2. No VS Code, escolha Extensões: Instalar do VSIX, selecione o pacote e recarregue o editor.

[Baixe a release 0.19.3](https://github.com/igormicadei/Contextory/releases/tag/v0.19.3)

## Fontes

- src/verification/checks.ts
- src/core/workflow.ts
- src/git/request-workflow.ts
- tests/integration/request-git.test.ts
- src/webview/catalog.ts
- src/releases/manager.ts
- src/webview/versions.ts
- src/contracts/tools.ts
- src/agents/instructions.ts
- skills/contextory-workflow/SKILL.md
- skills/contextory-storage/SKILL.md
- docs/lattix.md
- docs/USER-GUIDE.md

