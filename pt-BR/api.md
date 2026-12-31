# Referência da API MCP

## Leia o contrato anunciado

Os JSON Schemas abaixo são gerados dos contratos compartilhados anunciados. Em chamadas lattix_*, projectId continua um UUID da coleção; contextoryProjectId opcional seleciona o serviço. As demais ferramentas usam projectId do Contextory. Chamadas por checkout aceitam worktreeId. Capacidades exclusivas do editor exigem host conectado.

Os schemas das ferramentas MCP do Contextory abaixo foram extraídos do TypeScript salvo sem executar a aplicação. Eles preservam campos obrigatórios e opcionais, valores padrão e intervalos. A resposta tools/list do MCP em execução é a referência para a versão instalada. contextory_catalog_review continua reservada à interface humana, mesmo quando seu contrato está visível.

Toda ferramenta também aceita projectId e workspaceId opcionais. O escopo omitido/current permanece no projeto do servidor. Ferramentas de código também aceitam codebaseId opcional onde o schema/contrato anunciado permitir. Linhas/caracteres nas referências das ferramentas do produto começam em zero; linhas das citações da documentação começam em um.

Aliases compartilhados do schema

```typescript
const id = z.string().min(1).max(160);
const text = z.string().min(1).max(12000);
const operationId = z.string().min(8).max(160);
const expectedRevision = z.number().int().positive().optional();
const source = z.object({
  path: z.string().min(1).max(2000),
  line: z.number().int().nonnegative().optional(),
  character: z.number().int().nonnegative().optional(),
  symbol: z.string().max(500).optional(),
});
const lease = { specId: id, leaseId: id };
const category = z.enum(["file", "rule", "feature", "ui"]);
export const catalogContent = z
  .object({
    category,
    title: z.string().trim().min(1).max(300),
    description: text,
    sources: z.array(source).min(1).max(30),
    tests: z.array(source).max(30).default([]),
    testGap: z.string().trim().min(1).max(2000).optional(),
    ui: z
      .object({
        location: text,
        element: text,
        trigger: text,
        behavior: text,
        states: text,
      })
      .optional(),
  })
  .superRefine((p, ctx) => {
    if (p.category === "file" && p.sources.length !== 1)
      ctx.addIssue({
        code: "custom",
        message: "A file entry describes exactly one source file.",
      });
    if (p.category === "ui" && !p.ui)
      ctx.addIssue({
        code: "custom",
        message:
          "UI contracts need location, element, trigger, behavior and states.",
      });
    if (p.category !== "file" && !p.tests.length && !p.testGap)
      ctx.addIssue({
        code: "custom",
        message: "Behavior needs test links or an explicit testGap.",
      });
  });
const limits = z
  .object({
    callDepth: z.number().int().min(0).max(12).optional(),
    nodes: z.number().int().min(5).max(500).optional(),
    edges: z.number().int().min(5).max(1000).optional(),
    targetsPerCall: z.number().int().min(1).max(30).optional(),
    timeoutMs: z.number().int().min(100).max(10000).optional(),
  })
  .optional();
```

## Revisões, novas tentativas e conclusão

Leia o registro antes de editar. Registros existentes exigem expectedRevision atual. Use operationId novo (8–160 caracteres) para nova mutação; repita operações incertas apenas com entrada/ID originais exatos. Escritas de implementação exigem lease ativo da sessão associada, salvo operações documentadas de configuração/release. As permissões nativas continuam válidas.

[Sequência de evidências e conclusão](outcomes.md)

## Reconstruir hooks

Repara hooks gerenciados de um agente; exige serviço disponível e preserva confiança nativa.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "provider": {
      "type": "string",
      "enum": [
        "codex",
        "claude",
        "bob"
      ]
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "provider"
  ],
  "additionalProperties": false
}
```

## Consultar workspace

Descobre identidades de projetos/workspaces e estado opcional de pedidos coordenados.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "groupId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## Criar pedido entre projetos

Cria pedidos locais vinculados nos projetos escolhidos com recuperação de criação parcial.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "projectIds": {
      "minItems": 2,
      "maxItems": 16,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "description": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "projectIds",
    "title",
    "description"
  ],
  "additionalProperties": false
}
```

## Consultar versões

Lê estado global de versões, commits e registros semânticos com paginação independente.

O horário da tag corresponde à data do anotador; o horário de publicação só é registrado depois que a tag remota exata é verificada. Não invente horários históricos ausentes.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "releaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Preparar release

Prepara um plano de release sem editar fontes; dispensa lease de especificação.

