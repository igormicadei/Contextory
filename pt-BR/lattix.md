# Coleção de projetos e compatibilidade com Lattix

## Use o contexto opcional do projeto no Lattix

A coleção agora é incluída. A interface histórica de enriquecimento opcional permanece como leitura de compatibilidade para a raiz exata e não exige uma segunda extensão.

O Contextory pode ler metadados do catálogo e até 40 observações de dependências do Lattix por meio de um host confiável de extensões do VS Code. A configuração de projeto contextory.lattixEnabled controla a conexão opcional. Vincule a pasta exata do repositório no Lattix e peça ao agente para usar contextory_lattix_get. A integração valida que os projetos e as dependências retornados pertencem à pasta ativa e não altera o Lattix.

Resultados indisponíveis, sem suporte ou parciais do Lattix são identificados como tal. Solicitações, análise de código, documentação e releases continuam funcionando sem o Lattix. Trate os metadados como informação de referência e confirme-os nas fontes do repositório antes de alterar o código ou a documentação da release.

A documentação e as observações de código indexadas pelo Contextory podem complementar um rascunho do Lattix somente quando as raízes canônicas dos projetos coincidem. Confirme as afirmações nos arquivos atuais do projeto e ignore entradas ausentes, desatualizadas ou parciais. O Lattix continua gerando rascunhos a partir dos arquivos do repositório quando o Contextory está indisponível; as aprovações do Contextory não bloqueiam a prévia de metadados nem a gravação confirmada pelo usuário no Lattix.

## Use a referência visual do Lattix

O Contextory usa o layout e o design visual do Lattix como referência para Trabalho, Solicitações, Aprovações e abas de ferramentas do editor, mantendo o seletor de projetos, a entrada de solicitações, a governança de revisão e o comportamento do progresso. Os estilos compartilhados usam os tokens atuais do tema do VS Code para as superfícies da barra lateral, do painel e do editor.

## Mantenha a documentação Lattix atualizada

Durante uma release autorizada, revise a documentação Lattix do repositório somente quando o projeto tiver código-fonte, configuração ou comportamento específico do Lattix. Atualize-a para mudanças relevantes da release e mantenha os idiomas obrigatórios pareados. Se esse projeto não tiver uma página Lattix canônica, adicione uma ao corpus de documentação existente ou crie e vincule docs/lattix.md. Não crie um espaço reservado para um projeto sem relação com Lattix, esteja a extensão ou o MCP instalado ou não. Se não houver mudanças no comportamento ou na configuração do Lattix, mantenha a página correta sem adicionar conteúdo duplicado.

## Uma coleção e área de trabalho por projeto

A atividade Contextory reúne a coleção de projetos e o trabalho atual. Abra os detalhes para consultar metadados, locais, documentação, dependências, artefatos e atividade. A navegação compartilhada oferece Desenvolvimento, Documentação, Dependências, Armazenamento, Versões e Worktrees, preservando os fluxos existentes de pedidos, especificações e aprovações.

O Contextory mantém a identidade da extensão. Há um serviço, runtime de agentes nativos, pipeline de documentação e configuração. Os módulos importados do Lattix preservam proveniência e nomes de compatibilidade; o broker, servidor MCP e instalador de skills independentes não são incluídos.

Encontre a coleção de projetos mapeados na visualização Projetos, no ícone de atividade do Contextory, ao lado do trabalho atual. Se estiver oculta, use Exibir: Abrir Exibição e selecione Projetos. As entradas existentes do Lattix aparecem após executar Contextory Projects: Import Legacy Lattix Collection e confirmar a prévia; uma coleção vazia antes da importação não indica perda dos projetos legados.

O suporte de agentes do Lattix inclui rascunhos de metadados com Codex, Claude Code e IBM Bob nativos, modelos de linguagem do VS Code, prioridade de provedores e preferências de modelo/esforço, metadados bilíngues baseados em fontes e atualização automática da documentação. A descoberta nativa e o transporte JSON-lines compartilhados pertencem ao Contextory. A skill canônica contextory-projects cobre o ciclo unificado, lattix-projects preserva orientações compatíveis de projetos/dependências e contextory-project-metadata incorpora as regras legadas de lattix-documetation. Esses adaptadores e skills usam as conversas dos clientes nativos; não criam um agente de programação separado.

