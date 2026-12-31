# Compile, documente e contribua

## Prepare o desenvolvimento

Compilar e executar verificações do projeto

```powershell
npm ci
npx playwright install chromium
npm run check
```

Use Node.js 24+, npm e Python 3.10+ para testes de análise. npm run check executa verificação de drift das skills, TypeScript, build de produção, testes de backend e interface. Testes opcionais de modelo real precisam do runtime de embeddings preparado separadamente. A qualificação em hosts continua separada.

Abra o repositório no VS Code. Na raiz do repositório, execute npm run prepare:debug para compilar o código e preparar o ambiente isolado do VS Code. Na tela Run and Debug, execute a configuração Contextory Companion para iniciar a extensão a partir do código. Para conectar o depurador, defina noDebug como false nessa configuração, coloque um breakpoint e pressione F5. Gere o pacote com npm run package:vsix e use Extensions > Install from VSIX para instalá-lo.

## Encontre o subsistema responsável

| Caminho | Responsabilidade |
| --- | --- |
| src/codebase | Projeção de código, extratores, atualização e consultas |
| src/service, src/contracts, src/core, src/storage | Contratos de serviço/ferramentas, trabalho rastreado e registro autoritativo |
| src/knowledge, src/analysis, src/editor | Memória com governança, análise de fluxo e integração com editor |
| src/releases | Observação Git, planos de release, adaptadores e tags recuperáveis |
| src/providers/clients.ts, src/agents/instructions.ts | Capacidades dos clientes e orientação portátil compartilhada |
| src/webview, media, tests | Interfaces, recursos e validação de backend/interface/host |

Edite as skills portáteis canônicas em skills/ e execute npm run skills:sync. Não edite o skill-content gerado nem cópias dos clientes de forma independente. Preserve código e configurações alheios.

## Mantenha o site de documentação padrão

Fluxo de documentação

```powershell
npm run docs:map
npm run docs:validate
npm run docs:build
npm run docs:integrations
npm run docs:preview
```

Edite .documentation/project.json: IDs de páginas/seções são compartilhados por en e pt-BR. Use blocos de texto simples com fontes, exemplos/legendas/textos alternativos traduzidos e capturas reais. O runtime software-documentation copiado gera seu shell Carbon padrão sem alterações, busca local, navegação responsiva, Markdown, llms.txt e exportações de corpus/API. O gerador precisa de Python 3.11+.

A raiz publicada abre diretamente a visão geral padrão em inglês, sem seletor de idioma. A troca de idioma continua disponível no cabeçalho de cada página.

Depois de revisar fontes alteradas, defina audit.reviewedSourceFingerprint com o valor atual de docs:map. O build recusa revisões obsoletas; ele nunca aprova alterações automaticamente. Use docs:migrate para inspecionar drift. Ele mostra a migração versionada suportada e recusa schemas desconhecidos.

A saída gerada segue siteOutput na configuração autoral do projeto; este checkout usa .artifacts/runs/documentation/site/. O manifesto gerenciado detecta entradas desatualizadas e protege arquivos não relacionados. As URLs existentes são mantidas por .documentation/redirects.json, e fragmentos antigos continuam disponíveis nas páginas de compatibilidade. Guias, planos, skills e registros originais em inglês são preservados em .documentation/legacy e publicados como arquivos para download. Os guias atuais em docs/ são exportações gerenciadas em inglês do mesmo corpus.

O workflow existente gera mudanças relevantes de main e atualiza gh-pages. Um build local não publica o site. Revise hashes atuais e o histórico da branch órfã antes de uma implantação autorizada e verifique o artefato no ar. Links no README indicam a URL pretendida até a implantação ser verificada.

## Empacote e qualifique alterações

Gerar o pacote local

```powershell
npm run package:vsix
```