Antes de preparar, revise a documentação Lattix do repositório somente se o projeto tiver código-fonte, configuração ou comportamento específico do Lattix. Atualize-a para mudanças relevantes da release e mantenha os idiomas obrigatórios pareados. Se esse projeto não tiver uma página Lattix canônica, adicione uma ao corpus existente ou crie docs/lattix.md e inclua um link; não crie um espaço reservado em projetos sem relação com Lattix. Atualize as instruções da versão atual para instalação/download e cada arquivo de versão, release, pacote e documentação gerada afetado. releaseNotes é obrigatório: escreva notas em linguagem natural a partir dos commits exatos incluídos e mantenha hashes, branches e inventários de commits nos metadados.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "bump": {
      "default": "auto",
      "type": "string",
      "enum": [
        "auto",
        "patch",
        "minor",
        "major"
      ]
    },
    "version": {
      "type": "string",
      "maxLength": 100
    },
    "releaseNotes": {
      "type": "string",
      "minLength": 40,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "bump",
    "releaseNotes"
  ],
  "additionalProperties": false
}
```

## Alterar release

Aplica, publica, recupera ou cancela um plano autorizado usando a revisão atual.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "action": {
      "type": "string",
      "enum": [
        "apply",
        "publish",
        "recover",
        "cancel"
      ]
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "id",
    "expectedRevision",
    "action"
  ],
  "additionalProperties": false
}
```

## Reconciliar histórico do release

Reconcilia um registro tagged/published apenas após validar o objeto da tag anotada e o commit esperados na tag local e no remoto de push configurado. Acrescenta uma revisão auditada e não escreve refs Git.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "expectedTagObject": {
      "type": "string",
      "pattern": "^[a-f0-9]{40,64}$"
    },
    "expectedCommit": {
      "type": "string",
      "pattern": "^[a-f0-9]{40,64}$"
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "id",
    "expectedRevision",
    "expectedTagObject",
    "expectedCommit",
    "reason"
  ],
  "additionalProperties": false
}
```

## Exportar projeto

Pagina dados armazenados para documentação preservando sequência, snapshots e proveniência.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "section": {
      "default": "overview",
      "type": "string",
      "enum": [
        "overview",
        "records",
        "revisions",
        "history",
        "relationships",
        "code_files",
        "code_nodes",
        "code_edges",
        "code_imports",
        "jobs",
        "usage",
        "artifacts"
      ]
    },
    "entityId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "artifact": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "section",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Consultar catálogo

Lê definições, propostas pendentes, atualização das fontes e inventário opcional.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "category": {
      "type": "string",
      "enum": [
        "file",
        "rule",
        "feature",
        "ui"
      ]
    },
    "path": {
      "type": "string",
      "maxLength": 2000
    },
    "query": {
      "type": "string",
      "maxLength": 4000
    },
    "inventory": {
      "default": false,
      "type": "boolean"
    },
    "pendingOnly": {
      "default": false,
      "type": "boolean"
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "inventory",
    "pendingOnly",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Alterar catálogo

Manutenção compatível dispensa nova decisão humana. Agentes também podem aprovar automaticamente conflitos de implementação, registrando avaliação do conflito, motivo, fontes/testes e validação. Conflitos com regras de processo ou resultados, mudanças em comportamento aprovado, aposentadorias e conflitos incertos exigem revisão humana antes da implementação. Observações novas têm revisão inicial opcional e não geram alertas de aprovação obrigatória.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "action": {
      "type": "string",
      "enum": [
        "create",
        "revise",
        "retire"
      ]
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "content": {
      "type": "object",
      "properties": {
        "category": {
          "type": "string",
          "enum": [
            "file",
            "rule",
            "feature",
            "ui"
          ]
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 300
        },
        "description": {
          "type": "string",
          "minLength": 1,
          "maxLength": 12000
        },
        "sources": {
          "minItems": 1,
          "maxItems": 30,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "path": {
                "type": "string",
                "minLength": 1,
                "maxLength": 2000
              },
              "line": {
                "type": "integer",
                "minimum": 0,
                "maximum": 9007199254740991
              },
              "character": {
                "type": "integer",
                "minimum": 0,
                "maximum": 9007199254740991
              },
              "symbol": {
                "type": "string",
                "maxLength": 500
              }
            },
            "required": [
              "path"
            ],
            "additionalProperties": false
          }
        },
        "tests": {
          "default": [],
          "maxItems": 30,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "path": {
                "type": "string",
                "minLength": 1,
                "maxLength": 2000
              },
              "line": {
                "type": "integer",
                "minimum": 0,
                "maximum": 9007199254740991
              },
              "character": {
                "type": "integer",
                "minimum": 0,
                "maximum": 9007199254740991
              },
              "symbol": {
                "type": "string",
                "maxLength": 500
              }
            },
            "required": [
              "path"
            ],
            "additionalProperties": false
          }
        },
        "testGap": {
          "type": "string",
          "minLength": 1,
          "maxLength": 2000
        },
        "ui": {
          "type": "object",
          "properties": {
            "location": {
              "type": "string",
              "minLength": 1,
              "maxLength": 12000
            },
            "element": {
              "type": "string",
              "minLength": 1,
              "maxLength": 12000
            },
            "trigger": {
              "type": "string",
              "minLength": 1,
              "maxLength": 12000
            },
            "behavior": {
              "type": "string",
              "minLength": 1,
              "maxLength": 12000
            },
            "states": {
              "type": "string",
              "minLength": 1,
              "maxLength": 12000
            }
          },
          "required": [
            "location",
            "element",
            "trigger",
            "behavior",
            "states"
          ],
          "additionalProperties": false
        }
      },
      "required": [
        "category",
        "title",
        "description",
        "sources",
        "tests"
      ],
      "additionalProperties": false
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "migrationId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "compatibility": {
      "default": "unknown",
      "type": "string",
      "enum": [
        "preserved",
        "changed",
        "conflicting",
        "unknown"
      ]
    },
    "impact": {
      "default": "unknown",
      "type": "string",
      "enum": [
        "implementation",
        "process",
        "outcome",
        "unknown"
      ]
    },
    "autoApprove": {
      "default": false,
      "type": "boolean"
    },
    "decisionIds": {
      "default": [],
      "maxItems": 30,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "explanation": {
      "type": "object",
      "properties": {
        "change": {
          "type": "string",
          "minLength": 1,
          "maxLength": 12000
        },
        "approvalReason": {
          "type": "string",
          "minLength": 1,
          "maxLength": 12000
        },
        "behavior": {
          "type": "string",
          "minLength": 1,
          "maxLength": 12000
        }
      },
      "required": [
        "change",
        "approvalReason",
        "behavior"
      ],
      "additionalProperties": false
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "action",
    "reason",
    "compatibility",
    "impact",
    "autoApprove",
    "decisionIds"
  ],
  "additionalProperties": false
}
```

