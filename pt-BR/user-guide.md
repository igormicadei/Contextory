# Guia do usuário

## Vários projetos no mesmo workspace

Abra até 16 pastas locais confiáveis e não aninhadas. O seletor Project delimita Requests, Approvals, Knowledge, History, Versions e Architecture. Registros, verificações, evidências, grafos de código, referências e releases pertencem a cada projeto de forma independente. Remover uma pasta a desconecta, preservando seu armazenamento.

Para mover um projeto existente, abra-o uma vez no caminho original depois de atualizar o Contextory. Feche o workspace, mova a pasta inteira, incluindo .contextory-local/editor-project, e reabra no mesmo perfil do VS Code. O projeto mantém seu histórico e seu conhecimento, e os hooks gerenciados passam a usar a localização atual. Use Contextory: Rebuild Agent Hooks para reparar a configuração do provedor. O cliente nativo pode pedir uma nova revisão de confiança para o caminho atualizado.

Quando o Contextory confirma a mudança de pasta, ele pode aplicar ao novo caminho a confiança que o usuário já concedeu à pasta anterior no Codex antes de reiniciar o host. O Codex mantém a configuração de confiança já definida no destino e revisa cada hook separadamente. Para recuperar uma conversa existente, deixe a resposta em andamento terminar e escolha Tools > Reconnect moved Codex chat. Selecione a conversa salva do caminho anterior, reinicie o host quando solicitado e reabra a mesma conversa pelo histórico do Codex.

1. Em New request, selecione todos os projetos afetados. Cada projeto selecionado recebe seu próprio pedido local vinculado.
2. Inspecione Across projects para conferir os ramos. Cada ramo precisa de marcos, especificações, lease, verificações e resultado concluído próprios.
3. Se a criação for parcial, use Retry missing branches no responsável original. Preserve o ID da operação e os dados originais na automação do agente. Ramos ausentes ou offline mantêm o grupo incompleto.

![Lista de pedidos ao lado da especificação selecionada.](../assets/panel-requests.png)

Pedidos no Panel horizontal do editor.

## Veja o que foi concluído e o que falta

Use Trabalho no dia a dia. O resumo reúne as etapas planejadas dos pedidos abertos e separa Concluído, Em andamento e Restante. Pedidos encerrados continuam disponíveis pelo link de histórico e detalhes. Pedidos sem especificações aparecem como ainda precisando de um plano. Etapas canceladas são exibidas separadamente, e as concluídas com dispensas preservam essa informação. A contagem representa etapas registradas, não horas, esforço ou uma previsão de término.

Expanda Marcos abaixo da barra geral para ver um cartão compacto de progresso de cada marco aberto, incluindo trabalho futuro além dos cinco pedidos visíveis. Os cartões identificam o pedido e mostram etapas planejadas concluídas, ativas e restantes. Marcos que precisam de um plano continuam visíveis sem uma porcentagem inventada. Marcos concluídos ficam visíveis por 10 minutos com o estado de conclusão e depois são ocultados automaticamente, sem atualizar a tela, mesmo após o encerramento do pedido. O horário de conclusão é preservado em sincronizações posteriores do Git. Marcos antigos e trabalho cancelado continuam no histórico. Uma barra completa em um marco aberto ainda pode indicar encerramento pendente. Selecione o título para consultar o plano. A expansão é preservada nas atualizações e na navegação do projeto e reiniciada ao trocar de projeto.

Acontecendo agora mostra a tarefa ativa de forma breve; Precisa de atenção leva aos problemas que bloqueiam o trabalho. Cada pedido mostra suas etapas concluídas, ativas e restantes. Pedidos ativos e bloqueados aparecem primeiro; expanda todos os pedidos ou recolha a lista sem sair de Trabalho. Quando as etapas terminam, o pedido continua indicando o encerramento pendente até seu estado registrado ser concluído. A verificação dos critérios permanece uma medida separada na tarefa e nos detalhes do pedido.

