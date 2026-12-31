# Contextory + Lattix: um espaço de trabalho por projeto

> Estado da implementação: as fontes agora implementam coleção compartilhada, limpeza, worktrees/sessões, integração de versões e grafo de dependências em SPEC-b6b295e0. Este documento preserva o desenho histórico. O comportamento atual está no corpus bilíngue; evidências são registradas em REQ-4f6bd218.

Estado: arquitetura revisada pela política delegada habilitada no projeto (`KCH-c718c975`, sem aprovação humana); a qualificação está bloqueada por saída de documentação inacessível. Este documento entrega o projeto da integração; os recursos de produção ainda não foram implementados. [English](../CONTEXTORY-LATTIX-UNIFICATION.md) · [Prévia interativa](../contextory-lattix-preview.html).

Trabalho registrado: `REQ-4f6bd218`; projeto da solução em `MS-6d24aa8b` / `SPEC-0aff781b`; implementação em `MS-d05c0641` / `SPEC-b6b295e0`.

## 1. Interface recomendada

Entregar uma extensão a partir do repositório Contextory, preservando `contextory-local.contextory-workspace`, o histórico de trabalho, os hooks e o runtime headless. Incorporar o catálogo, os grupos, os metadados, as dependências e as ações de artefatos do Lattix como módulos com responsáveis claros. Manter o nome durante a migração; uma mudança de marca é independente.

A entrada **Projetos** na barra de atividades abre a coleção. Cada projeto tem uma página reutilizável no editor, com projeto, checkout e branch sempre visíveis:

| Destino         | Conteúdo                                                                      | Ação principal                        |
| --------------- | ----------------------------------------------------------------------------- | ------------------------------------- |
| Visão geral     | Objetivo, metadados, locais, estado, pacotes e atividade                      | Abrir projeto / editar metadados      |
| Desenvolvimento | Trabalho, Pedidos, Aprovações e Worktrees, com links para fontes e evidências | Continuar / novo pedido               |
| Documentação    | Explicações e documentação existente, idioma, procedência e atualização       | Ler / manter documentação             |
| Dependências    | Relações de consumo, versões declaradas, instaladas e disponíveis             | Prévia de instalação ou atualização   |
| Armazenamento   | Uso de disco, classificação, árvore selecionável e dados preservados          | Analisar → revisar seleção → limpar   |
| Versões         | Histórico, artefatos, integração de trabalho concluído e plano de release     | Revisar integração / preparar release |

Manter **Trabalho atual** compacto na lateral e as ferramentas Arquitetura, Mapa de código, Conhecimento, Histórico, Agentes e Ajuda em abas reutilizáveis. Em larguras menores, usar uma coluna e navegação horizontal rolável. Trocar o projeto limpa os resultados anteriores e ignora respostas atrasadas. Um arquivo `.code-workspace` agrupa destinos; ele não se torna uma identidade de repositório.

O seletor de checkout mostra caminho, branch, conversas, alterações e última observação. Mudar a seleção da interface nunca muda silenciosamente o projeto/checkout padrão de uma sessão nativa já conectada.

A [prévia](../contextory-lattix-preview.html) usa projetos, pedidos, caminhos, sessões e tamanhos fictícios. Abra o HTML diretamente no navegador. A limpeza altera apenas a memória da página; recarregar restaura os exemplos. Ela demonstra a interação, sem acesso ao disco nem comprovação de elegibilidade real.

## 2. Base de fontes e cobertura

Revisão em 30/12/2026:

| Repositório              | Commit de referência                       | Versão e requisitos              | Estado inicial                                                                                                                                                 |
| ------------------------ | ------------------------------------------ | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `C:/Projetos/Contextory` | `2fabc3cce7f080be3116308107e8cec9f2b2c9f0` | 0.20.0; VS Code ≥1.96; Node ≥24  | `main`, um checkout; `.agents/skills/lattix-documetation/` não rastreado e alheio a este trabalho                                                              |
| `C:/Projetos/Lattix`     | `9a1f20430a259ba7f9d497f7651bc0cb057e3fc8` | 1.11.1; VS Code ≥1.104; Node ≥22 | `main`, um checkout; `.agents/skills/project-hygiene/`, `.artifacts/` e `scripts/cleanup-release-1.10.1-worktree.ps1` não rastreados e alheios a este trabalho |