## Revisar catálogo

Exclusivo da interface humana. Aprove/rejeite uma revisão exata sem comentário obrigatório, ou envie feedback com instruções de ajuste. Snapshots das fontes são atualizados automaticamente, sem aprovação. A ação antiga de refresh permanece compatível. Ajustes solicitados mantêm a implementação bloqueada até o agente revisar a proposta e receber outra decisão.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "action": {
      "type": "string",
      "enum": [
        "approve",
        "reject",
        "feedback",
        "refresh"
      ]
    },
    "reason": {
      "default": "",
      "type": "string",
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "id",
    "expectedRevision",
    "action",
    "reason"
  ],
  "additionalProperties": false
}
```

## Migrar catálogo

Inicia descrições em lotes retomáveis; candidatos varridos ainda precisam de revisão semântica.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "migrationId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "limit"
  ],
  "additionalProperties": false
}
```

## Consultar contexto

Lê contratos, trabalho ativo, receitas e orientações antes da implementação.

A resposta inclui uiLanguage (en ou pt-BR) e contentLanguageInstruction do projeto configurado pelo editor. Use esse idioma em cada novo texto da interface; preserve o histórico e os identificadores exatos de protocolo/código. Projetos independentes usam inglês por padrão, salvo configuração do editor em seu registro.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## Consultar entidade

Lê revisão atual ou imutável, página de filhos, job ou página de artefato.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "revision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "id",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Consultar histórico

Pagina auditoria; usa nextBefore como before para continuar.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "entityId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "before": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 40,
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "limit"
  ],
  "additionalProperties": false
}
```

## Alterar pedido

Cria ou revisa um pedido autorizado preservando a intenção original.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "action": {
      "type": "string",
      "enum": [
        "create",
        "revise",
        "cancel"
      ]
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "description": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "action"
  ],
  "additionalProperties": false
}
```

## Alterar especificação

Cria marcos/especificações, revisa/reabre/bloqueia/cancela ou solicita conclusão verificada.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "action": {
      "type": "string",
      "enum": [
        "milestone",
        "create",
        "revise",
        "reopen",
        "complete",
        "block",
        "cancel"
      ]
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "parentId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "description": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "criteria": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 2000
      }
    },
    "paths": {
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "maxLength": 2000
      }
    },
    "dependencies": {
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "action"
  ],
  "additionalProperties": false
}
```

## Dispensar um crit?rio

Cria ou revoga uma dispensa audit?vel sob o lease ativo da especifica??o. Uma dispensa n?o ? evid?ncia aprovada e s? serve para um requisito que n?o pode ser atendido ou verificado com os dados dispon?veis.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "action": {
      "default": "waive",
      "type": "string",
      "enum": [
        "waive",
        "revoke"
      ]
    },
    "criterionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "waiverId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "approvalId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "action",
    "criterionId",
    "reason"
  ],
  "additionalProperties": false
}
```

