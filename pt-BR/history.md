# Histórico de releases e documentos preservados

## Contextory 0.20.0

O Contextory 0.20.0 adiciona uma auditoria portátil e somente de leitura do layout de projetos e um fluxo de limpeza para projetos Python, Rust, web e outras tecnologias. Ele informa documentação, testes, saídas geradas e retidas, configuração de implantação e worktrees sem mover arquivos. As operações Git gerenciadas preservam arquivos não rastreados e só reconciliam um merge externo quando a origem, os pais e a árvore resultante podem ser verificados. As orientações de limpeza reutilizam o checkout atual, reconciliam nele alterações e evidências de worktrees destacados e aposentam worktrees inativos seguros pelo Git. O script de limpeza verifica processos usando a saída gerada antes de percorrê-la e só encerra processos que o sistema operacional confirmar após a confirmação explícita do PID, protegendo editores, serviços e proprietários do ledger. A página bilíngue da versão 0.19.5 e os redirecionamentos foram restaurados. Os caminhos existentes dos projetos não são migrados automaticamente.

A versão 0.17.0 adiciona uma aba Agentes por projeto para Codex, Claude Code e IBM Bob, além de uma mensagem de preparação em Versões e lançamentos.

A vers?o 0.16.0 agrupa os guias de ajuda por assunto, melhora os layouts das abas do Contextory no editor e re?ne o hist?rico de vers?es, as notas das tags e os arquivos locais de lan?amento.

A versão 0.15.0 aplica a confiança já concedida no Codex ao novo caminho após uma mudança de pasta verificada, reconecta a conversa salva selecionada e adiciona a aba Releases para pacotes e checksums locais.

A versão 0.14.0 abre as seis ferramentas do workspace em abas próprias e responsivas do editor e preserva o armazenamento do projeto ao mover sua pasta dentro do mesmo perfil do editor. A configuração e o reparo de hooks nativos removem entradas gerenciadas obsoletas.

A versão 0.13.0 adiciona validação de receitas de verificação com diagnósticos e correção segura iniciada pelo usuário, sincronização Git de pedidos e marcos com confirmação de prontidão antes da integração, dispensas auditáveis de critérios e relatórios que distinguem o cancelamento da conclusão. A continuação após aprovação mantém as proteções por sessão e a interface de Aprovações como alternativa. As páginas das releases anteriores estão preservadas abaixo.

[Instale o pacote estável mais recente](install.md)

[Leia as notas da versão 0.20.0](release-v0-20-0.md)

[Leia as notas da versão 0.19.5](release-v0-19-5.md)

[Leia as notas da versão 0.19.4](release-v0-19-4.md)

[Leia as notas da versão 0.19.3](release-v0-19-3.md)

[Leia as notas da versão 0.18.0](release-v0-18-0.md)

[Leia as notas da versão 0.17.0](release-v0-17-0.md)

[Leia as notas da vers?o 0.16.0](release-v0-16-0.md)

[Leia as notas da versão 0.15.0](release-v0-15-0.md)

[Leia as notas da versão 0.14.0](release-v0-14-0.md)

[Leia as notas da versão 0.13.0](release-v0-13-0.md)

[Leia o changelog do repositório](https://github.com/igormicadei/Contextory/blob/main/CHANGELOG.md)

## Leia o material histórico como histórico

O changelog original, notas de release, planos, registros de validação e versões das skills ficam preservados byte a byte no arquivo de migração. URLs HTML existentes continuam abrindo uma página atual de compatibilidade; o arquivo preserva o material original em inglês para revisão histórica detalhada. Instruções históricas podem diferir do comportamento atual.

[Consultar releases e artefatos publicados](https://github.com/igormicadei/Contextory/releases)

## Fontes

- src/releases/manager.ts
- .documentation/legacy/docs/NATIVE-AGENT-PLAN.md
- .documentation/legacy/docs/CODEBASE-INTELLIGENCE-PLAN.md
- .documentation/legacy/docs/VALIDATION.md