1. Escolha + Novo pedido em Trabalho para colocar o texto original na fila. Acompanhe o rascunho e o encaminhamento ao agente em Na fila para planejamento na mesma tela.
2. Use o aviso de revisão ou Aprovações para decisões específicas. Escolha Projetos para a coleção mapeada. Abra os detalhes do trabalho para consultar plano, problemas, verificações e histórico.
3. Use Manter Projetos e Trabalho juntos, ou Contextory: Reunir painéis na barra lateral na Paleta de Comandos ou no título de uma das visualizações, para reunir os dois painéis nativos em uma aba Contextory. As posições dos outros painéis e o serviço são preservados.

![Visão de Trabalho com etapas concluídas, ativas e restantes](../assets/work-overview.png)

Exemplo renderizado: progresso das etapas, trabalho ativo resumido, bloqueios acionáveis e progresso por pedido ficam na visão diária de Trabalho.

## Prepare conexões na inicialização

O serviço e a preparação das conexões nativas iniciam na ativação da extensão, mesmo com Explorer ou outra barra lateral visível. Mudanças de confiança, pastas, agentes instalados e runtime reparado usam a mesma recuperação. Pausas de Auto-connect continuam respeitadas.

Auto-connect vem ativo e contextory.startupAgent usa auto, preparando todos os agentes compatíveis detectados. Use Auto-connect no rodapé para pausar a configuração automática. Conexões, sessões e registros existentes continuam disponíveis. Um agente desconectado manualmente permanece desativado até ser reconectado.

As opções de inicialização são auto, last-used, codex, claude, bob e none. O Contextory prepara a configuração local do workspace; os clientes nativos controlam confiança, recarga MCP, autenticação e início da sessão.

![Barra lateral do Contextory com progresso dos pedidos e controles dos agentes nativos.](../assets/companion-sidebar.png)

Barra lateral capturada da aplicação; os registros são exemplos.

## Inicie uma conversa com um agente

Inicie uma conversa na barra lateral do Codex, Claude Code ou IBM Bob para seu projeto confiável. Continue o trabalho, revise permissões e reabra conversas nesse cliente.

Em Versões e lançamentos, selecione Preparar versão com agente para copiar uma mensagem de revisão do projeto selecionado. Cole a mensagem na conversa nativa para pedir uma sugestão de versão, notas de lançamento e verificações.

## Coloque uma solicitação na fila enquanto o agente trabalha

Para enviar por uma conversa confiável do Codex ou Claude Code, comece a mensagem com $add-queue e acrescente a solicitação. O hook UserPromptSubmit salva a solicitação antes de ela chegar ao modelo e informa o ID da entrada. O alias /add-queue também funciona se o cliente o encaminhar ao hook.

No Contextory, escolha Solicitações > + Nova solicitação, escreva o pedido em O que deve mudar?, escolha os projetos afetados quando for o caso e selecione Adicionar à fila. Se o agente atual receber uma nova solicitação claramente independente, ele pode enviá-la para a mesma fila e continuar o trabalho atual.

Continuações, correções, perguntas relacionadas e mensagens ambíguas ficam na conversa atual. Comece a mensagem com $priority para mantê-la na conversa atual, mesmo quando ela pedir outro trabalho. As regras de escopo e aprovação continuam valendo.

O Contextory guarda o texto original e prepara o título, a descrição e os critérios em uma chamada separada ao modelo de linguagem do VS Code ou em uma sessão temporária do Codex em modo somente leitura. Para usar uma CLI específica do Codex, configure contextory.agentExecutable.codex nas preferências de usuário. Expanda uma entrada para conferir o original e o rascunho, tentar preparar de novo ou removê-la. O texto original define o escopo.

As solicitações prontas são assumidas na ordem de envio. Um hook Stop confiável do Codex ou Claude Code pode oferecer o próximo item pronto à sessão que concluiu o pedido rastreado e suas revisões. O hook aguarda alguns segundos se o editor já estiver preparando um rascunho. A abertura automática em um projeto ocioso exige uma integração que abra uma conversa nativa visível. Para outros clientes ou quando não houver encaminhamento, use Copiar mensagem para assumir no primeiro item pronto e cole a mensagem em uma conversa nativa ociosa.

## Conecte ao Lattix quando disponível