O empacotamento prepara o runtime em uma área temporária e deixa um VSIX versionado de qualificação e seu checksum em .contextory-local/package/. Use Extensions > Install from VSIX para testar esse pacote. O desenvolvimento usa o runtime em dist/. Feche o host de desenvolvimento e as ferramentas headless antes de executar npm run build:clean. Se a janela ativa do VS Code ou o ledger compartilhado precisar permanecer aberto, use um checkout de release isolado e sem consumidores ativos, com acesso normal de gravação do usuário para a limpeza. Resolva qualquer gate de revisão pendente do Contextory antes de alterar saídas geradas; ele é separado do prompt do host para permissão no sistema de arquivos. Se o sistema negar acesso, preserve a sa?da e informe o caminho exato; n?o altere ACLs nem encerre um processo, exceto um consumidor dedicado de pr?via/build, identificado pelo PID e com interrup??o autorizada pelo usu?rio. Nunca encerre o VS Code, o servi?o do Contextory/propriet?rio do ledger compartilhado, o aplicativo do projeto ou um processo desconhecido. Os testes de host guardam um relatório JSON e removem seus perfis temporários ao terminar.

[Consultar evidências de qualificação](validation.md)

Para integrar pedidos, os marcos de produção exigidos precisam estar verificados, integrados e sem ocorrências bloqueadoras. Um marco cancelado com especificações só pode ser tratado como arquivo histórico quando todas permanecem canceladas e sem lease ou trabalho ativo, seu branch não está em um checkout, as referências locais e remotas concordam e são alcançáveis pelo pedido e todos os commits registrados, inclusive de pushes que falharam, estão preservados. Critérios e ocorrências cancelados permanecem inalterados no histórico e não contam como trabalho verificado. Continua obrigatório haver ao menos um marco concluído e integrado, e as condições são verificadas novamente durante a integração.

## Meça e limpe o armazenamento gerado

Auditar o projeto local e um conjunto de projetos

```powershell
npm run storage:audit
npm run storage:audit -- --record
npm run storage:audit -- --projects C:/Projetos --full
npm run release:retain
npm run release:finish
node <project-hygiene-skill>/scripts/project-layout.mjs --root <project-root>
```

Mantenha testes reutilizáveis e fixtures pequenas e determinísticas junto ao código dos testes. Para novas saídas descartáveis de execução, use .artifacts/runs/<run-id>/{results,fixtures,scratch}/ ignorado pelo Git no worktree responsável. Mantenha as saídas descartáveis de build de cada ecossistema no caminho exigido pela ferramenta, como dist/, build/, target/, out/ ou equivalente; não crie aliases duplicados. Em projetos novos, mantenha o pacote local mais recente e verificado em artifacts/releases/<version>/ ignorado pelo Git e use .worktrees/<purpose>/ ignorado para novos worktrees vinculados. Mantenha a documentação autoral junto às fontes estabelecidas e regenere os documentos versionados a partir delas. Antes de limpar a execução, preserve uma verificação ou resultado de implantação conciso em results/ ou no armazenamento de evidências aprovado. Para um projeto sem Contextory, use a skill portátil project-hygiene e sua auditoria de layout somente de leitura para inventariar toolchains, documentação, testes, saídas de build e distribuição, configuração de implantação e worktrees. Preserve o layout existente até que uma migração intencional seja autorizada; limpe apenas caminhos gerados e exatos depois de verificar propriedade, uso e evidências.

Antes de limpar saídas geradas, verifique os processos que usam o caminho exato separadamente das permissões, antes de percorrer o diretório e novamente antes da remoção. Se o usuário autorizar interromper um consumidor, encerre somente o PID que o sistema operacional confirmar como usuário daquele caminho, depois de conferir executável, linha de comando e horário de início. Solicite uma saída normal primeiro; force o encerramento somente após uma confirmação com o PID exato. Após a confirmação, confira novamente a identidade do processo e o vínculo com o destino exato imediatamente antes de encerrar o objeto original do processo; nunca atue sobre um PID reutilizado. Se o Windows não confirmar o processo como usuário do destino, não o interrompa. Nunca encerre o editor ativo, o aplicativo/serviço do projeto, o proprietário do ledger compartilhado do Contextory, o shell, processos do sistema ou processos sem identificação. Acesso negado, por si só, não comprova bloqueio por processo nem autoriza encerrá-lo; uma falha ao verificar consumidores bloqueia a limpeza.