## Sincronizar branches de trabalho rastreado

L? ou sincroniza branches de pedidos/marcos, registra a prontid?o do agente para o HEAD exato ou integra um branch verificado. Pushes remotos usam fast-forward exato; merges exigem filhos conclu?dos, worktree limpo e prontid?o atual.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "action": {
      "type": "string",
      "enum": [
        "status",
        "sync",
        "ready",
        "merge"
      ]
    },
    "targetId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "headSha": {
      "type": "string",
      "pattern": "^[a-f0-9]{40,64}$"
    },
    "ready": {
      "type": "boolean"
    },
    "summary": {
      "type": "string",
      "maxLength": 4000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "action",
    "targetId"
  ],
  "additionalProperties": false
}
```

## Associar sessão

Registra sessão do agente; usa o nativeSessionId exato do hook ou o omite.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "nativeSessionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId"
  ],
  "additionalProperties": false
}
```

## Consultar uso

Lê modelos/tokens observados; contagens ausentes continuam indisponíveis.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "entityId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "provider": {
      "type": "string",
      "enum": [
        "codex",
        "claude",
        "bob"
      ]
    },
    "nativeSessionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Gerenciar lease

Obtém, renova ou libera o lease de implementação com uma sessão associada.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "action": {
      "type": "string",
      "enum": [
        "claim",
        "renew",
        "release"
      ]
    },
    "sessionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "action",
    "sessionId"
  ],
  "additionalProperties": false
}
```

## Registrar problema

Registra problema, impacto e resolução; bloqueios não resolvidos impedem a conclusão.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "observation": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "impact": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "resolution": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "status": {
      "type": "string",
      "enum": [
        "open",
        "resolved",
        "deferred"
      ]
    },
    "blocking": {
      "default": true,
      "type": "boolean"
    },
    "sources": {
      "default": [],
      "maxItems": 30,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "minLength": 1,
            "maxLength": 2000
          },
          "line": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "character": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "symbol": {
            "type": "string",
            "maxLength": 500
          }
        },
        "required": [
          "path"
        ],
        "additionalProperties": false
      }
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "title",
    "observation",
    "impact",
    "status",
    "blocking",
    "sources"
  ],
  "additionalProperties": false
}
```

## Registrar decisão

Registre impacto e motivo conciso da decisão. Substituições entre decisões de implementação têm revisão automática; conflitos de processo/resultado ou sem classificação exigem approvalId da proposta humana exata, com decisionIds e descrição substituta correspondentes, antes da implementação. Decisões anteriores preservam o conteúdo e os vínculos supersedes entre especificações.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "choice": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "rationale": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "alternatives": {
      "default": "None material",
      "type": "string",
      "maxLength": 12000
    },
    "consequences": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "supersedes": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "impact": {
      "default": "unknown",
      "type": "string",
      "enum": [
        "implementation",
        "process",
        "outcome",
        "unknown"
      ]
    },
    "approvalId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "sources": {
      "default": [],
      "maxItems": 30,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "minLength": 1,
            "maxLength": 2000
          },
          "line": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "character": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "symbol": {
            "type": "string",
            "maxLength": 500
          }
        },
        "required": [
          "path"
        ],
        "additionalProperties": false
      }
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "title",
    "choice",
    "rationale",
    "alternatives",
    "consequences",
    "impact",
    "sources"
  ],
  "additionalProperties": false
}
```

## Registrar evidência

Registra evidência externa/manual relatada, separada de verificações independentes.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "detail": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "criteria": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "result": {
      "type": "string",
      "enum": [
        "passed",
        "failed",
        "not_run"
      ]
    },
    "command": {
      "type": "string",
      "maxLength": 4000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "title",
    "detail",
    "criteria",
    "result"
  ],
  "additionalProperties": false
}
```

## Executar verificação

