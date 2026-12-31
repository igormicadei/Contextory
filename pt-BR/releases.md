# Versões e releases do projeto

## Inspecione o histórico de versões do repositório

Abra Ferramentas > Versões e publicações para explorar o repositório inteiro. Selecione uma versão para ver os commits Git exatos, os metadados da release e os arquivos locais correspondentes. As notas em linguagem natural vêm de docs/releases/<tag>.md ou da seção correspondente no changelog configurado, lidas no commit registrado da tag. Se as notas estiverem ausentes, informe essa lacuna em vez de apresentar a lista de commits como notas da release. O horário do anotador da tag e o horário de publicação remota verificada são eventos separados; horários históricos desconhecidos continuam desconhecidos.

Clique em um arquivo local para abri-lo. Use o menu de contexto para escolher um editor, abrir ao lado, mostrar no Explorador de Arquivos, abrir a pasta no Windows Terminal ou copiar o arquivo ou caminho. O histórico também está disponível em contextory_version_get. A observação de uma tag local não comprova a publicação remota.

Para uma versão anterior, selecione Baixar do GitHub nos detalhes da versão e escolha o arquivo e o destino. O Contextory usa a CLI do GitHub (gh) para o remoto configurado e a tag exata da versão. Ele confere o tamanho e o SHA-256 do arquivo com o digest do GitHub ou o checksum publicado junto com ele. A janela de salvamento começa na pasta Downloads.

![Versões do projeto e detalhes de releases no Panel do editor.](../assets/panel-versions.png)

Versions capturado da aplicação.

## Prepare, aplique e publique separadamente

1. Faça checkout do branch de release configurado antes de preparar um plano: inspecione a versão proposta, HEAD, arquivos de versão e changelog. A preparação não edita o código.
2. Revise a documentação Lattix do repositório somente se o projeto tiver código-fonte, configuração ou comportamento específico do Lattix afetado por esta release. Atualize-a para as mudanças relevantes e mantenha os idiomas obrigatórios pareados. Se esse projeto não tiver uma página Lattix canônica, adicione uma ao corpus existente ou crie docs/lattix.md e inclua um link; não crie um espaço reservado em projetos sem relação com Lattix. Alinhe arquivos de versão e lockfiles configurados, notas da release, changelog, metadados do pacote/release, documentação gerada e links atuais de instalação/download com a versão proposta. Confira o artefato final no commit exato da release.
3. Escreva notas em linguagem natural a partir dos commits exatos entre a base verificada da release e o alvo da tag. Comece pelo resultado visível ao usuário, agrupe adições, melhorias e correções relevantes e descreva mudanças incompatíveis, etapas de migração e limitações pertinentes. Inclua apenas resultados sustentados por esses commits. Omita trabalho interno, a menos que afete os usuários. Mantenha nomes de branches, listas de commits, hashes completos, IDs do ledger e horários nos metadados da release, não nas notas.
4. Se docs/releases/<tag>.md já existir, preserve-a somente quando ela contiver as notas informadas; o plano mantém a página sem alterações. Se o resumo não corresponder, reconcilie a página antes de preparar. O planejador nunca sobrescreve uma página de release existente.
5. Mantenha como metadados da release o branch, a relação exata de commits e hashes dos pais, os commits de base/HEAD, o objeto da tag anotada, o horário do anotador da tag e o horário de publicação verificada. Mostre o horário da tag separado do horário de publicação; só registre a publicação após verificar a tag remota exata. Nunca substitua pelo horário de um commit nem invente um horário histórico desconhecido.
6. Se houver uma auditoria de documentação revisada, a preparação confere o fingerprint atual e registra no plano o fingerprint correspondente aos arquivos planejados. Uma auditoria desatualizada bloqueia a preparação.
7. Com autorização para a release, aplique o plano revisado para criar o commit de versão e a tag local anotada. Resolva planos obsoletos ou alterações locais alheias antes de aplicar.
8. Publique a tag exata em uma ação separada usando o remoto Git e autenticação configurados. Verifique o estado remoto. Aplicar localmente não publica pacotes da extensão, releases nem o site de documentação.
9. Se a tag de um release existente divergir do registro, reconcilie somente depois de confirmar que o objeto da tag anotada e o commit esperados coincidem na tag local e no remoto de push configurado. A operação acrescenta uma revisão auditada e nunca escreve refs Git.
10. Depois de um resultado incerto, recupere a operação com seu ID/entrada originais. Nunca force nem substitua uma tag existente. Cancele apenas planos ainda não aplicados.

Inspecionar e preparar; usar IDs/revisões retornados nas próximas ações

```powershell
node dist/contextory.mjs versions
node dist/contextory.mjs release-prepare minor --notes-file .artifacts/release-notes.md --operation prepare-unique-id
node dist/contextory.mjs release-reconcile REL-ID REV TAG-OBJECT COMMIT "Verified local and remote tag refs" --operation reconcile-unique-id
node dist/contextory.mjs versions REL-ID --offset 0 --limit 20
```

> Implementar software ou reescrever documentação não autoriza lançar o repositório. Publicação de release e instalação em um editor ativo continuam sendo ações separadas do usuário.

[Leia as notas da versão 0.21.0](release-v0-21-0.md)

[Leia as notas da versão 0.19.5](release-v0-19-5.md)

[Leia as notas da versão 0.19.4](release-v0-19-4.md)

[Leia as notas da versão 0.19.3](release-v0-19-3.md)

## Configure adaptadores de versão

contextory.release.json aceita schemaVersion, initialVersion, tagPrefix, remote, branch opcional, changelogPath e versionFiles. Adaptadores JSON selecionam caminhos de chaves; adaptadores de texto usam substituições delimitadas por prefixo/sufixo. Use arquivos comuns relativos ao repositório. Planos vinculam o estado exato das fontes/configuração e preservam alterações alheias.

Registros semânticos associados entre limites de releases continuam sendo associações de intervalo, não prova de inclusão em um commit. Revisões e histórico de releases continuam exportáveis.

## Integrar trabalho concluído antes de preparar uma versão

Em Versões, Revisar trabalho concluído mostra os HEADs e bloqueios. Integrar trabalho selecionado preserva branches das fontes destacadas e segue prontidão e merges normais de marco → pedido → main. Licenças, sessões ou jobs ativos, trabalho inacabado, arquivos alterados, históricos sem relação, referências movidas e conflitos bloqueiam integração insegura. A preparação aguarda trabalho concluído elegível. Execute verificações finais e prepare o plano a partir do HEAD resultante da main. A integração não cria tags nem publica versões.

A limpeza examina todos os checkouts vinculados, incluindo tarefas destacadas inativas. Um checkout só é aposentado após seus commits únicos e todos os caminhos necessários rastreados, não rastreados e ignorados estarem integrados, já presentes ou preservados com segurança, sem consumidores. Conteúdo desconhecido ou alterado permanece bloqueado com inventário. O Git mantém uma branch da fonte, remove somente um worktree limpo sem força e verifica a remoção do registro. Checkouts ativos e de serviço ou implantação permanecem separados.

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
- src/worktrees/manager.ts
- src/service/application.ts
- tests/integration/unification.test.ts

