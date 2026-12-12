# Referência da API MCP

## Leia o contrato anunciado

O Contextory 0.19.3 define 48 ferramentas. Os exemplos de schemas Zod abaixo foram extraídos do código-fonte salvo pelo analisador TypeScript sem executar a aplicação. Eles preservam campos obrigatórios e opcionais, valores padrão e intervalos. A resposta de tools/list do MCP em execução é a referência para a versão instalada. A execução de contextory_catalog_review é reservada à interface humana, mesmo quando seu contrato está visível.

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

Schema de entrada ? src/contracts/tools.ts:127

```typescript
z.object({
      operationId,
      provider: z.enum(["codex", "claude", "bob"]),
    })
```

## Consultar workspace

Descobre identidades de projetos/workspaces e estado opcional de pedidos coordenados.

Schema de entrada ? src/contracts/tools.ts:135

```typescript
z.object({ groupId: id.optional() })
```

## Criar pedido entre projetos

Cria pedidos locais vinculados nos projetos escolhidos com recuperação de criação parcial.

Schema de entrada ? src/contracts/tools.ts:140

```typescript
z.object({
      operationId,
      projectIds: z.array(id).min(2).max(16),
      title: z.string().trim().min(1).max(300),
      description: text,
    })
```

## Consultar versões

Lê estado global de versões, commits e registros semânticos com paginação independente.

O horário da tag corresponde à data do anotador; o horário de publicação só é registrado depois que a tag remota exata é verificada. Não invente horários históricos ausentes.

Schema de entrada ? src/contracts/tools.ts:150

```typescript
z.object({
      releaseId: id.optional(),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(20),
    })
```

## Preparar release

Prepara um plano de release sem editar fontes; dispensa lease de especificação.

Antes de preparar, atualize a documentação Lattix relevante, as instruções da versão atual para instalação e download e todos os arquivos de versão, release, pacote e documentação gerada afetados. Se não existir uma página Lattix no repositório, crie docs/lattix.md e inclua um link mesmo sem a integração instalada. releaseNotes é obrigatório: escreva notas em linguagem natural a partir dos commits exatos incluídos e mantenha hashes, branches e inventários de commits nos metadados.

Schema de entrada ? src/contracts/tools.ts:159

```typescript
z.object({
      operationId,
      bump: z.enum(["auto", "patch", "minor", "major"]).default("auto"),
      releaseNotes: z.string().trim().min(40).max(12000),
      version: z.string().max(100).optional(),
    })
```

## Alterar release

Aplica, publica, recupera ou cancela um plano autorizado usando a revisão atual.

Schema de entrada ? src/contracts/tools.ts:168

```typescript
z.object({
      operationId,
      id,
      expectedRevision: z.number().int().positive(),
      action: z.enum(["apply", "publish", "recover", "cancel"]),
    })
```

## Reconciliar histórico do release

Reconcilia um registro tagged/published apenas após validar o objeto da tag anotada e o commit esperados na tag local e no remoto de push configurado. Acrescenta uma revisão auditada e não escreve refs Git.

Schema de entrada · src/contracts/tools.ts:178

```typescript
z.object({
      operationId,
      id,
      expectedRevision: z.number().int().positive(),
      expectedTagObject: z.string().regex(/^[a-f0-9]{40,64}$/),
      expectedCommit: z.string().regex(/^[a-f0-9]{40,64}$/),
      reason: text.trim().min(1),
    })
```

## Exportar projeto

Pagina dados armazenados para documentação preservando sequência, snapshots e proveniência.

Schema de entrada ? src/contracts/tools.ts:178

```typescript
z.object({
      section: z
        .enum([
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
          "artifacts",
        ])
        .default("overview"),
      entityId: id.optional(),
      artifact: z.string().min(1).max(200).optional(),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(20),
    })
```

## Consultar catálogo

Lê definições, propostas pendentes, atualização das fontes e inventário opcional.

Schema de entrada ? src/contracts/tools.ts:204

```typescript
z.object({
      category: category.optional(),
      path: z.string().max(2000).optional(),
      query: z.string().max(4000).optional(),
      inventory: z.boolean().default(false),
      pendingOnly: z.boolean().default(false),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(20),
    })
```

## Alterar catálogo