Executa receita configurada de forma independente e retorna um job para acompanhamento.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "recipeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "criteria": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "recipeId",
    "criteria"
  ],
  "additionalProperties": false
}
```

## Enviar resultado

Associe cada crit?rio uma ?nica vez ? evid?ncia aprovada atual ou a uma dispensa ativa. Dispensa n?o ? evid?ncia aprovada; pedidos conclu?dos com dispensas permanecem identificados.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "summary": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "issuesSummary": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "decisionsSummary": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "limitations": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "report": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "changelog": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2000
    },
    "catalog": {
      "type": "object",
      "properties": {
        "recordIds": {
          "maxItems": 200,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 160
          }
        },
        "explanation": {
          "type": "string",
          "minLength": 1,
          "maxLength": 12000
        }
      },
      "required": [
        "recordIds",
        "explanation"
      ],
      "additionalProperties": false
    },
    "criteria": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "criterionId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 160
          },
          "evidenceIds": {
            "default": [],
            "maxItems": 30,
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1,
              "maxLength": 160
            }
          },
          "waiverId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 160
          }
        },
        "required": [
          "criterionId",
          "evidenceIds"
        ],
        "additionalProperties": false
      }
    },
    "commits": {
      "default": [],
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "pattern": "^[a-f0-9]{40,64}$"
      }
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "expectedRevision",
    "summary",
    "issuesSummary",
    "decisionsSummary",
    "limitations",
    "report",
    "changelog",
    "criteria",
    "commits"
  ],
  "additionalProperties": false
}
```

## Buscar

Busca código e memória do projeto por recuperação lexical, semântica ou híbrida.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "query": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    },
    "mode": {
      "default": "hybrid",
      "type": "string",
      "enum": [
        "lexical",
        "semantic",
        "hybrid"
      ]
    },
    "limit": {
      "default": 5,
      "type": "integer",
      "minimum": 1,
      "maximum": 20
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "query",
    "mode",
    "limit"
  ],
  "additionalProperties": false
}
```

## Consultar contexto de código

Recupera contexto atual de código/tarefa ordenado com caminhos e orçamento limitado.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "query": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    },
    "paths": {
      "default": [],
      "maxItems": 20,
      "type": "array",
      "items": {
        "type": "string",
        "maxLength": 2000
      }
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "budgetTokens": {
      "default": 3000,
      "type": "integer",
      "minimum": 512,
      "maximum": 6000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "query",
    "paths",
    "budgetTokens"
  ],
  "additionalProperties": false
}
```

## Consultar arquitetura

Lê subsistemas, dependências, entradas e cobertura; refresh usa true por padrão.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "refresh": {
      "default": true,
      "type": "boolean"
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "refresh"
  ],
  "additionalProperties": false
}
```

## Consultar caminho

Explica um caminho indexado limitado entre duas raízes de código/registros.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "from": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2500
    },
    "to": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2500
    },
    "direction": {
      "default": "both",
      "type": "string",
      "enum": [
        "forward",
        "both"
      ]
    },
    "maxDepth": {
      "default": 6,
      "type": "integer",
      "minimum": 1,
      "maximum": 10
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "from",
    "to",
    "direction",
    "maxDepth"
  ],
  "additionalProperties": false
}
```

## Atualizar índice

Atualiza a projeção de código ou valida/importa dados opcionais Graphify.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "graphifyPath": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## Listar repositórios

Lista o projeto atual e suas referências isoladas somente leitura.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## Alterar referência

Registra ou desconecta uma referência local autorizada; preserva as fontes.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "action": {
      "type": "string",
      "enum": [
        "add",
        "remove"
      ]
    },
    "root": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2000
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 100
    },
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "action"
  ],
  "additionalProperties": false
}
```

## Alterar relação

Vincula registros ou locais de código com relação tipada e justificativa.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "from": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "to": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "source": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "minLength": 1,
          "maxLength": 2000
        },
        "line": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "character": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "symbol": {
          "type": "string",
          "maxLength": 500
        }
      },
      "required": [
        "path"
      ],
      "additionalProperties": false
    },
    "kind": {
      "type": "string",
      "enum": [
        "implements",
        "resolves",
        "validated_by",
        "related_to"
      ]
    },
    "rationale": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "from",
    "kind",
    "rationale"
  ],
  "additionalProperties": false
}
```

## Consultar impacto

