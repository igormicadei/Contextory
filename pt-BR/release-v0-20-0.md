# Lançamento v0.20.0

## Resumo da versão

O Contextory 0.20.0 adiciona uma auditoria portátil e somente de leitura do layout de projetos e um fluxo de limpeza para projetos Python, Rust, web e outras tecnologias. Ele informa documentação, testes, saídas geradas e retidas, configuração de implantação e worktrees sem mover arquivos. As operações Git gerenciadas preservam arquivos não rastreados e só reconciliam um merge externo quando a origem, os pais e a árvore resultante podem ser verificados. As orientações de limpeza reutilizam o checkout atual, reconciliam nele alterações e evidências de worktrees destacados e aposentam worktrees inativos seguros pelo Git. O script de limpeza verifica processos usando a saída gerada antes de percorrê-la e só encerra processos que o sistema operacional confirmar após a confirmação explícita do PID, protegendo editores, serviços e proprietários do ledger. A página bilíngue da versão 0.19.5 e os redirecionamentos foram restaurados. Os caminhos existentes dos projetos não são migrados automaticamente.

## Instale e verifique

1. Baixe no GitHub o VSIX v0.20.0 e o checksum .sha256 correspondente.
2. Confira o SHA-256 do VSIX com o checksum e instale em Extensões > Instalar do VSIX.

[Baixe a release v0.20.0](https://github.com/igormicadei/Contextory/releases/tag/v0.20.0)

## Fontes

- docs/releases/v0.20.0.md