Manutenção compatível dispensa nova decisão humana. Agentes também podem aprovar automaticamente conflitos de implementação, registrando avaliação do conflito, motivo, fontes/testes e validação. Conflitos com regras de processo ou resultados, mudanças em comportamento aprovado, aposentadorias e conflitos incertos exigem revisão humana antes da implementação. Observações novas têm revisão inicial opcional e não geram alertas de aprovação obrigatória.

Schema de entrada ? src/contracts/tools.ts:217

```typescript
z.object({
      operationId,
      ...lease,
      action: z.enum(["create", "revise", "retire"]),
      id: id.optional(),
      expectedRevision,
      content: catalogContent.optional(),
      reason: text.trim().min(1),
      migrationId: id.optional(),
      compatibility: z
        .enum(["preserved", "changed", "conflicting", "unknown"])
        .default("unknown"),
      impact: z
        .enum(["implementation", "process", "outcome", "unknown"])
        .default("unknown"),
      autoApprove: z.boolean().default(false),
      decisionIds: z.array(id).max(30).default([]),
      explanation: z
        .object({
          change: text.trim().min(1),
          approvalReason: text.trim().min(1),
          behavior: text.trim().min(1),
        })
        .optional(),
    })
```

## Revisar catálogo

Exclusivo da interface humana. Aprove/rejeite uma revisão exata sem comentário obrigatório, ou envie feedback com instruções de ajuste. Snapshots das fontes são atualizados automaticamente, sem aprovação. A ação antiga de refresh permanece compatível. Ajustes solicitados mantêm a implementação bloqueada até o agente revisar a proposta e receber outra decisão.

Schema de entrada ? src/contracts/tools.ts:246

```typescript
z
      .object({
        operationId,
        id,
        expectedRevision: z.number().int().positive(),
        action: z.enum(["approve", "reject", "feedback", "refresh"]),
        reason: z.string().max(12000).trim().default(""),
      })
      .refine((p) => p.action !== "feedback" || p.reason.length > 0, {
        message: "Describe the update you want the agent to make.",
        path: ["reason"],
      })
```

## Migrar catálogo

Inicia descrições em lotes retomáveis; candidatos varridos ainda precisam de revisão semântica.

Schema de entrada ? src/contracts/tools.ts:262

```typescript
z.object({
      operationId,
      ...lease,
      migrationId: id.optional(),
      limit: z.number().int().min(1).max(50).default(20),
    })
```

## Consultar contexto

Lê contratos, trabalho ativo, receitas e orientações antes da implementação.

Schema de entrada ? src/contracts/tools.ts:272

```typescript
z.object({ specId: id.optional() })
```

A resposta inclui uiLanguage (en ou pt-BR) e contentLanguageInstruction do projeto configurado pelo editor. Use esse idioma em cada novo texto da interface; preserve o histórico e os identificadores exatos de protocolo/código. Projetos independentes usam inglês por padrão, salvo configuração do editor em seu registro.

## Consultar entidade

Lê revisão atual ou imutável, página de filhos, job ou página de artefato.

Schema de entrada ? src/contracts/tools.ts:277

```typescript
z.object({
      id,
      revision: z.number().int().positive().optional(),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(20),
    })
```

## Consultar histórico

Pagina auditoria; usa nextBefore como before para continuar.

Schema de entrada ? src/contracts/tools.ts:287

```typescript
z.object({
      entityId: id.optional(),
      before: z.number().int().positive().optional(),
      limit: z.number().int().min(1).max(100).default(40),
    })
```

## Alterar pedido

Cria ou revisa um pedido autorizado preservando a intenção original.

Schema de entrada ? src/contracts/tools.ts:296

```typescript
z
      .object({
        operationId,
        action: z.enum(["create", "revise", "cancel"]),
        id: id.optional(),
        expectedRevision,
        title: z.string().min(1).max(300).optional(),
        description: text.optional(),
        reason: text.optional(),
      })
      .superRefine((p, ctx) => {
        if (p.action !== "cancel" && (!p.title || !p.description))
          ctx.addIssue({
            code: "custom",
            message: "Create and revise need a title and description.",
          });
        if (p.action !== "create" && (!p.id || !p.expectedRevision))
          ctx.addIssue({
            code: "custom",
            message: "Revision and cancellation need id and expectedRevision.",
          });
        if (p.action !== "create" && !p.reason)
          ctx.addIssue({
            code: "custom",
            message: "Revision and cancellation need an audit reason.",
          });
      })
```