Sempre que a limpeza do projeto for autorizada, inspecione todos os checkouts vinculados; worktrees destacados de tarefas inativas entram no escopo por padrão, mesmo quando o pedido trata de arquivos gerados. Verifique o HEAD/ref, os commits, o estado completo dos arquivos rastreados, não rastreados e ignorados, os consumidores, as evidências e os dados locais. Ignore commits já alcançáveis e integre cada commit exclusivo e alteração de arquivo necessária ao checkout autorizado atual pelo fluxo do Contextory ou pelo fluxo Git documentado do repositório. Registre a destinação de cada caminho alterado e preserve qualquer checkout com conteúdo desconhecido, conflitante ou não retido. Após a reconciliação, aposente cada checkout detached inativo quando o conteúdo, as evidências e os dados necessários estiverem preservados. Remova outros checkouts inativos quando as branches/refs e os dados locais permanecerem preservados e nenhum consumidor estiver ativo; mantenha branches de serviço/implantação separadas da branch de origem. Remova pelo Git os worktrees aposentados e limpos, sem --force, e confirme que o registro e a pasta desapareceram.

Uma auditoria somente de leitura de 66 pastas imediatamente abaixo de C:/Projetos em 2026-12-13 encontrou 43 repositórios Git distintos, 9 diretórios de worktrees vinculados e 14 pastas sem Git. Nas raízes, .artifacts apareceu em 7 pastas, artifacts em 14, dist em 21 e build em 9; nenhuma usava .worktrees. Isso orienta padrões para novos trabalhos, sem migrações forçadas. Inclua pastas com prefixo de ponto nas buscas locais com rg --hidden. Para a limpeza, inspecione explicitamente saídas ignoradas como .artifact/. A auditoria encontra pastas e projetos com prefixo de ponto, ignora metadados do Git e links e apresenta .contextory-local/ como um único local. Informe um caminho relativo ao workspace para examinar essa localização em detalhe. Preserve a documentação autoral, o estado privado do workspace e os arquivos ainda usados pelo projeto ou por testes.

Reutilize caches de download gerenciados pelas ferramentas entre projetos. Para novos projetos, use uv para Python ou pnpm para Node quando houver suporte. Mantenha as dependências instaladas e os arquivos de build de cada checkout vinculados ao seu lockfile. Reutilize os downloads de navegadores do Playwright, os downloads do registro Cargo e modelos compatíveis em seus caches compartilhados. Verifique o ambiente de um projeto existente com seu lockfile antes de descartar uma instalação anterior.

Inclua as alterações relacionadas em docs/, nas fontes de .documentation/, nas configurações compartilhadas do Contextory e nas skills portáteis em cada commit do worktree. Adicione esses caminhos à especificação junto com a implementação e os arquivos de teste reutilizáveis antes das verificações finais. Confira os novos caminhos e mantenha saídas brutas e estado local fora do Git.

Registre a linha de base local semanalmente. O espaço livre gera um aviso abaixo de 80 GiB e passa ao estado crítico abaixo de 50 GiB. Compare amostras completas e investigue crescimento de pelo menos 10 GiB. Compartilhe o relatório de projetos com o agente responsável pela limpeza. A lista usa amostras de tamanhos lógicos. Confira tarefas ativas, worktrees e evidências fixadas antes da limpeza autorizada e repita a auditoria ao terminar.

Mantenha binários gerados, cópias de runtimes e dados de validação em locais ignorados pelo Git. Em uma release autorizada, envie o VSIX qualificado e seu checksum à GitHub Release correspondente e feche os processos de desenvolvimento e validação no checkout da release. Na estação de trabalho da release, execute npm run release:finish. O comando verifica a tag publicada, os assets disponíveis para download e a documentação, mantém o par estável mais recente em artifacts/, remove cópias antigas idênticas e a cópia de qualificação correspondente e limpa saídas geradas pelo build. Use npm run release:verify para verificar a publicação somente para leitura ou npm run release:retain para conferir a prévia da retenção local separadamente.