Projetos e Trabalho atual compartilham uma aba Contextory na barra lateral. Execute Contextory: Reunir painéis na barra lateral na Paleta de Comandos ou no título de uma das visualizações, ou Manter Projetos e Trabalho juntos em Trabalho, para reunir posições separadas ou ocultas. O comando move somente esses dois painéis nativos e expande ambos. Arraste o divisor para redimensioná-los. Se Projetos for movido para uma entrada própria, o título e o ícone o identificam como Lattix, mantendo-o na extensão Contextory. As posições dos outros painéis e o serviço em execução são preservados.

A aba de Detalhes do projeto começa com o nome do projeto mapeado, seguido de Detalhes do projeto. Reabrir o mesmo projeto revela o painel existente. Mudanças salvas no nome atualizam o título nativo da aba, preservando alterações não salvas do formulário e seu aviso para recarregar.

## Importar uma coleção existente do Lattix

Execute Contextory Projects: Import Legacy Lattix Collection e revise origem e contagens. O importador verifica os fingerprints dos catálogos, serializa gravações no destino, preserva a origem como proveniência e registra a importação. Metadados, campos personalizados, IDs, posições, grupos, histórico de dependências e layout são mantidos. O catálogo legado e os registros dos projetos permanecem intactos. Destino preenchido ou prévia alterada exige reconciliação.

As novas preferências usam contextory.projects.*. Preferências explícitas de lattix.* continuam como alternativa até escolher a configuração canônica. Aliases legados só são registrados quando a extensão independente está ausente. Arquivos e skills de propriedade independente são preservados. Desinstalar ou desabilitar a outra extensão é uma ação separada.

## Ver quem utiliza uma biblioteca mapeada

Abra o Taskwright nos detalhes para ver Usa e Usado por. O grafo direcionado segue consumidor → provedor e inclui conexões transitivas e ciclos. Foque um nó ou escolha Todos os projetos mapeados; Abrir projeto navega até os detalhes. A lista de evidências oferece uma alternativa textual ao grafo.

lattix_dependency_graph_get combina relações de instalação preservadas com declarações atuais de package.json, pyproject.toml, requirements.txt, requirements-dev.txt e .gitmodules na raiz, além de caminhos explícitos de localPackages. Aliases npm e nomes Python normalizados só são associados a provedores mapeados únicos. Nenhum pacote é instalado e pastas arbitrárias não são percorridas. Raízes indisponíveis, nomes ambíguos e declarações não suportadas permanecem lacunas. Instalações históricas e dependências declaradas não provam uso em execução; bibliotecas não mapeadas e caminhos de monorepo não listados ficam fora da cobertura.

## Usar uma conexão MCP com identidades explícitas

As ferramentas lattix_* continuam disponíveis pelo Contextory. Seu projectId é um UUID da coleção; contextoryProjectId opcional seleciona o serviço e workspaceId distingue contextos do editor. As ferramentas de fluxo mantêm o projectId do Contextory. Não troque esses espaços de identidade. Leituras da coleção e do grafo funcionam sem editor; operações exclusivas do editor informam a capacidade ausente e usam prévia e confirmação quando conectadas. A skill canônica contextory-projects descreve o ciclo unificado; as entradas de consulta, fluxo e armazenamento mantêm compatibilidade com clientes anteriores.

## Compartilhar atualizações entre janelas do VS Code

Janelas do VS Code no mesmo host de extensão que usam a mesma coleção do Contextory compartilham atualizações automáticas. Um worker mantém a responsabilidade por cada projeto canônico durante toda a atualização de metadados/documentação ou verificação de dependências, incluindo a gravação. Outras janelas ignoram esse trabalho enquanto ele está ocupado; projetos diferentes podem avançar independentemente. O serviço existente de cada projeto continua compartilhando trabalho acompanhado, verificações e eventos do registro com suas janelas conectadas.