## Alterar especificação

Cria marcos/especificações, revisa/reabre/bloqueia/cancela ou solicita conclusão verificada.

Schema de entrada ? src/contracts/tools.ts:327

```typescript
z.object({
      operationId,
      action: z.enum([
        "milestone",
        "create",
        "revise",
        "reopen",
        "complete",
        "block",
        "cancel",
      ]),
      id: id.optional(),
      parentId: id.optional(),
      expectedRevision,
      title: z.string().min(1).max(300).optional(),
      description: text.optional(),
      criteria: z.array(z.string().min(1).max(2000)).min(1).max(50).optional(),
      paths: z.array(z.string().max(2000)).max(100).optional(),
      dependencies: z.array(id).max(50).optional(),
      reason: text.optional(),
    })
```

## Dispensar um crit?rio

Cria ou revoga uma dispensa audit?vel sob o lease ativo da especifica??o. Uma dispensa n?o ? evid?ncia aprovada e s? serve para um requisito que n?o pode ser atendido ou verificado com os dados dispon?veis.

Schema de entrada ? src/contracts/tools.ts:352

```typescript
z
      .object({
        operationId,
        ...lease,
        action: z.enum(["waive", "revoke"]).default("waive"),
        criterionId: id,
        waiverId: id.optional(),
        reason: text,
        approvalId: id.optional(),
      })
      .superRefine((p, ctx) => {
        if (p.action === "revoke" && !p.waiverId)
          ctx.addIssue({
            code: "custom",
            message: "Revoking a waiver needs its waiverId.",
            path: ["waiverId"],
          });
        if (p.action === "waive" && p.waiverId)
          ctx.addIssue({
            code: "custom",
            message: "Create a new waiver without waiverId.",
            path: ["waiverId"],
          });
      })
```

## Sincronizar branches de trabalho rastreado

L? ou sincroniza branches de pedidos/marcos, registra a prontid?o do agente para o HEAD exato ou integra um branch verificado. Pushes remotos usam fast-forward exato; merges exigem filhos conclu?dos, worktree limpo e prontid?o atual.

Schema de entrada ? src/contracts/tools.ts:380

```typescript
z
      .object({
        operationId,
        action: z.enum(["status", "sync", "ready", "merge"]),
        targetId: id,
        expectedRevision,
        headSha: z
          .string()
          .regex(/^[a-f0-9]{40,64}$/)
          .optional(),
        ready: z.boolean().optional(),
        summary: z.string().max(4000).trim().optional(),
      })
      .superRefine((p, ctx) => {
        if (p.action === "ready") {
          if (
            !p.expectedRevision ||
            !p.headSha ||
            p.ready === undefined ||
            !p.summary
          )
            ctx.addIssue({
              code: "custom",
              message:
                "Readiness needs expectedRevision, exact headSha, ready, and a summary.",
            });
        }
        if (p.action === "merge" && (!p.expectedRevision || !p.headSha))
          ctx.addIssue({
            code: "custom",
            message:
              "Merge needs expectedRevision and the headSha that received readiness.",
          });
      })
```

## Associar sessão

Registra sessão do agente; usa o nativeSessionId exato do hook ou o omite.

Schema de entrada ? src/contracts/tools.ts:418

```typescript
z.object({ operationId, nativeSessionId: id.optional() })
```

## Consultar uso

Lê modelos/tokens observados; contagens ausentes continuam indisponíveis.

Schema de entrada ? src/contracts/tools.ts:423

```typescript
z.object({
      entityId: id.optional(),
      provider: z.enum(["codex", "claude", "bob"]).optional(),
      nativeSessionId: z.string().min(1).max(200).optional(),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(20),
    })
```

## Gerenciar lease

Obtém, renova ou libera o lease de implementação com uma sessão associada.

Schema de entrada ? src/contracts/tools.ts:434

```typescript
z.object({
      operationId,
      specId: id,
      expectedRevision,
      action: z.enum(["claim", "renew", "release"]),
      sessionId: id,
      leaseId: id.optional(),
    })
```

## Registrar problema

Registra problema, impacto e resolução; bloqueios não resolvidos impedem a conclusão.

Schema de entrada ? src/contracts/tools.ts:446