## Manter traduções da interface com segurança

Use package.nls.json e package.nls.pt-br.json nas contribuições da extensão; preserve IDs de comandos e chaves de configuração. Mensagens das webviews/do host usam tx para rótulos controlados ou a tag ui para HTML e mensagens com valores. O helper traduz o texto estático antes de inserir os valores. Não aplique tradução a títulos, descrições, motivos, código ou caminhos armazenados. IDs técnicos, seletores, classes CSS e coordenadas SVG não são localizados.

Traduzir o rótulo e preservar o registro

```typescript
import { ui } from "../i18n";
// escape preserves the existing HTML-escaping boundary.
return ui`<h1>Requests</h1><p>${escape(record.title)}</p>`;
```

Adicione a mensagem correspondente a src/i18n/pt-BR.json e preserve os marcadores de substitui??o numerados. npm run i18n:check extrai as mensagens declaradas e verifica a cobertura em português, a correspondência dos marcadores de substitui??o e os catálogos do manifesto; npm run check o inclui. Novos textos de agentes na interface seguem contextory_context_get.uiLanguage. Chaves de origem em inglês e identificadores de protocolos/schemas permanecem estáveis. A apresentação de atividades separa a ação localizada do assunto do registro preservado.

## Executar, depurar e distribuir pela raiz do repositório

Use npm ci e npm run dev para compilar e abrir um Extension Development Host isolado. npm run debug habilita inspeção em localhost:9333; conecte um depurador Node nessa porta. Ambos usam o editor portátil fixado e diretórios separados em .contextory-local. Adicione -- --dry-run para verificar o comando sem abrir janela. F5 e npm run prepare:debug continuam disponíveis.

npm run build gera recursos em dist. npm run package:vsix produz o VSIX e SHA-256 em .contextory-local/package. Após autorização explícita para instalar, execute code --install-extension <vsix-verificado> e reabra o editor. Desenvolvimento e testes não instalam no editor em uso. Versões estáveis são publicadas separadamente pelo fluxo de release verificado.

O corpus seleciona .artifacts/runs/documentation/site como saída independente gerenciada. A pasta anterior inacessível .documentation/site é preservada. Gerador, leitor, prévia e bundle consumidor usam a saída selecionada sem alterar bytes do runtime fornecido ou permissões.

## Fontes

- package.json
- scripts/build.mjs
- scripts/package-vsix.mjs
- scripts/documentation/build.py
- .github/workflows/documentation.yml
- .gitattributes
- .vscodeignore
- tests/documentation/site.test.mjs
- skills/contextory-workflow/references/approvals-and-regressions.md
- src/i18n/index.ts
- src/i18n/pt-BR.json
- package.nls.json
- package.nls.pt-br.json
- src/extension.ts
- src/webview/document.ts
- src/service/application.ts
- src/service/server.ts
- src/hooks/launcher.ts
- tests/core/i18n.test.ts
- tests/integration/i18n.test.ts
- tests/ui/i18n.spec.ts
- scripts/check-localization.mjs
- scripts/localization-catalog.mjs
- tests/host/smoke.cjs
- .vscode/launch.json
- scripts/prepare-debug.mjs
- src/storage/disk-usage.mts
- scripts/storage.mjs
- scripts/build-paths.mjs
- scripts/retain-release.mjs
- scripts/host-smoke.ps1
- skills/contextory-storage/SKILL.md
- .gitignore
- scripts/verify-release.mjs
- skills/project-hygiene/SKILL.md
- skills/project-hygiene/scripts/audit-layout.mjs
- tests/integration/project-hygiene.test.ts
- AGENTS.md
- scripts/dev.mjs
- scripts/documentation/build.py
- contextory.storage.json
- package.json