O projeto da solução não alterou arquivos do Lattix nem arquivos preexistentes do usuário. O destino de produção é o Contextory; a migração e a passagem de responsabilidade da extensão legada serão explícitas.

| Área                 | Fontes atuais do Contextory                                                                                      | Fontes atuais do Lattix                                                                         | Decisão proposta                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Interface/ativação   | `src/extension.ts`, `src/webview/main.ts`, `src/webview/tools.ts`                                                | `src/extension.ts`, `src/view.ts`, `src/intake-panel.ts`, `src/intake-view.ts`                  | Extrair a navegação comum e os componentes; separar responsabilidades da ativação.         |
| Identidade e dados   | `src/storage/project-location.ts`, `src/storage/ledger.ts`, `src/service/workspace.ts`                           | `src/catalog.ts`, `src/model.ts`, `src/collection.ts`, `src/organizer.ts`                       | Preservar o ledger e importar o portfólio com mapeamento de IDs.                           |
| Trabalho e Git       | `src/core/workflow.ts`, `src/git/request-workflow.ts`, `src/git/lock.ts`                                         | `src/git-activity.ts`, `src/project-activity.ts`                                                | Um responsável pelo workflow, com vínculos por checkout.                                   |
| Documentação         | `src/documentation/`, `.documentation/project.json`, `skills/contextory-documentation/SKILL.md`                  | `src/documentation.ts`, `src/project-refresh.ts`, `src/project-sources.ts`                      | Uma cadeia de autoria/consulta, preservando descoberta e leitura de sites existentes.      |
| Agentes e MCP        | `src/providers/clients.ts`, `src/agents/instructions.ts`, `src/contracts/tools.ts`, `src/service/application.ts` | `src/agent.ts`, `src/native-drafts.ts`, `src/mcp.ts`, `src/broker.ts`, `src/workspace-skill.ts` | Um runtime, sem duplicar configuração, confiança ou descoberta de provedores.              |
| Ponte atual          | `src/service/lattix.ts`, `contextory.lattixEnabled`                                                              | `src/contextory.ts`, `lattix.contextoryEnabled`                                                 | Chamadas internas para módulos incorporados, com compatibilidade para instalações antigas. |
| Disco                | `src/storage/disk-usage.mts`, `scripts/storage.mjs`, `skills/project-hygiene/scripts/audit-layout.mjs`           | `src/folder-size.ts`, `src/intake-panel.ts:265`, `src/intake-view.ts:227`                       | Separar medição, elegibilidade e execução da limpeza.                                      |
| Releases e artefatos | `src/releases/manager.ts`, `src/releases/git.ts`, `scripts/verify-release.mjs`                                   | `src/releases.ts`, `src/dependencies.ts`, `src/extension.ts`                                    | Distinguir publicar o projeto de instalar um artefato de fornecedor.                       |

As fontes do Lattix são relativas a `C:/Projetos/Lattix`, referência somente leitura `ref-0765ff0a-2e93-4767-8e4f-7ab24416cf44`. Snapshot: `41e421f4425e952a89dcddec71a185037a1bf6c59cf41750b2e6f11f7843ef6f`. Snapshot inicial do Contextory: `714ac3c355b3f881385515d43bffd8fc8ecde9bbe400e33b9bf4db3f6be8dfce`, em reconstrução durante a consulta. As consultas foram limitadas/truncadas e continham chamadas dinâmicas não resolvidas; a extração Python estava indisponível no runtime conectado. Leituras nativas dos arquivos citados complementaram os grafos. Não se trata de inventário comportamental completo.

As auditorias somente leitura encontraram um worktree registrado por repositório. `npm run storage:audit` mediu cerca de 39,2 GiB livres, abaixo do limite crítico existente de 50 GiB; parte das medições era parcial. Nenhuma limpeza foi autorizada ou executada por essa medição. Repetir a auditoria antes de empacotar a implementação.

Catálogo consultado: `KN-f8ecedcd` revisão 16, `KN-dfeb1d86` revisão 7, `KN-6202b69f` revisão 31 e `KN-69070260` revisão 7. Há observações e decisões por política; elas não são aprovação humana desta proposta. Preservar histórico e propor as mudanças de interface/processo antes da implementação. Ampliar contratos de arquivos, recursos, regras e interface com fontes/testes ou lacunas explícitas.

