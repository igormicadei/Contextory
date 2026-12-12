# Lançamento v0.18.0

## Enfileire a próxima solicitação enquanto o agente trabalha

Abra Ferramentas > Agentes > Fila de solicitações para enviar outra solicitação durante o trabalho atual. O Contextory guarda o texto original e usa uma chamada separada ao modelo para preparar o título, a descrição e os critérios. Você pode revisar o rascunho, repetir a preparação se houver falha ou remover um item pendente.

Uma conversa gerenciada ou um hook Stop confiável do Codex ou do Claude Code pode oferecer a primeira solicitação pronta após a conclusão do trabalho atual e de suas revisões. Os agentes também podem consultar e assumir o próximo item pronto pelo MCP.

[Leia o guia da fila de solicitações](user-guide.md)

## Consulte o contexto do projeto no Lattix

Quando a extensão Lattix está disponível no mesmo host confiável do VS Code, contextory_lattix_get consulta metadados do catálogo e observações de dependências da pasta vinculada. A configuração de projeto contextory.lattixEnabled controla a conexão opcional.

[Leia o guia de configuração do Lattix](user-guide.md)

## Audite o uso do disco e limpe os arquivos de lançamento

Use contextory_disk_usage_get para inspecionar os arquivos gerados de um projeto ou a CLI disk-audit para comparar os projetos de uma pasta. Esses relatórios nunca excluem arquivos. Após publicar uma versão do Contextory, npm run release:finish verifica a tag, os downloads e a documentação, mantém localmente o VSIX estável mais recente e seu checksum, e limpa os arquivos do build. Com a release autorizada pelo usuário verificada e sem revisões pendentes no Contextory, esse comando documentado não exige aprovação adicional do Contextory; as permissões do cliente nativo continuam valendo.

[Leia o fluxo de build e armazenamento](contributing.md)

## Instale e verifique

1. Baixe contextory-workspace-0.18.0.vsix e o arquivo .sha256 correspondente na release v0.18.0 do GitHub.
2. Compare o SHA-256 do pacote com o checksum fornecido.
3. Escolha Extensões > Instalar do VSIX, selecione o pacote e recarregue o editor.

[Baixe a versão 0.18.0](https://github.com/igormicadei/Contextory/releases/tag/v0.18.0)

## Fontes

- src/webview/intake.ts
- src/core/intake.ts
- src/editor/intake.ts
- src/hooks/launcher.ts
- src/service/lattix.ts
- src/storage/disk-usage.mts
- scripts/verify-release.mjs
- scripts/retain-release.mjs
- tests/integration/intake.test.ts
- tests/integration/lattix.test.ts
- tests/integration/storage-maintenance.test.ts
- tests/ui/agent-runs.spec.ts