Com o Lattix disponível no mesmo host de extensões confiável do VS Code, o Contextory usa a configuração MCP publicada pelo Lattix. Vincule a pasta exata do projeto no Lattix. Peça ao agente para usar contextory_lattix_get e consultar os metadados do catálogo e as versões de dependências observadas para essa pasta. Confira as versões nas fontes do projeto antes de fazer alterações.

Defina contextory.lattixEnabled como false para desativar a conexão no projeto. A ferramenta informa a disponibilidade e indica resultados parciais quando necessário. As solicitações e ferramentas de código do Contextory continuam funcionando de forma independente.

[Leia a referência de integração e interface do Lattix](lattix.md)

## Use o sistema visual do Lattix no Contextory

O Contextory usa o layout e o sistema visual do Lattix como referência para Trabalho, Solicitações, Aprovações e as abas de ferramentas do editor. Ele mantém o seletor de projetos, a entrada de solicitações, a governança de revisões e os fluxos de progresso já existentes.

As cores usam variáveis do tema do VS Code: a barra lateral usa tokens da lateral, o painel horizontal usa tokens do painel e as abas do editor usam tokens do editor. Cartões e controles usam tons sutis da cor de texto. O sistema usa títulos de página de 20px, títulos de seção de 16px, cantos de 6px/8px/10px/14px e espaçamentos de 4px a 20px. Badges de status usam texto legível sobre tons dos tokens, com uma ação principal clara e controles secundários discretos.

## Configure verificações

Exemplo de receita do workspace

```json
{
  "contextory.checks": [{
    "id": "unit", "name": "Unit tests",
    "executable": "node", "args": ["--test"], "timeoutMs": 120000,
    "category": "test"
  }]
}
```

Use executável e listas de argumentos para verificações reais do projeto. O agente chama uma receita configurada, acompanha o job e associa as evidências independentes a cada critério atual. Alterações de código, contrato ou tentativa podem invalidar evidências anteriores.

As receitas usam a categoria other por padrão. Defina category como test somente para testes. Em Aprovações, uma pessoa pode permitir que uma receita de teste exata seja ignorada; a permissão fica desativada por padrão e torna-se obsoleta se a definição da receita mudar. A dispensa exige motivo, lease ativo da especificação e critérios afetados, e é registrada com responsável, horário, fingerprint da receita, snapshot das fontes e dispensas dos critérios. Verificações de documentação, segurança, integridade, migração, release e armazenamento continuam obrigatórias. Quando for útil, anexe evidências atuais junto com a dispensa, mas mantenha a dispensa obrigatória e não apresente essas evidências como aprovação.

Configure at? 256 receitas. Configura??es inv?lidas preservam a conex?o do servi?o e sua ?ltima lista v?lida. Escolha Auto-fix safe issues no alerta da barra lateral ou execute Contextory: Corrigir configura??es de verifica??es. A rotina pode envolver um objeto de receita em um array, gerar IDs ausentes ou duplicados, derivar um nome em branco, adicionar um array args ausente e converter um timeout inequ?voco em segundos para timeoutMs. Ela nunca inventa execut?vel, altera argumentos informados, apaga receitas ou executa verifica??es. Problemas restantes continuam dispon?veis em Review settings.

## Consulte registros de modelo e uso

A seção Usage em Specification details e contextory_usage_get mostram metadados observados. O Codex pode informar tokens por requisição, Claude fornece metadados de modelo e os hooks documentados do Bob atualmente não fornecem esses dados. Contagens ausentes permanecem indisponíveis. A associação com sessão/lease é exata; observações sem associação continuam sem associação.

As contagens não estimam cobrança ou cota. Tokens de cache e raciocínio são subconjuntos. O Contextory não lê nem espelha conversas nativas para calcular o uso.

## Recupere uma conexão ou chat existente