## 3. Responsáveis e migração

| Responsabilidade        | Responsável único proposto                                                     | Refatoração                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Portfólio               | Novo `src/projects/`                                                           | Catálogo, grupos, descoberta, locais, metadados e resumos do Lattix, independentes do host.            |
| Dependências/instalação | Novo `src/dependencies/`                                                       | Adaptadores npm/pip/Git/VSIX, mantendo prévias tipadas, interpretador, lockfiles e confirmação.        |
| Trabalho/conhecimento   | `src/core/`, `src/knowledge/`, `src/git/`                                      | Preservar ledger, revisão, gerações, prontidão e merges verificados.                                   |
| Worktrees               | Novo `src/worktrees/`                                                          | Identidade, descoberta, vínculos, ciclo de vida e elegibilidade de retirada.                           |
| Armazenamento           | `src/storage/`, com planejador/executor                                        | Uma classificação compartilhada, reutilizando medição e inventário do Contextory.                      |
| Documentação/agentes    | `src/documentation/`, `skills/`, `src/providers/`, `src/agents/`, `src/hooks/` | Incorporar leitores e tarefas de rascunho do Lattix; remover donos duplicados após comprovar paridade. |
| Interface               | `src/webview/`, com shell do projeto                                           | Reutilizar tokens, acessibilidade, ferramentas e componentes de entrada.                               |

O plano de migração importa o `catalog.json` global do Lattix preservando grupos, posições, fixações, destinos, dependências, substituições locais, campos desconhecidos compatíveis e resumos nos dois idiomas. Manter `.lattix/project.json` inicialmente. Mapear IDs antigos para `projectId` do Contextory; não intercambiar esses espaços de IDs. Resolver destinos canônicos e Git; ambiguidades exigem escolha. Cópias e clones independentes não herdam outro ledger por terem a mesma URL remota ou ID no manifesto.

Usar exportação consistente pelo dono do armazenamento, versão de schema, fingerprint e diário idempotente; verificar conteúdo/contagens antes de confirmar. Preservar a entrada antiga e nunca copiar diretamente um SQLite ativo. Mudanças concorrentes invalidam a prévia. A reversão restaura mapeamento/portfólio sem reescrever histórico. Ledgers já existentes em worktrees irmãos exigem importação explícita com procedência e resolução de conflitos, sem descarte ou união automática de IDs/sessões.

Adicionar ferramentas de portfólio/dependências/worktrees/limpeza a `src/contracts/tools.ts` e ao serviço compartilhado. Preservar autenticação, escopo, operação idempotente, revisões e hooks. Consultas ao portfólio não exigem editor ativo; mutações em projeto offline ou não confiável exigem serviço/checkout verificado e falham explicitamente quando ausente. Capacidades exclusivas do editor são anunciadas e indisponíveis headlessly sem host. Consulta de fontes não depende de Python ou do Lattix legado.

Manter adaptador para as oito ferramentas `lattix_*`, formatos e confirmação originais, além dos atuais chamadores `contextory_*`. Preservar aliases `lattix.*` somente quando a extensão antiga não for dona dos mesmos comandos. Na coexistência, escolher um único gravador e dono da migração e oferecer a passagem de controle ao usuário; nunca desinstalar/desativar extensões ou aprovar confiança automaticamente. A ponte antiga permanece como fallback até a migração e os testes de paridade.

Centralizar as skills em `skills/`; gerar cópias com `npm run skills:sync`. Incorporar orientação de projetos/metadados preservando `lattix-documetation` como entrada compatível. Não sobrescrever skills do usuário. Manter instruções do runtime no dono compartilhado e configuração em `src/providers/clients.ts`. Atualizar `AGENTS.md`, Ajuda, referência MCP, documentação bilíngue e pacote juntos. Hospedar metadados na extensão unificada não transforma sua edição comum confirmada pelo usuário em aprovação de implementação do Contextory.

