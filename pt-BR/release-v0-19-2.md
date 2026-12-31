# Lançamento v0.19.2

## Recupere a configuração após recarregar o Extension Host

A ativação limpa o aviso de alteração da configuração quando os fingerprints salvos dos provedores não mudaram. Uma alteração real posterior ainda pode exibir o aviso configurado ou oferecer a reinicialização.

## Mantenha o planejamento e o histórico de releases confiáveis

O planejamento de releases aceita o manifesto de documentação revisado no schema 2 sem migrar seu schema nem alterar o histórico de auditoria. A reconciliação do histórico verifica a tag publicada exata no repositório local e no remoto e nunca move uma referência Git.

## Aplique o sistema visual Lattix nas ferramentas do workspace

Trabalho, Solicitações, Aprovações e contexto do projeto usam o sistema visual Lattix atualizado e mantêm os fluxos existentes de projeto, solicitação e revisão do Contextory.

## Atualize dependências e orientações de release

Os lockfiles das dependências cross-spawn e minimatch foram atualizados; as auditorias completas e de produção não encontraram vulnerabilidades. O fluxo de release agora exige revisar a documentação Lattix canônica e alinhar arquivos de versão, notas da release, metadados do pacote, documentação gerada e artefato final. A página Lattix continua atual porque esta release não altera seu comportamento nem sua configuração.

## Instale e verifique

1. Compare o SHA-256 do VSIX com o arquivo de checksum correspondente.
2. No VS Code, escolha Extensões: Instalar do VSIX, selecione o pacote e recarregue a janela.

[Baixe a release 0.19.2](https://github.com/igormicadei/Contextory/releases/tag/v0.19.2)

## Fontes

- src/extension.ts
- src/providers/reload.ts
- src/releases/manager.ts
- src/releases/docs-fingerprint.ts
- src/releases/git.ts
- src/releases/config.ts
- src/service/lattix.ts
- package.json
- package-lock.json
- AGENTS.md
- docs/lattix.md
- docs/PROJECT-RELEASES.md
- skills/contextory-workflow/SKILL.md
- tests/core/reload.test.ts
- tests/integration/releases.test.ts
- tests/ui/theme.spec.ts

