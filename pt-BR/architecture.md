# Arquitetura de execução

## Entenda os limites dos processos

| Componente | Responsabilidade |
| --- | --- |
| Agente nativo | Conversa, modelo, autenticação, edição e permissões nativas |
| Extensão e webviews do editor | Configuração do workspace confiável, interface, navegação de código e integração de tema |
| Serviço Node isolado | Ferramentas por papel, regras do fluxo, registro, busca, verificações e observação de releases |
| Workers de análise / analisador Python | Extração estática limitada fora do Extension Host; sem importar módulos do workspace |
| Armazenamento SQLite | Registros/revisões/artefatos autoritativos e projeções reconstruíveis de grafo/busca |

Proxies MCP nativos conectam-se a descritores privados do serviço local. Hooks fornecem lembretes limitados e metadados normalizados. MCP nativo/independente, resumos e hooks compartilham orientação de execução; configurações específicas dos clientes ficam nos adaptadores.

Além de lembretes e metadados normalizados, hooks nativos impõem decisões de aprovação pendentes antes da implementação e de Stop. Agentes só aprovam automaticamente manutenção/conflitos de implementação; conflitos de processo/resultado aguardam revisão humana. A imposição depende de o cliente confiar e executar os hooks atualizados.

## Prepare com um modelo separado e encaminhe à conversa nativa

O editor assume cada rascunho da fila no registro do projeto. Ele envia a solicitação original a um modelo do VS Code em uma chamada separada ou a uma sessão temporária do Codex em modo somente leitura. O rascunho volta à entrada original da fila. A conversa de implementação fica no cliente nativo.

Um adaptador nativo pode registrar registerVisibleQueueStarter com canStart(root) e open(root). O adaptador fornece um meio de enviar mensagens depois que a conversa fica visível. Antes de enviar, o Contextory verifica de novo o item pronto, trabalhos ativos e revisões pendentes. Codex e Claude Code aceitam o encaminhamento por hooks Stop confiáveis. A integração embutida não oferece abertura automática de uma conversa ociosa nesses clientes. Os demais clientes podem usar a mensagem para assumir o item em Solicitações.

## Preserve os registros autoritativos

Pedidos, contratos, revisões imutáveis, decisões, evidências, resultados, definições Knowledge e releases são histórico autoritativo. O grafo de código e os índices lexicais/vetoriais são projeções reconstruíveis. Reconstruir a análise não deve apagar o histórico de trabalho.

Cada projeto possui seu registro, sessões, leases, verificações, referências e releases. O roteamento entre projetos valida a participação atual no workspace e preserva o papel do chamador. Um repositório de referência tem projeção isolada e somente leitura dentro do projeto responsável.

## Entenda privacidade e autoridade

O Contextory armazena explicações concisas e metadados observados, não transcrições de chats nativos. Saídas de verificações e conteúdo indexado ficam locais. A revisão humana Knowledge é imposta pelos papéis do serviço, mas o projeto não isola credenciais ou SQLite de processos com acesso irrestrito ao sistema de arquivos.

[Consultar detalhes de armazenamento e configurações](reference.md)

## Fontes

- src/providers/interaction/runs.ts
- src/providers/interaction/protocol.ts
- tests/integration/agent-interaction.test.ts
- src/extension.ts
- src/service/server.ts
- src/service/application.ts
- src/storage/ledger.ts
- src/codebase/worker.ts
- src/agents/instructions.ts
- src/hooks/approval.ts
- src/hooks/launcher.ts
- src/knowledge/catalog.ts
- src/core/workflow.ts
- tests/integration/approval-policy.test.ts
- src/editor/intake.ts
- src/editor/visible-queue.ts
- src/core/intake.ts