Preservar IDs de páginas/seções, traduções, citações, notas históricas e redirecionamentos. `.documentation/project.json` continua canônico e o gerador fixado no schema 1 não muda silenciosamente. Para projetos sem corpus, preservar a precedência existente do Lattix: gh-pages remoto → site local compilado → gh-pages local → README. Identificar o commit e a procedência do conteúdo publicado; ele não comprova o estado atual do checkout. Uma alteração dessa precedência exige decisão de contrato separada.

## 4. Worktrees e conversas

| Registro    | Identidade e vínculo                                                                  | Observações obrigatórias                                                                       |
| ----------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Projeto     | `projectId` existente, separado do ID de portfólio                                    | Raiz autorizada, ledger/serviço, confiança e disponibilidade                                   |
| Repositório | Novo `repositoryId` validado pelo `git-common-dir` canônico e identidade local retida | Formato de objetos, diretório comum, base/remoto configurados; clones ficam separados          |
| Worktree    | `worktreeId` estável, incluindo principal                                             | Raiz/Git dir próprios, HEAD, branch/destacado, locked/prunable, identidade e última observação |
| Trabalho    | Links versionados de pedidos/marcos/specs para checkouts                              | Branch, papel, geração, HEAD e atribuição; preservar alterações no histórico                   |
| Sessão      | Provedor + ID nativo exato e confiável + projeto observador + checkout                | Sessão Contextory, heartbeat/disponibilidade, spec/lease e diretório observado                 |
| Evidência   | Registros atuais acrescidos de checkout                                               | Projeto/repositório/worktree, HEAD, fingerprint completo, contrato, tentativa e receita        |

Descobrir com `git worktree list --porcelain -z`, verificando `--git-common-dir`, `--git-dir`, `--show-toplevel` e realpath em cada raiz. Relação registrada e identidade em disco determinam o agrupamento; branch, remoto ou manifesto copiado não bastam. Mostrar locais movidos, ausentes, locked, prunable, destacados e inacessíveis. Não criar/adotar ledger porque a conversa mudou de pasta. Projetos sem Git continuam com um checkout e o workflow de evidências existente.

Compartilhar o ledger autoritativo e lock Git do repositório; manter índice de fontes, watcher, overlays, configuração nativa e executor de checks por checkout. `codebaseId` de referência continua somente leitura. Acrescentar checkout às chaves/citações do grafo e aos artefatos. Checks, commits, documentação, `workspacePath` e adaptadores resolvem o contexto autorizado sem assumir que `ledger.root` é sempre a pasta executada. A raiz privada do ledger/serviço continua protegida na retirada de outro checkout.

Pedidos e marcos podem abranger vários worktrees; cada tentativa de spec aponta explicitamente para um checkout. Várias sessões podem observá-lo, mas mutações dependem da lease aplicável e dos caminhos declarados. Evidência de um checkout/tentativa não valida outro. Trocar o worktree da spec invalida a evidência de execução e renova a tentativa pelo fluxo normal. Não adivinhar conversa quando faltar o ID nativo. Heartbeat antigo sozinho não prova inatividade: cruzar editores, serviços, leases, jobs, hooks e processos; manter a incerteza visível.

A tabela de worktrees mostra caminho/branch, pedido/marco/spec, conversas, alterações/ignorados, última observação, ahead/behind e ciclo `ativo`, `pronto para integração`, `integrado`, `retirada bloqueada`, `retirado`. Atividade e integração são fatos distintos. Omissão de checkout em ferramentas antigas resolve somente o checkout original verificado do descriptor; ambiguidades bloqueiam a mutação.

## 5. Classificação e limpeza

Manter `contextory_disk_usage_get`, `disk-usage`, `disk-audit` e project-layout somente leitura. Acrescentar plano e execução explícita de limpeza. Interface e agente usam o mesmo planejador, autorização, executor e relatório. O agente executa uma rotina com escopo já autorizado sem exigir outro clique; uma política salva opcional é humana, limitada, revogável e versionada. Classificar não autoriza apagar.

O plano retém alvos canônicos exatos, IDs, tamanhos/contagens e parcialidade, categoria/motivo, checkout, receita de recriação quando conhecida, retenção/processos, descendentes protegidos, fingerprint, validade, revisão e operation ID. A interface envia IDs e revisão, sem caminhos arbitrários nem comandos shell. Páginas e expansão da árvore usam o mesmo snapshot; a seleção é descartada após nova análise.