Percorre relações de código/registros com direção, profundidade e tamanho limitados.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2500
    },
    "direction": {
      "default": "reverse",
      "type": "string",
      "enum": [
        "forward",
        "reverse",
        "both"
      ]
    },
    "depth": {
      "default": 5,
      "type": "integer",
      "minimum": 1,
      "maximum": 10
    },
    "limit": {
      "default": 50,
      "type": "integer",
      "minimum": 1,
      "maximum": 200
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "id",
    "direction",
    "depth",
    "limit"
  ],
  "additionalProperties": false
}
```

## Traçar fluxo

Traça chamadas/fluxo limitados a partir de símbolo ou posição.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "root": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "minLength": 1,
          "maxLength": 2000
        },
        "position": {
          "type": "object",
          "properties": {
            "line": {
              "type": "integer",
              "minimum": 0,
              "maximum": 9007199254740991
            },
            "character": {
              "type": "integer",
              "minimum": 0,
              "maximum": 9007199254740991
            }
          },
          "required": [
            "line",
            "character"
          ],
          "additionalProperties": false
        },
        "symbol": {
          "type": "string",
          "maxLength": 500
        },
        "start": {
          "type": "string",
          "enum": [
            "cursor",
            "function"
          ]
        }
      },
      "required": [
        "path"
      ],
      "additionalProperties": false
    },
    "view": {
      "default": "calls",
      "type": "string",
      "enum": [
        "calls",
        "flow"
      ]
    },
    "direction": {
      "default": "outgoing",
      "type": "string",
      "enum": [
        "outgoing",
        "incoming"
      ]
    },
    "limits": {
      "type": "object",
      "properties": {
        "callDepth": {
          "type": "integer",
          "minimum": 0,
          "maximum": 12
        },
        "nodes": {
          "type": "integer",
          "minimum": 5,
          "maximum": 500
        },
        "edges": {
          "type": "integer",
          "minimum": 5,
          "maximum": 1000
        },
        "targetsPerCall": {
          "type": "integer",
          "minimum": 1,
          "maximum": 30
        },
        "timeoutMs": {
          "type": "integer",
          "minimum": 100,
          "maximum": 10000
        }
      },
      "additionalProperties": false
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "root",
    "view",
    "direction"
  ],
  "additionalProperties": false
}
```

## Expandir fluxo

Pagina grafo armazenado ou expande fronteira validando o snapshot de código.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "graphId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "snapshotId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "nodeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 30,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "limits": {
      "type": "object",
      "properties": {
        "callDepth": {
          "type": "integer",
          "minimum": 0,
          "maximum": 12
        },
        "nodes": {
          "type": "integer",
          "minimum": 5,
          "maximum": 500
        },
        "edges": {
          "type": "integer",
          "minimum": 5,
          "maximum": 1000
        },
        "targetsPerCall": {
          "type": "integer",
          "minimum": 1,
          "maximum": 30
        },
        "timeoutMs": {
          "type": "integer",
          "minimum": 100,
          "maximum": 10000
        }
      },
      "additionalProperties": false
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "graphId",
    "snapshotId",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Exportar relatório

Exporta relatório, changelog de trabalho concluído ou JSON de um pedido por artefato.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "format": {
      "default": "report",
      "type": "string",
      "enum": [
        "report",
        "changelog",
        "json"
      ]
    },
    "requestId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "format",
    "requestId"
  ],
  "additionalProperties": false
}
```

## Consultar documentação de projeto

Consulte explicações bilíngues por texto/caminho/registro, atualização das fontes, guias incluídos ou job de runtime. A paginação permanece explícita.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "section": {
      "default": "overview",
      "type": "string",
      "enum": [
        "overview",
        "sections",
        "guidance",
        "job"
      ]
    },
    "query": {
      "default": "",
      "type": "string",
      "maxLength": 4000
    },
    "path": {
      "type": "string",
      "maxLength": 2000
    },
    "recordId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "pageId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "sectionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "resource": {
      "type": "string",
      "maxLength": 2000
    },
    "jobId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "locale": {
      "default": "en",
      "type": "string",
      "enum": [
        "en",
        "pt-BR"
      ]
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 10,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "section",
    "query",
    "locale",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Executar operações de documentação incluídas

Enfileire operações de documentação sob demanda; mutações exigem lease e publicar no Pages exige autorização explícita e publish=true. Consulte o job durável e inspecione seu resultado.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "action": {
      "type": "string",
      "enum": [
        "map",
        "init",
        "validate",
        "build",
        "integrations",
        "migrate",
        "readme",
        "pages_plan",
        "pages_publish",
        "pages_status"
      ]
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "kind": {
      "type": "string",
      "enum": [
        "application",
        "library",
        "plugin"
      ]
    },
    "sourceRoots": {
      "minItems": 1,
      "maxItems": 30,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 2000
      }
    },
    "apply": {
      "default": false,
      "type": "boolean"
    },
    "siteUrl": {
      "type": "string",
      "maxLength": 2000
    },
    "remote": {
      "type": "string",
      "maxLength": 300
    },
    "publish": {
      "default": false,
      "type": "boolean"
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 100,
      "type": "integer",
      "minimum": 1,
      "maximum": 1000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "action",
    "apply",
    "publish",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Associar uma explicação revisada

Registre após revisão uma associação observada a registros locais vinculada a hashes de origem, preservando revisões/histórico; isso não aprova requisitos.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "pageId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "sectionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "corpusFingerprint": {
      "type": "string",
      "minLength": 64,
      "maxLength": 64
    },
    "recordIds": {
      "maxItems": 30,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "pageId",
    "sectionId",
    "corpusFingerprint",
    "recordIds",
    "reason"
  ],
  "additionalProperties": false
}
```