1. Mantenha o editor do projeto aberto e execute Contextory: Check Native Connections. Leia as observações de MCP e hooks do serviço atual em Output > Contextory.
2. Peça ao agente para redescobrir as ferramentas anunciadas e executar uma leitura de workspace/contexto. Se faltarem ferramentas, use Contextory: Restart Agent Extensions e reabra o chat se necessário.
3. Para hooks ausentes ou desatualizados, use Rebuild hooks no rodapé ou Contextory: Rebuild Agent Hooks. Selecione projeto/agente, inspecione os arquivos reparados e revise a confiança dos hooks nativos.
4. Depois de um reparo sem alterações, inspecione a confiança nativa e os logs do serviço. Repetir reparos não aprova hooks. No Codex, aprovações de /hooks podem diferir entre caminhos C: e c:.

O proxy mantém a descoberta disponível na inicialização atrasada e tenta aguardar prontidão por até cinco minutos, com esperas de até 15 segundos por chamada. Ele relê descritores após reinícios e nunca repete automaticamente uma mutação já enviada. Uma divergência de contrato exige a ação de recarga/reinício informada.

Se você escolher Later após uma alteração na configuração do agente, o aviso de recarga permanece até o Extension Host iniciar novamente. Recarregue a janela do VS Code ou reinicie o Extension Host; o Contextory limpa o aviso na ativação e preserva as assinaturas da configuração para que uma configuração sem mudanças não peça nova recarga.

## Explicações do projeto

Use Tools > Documentation para consultar explicações vinculadas às fontes e ao trabalho rastreado. A capacidade de documentação/Carbon incluída dispensa plugin externo; a geração acontece sob demanda.

[Leia o guia de documentação de projetos](documentation.md)

## Usar o idioma de exibição do VS Code

O Contextory acompanha o idioma de exibição do editor nos rótulos, títulos de comandos, descrições das configurações, diálogos nativos e controles das webviews. Inglês e português brasileiro são suportados. pt/pt-br selecionam pt-BR; idiomas não suportados usam inglês. Barra lateral, painel horizontal, arquitetura, fluxo do código e relações compartilham o mesmo idioma, inclusive rótulos de acessibilidade e datas.

1. Use o comando Configurar Idioma de Exibição do VS Code e escolha inglês ou português brasileiro. Se necessário, instale o pacote de idioma pelo VS Code e reinicie quando solicitado.
2. Abra o Contextory. Novas webviews recebem vscode.env.language, e o editor configura esse idioma normalizado para cada projeto conectado.
3. Peça ao agente para ler contextory_context_get. uiLanguage e contentLanguageInstruction orientam a escrita de cada novo registro da interface no idioma do editor, mesmo quando a conversa usa outro idioma.

Pedidos, definições, decisões, relatórios e identificadores existentes preservam o texto original. A localização traduz mensagens da interface antes de inserir valores dinâmicos; ela nunca reescreve textos armazenados, código, caminhos, IDs ou chaves das ferramentas. Saídas de código/comandos e diagnósticos desconhecidos mantêm o idioma original. Altere o idioma no VS Code e recarregue; o Contextory não possui uma preferência de idioma concorrente.

![Interface do Contextory em português ao redor de registros originais em inglês](../assets/knowledge-pt-BR.png)

Os controles usam português brasileiro; as definições de exemplo preservam exatamente o texto original.

O idioma do projeto só é definido pela configuração autenticada do editor e persiste no armazenamento do serviço daquele projeto. Projetos independentes/headless usam inglês por padrão; ao usar o registro gerenciado pelo editor, preservam o último idioma configurado. Hooks nativos repetem a orientação de idioma no início da sessão e antes das ferramentas, inclusive em respostas de aprovação pendente. Essa é uma instrução ao agente nativo, não um detector de idioma nem tradução automática de sua saída.

## Abra a ajuda do Contextory e use as skills de planejamento e implementação

Abra Ferramentas > Ajuda e expanda um assunto. Os guias incluem primeiros passos, fluxos de trabalho, c?digo e conhecimento do projeto, solu??o de problemas, desenvolvimento, skills para agentes e lan?amentos. Links entre guias abrem o assunto de destino. Escolha Skills, agentes e comandos para pesquisar a refer?ncia por nome ou descri??o. A ajuda est? dispon?vel sem conex?o com um projeto.