| Classe                         | Interface                                           | Agente                             | Exemplos/condições                                                                                       |
| ------------------------------ | --------------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Gerado reproduzível            | Desmarcado e selecionável; **Selecionar sugeridos** | Apenas dentro do escopo autorizado | Scratch, testes não fixados e build fechado, após verificar rastreados, retenção e processos             |
| Dependência/cache reinstalável | Desmarcado, revisão explícita                       | Fora dos sugeridos por padrão      | Ambiente local com receita/lockfile; cache compartilhado usa gerenciador e raiz separadamente autorizada |
| Worktree concluído             | Desmarcado; exibir prova de integração/preservação  | Somente após protocolo completo    | Checkout limpo, inativo e reconciliado, removido pelo Git                                                |
| Protegido/ativo                | Desabilitado com motivo                             | Recusado                           | Fontes, configuração, skills, Git, ledger, pacote estável, evidência fixada, dados e consumidores ativos |
| Desconhecido/parcial/bloqueado | Desabilitado com próximo passo                      | Recusado                           | Inventário incompleto, acesso negado, retenção/processos incertos, repositório aninhado                  |

Exibir árvore real com checkboxes nativos e estado intermediário. Selecionar o pai inclui somente descendentes elegíveis, sem autorizar remover irmãos protegidos. Normalizar unidades sem sobreposição: um pai com exclusões nunca vai para exclusão recursiva. Contar cada byte uma vez e distinguir tamanho lógico de espaço físico recuperado, considerando hard links e inventários parciais. Mostrar motivo/detalhes, quantidade/total, **Revisar seleção** e **Limpar selecionados**. O agente autorizado aplica o mesmo plano e retém relatório.

Antes de percorrer e antes de remover, verificar contenção, symlinks/reparse points, registro Git e holders exatos. Revalidar arquivos, HEADs, rastreados/não rastreados/ignorados, retenção, jobs e leases. Qualquer arquivo/identidade inesperado invalida a unidade; não ampliar a remoção. Nome e `.gitignore` não bastam. Preferir receita documentada somente quando seu efeito corresponder exatamente ao selecionado; nos demais casos, executor nativo tipado de caminhos exatos, com acesso normal do usuário.

O clique não autoriza encerrar processos. Preservar editores, serviço/ledger, aplicação, shells e sistema. Aplicar as regras existentes de holder exato, saída graciosa e confirmação do PID antes de força; verificação incompleta no Windows bloqueia o alvo. Negação do executor preserva os arquivos e gera o handoff de script exato em dry run, sem elevar, alterar ACLs ou trocar executor. Cancelamento interrompe unidades futuras e retém o realizado; não desfaz exclusões. Resultados parciais/bloqueados continuam visíveis. Reauditar e registrar antes/depois, removidos, preservados, falhas e evidências.

## 6. Integração no release e retirada

Preparar release continua sem alterar fontes/refs. Acrescentar prévia de integração separada; uma rotina de release autorizada pode aplicá-la antes de criar um novo plano de versão a partir do HEAD final. Implementar recursos não autoriza publicar este repositório nem integrar trabalho incompleto.

1. Inventariar **todos** os checkouts, inclusive tarefas destacadas inativas: já integrado, elegível, ativo/incompleto, serviço/deploy ou bloqueado. Incluir somente trabalho concluído autorizado para aquele release. Tornar visível a exclusão de trabalho incompleto. Commits únicos desconhecidos ou arquivos sem vínculo exigem revisão.
2. Provar história comum, HEAD exato, filhos concluídos, checks atuais, ausência de blockers/revisões, prontidão e push exato quando configurado. Inventariar rastreados, não rastreados e ignorados e preservar dados/evidências. Evitar merge duplicado do que já é alcançável na base.
3. Preservar HEAD destacado sem referência com branch de tarefa no commit exato; fazer push quando exigido. Integrar alterações necessárias não commitadas pelo fluxo da spec, caminhos declarados, commit e verificação. Nunca adicionar tudo de um checkout alheio.
4. Usar `ms-* → req-* → base configurada`. Uma tarefa externa/destacada mantém sua branch e vínculo ao marco/pedido antes dos merges normais. O merge final vai para a base, geralmente `main`, no checkout principal autorizado. Branch já aberta em outro worktree é integrada ali ou bloqueada; nunca forçar refs, duplicar checkout da mesma branch ou ignorar prontidão. Branch agregadora extra só quando trouxer recuperação útil; cada origem já está preservada.
5. Serializar cada mutação pelo lock comum; prontidão usa SHAs exatos de origem/destino. Ref movida ou conflito interrompe e preserva estado recuperável. Reconciliação externa mantém prova estrita de topologia/árvore. Não executar squash/rebase automático nem unir histórias sem relação.
6. Após integrar, reler Git/versão e verificar a árvore final. Só então gerar versão, notas naturais, membros exatos, documentação, tag e artefato. Nova alteração invalida o plano. Separar horário da tag de publicação remota verificada.
7. Registrar a prova de integração. Retirada faz parte de limpeza autorizada, nunca de exclusão recursiva implícita em release. Reconciliar todos os checkouts; preservar commits, arquivos, dados e evidências; verificar consumidores e estado final limpo; executar `git worktree remove <raiz-exata>` sem força e conferir pasta/registro. Reter branches conforme a política, sem apagá-las como efeito colateral. Prévia de prune: `git worktree prune --dry-run --verbose`.