## Consultar uso do disco

Consulte o espaço livre e os tamanhos lógicos dos arquivos em caminhos comuns de saída e pastas do projeto com prefixo de ponto. Caminhos opcionais relativos ao workspace delimitam a varredura. A ferramenta sinaliza medições parciais e ignora metadados do Git, diretórios vinculados e repositórios aninhados. Confirme a finalidade da pasta antes de usar as medições para planejar a limpeza.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "paths": {
      "minItems": 1,
      "maxItems": 12,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 240
      }
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## Consultar fila de solicitações

Liste até 30 solicitações do projeto selecionado, com seus estados de preparação e IDs. As entradas prontas podem ser assumidas na transição entre trabalhos.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## Assumir a próxima solicitação pronta

Use o ID da primeira entrada pronta após concluir o trabalho e as revisões. A ferramenta cria uma solicitação rastreada a partir do texto original e do rascunho independente. Repetir uma retirada já concluída devolve a mesma solicitação.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "id"
  ],
  "additionalProperties": false
}
```

## Enfileirar uma solicitação independente

Durante a implementação de uma especificação rastreada, use a concessão atual e um novo ID de operação para enfileirar uma solicitação claramente independente. Envie o texto original. Mantenha orientações relacionadas e mensagens com $priority na conversa atual. Depois de salvar, continue o trabalho em andamento.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "prompt": {
      "type": "string",
      "minLength": 1,
      "maxLength": 6000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "prompt"
  ],
  "additionalProperties": false
}
```

## Consultar contexto opcional do Lattix

Consulte os metadados do projeto correspondente e até 40 observações de dependências da pasta exata do Contextory por meio do editor confiável. O status indica se a integração está conectada, sem correspondência, sem suporte ou indisponível. Resultados parciais identificam cobertura limitada.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## lattix_dependency_graph_get

Contrato compartilhado para lattix_dependency_graph_get. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## contextory_worktree_get

Contrato compartilhado para contextory_worktree_get. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## contextory_worktree_change

Contrato compartilhado para contextory_worktree_change. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "associate",
        "session",
        "end-session",
        "protect",
        "retain"
      ]
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "recordId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "sessionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "protected": {
      "type": "boolean"
    },
    "reason": {
      "type": "string",
      "maxLength": 4000
    },
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "action",
    "worktreeId",
    "operationId"
  ],
  "additionalProperties": false
}
```

## contextory_cleanup_plan

Contrato compartilhado para contextory_cleanup_plan. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "paths": {
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 1000
      }
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## contextory_cleanup_change

Contrato compartilhado para contextory_cleanup_change. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "get",
        "apply"
      ]
    },
    "planId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "selected": {
      "maxItems": 1000,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "authorization": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "action",
    "planId"
  ],
  "additionalProperties": false
}
```

## contextory_release_integrations_get

Contrato compartilhado para contextory_release_integrations_get. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## contextory_release_integrations_change

Contrato compartilhado para contextory_release_integrations_change. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "fingerprint": {
      "type": "string",
      "minLength": 64,
      "maxLength": 64
    },
    "expectedHead": {
      "type": "string",
      "pattern": "^[a-f0-9]{40,64}$"
    },
    "worktreeIds": {
      "minItems": 1,
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "authorization": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    },
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "fingerprint",
    "expectedHead",
    "worktreeIds",
    "authorization",
    "operationId"
  ],
  "additionalProperties": false
}
```

## lattix_projects_list

Contrato compartilhado para lattix_projects_list. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "query": {
      "type": "string",
      "maxLength": 4000
    },
    "offset": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## lattix_project_get

Contrato compartilhado para lattix_project_get. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "projectId"
  ],
  "additionalProperties": false
}
```

## lattix_metadata_preview

Contrato compartilhado para lattix_metadata_preview. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "metadata": {},
    "evidence": {
      "maxItems": 40,
      "type": "array",
      "items": {
        "type": "string",
        "maxLength": 500
      }
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "projectId",
    "metadata"
  ],
  "additionalProperties": false
}
```

## lattix_dependencies_list

Contrato compartilhado para lattix_dependencies_list. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## lattix_change_context_get

Contrato compartilhado para lattix_change_context_get. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "relationshipId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "relationshipId"
  ],
  "additionalProperties": false
}
```