Peça ao agente para usar contextory-plan em um pedido que exige investigação. A skill examina o código atual, reproduz regressões, compara abordagens e planeja a refatoração do trecho afetado com verificações baseadas no comportamento. Peça ao agente de implementação para usar contextory-implement com o mesmo plano rastreado. Ele registra a implementação e executa as verificações de aceitação e regressão. A mesma sessão nativa pode assumir os dois papéis.

## Uma coleção e área de trabalho por projeto

A atividade Contextory reúne a coleção de projetos e o trabalho atual. Abra os detalhes para consultar metadados, locais, documentação, dependências, artefatos e atividade. A navegação compartilhada oferece Desenvolvimento, Documentação, Dependências, Armazenamento, Versões e Worktrees, preservando os fluxos existentes de pedidos, especificações e aprovações.

O Contextory mantém a identidade da extensão. Há um serviço, runtime de agentes nativos, pipeline de documentação e configuração. Os módulos importados do Lattix preservam proveniência e nomes de compatibilidade; o broker, servidor MCP e instalador de skills independentes não são incluídos.

A aba de Detalhes do projeto começa com o nome do projeto mapeado, seguido de Detalhes do projeto. Reabrir o mesmo projeto revela o painel existente. Mudanças salvas no nome atualizam o título nativo da aba, preservando alterações não salvas do formulário e seu aviso para recarregar.

## Classificar e selecionar a limpeza do projeto

Detalhes do projeto > Armazenamento da pasta oferece cabeçalhos Pasta, Tamanho e Proporção ordenáveis nas tabelas de primeiro nível e de pastas aninhadas. Ative o mesmo cabeçalho duas vezes para alternar entre crescente e decrescente, usando o mouse ou Enter/Espaço. Tamanhos e proporções comparam bytes, e não o texto formatado. Analisar limpeza usa a pasta aberta na área de trabalho mesmo quando a capitalização do caminho do Windows é diferente; worktrees distintos permanecem separados.

Em Armazenamento, escolha o checkout e uma pasta relativa opcional e clique em Analisar limpeza. A árvore separa conteúdo gerado, reinstalável, protegido e desconhecido. Só candidatos elegíveis verificados podem ser selecionados; a pasta pai conta descendentes uma vez. Revisar seleção mostra as unidades exatas antes de Limpar seleção. Agentes usam contextory_cleanup_plan e contextory_cleanup_change com autorização explícita, revisão do plano e ID da operação. Os comandos anteriores de medição e auditoria continuam somente leitura.

contextory.storage.json schemaVersion 1 declara entradas com path, kind (generated ou reinstallable), reason e comando recreate. Um nome de pasta conhecido não autoriza remoção. Arquivos rastreados, evidências fixadas, estado privado, versões preservadas, repositórios aninhados, junctions, links, conteúdo alterado e consumidores desconhecidos são protegidos. Windows exige Sysinternals Handle disponível localmente em contextory.cleanup.handleExecutable; Unix usa lsof. O Contextory não aceita licenças, não eleva privilégios, não altera ACLs nem encerra processos.

Planos expiram e revalidam conteúdo, identidade, propriedade Git, retenção e consumidores antes da remoção. Resultados distinguem removido, parcial e bloqueado. A auditoria final de resíduos e worktrees informa conteúdo restante e bytes lógicos removidos separadamente da variação de espaço livre, afetada por outras atividades. Repetições exatas retornam resultados preservados e nunca apagam dados recriados.

## Rastrear trabalho e conversas exatas por checkout

Worktrees são verificados pela identidade do diretório comum do Git. Associe pedidos, marcos e especificações aos IDs verificados. Uma licença obtida com worktreeId vincula consulta de fontes, verificações, evidências, resultados e commits ao checkout. As projeções de fontes ficam separadas, enquanto o histórico do projeto é compartilhado. Checkouts movidos ou indisponíveis bloqueiam mutações; associações não verificadas nunca redirecionam uma conversa nativa.

Associe apenas a sessão Contextory exata retornada por session_attach e preserve o nativeSessionId fornecido pelo hook. Sessões ativas não podem ser transferidas. Encerrar uso do checkout registra o fim do uso após todas as licenças terminarem, sem encerrar conversa ou processo. Sessões nativas desconhecidas não provam inatividade. Áreas irmãs com registros próprios são preservadas; não há fusão automática de registros.