Preservar checkout principal, dono do ledger, trabalho ativo e branches de serviço/deploy. Registros fora de `.worktrees/` são válidos; usar o Git e a autorização, sem migrar caminhos por convenção. Remoção/movimentação entre prévia e aplicação exige atualização, nunca atuar sobre pasta substituta.

## 7. Implementação e verificação por etapas

Dividir a spec de produção nas etapas abaixo antes de programar. São backlog, não recursos concluídos. Cada commit leva documentação, configuração compartilhada, instruções e fontes autorais ocultas relacionadas.

| Etapa                 | Implementação/refatoração                                                                                                | Aceite e verificações                                                                                                                                                                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Portfólio/migração | Extrair catálogo, descoberta e modelos; criar importação e shell. VS Code ≥1.104 se as APIs portadas exigirem; Node ≥24. | Migração idempotente/interrompida; grupos/locais/overrides preservados; cópias distintas; um gravador em coexistência. Testes Lattix de catálogo/metadados/ponte/atualização e novos testes de migração/interface.                                                                  |
| B. Worktree/escopo    | Registro, vínculos, raízes de execução e sessões exatas; remover suposições de `ledger.root`.                            | Mesmo caminho relativo em dois worktrees tem fontes/evidências distintas; alterações invalidam a tentativa correta; local/sessão desconhecidos bloqueiam; lock entre serviços e isolamento entre projetos. Fixtures Git reais, workflow/workspace/headless/service/registration.    |
| C. Docs/agentes/MCP   | Leitores, rascunhos, aliases e schemas compatíveis; retirar configuração duplicada após paridade.                        | Oito ferramentas legadas e ferramentas atuais preservadas; confirmação/confiança intactas; offline/headless explícito; docs schema 1 e EN/pt-BR válidos. `skills:sync`, `skills:check`, `skills:workspace-check`, validador skill-creator, localização, docs e host.                |
| D. Limpeza            | Planejador somente leitura, executor nativo e árvore.                                                                    | Bloquear rastreado, evidência fixada, checkout aninhado, symlink trocado e holder ativo; totais independentes sem duplicação; snapshots/paginação/cancelamento/falhas parciais; UI/agente equivalentes. Testes de storage, segurança, arquivos/Git reais, teclado e alto contraste. |
| E. Releases/retirada  | Prévia/aplicação antes do plano de release; reutilizar prontidão e locks.                                                | Destacado recebe branch e merges corretos; já integrado é ignorado; conflito/ref movida/chat ativo/dados locais/deploy ficam preservados; artefato/notas usam commits finais; plano antigo é recusado. Testes Git/release/recuperação com worktrees temporários reais.              |
| F. Pacote único       | Interface final, migração das configurações e launch/debug/build documentados.                                           | Cinco resultados do usuário funcionam sem Lattix instalado. `npm run check`, `npm run docs:check`, transportes/host, skills e `npm run package:vsix`; conferir identidade, checksum, docs/assets e exclusão de estado privado. Publicação/instalação são ações separadas.           |