## lattix_operation_plan

Contrato compartilhado para lattix_operation_plan. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "kind": {
      "type": "string",
      "enum": [
        "edit",
        "place",
        "add",
        "create",
        "saveMetadata",
        "dependency"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "providerId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "targetId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "groupId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "metadata": {},
    "location": {
      "type": "string",
      "maxLength": 4096
    },
    "sourceIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "version": {
      "type": "string",
      "maxLength": 100
    },
    "interpreter": {
      "type": "string",
      "maxLength": 4096
    },
    "destination": {
      "type": "string",
      "maxLength": 4096
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "kind"
  ],
  "additionalProperties": false
}
```

## lattix_operation_apply

Contrato compartilhado para lattix_operation_apply. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "planId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "planId"
  ],
  "additionalProperties": false
}
```

## lattix_operation_get

Contrato compartilhado para lattix_operation_get. Consulte o schema anunciado abaixo e as orientações de escopo, prévia, autorização e limitações nas páginas de coleção e manutenção. As identidades de coleção e serviço são distintas.

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "planId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "planId"
  ],
  "additionalProperties": false
}
```

## contextory_check_skip

contextory_check_skip

Schema de entrada anunciado

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "recipeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "criteria": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "recipeId",
    "criteria",
    "reason"
  ],
  "additionalProperties": false
}
```

## Módulos, classes, métodos e funções

### scripts/documentation/build.py:1 — <module>

Assinatura e localização

```python
scripts/documentation/build.py
```

Gera os guias com o runtime e os layouts padrão da skill de documentação.

### scripts/documentation/build.py:26 — Links

Assinatura e localização

```python
class Links(HTMLParser)
```

Coleta destinos locais e âncoras para verificar o HTML gerado.

### scripts/documentation/build.py:32 — Links.__init__

Assinatura e localização

```python
__init__(self)
```

Inicia coleções por página.

### scripts/documentation/build.py:38 — Links.handle_starttag

Assinatura e localização

```python
handle_starttag(self, tag, attrs)
```

Registra links e IDs sem executar scripts.

### scripts/documentation/build.py:50 — write_managed

Assinatura e localização

```python
write_managed(site, relative, content)
```

Grava um artefato dentro do site e devolve seu hash de bytes.

### scripts/documentation/build.py:62 — verify_vendor

Assinatura e localização

```python
verify_vendor()
```

Recusa alterações no runtime e nos layouts padrão copiados da skill.

### scripts/documentation/build.py:73 — root_landing

Assinatura e localização

```python
root_landing(name)
```

Encaminhar a raiz do site para o guia padrão sem oferecer uma escolha de idioma.

### scripts/documentation/build.py:91 — compatibility

Assinatura e localização

```python
compatibility()
```

Preserva URLs e arquivos legados sem alterar o shell Carbon padrão.

### scripts/documentation/build.py:140 — check_links

Assinatura e localização

```python
check_links()
```

Confere páginas, imagens, exports e âncoras locais com o site já gerado.

### scripts/documentation/build.py:171 — export_markdown

Assinatura e localização

```python
export_markdown()
```

Atualiza apenas guias explicitamente gerenciados e preserva os originais no arquivo.

### scripts/documentation/build.py:186 — export_markdown.repository_link

Assinatura e localização

```python
repository_link(match)
```

Ajusta links do export para o caminho do guia no repositório.

### scripts/documentation/build.py:214 — consumer_bundle

Assinatura e localização

```python
consumer_bundle()
```

Gera o bundle de consulta e inclui a licença MIT do runtime distribuído.

### scripts/documentation/build.py:222 — consumer_bundle.consumer_path

Assinatura e localização

```python
consumer_path(root, relative)
```

Encaminha o corpus legado ao site selecionado e verificado.

### scripts/documentation/build.py:252 — main

Assinatura e localização

```python
main()
```

Executa mapa/validação/build/export/preview sem publicar nem aprovar fontes.

## Fontes

- src/contracts/tools.ts
- src/service/application.ts
- src/service/server.ts
- src/i18n/index.ts
- src/i18n/pt-BR.json
- package.nls.json
- package.nls.pt-br.json
- src/extension.ts
- src/webview/document.ts
- src/hooks/launcher.ts
- tests/core/i18n.test.ts
- tests/integration/i18n.test.ts
- tests/ui/i18n.spec.ts
- src/core/intake.ts
- src/editor/intake.ts
- src/webview/intake.ts
- tests/integration/intake.test.ts
- tests/ui/agent-runs.spec.ts
- src/service/lattix.ts
- tests/integration/lattix.test.ts
- src/contracts/project-tools.ts