## Integrar trabalho concluído antes de preparar uma versão

Em Versões, Revisar trabalho concluído mostra os HEADs e bloqueios. Integrar trabalho selecionado preserva branches das fontes destacadas e segue prontidão e merges normais de marco → pedido → main. Licenças, sessões ou jobs ativos, trabalho inacabado, arquivos alterados, históricos sem relação, referências movidas e conflitos bloqueiam integração insegura. A preparação aguarda trabalho concluído elegível. Execute verificações finais e prepare o plano a partir do HEAD resultante da main. A integração não cria tags nem publica versões.

A limpeza examina todos os checkouts vinculados, incluindo tarefas destacadas inativas. Um checkout só é aposentado após seus commits únicos e todos os caminhos necessários rastreados, não rastreados e ignorados estarem integrados, já presentes ou preservados com segurança, sem consumidores. Conteúdo desconhecido ou alterado permanece bloqueado com inventário. O Git mantém uma branch da fonte, remove somente um worktree limpo sem força e verifica a remoção do registro. Checkouts ativos e de serviço ou implantação permanecem separados.

A verificação para integrar um pedido pode excluir um marco arquivado totalmente cancelado quando todas as especificações permanecem canceladas e inativas, seu branch não está em uso em um checkout, as referências exigidas concordam e estão preservadas no pedido e os commits registrados continuam alcançáveis. Critérios e ocorrências originais ficam no histórico com seus estados originais; não são apresentados como aprovados ou resolvidos. O trabalho de produção exigido continua dependendo de marcos concluídos e verificados e bloqueios resolvidos. Trabalho ausente, divergente, exclusivo ou ativo e pedidos contendo apenas cancelamentos permanecem bloqueados. As verificações são repetidas antes da integração.

## Fontes

- src/webview/versions.ts
- src/providers/interaction/runtime.ts
- src/webview/main.ts
- src/providers/clients.ts
- src/providers/registration.ts
- src/service/workspace.ts
- src/storage/project-location.ts
- src/core/usage.ts
- tests/ui/workspace.spec.ts
- src/extension.ts
- src/service/reconnect.ts
- src/service/rpc.ts
- src/webview/progress.ts
- tests/ui/console.spec.ts
- tests/integration/recipe-configuration.test.ts
- scripts/verify-background-startup.mjs
- src/i18n/index.ts
- src/i18n/pt-BR.json
- package.nls.json
- package.nls.pt-br.json
- src/webview/document.ts
- src/service/application.ts
- src/service/server.ts
- src/hooks/launcher.ts
- tests/core/i18n.test.ts
- tests/integration/i18n.test.ts
- tests/ui/i18n.spec.ts
- src/verification/recipe-validation.ts
- src/verification/checks.ts
- src/core/workflow.ts
- src/webview/catalog.ts
- src/contracts/tools.ts
- package.json
- tests/core/recipe-validation.test.ts
- tests/ui/sidebar.spec.ts
- src/providers/codex-relocation.ts
- scripts/codex-resume-smoke.ts
- src/help/content.ts
- src/webview/help.ts
- skills/contextory-plan/SKILL.md
- skills/contextory-implement/SKILL.md
- src/agents/instructions.ts
- src/core/intake.ts
- src/editor/intake.ts
- src/webview/intake.ts
- tests/integration/intake.test.ts
- tests/ui/agent-runs.spec.ts
- src/service/lattix.ts
- tests/integration/lattix.test.ts
- src/editor/visible-queue.ts
- media/sidebar.css
- src/webview/tools.ts
- tests/ui/theme.spec.ts
- tests/ui/tools.spec.ts
- src/projects/service.ts
- src/projects/migration.ts
- src/projects/dependency-graph.ts
- src/projects/lattix/intake-panel.ts
- src/webview/projects.ts
- src/webview/dependency-graph.ts
- src/storage/cleanup.ts
- src/worktrees/manager.ts
- src/service/application.ts
- tests/integration/unification.test.ts
- tests/integration/dependency-graph.test.ts
- tests/ui/projects.spec.ts

