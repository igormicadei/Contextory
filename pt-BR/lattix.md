# Integração e referência de interface do Lattix

## Use o contexto opcional do projeto no Lattix

O Contextory pode ler metadados do catálogo e até 40 observações de dependências do Lattix por meio de um host confiável de extensões do VS Code. A configuração de projeto contextory.lattixEnabled controla a conexão opcional. Vincule a pasta exata do repositório no Lattix e peça ao agente para usar contextory_lattix_get. A integração valida que os projetos e as dependências retornados pertencem à pasta ativa e não altera o Lattix.

Resultados indisponíveis, sem suporte ou parciais do Lattix são identificados como tal. Solicitações, análise de código, documentação e releases continuam funcionando sem o Lattix. Trate os metadados como informação de referência e confirme-os nas fontes do repositório antes de alterar o código ou a documentação da release.

## Use a referência visual do Lattix

O Contextory usa o layout e o design visual do Lattix como referência para Trabalho, Solicitações, Aprovações e abas de ferramentas do editor, mantendo o seletor de projetos, a entrada de solicitações, a governança de revisão e o comportamento do progresso. Os estilos compartilhados usam os tokens atuais do tema do VS Code para as superfícies da barra lateral, do painel e do editor.

## Mantenha a documentação Lattix atualizada

Durante cada release autorizada, revise a documentação Lattix do repositório com base no comportamento atual da integração, nas configurações e nos estilos compartilhados. Atualize-a para mudanças de comportamento, configuração ou versões suportadas e mantenha os idiomas obrigatórios pareados. Se não houver uma página Lattix, crie docs/lattix.md e adicione um link no índice da documentação, esteja a extensão, o MCP ou o serviço Lattix instalado ou não. Se não houver mudanças no Lattix, confirme que a página atual continua correta sem adicionar conteúdo duplicado.

## Fontes

- src/service/lattix.ts
- src/contracts/tools.ts
- package.json
- media/sidebar.css