```typescript
z.object({
      operationId,
      ...lease,
      id: id.optional(),
      expectedRevision,
      title: z.string().min(1).max(300),
      observation: text,
      impact: text,
      resolution: text.optional(),
      status: z.enum(["open", "resolved", "deferred"]),
      blocking: z.boolean().default(true),
      sources: z.array(source).max(30).default([]),
    })
```

## Registrar decisão

Registre impacto e motivo conciso da decisão. Substituições entre decisões de implementação têm revisão automática; conflitos de processo/resultado ou sem classificação exigem approvalId da proposta humana exata, com decisionIds e descrição substituta correspondentes, antes da implementação. Decisões anteriores preservam o conteúdo e os vínculos supersedes entre especificações.

Schema de entrada ? src/contracts/tools.ts:463

```typescript
z.object({
      operationId,
      ...lease,
      title: z.string().min(1).max(300),
      choice: text,
      rationale: text,
      alternatives: z.string().max(12000).default("None material"),
      consequences: text,
      supersedes: id.optional(),
      impact: z
        .enum(["implementation", "process", "outcome", "unknown"])
        .default("unknown"),
      approvalId: id.optional(),
      sources: z.array(source).max(30).default([]),
    })
```

## Registrar evidência

Registra evidência externa/manual relatada, separada de verificações independentes.

Schema de entrada ? src/contracts/tools.ts:482

```typescript
z.object({
      operationId,
      ...lease,
      title: z.string().min(1).max(300),
      detail: text,
      criteria: z.array(id).min(1).max(50),
      result: z.enum(["passed", "failed", "not_run"]),
      command: z.string().max(4000).optional(),
    })
```

## Executar verificação

Executa receita configurada de forma independente e retorna um job para acompanhamento.

Schema de entrada ? src/contracts/tools.ts:495

```typescript
z.object({
      operationId,
      ...lease,
      recipeId: id,
      criteria: z.array(id).min(1).max(50),
    })
```

## Enviar resultado

Associe cada crit?rio uma ?nica vez ? evid?ncia aprovada atual ou a uma dispensa ativa. Dispensa n?o ? evid?ncia aprovada; pedidos conclu?dos com dispensas permanecem identificados.

Schema de entrada ? src/contracts/tools.ts:505

```typescript
z.object({
      operationId,
      ...lease,
      expectedRevision: z.number().int().positive(),
      summary: text,
      issuesSummary: text,
      decisionsSummary: text,
      limitations: text,
      report: text,
      changelog: z.string().min(1).max(2000),
      catalog: z
        .object({ recordIds: z.array(id).max(200), explanation: text })
        .optional(),
      criteria: z
        .array(
          z
            .object({
              criterionId: id,
              evidenceIds: z.array(id).max(30).default([]),
              waiverId: id.optional(),
            })
            .superRefine((p, ctx) => {
              if (p.evidenceIds.length > 0 === Boolean(p.waiverId))
                ctx.addIssue({
                  code: "custom",
                  message:
                    "Map a criterion to passing evidence or one waiver, exactly once.",
                });
            }),
        )
        .min(1)
        .max(50),
      commits: z
        .array(z.string().regex(/^[a-f0-9]{40,64}$/))
        .max(100)
        .default([]),
    })
```

## Buscar

Busca código e memória do projeto por recuperação lexical, semântica ou híbrida.

Schema de entrada ? src/contracts/tools.ts:546

```typescript
z.object({
      codebaseId: id.optional(),
      query: z.string().min(1).max(4000),
      mode: z.enum(["lexical", "semantic", "hybrid"]).default("hybrid"),
      limit: z.number().int().min(1).max(20).default(5),
    })
```

## Consultar contexto de código

Recupera contexto atual de código/tarefa ordenado com caminhos e orçamento limitado.

Schema de entrada ? src/contracts/tools.ts:556

```typescript
z.object({
      codebaseId: id.optional(),
      query: z.string().min(1).max(4000),
      paths: z.array(z.string().max(2000)).max(20).default([]),
      specId: id.optional(),
      budgetTokens: z.number().int().min(512).max(6000).default(3000),
    })
```

## Consultar arquitetura

Lê subsistemas, dependências, entradas e cobertura; refresh usa true por padrão.

Schema de entrada ? src/contracts/tools.ts:567

```typescript
z.object({
      codebaseId: id.optional(),
      refresh: z.boolean().default(true),
    })
```

## Consultar caminho

