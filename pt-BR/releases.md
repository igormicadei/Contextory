# Versões e releases do projeto

## Inspecione o histórico de versões do repositório

Abra Ferramentas > Versões e publicações para explorar as versões do repositório inteiro. Ao selecionar uma versão, a aba mostra os commits do Git e os arquivos locais correspondentes de artifacts ou dist. As notas vêm de docs/releases/<tag>.md ou da seção da versão no changelog configurado, lidas no commit registrado da tag. Quando não há notas, consulte a lista de commits da versão.

Clique em um arquivo local para abri-lo. Use o menu de contexto para escolher um editor, abrir ao lado, mostrar no Explorador de Arquivos, abrir a pasta no Windows Terminal ou copiar o arquivo ou caminho. O histórico também está disponível em contextory_version_get. A observação de uma tag local não comprova a publicação remota.

Para uma versão anterior, selecione Baixar do GitHub nos detalhes da versão e escolha o arquivo e o destino. O Contextory usa a CLI do GitHub (gh) para o remoto configurado e a tag exata da versão. Ele confere o tamanho e o SHA-256 do arquivo com o digest do GitHub ou o checksum publicado junto com ele. A janela de salvamento começa na pasta Downloads.

![Versões do projeto e detalhes de releases no Panel do editor.](../assets/panel-versions.png)

Versions capturado da aplicação.

## Prepare, aplique e publique separadamente

1. Faça checkout do branch de release configurado antes de preparar um plano: inspecione a versão proposta, HEAD, arquivos de versão e changelog. A preparação não edita o código.
2. Revise a documentação Lattix canônica existente e atualize-a para mudanças de comportamento, configuração ou versão do Lattix incluídas nesta release, mantendo os idiomas pareados. Alinhe os arquivos de versão configurados e lockfiles, o changelog ou docs/releases/<tag>.md e os metadados do pacote/release à versão proposta; gere novamente a documentação e confira o artefato final no commit exato da release.
3. Se houver uma auditoria de documentação revisada, a preparação confere o fingerprint atual e registra no plano o fingerprint correspondente aos arquivos planejados. Uma auditoria desatualizada bloqueia a preparação.
4. Com autorização para a release, aplique o plano revisado para criar o commit de versão e a tag local anotada. Resolva planos obsoletos ou alterações locais alheias antes de aplicar.
5. Publique a tag exata em uma ação separada usando o remoto Git e autenticação configurados. Verifique o estado remoto. Aplicar localmente não publica pacotes da extensão, releases nem o site de documentação.
6. Se a tag de um release existente divergir do registro, reconcilie somente depois de confirmar que o objeto da tag anotada e o commit esperados coincidem na tag local e no remoto de push configurado. A operação acrescenta uma revisão auditada e nunca escreve refs Git.
7. Depois de um resultado incerto, recupere a operação com seu ID/entrada originais. Nunca force nem substitua uma tag existente. Cancele apenas planos ainda não aplicados.

Inspecionar e preparar; usar IDs/revisões retornados nas próximas ações

```powershell
node dist/contextory.mjs versions
node dist/contextory.mjs release-prepare minor --operation prepare-unique-id
node dist/contextory.mjs release-reconcile REL-ID REV TAG-OBJECT COMMIT "Verified local and remote tag refs" --operation reconcile-unique-id
node dist/contextory.mjs versions REL-ID --offset 0 --limit 20
```

> Implementar software ou reescrever documentação não autoriza lançar o repositório. Publicação de release e instalação em um editor ativo continuam sendo ações separadas do usuário.

[Leia as notas da versão 0.19.1](release-v0-19-1.md)

## Configure adaptadores de versão

contextory.release.json aceita schemaVersion, initialVersion, tagPrefix, remote, branch opcional, changelogPath e versionFiles. Adaptadores JSON selecionam caminhos de chaves; adaptadores de texto usam substituições delimitadas por prefixo/sufixo. Use arquivos comuns relativos ao repositório. Planos vinculam o estado exato das fontes/configuração e preservam alterações alheias.

Registros semânticos associados entre limites de releases continuam sendo associações de intervalo, não prova de inclusão em um commit. Revisões e histórico de releases continuam exportáveis.

## Fontes

- src/releases/manager.ts
- src/releases/docs-fingerprint.ts
- src/releases/git.ts
- src/releases/config.ts
- src/releases/notes.ts
- src/webview/versions.ts
- src/webview/releases.ts
- tests/integration/releases.test.ts
- contextory.release.json
- src/releases/github-download.ts
- tests/integration/release-files.test.ts
- src/contracts/tools.ts
- src/cli.ts
- src/cli-commands.ts
- src/service/application.ts
- src/core/history.ts
- src/agents/instructions.ts
- tests/integration/headless.test.ts