Usar `.artifacts/runs/<run-id>/{results,fixtures,scratch}/` para descartáveis e fixtures determinísticas junto aos testes. Atualizar `.gitignore` para novos caminhos gerados. Preservar os comandos existentes do Contextory (`watch`, `prepare:debug`, `build`, `package:vsix`); ao incorporar o lançamento, fornecer comandos de raiz `dev`, `debug` e distribuição usando o tooling existente, mais instalação/abertura do VSIX. Manter `dev`/`debug`/`build` do Lattix até a passagem de controle.

Verificação do projeto da solução: revisar os dois idiomas e links de fonte, abrir a prévia em Chromium nas larguras desktop e estreita, testar navegação, seleção de pais/filhos, totais, invalidação da revisão e limpeza/reinício fictícios, e rodar checks configurados de mapa/build da documentação. A prévia independe dos bundles de produção e não prova cobertura de execução da implementação futura. Refazer evidências sobre a implementação final.

## 8. Revisão e entrega gradual

A proposta altera navegação separada, ponte opcional, identidade e processos de release/limpeza. Antes de implementar as substituições, registrar proposta concreta no catálogo da spec de produção. A skill de workflow exige: “Process/outcome or uncertain conflicts, changed approved behavior and retirements require a concrete proposal in Approvals BEFORE implementation.” Uma decisão delegada por política mantém sua procedência; não é aprovação humana.

Escopo proposto para revisão: pacote Contextory único e shell compartilhado; importação compatível de portfólio/metadados; um dono para docs/agentes/MCP; vínculos por repositório/worktree com verificação por checkout; plano/execução explícitos de limpeza; integração concluída antes do snapshot de release e retirada pelo Git. Preservar revisão, permissões nativas, confirmação de metadados, ledgers, arquivos do usuário e consumidores ativos.

Entregar etapas recuperáveis com prévia de migração e paridade, depois passagem de controle escolhida pelo usuário. Preservar dados antigos, IDs, URLs e aliases durante janela explícita de depreciação. Marca, publicação, instalação/desativação ao vivo, exclusão de repositórios legados e limpeza real destes dois diretórios ficam fora da execução deste projeto da solução.

## 9. Qualificação e continuidade

A prévia e os links locais passaram em oito verificações Node/Chromium com `node --test tests/documentation/unification-preview.test.mjs`. As capturas foram inspecionadas em desktop e largura de 390px. A validação do mapa passou após revisar a única citação de apoio alterada, `.vscodeignore`, que exclui os arquivos de projeto da solução do VSIX. O fingerprint das citações de HEAD correspondeu à revisão anterior; somente essa exclusão alterou a atualização. `git diff --check` passou.

`npm run docs:check` continua **bloqueado**: a validação passa, mas o build produz `PermissionError: [Errno 13] Permission denied` ao ler `C:/Projetos/Contextory/.documentation/site/manifest.json`. O check independente `documentation` também falhou com código 1. O PowerShell confirmou acesso negado ao inspecionar o mesmo arquivo. Não foi possível confirmar sua presença/tipo nem holder; acesso negado não prova lock. A saída e as permissões existentes foram preservadas. Nenhuma dispensa de documentação, conclusão, publicação ou limpeza foi declarada.

A receita `unification-design`, categoria documentação, está em `.vscode/settings.json`, mas o serviço conectado retornou `UNKNOWN_RECIPE`. A execução direta aprovada é evidência de apoio relatada pelo agente, não um check independente aprovado. Reler o contexto após o editor carregar a receita e executá-la com `contextory_check_run`; não alterar outra receita para ocultar a falta de registro.

Para continuar, o responsável pela saída gerada deve restaurar o acesso comum; depois executar `unification-design`, `documentation-source-map`, `documentation` e `npm run docs:check` sobre as fontes finais. Concluir e integrar o projeto da solução pelo fluxo normal somente quando os checks obrigatórios passarem. Dividir `SPEC-b6b295e0` nas etapas A–F, preservar o contrato de navegação revisado na spec de projeto da solução e revisar outras mudanças de contrato nas respectivas specs de implementação. Iniciar produção pela identidade/migração. Pedido e marco de produção permanecem abertos. Nenhuma fonte de produção mudou, nenhum VSIX foi qualificado e nenhuma extensão foi instalada, desativada ou publicada por este trabalho.