Explica um caminho indexado limitado entre duas raízes de código/registros.

Schema de entrada ? src/contracts/tools.ts:575

```typescript
z.object({
      codebaseId: id.optional(),
      from: z.string().min(1).max(2500),
      to: z.string().min(1).max(2500),
      direction: z.enum(["forward", "both"]).default("both"),
      maxDepth: z.number().int().min(1).max(10).default(6),
    })
```

## Atualizar índice

Atualiza a projeção de código ou valida/importa dados opcionais Graphify.

Schema de entrada ? src/contracts/tools.ts:586

```typescript
z.object({
      codebaseId: id.optional(),
      graphifyPath: z.string().min(1).max(2000).optional(),
    })
```

## Listar repositórios

Lista o projeto atual e suas referências isoladas somente leitura.

Schema de entrada ? src/contracts/tools.ts:594

```typescript
z.object({})
```

## Alterar referência

Registra ou desconecta uma referência local autorizada; preserva as fontes.

Schema de entrada ? src/contracts/tools.ts:599

```typescript
z
      .object({
        operationId,
        action: z.enum(["add", "remove"]),
        root: z.string().min(1).max(2000).optional(),
        name: z.string().trim().min(1).max(100).optional(),
        codebaseId: id.optional(),
      })
      .refine(
        (p) => (p.action === "add" ? Boolean(p.root) : Boolean(p.codebaseId)),
        "Add requires root; remove requires codebaseId.",
      )
```

## Alterar relação

Vincula registros ou locais de código com relação tipada e justificativa.

Schema de entrada ? src/contracts/tools.ts:615

```typescript
z.object({
      operationId,
      from: id,
      to: id.optional(),
      source: source.optional(),
      kind: z.enum(["implements", "resolves", "validated_by", "related_to"]),
      rationale: text,
    })
```

## Consultar impacto

Percorre relações de código/registros com direção, profundidade e tamanho limitados.

Schema de entrada ? src/contracts/tools.ts:627

```typescript
z.object({
      codebaseId: id.optional(),
      id: z.string().min(1).max(2500),
      direction: z.enum(["forward", "reverse", "both"]).default("reverse"),
      depth: z.number().int().min(1).max(10).default(5),
      limit: z.number().int().min(1).max(200).default(50),
    })
```

## Traçar fluxo

Traça chamadas/fluxo limitados a partir de símbolo ou posição.

Schema de entrada ? src/contracts/tools.ts:638

```typescript
z.object({
      codebaseId: id.optional(),
      root: z.object({
        path: z.string().min(1).max(2000),
        position: z
          .object({
            line: z.number().int().nonnegative(),
            character: z.number().int().nonnegative(),
          })
          .optional(),
        symbol: z.string().max(500).optional(),
        start: z.enum(["cursor", "function"]).optional(),
      }),
      view: z.enum(["calls", "flow"]).default("calls"),
      direction: z.enum(["outgoing", "incoming"]).default("outgoing"),
      limits,
    })
```

## Expandir fluxo

Pagina grafo armazenado ou expande fronteira validando o snapshot de código.

Schema de entrada ? src/contracts/tools.ts:659

```typescript
z.object({
      codebaseId: id.optional(),
      graphId: id,
      snapshotId: id,
      nodeId: id.optional(),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(30),
      limits,
    })
```

## Exportar relatório

Exporta relatório, changelog de trabalho concluído ou JSON de um pedido por artefato.

Schema de entrada ? src/contracts/tools.ts:672

```typescript
z.object({
      format: z.enum(["report", "changelog", "json"]).default("report"),
      requestId: id,
    })
```

## Consultar documentação de projeto

Consulte explicações bilíngues por texto/caminho/registro, atualização das fontes, guias incluídos ou job de runtime. A paginação permanece explícita.

Schema de entrada ? src/contracts/tools.ts:61

```typescript
z.object({
      section: z
        .enum(["overview", "sections", "guidance", "job"])
        .default("overview"),
      query: z.string().max(4000).default(""),
      path: z.string().max(2000).optional(),
      recordId: id.optional(),
      pageId: id.optional(),
      sectionId: id.optional(),
      resource: z.string().max(2000).optional(),
      jobId: id.optional(),
      locale: z.enum(["en", "pt-BR"]).default("en"),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(10),
    })
```

## Executar operações de documentação incluídas

