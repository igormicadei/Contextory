# Release v0.12.0

## Peça aprovação no chat do agente

Quando hooks confiáveis do Claude Code identificam o agente responsável pela proposta e correlacionam a resposta estruturada, o Contextory apresenta a proposta pendente pela ferramenta nativa de perguntas do agente. A pergunta inclui a proposta exata e as opções de aprovação, e sempre mantém disponível o campo de texto livre **Other** para instruções da revisão.

## Mantenha o feedback no ciclo de revisão

Escrever feedback em **Other** não responde nem aprova a proposta. A mesma proposta continua pendente enquanto seu responsável se concentra na revisão do usuário, atualiza a proposta e sua explicação sob a especificação original e solicita uma nova aprovação. Novos comentários repetem esse ciclo. A implementação continua bloqueada mesmo com a aprovação automática ativada; subagentes irmãos verificados ainda podem cuidar de trabalhos sem relação com a proposta.

## Preserve alternativas e a origem das aprovações

Perguntas nativas exigem um hook confiável do provedor, a identidade verificada de quem chamou e uma resposta estruturada correlacionada. Codex, Bob, Generic MCP e sessões sem hook compatível ou disponível continuam usando a interface **Approvals** do Contextory. A opção opcional de aprovação automática por agente e projeto fica desativada por padrão e é controlada no Contextory. Quando ativada, cada decisão do agente/política permanece no histórico de auditoria como uma decisão não humana distinta; ela nunca apaga o histórico da proposta nem transforma feedback em aprovação.

## Instale e verifique

1. Baixe contextory-workspace-0.12.0.vsix e seu .sha256 correspondente na release v0.12.0 do GitHub.
2. Compare o SHA-256 do pacote com o checksum correspondente.
3. Use Extensions > Install from VSIX, instale o pacote e recarregue o editor e as integrações do agente nativo quando solicitado.

[Baixe a release 0.12.0](https://github.com/igormicadei/Contextory/releases/tag/v0.12.0)

A execução focada de aprovações passou em 32 testes de integração e 9 testes de interface do catálogo; o smoke test do host VS Code passou em 21 verificações. O smoke test do host não simulou uma resposta autenticada e ao vivo do Claude Code; o comportamento dos hooks e das perguntas está coberto pelos testes de integração. Use a interface de Aprovações do Contextory quando as perguntas nativas não estiverem disponíveis.

## Fontes

- package.json
- src/agents/instructions.ts
- src/contracts/model.ts
- src/contracts/tools.ts
- src/core/conversations.ts
- src/hooks/approval.ts
- src/hooks/launcher.ts
- src/hooks/observation.ts
- src/hooks/review-wait.ts
- src/knowledge/catalog.ts
- src/providers/clients.ts
- src/service/application.ts
- src/webview/catalog.ts
- tests/integration/approval-conversations.test.ts
- tests/integration/approval-policy.test.ts
- tests/ui/catalog.spec.ts

