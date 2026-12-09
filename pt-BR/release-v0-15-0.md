# Release v0.15.0

## Reconecte a mesma conversa do Codex após mover a pasta

Quando o Contextory confirma a mudança de pasta, ele pode aplicar ao novo caminho a confiança já concedida no Codex à pasta anterior antes de reiniciar o host de extensões. O Codex respeita a configuração de confiança definida no destino e revisa cada hook separadamente.

Aguarde a resposta em andamento terminar. Em Tools, escolha Reconnect moved Codex chat e selecione a conversa do caminho anterior. Reinicie o host de extensões e reabra a mesma conversa no histórico do Codex. A conversa mantém seu ID e seu histórico enquanto encontra o Contextory na nova pasta.

[Consulte o guia do workspace e de recuperação](user-guide.md)

## Abra arquivos de versões em uma aba própria

Tools > Releases agrupa os pacotes e checksums locais das pastas artifacts e dist do projeto selecionado. Clique no arquivo para abri-lo no VS Code. Clique com o botão direito e escolha Abrir pasta do arquivo para localizá-lo no Explorador de Arquivos.

[Conheça a interface](walkthroughs.md)

## Encontre guias e use as skills de planejamento e implementação

Abra Tools > Help para ler os guias incluídos no Contextory sem conectar um projeto. Escolha Skills, agentes e comandos para consultar as skills portáteis registradas, os clientes compatíveis, os nomes das ferramentas MCP, os comandos do VS Code e a referência da CLI.

Peça ao agente para usar contextory-plan em um pedido que exige investigação. A skill examina o código atual, reproduz regressões, compara abordagens e planeja a refatoração do trecho afetado com verificações baseadas no comportamento. Peça ao agente de implementação para usar contextory-implement com o mesmo plano rastreado. Ele registra a implementação e executa as verificações de aceitação e regressão. A mesma sessão nativa pode assumir os dois papéis.

## Instale e verifique

1. Baixe contextory-workspace-0.15.0.vsix e seu .sha256 correspondente na release v0.15.0 do GitHub.
2. Compare o SHA-256 do pacote com o checksum correspondente.
3. Escolha Extensions > Install from VSIX, instale o pacote e recarregue o editor e as integrações nativas quando solicitado.

[Baixe a release 0.15.0](https://github.com/igormicadei/Contextory/releases/tag/v0.15.0)

## Fontes

- src/providers/codex-relocation.ts
- src/extension.ts
- src/service/server.ts
- src/releases/files.ts
- src/webview/releases.ts
- src/webview/tools.ts
- scripts/codex-resume-smoke.ts
- tests/integration/registration.test.ts
- tests/integration/release-files.test.ts
- tests/ui/tools.spec.ts
- src/help/content.ts
- src/webview/help.ts
- skills/contextory-plan/SKILL.md
- skills/contextory-implement/SKILL.md