Enfileire operações de documentação sob demanda; mutações exigem lease e publicar no Pages exige autorização explícita e publish=true. Consulte o job durável e inspecione seu resultado.

Schema de entrada ? src/contracts/tools.ts:80

```typescript
z.object({
      operationId,
      action: z.enum([
        "map",
        "init",
        "validate",
        "build",
        "integrations",
        "migrate",
        "readme",
        "pages_plan",
        "pages_publish",
        "pages_status",
      ]),
      specId: id.optional(),
      leaseId: id.optional(),
      name: z.string().trim().min(1).max(300).optional(),
      kind: z.enum(["application", "library", "plugin"]).optional(),
      sourceRoots: z
        .array(z.string().min(1).max(2000))
        .min(1)
        .max(30)
        .optional(),
      apply: z.boolean().default(false),
      siteUrl: z.string().max(2000).optional(),
      remote: z.string().max(300).optional(),
      publish: z.boolean().default(false),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(1000).default(100),
    })
```

## Associar uma explicação revisada

Registre após revisão uma associação observada a registros locais vinculada a hashes de origem, preservando revisões/histórico; isso não aprova requisitos.

Schema de entrada ? src/contracts/tools.ts:114

```typescript
z.object({
      operationId,
      ...lease,
      pageId: id,
      sectionId: id,
      corpusFingerprint: z.string().length(64),
      recordIds: z.array(id).max(30),
      reason: text,
    })
```

## Consultar uso do disco

Consulte o espaço livre e os tamanhos lógicos dos arquivos em caminhos comuns de saída e pastas do projeto com prefixo de ponto. Caminhos opcionais relativos ao workspace delimitam a varredura. A ferramenta sinaliza medições parciais e ignora metadados do Git, diretórios vinculados e repositórios aninhados. Confirme a finalidade da pasta antes de usar as medições para planejar a limpeza.

Schema de entrada · src/contracts/tools.ts:680

```typescript
z.object({
      paths: z.array(z.string().min(1).max(240)).min(1).max(12).optional(),
    })
```

## Consultar fila de solicitações

Liste até 30 solicitações do projeto selecionado, com seus estados de preparação e IDs. As entradas prontas podem ser assumidas na transição entre trabalhos.

Schema de entrada · src/contracts/tools.ts:687

```typescript
z.object({})
```

## Assumir a próxima solicitação pronta

Use o ID da primeira entrada pronta após concluir o trabalho e as revisões. A ferramenta cria uma solicitação rastreada a partir do texto original e do rascunho independente. Repetir uma retirada já concluída devolve a mesma solicitação.

Schema de entrada · src/contracts/tools.ts:692

```typescript
z.object({ id })
```

## Enfileirar uma solicitação independente

Durante a implementação de uma especificação rastreada, use a concessão atual e um novo ID de operação para enfileirar uma solicitação claramente independente. Envie o texto original. Mantenha orientações relacionadas e mensagens com $priority na conversa atual. Depois de salvar, continue o trabalho em andamento.

Schema de entrada · src/contracts/tools.ts:697

```typescript
z.object({
      operationId,
      ...lease,
      prompt: z.string().trim().min(1).max(maxRequestPrompt),
    })
```

## Consultar contexto opcional do Lattix

Consulte os metadados do projeto correspondente e até 40 observações de dependências da pasta exata do Contextory por meio do editor confiável. O status indica se a integração está conectada, sem correspondência, sem suporte ou indisponível. Resultados parciais identificam cobertura limitada.

Schema de entrada · src/contracts/tools.ts:706

```typescript
z.object({})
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

### scripts/documentation/build.py:128 — check_links

Assinatura e localização

```python
check_links()
```

Confere páginas, imagens, exports e âncoras locais com o site já gerado.

### scripts/documentation/build.py:159 — export_markdown

Assinatura e localização

```python
export_markdown()
```

Atualiza apenas guias explicitamente gerenciados e preserva os originais no arquivo.

### scripts/documentation/build.py:174 — export_markdown.repository_link

Assinatura e localização

```python
repository_link(match)
```

Ajusta links do export para o caminho do guia no repositório.

### scripts/documentation/build.py:202 — consumer_bundle

Assinatura e localização

```python
consumer_bundle()
```

Gera o bundle de consulta e inclui a licença MIT do runtime distribuído.

### scripts/documentation/build.py:225 — main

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

