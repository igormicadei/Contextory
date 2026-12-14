# Integração e referência de interface do Lattix

## Use o contexto opcional do projeto no Lattix

O Contextory pode ler metadados do catálogo e até 40 observações de dependências do Lattix por meio de um host confiável de extensões do VS Code. A configuração de projeto contextory.lattixEnabled controla a conexão opcional. Vincule a pasta exata do repositório no Lattix e peça ao agente para usar contextory_lattix_get. A integração valida que os projetos e as dependências retornados pertencem à pasta ativa e não altera o Lattix.

Resultados indisponíveis, sem suporte ou parciais do Lattix são identificados como tal. Solicitações, análise de código, documentação e releases continuam funcionando sem o Lattix. Trate os metadados como informação de referência e confirme-os nas fontes do repositório antes de alterar o código ou a documentação da release.

A documentação e as observações de código indexadas pelo Contextory podem complementar um rascunho do Lattix somente quando as raízes canônicas dos projetos coincidem. Confirme as afirmações nos arquivos atuais do projeto e ignore entradas ausentes, desatualizadas ou parciais. O Lattix continua gerando rascunhos a partir dos arquivos do repositório quando o Contextory está indisponível; as aprovações do Contextory não bloqueiam a prévia de metadados nem a gravação confirmada pelo usuário no Lattix.

## Use a referência visual do Lattix

O Contextory usa o layout e o design visual do Lattix como referência para Trabalho, Solicitações, Aprovações e abas de ferramentas do editor, mantendo o seletor de projetos, a entrada de solicitações, a governança de revisão e o comportamento do progresso. Os estilos compartilhados usam os tokens atuais do tema do VS Code para as superfícies da barra lateral, do painel e do editor.

## Mantenha a documentação Lattix atualizada

Durante uma release autorizada, revise a documentação Lattix do repositório somente quando o projeto tiver código-fonte, configuração ou comportamento específico do Lattix. Atualize-a para mudanças relevantes da release e mantenha os idiomas obrigatórios pareados. Se esse projeto não tiver uma página Lattix canônica, adicione uma ao corpus de documentação existente ou crie e vincule docs/lattix.md. Não crie um espaço reservado para um projeto sem relação com Lattix, esteja a extensão ou o MCP instalado ou não. Se não houver mudanças no comportamento ou na configuração do Lattix, mantenha a página correta sem adicionar conteúdo duplicado.

## Fontes

- src/service/lattix.ts
- src/contracts/tools.ts
- package.json
- media/sidebar.css