A responsabilidade é renovada enquanto o trabalho é executado. Um proprietário ativo ou cuja identidade não possa ser verificada é preservado mesmo quando seu heartbeat está antigo, evitando duplicar um worker lento. O cancelamento libera a responsabilidade após o encerramento do trabalho; um proprietário que saiu pode ser substituído, com locks abandonados expirando após 30 segundos. As consultas automáticas às fontes compartilham um intervalo de 30 segundos. Fingerprints concluídos não são repetidos; tentativas de documentação com falha ou interrompidas podem ser repetidas após o intervalo existente de cinco minutos. Os rascunhos continuam verificando as fontes e os metadados atuais antes da gravação.

Todas as janelas observam alterações salvas na coleção, incluindo substituições atômicas e a primeira importação legada. A coleção e os grafos de dependências mapeadas são atualizados automaticamente; verificações periódicas dos detalhes também detectam edições diretas no manifesto do projeto. Um formulário editável de Detalhes do Projeto preserva sua entrada e oferece Recarregar projeto quando os dados salvos mudam. A recarga pede confirmação antes de substituir campos não salvos; as gravações normais mantêm a verificação de conflitos. Fechar uma janela não desconecta as demais do serviço compartilhado do projeto.

Instale a extensão atualizada e recarregue cada janela participante do VS Code para que todas usem este protocolo de coordenação. Os dados existentes da coleção e os recibos antigos de atualização continuam legíveis. Perfis diferentes precisam do mesmo armazenamento da coleção, e janelas remotas devem se conectar ao mesmo host de extensão; esta é uma coordenação local, não uma replicação em nuvem. A seleção do workspace, as conversas nativas e os formulários não salvos continuam vinculados à sua própria janela.

1. Abra o Contextory em duas janelas do VS Code que compartilhem a mesma coleção e mantenha a atualização automática da documentação ou verificação de dependências habilitada em uma janela confiável.
2. Altere uma fonte de um projeto mapeado ou salve seus metadados. Um worker elegível processa a atualização; observe o resultado salvo aparecer na outra janela.
3. Se os Detalhes do Projeto estiverem abertos, mantenha sua entrada não salva ou escolha Recarregar projeto e confirme a substituição quando quiser carregar os novos valores salvos.

![Detalhes do Projeto com um título local não salvo e um aviso persistente que oferece Recarregar projeto.](../assets/project-window-sync.png)

A visualização real de Detalhes do Projeto preserva um título não salvo enquanto exibe um aviso de alteração dos dados compartilhados; os registros são exemplos de teste.

## Ordenar o armazenamento do projeto e abrir a limpeza

Em Projetos, abra os Detalhes do projeto e escolha Armazenamento da pasta. Clique em Pasta, Tamanho ou Proporção em qualquer tabela para ordenar de forma crescente; clique novamente no mesmo cabeçalho para inverter a ordem. Use Tab para focar um cabeçalho e Enter ou Espaço para ativá-lo. A seta e o estado de ordenação para leitores de tela indicam a ordem selecionada.

Os nomes usam ordem natural, como cache2 antes de cache10. Tamanhos e proporções usam os bytes originais, ordenando MiB e GiB corretamente; valores iguais preservam a ordem da leitura. Cada pasta vinculada e tabela mantém sua escolha ao atualizar os resultados ou voltar ao projeto enquanto esta tela permanece aberta. A ordenação abrange as linhas exibidas; a contagem de pastas omitidas continua indicando os limites da leitura.

Escolha Analisar limpeza para abrir a rotina de armazenamento com revisão do projeto. O Contextory reconhece a pasta da área de trabalho mesmo com diferenças entre maiúsculas e minúsculas na unidade do Windows ou um alias canônico. Projetos e worktrees distintos permanecem separados. Uma pasta desconhecida nunca é redirecionada para outro projeto. Ordenar não seleciona arquivos nem executa a limpeza.

![Tabelas de armazenamento dos Detalhes do projeto com Proporção em ordem decrescente](../assets/project-storage-sort.png)

Dados de exemplo renderizados: a primeira tabela mantém a proporção numérica em ordem decrescente após a atualização; as tabelas de pastas aninhadas e vinculadas preservam ordens independentes.

## Fontes

- src/service/lattix.ts
- src/contracts/tools.ts
- package.json
- media/sidebar.css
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
- src/editor/workspace-folders.ts
- src/extension.ts
- src/projects/lattix/intake-view.ts
- tests/integration/workspace-folders.test.ts
- tests/ui/portfolio-storage.spec.ts

