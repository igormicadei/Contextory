# Contextory

Contextory combines the mapped-project collection with requests, specifications, source code, decisions and verification evidence in one extension. Keep working in native **Codex**, **Claude Code** or **IBM Bob** chat while the extension preserves the project context needed for the next session.

**Latest stable package:** [Download the current release](https://github.com/igormicadei/Contextory/releases/latest). This preview is for Windows with trusted local project folders in VS Code and IBM Bob. The project is **UNLICENSED**.

## Install and start

1. Install **Node.js 24+** and VS Code **1.96+** or IBM Bob. Install and authenticate your preferred native agent separately.
2. Download the latest [VSIX and checksum](https://github.com/igormicadei/Contextory/releases/latest), verify the SHA-256 and choose **Extensions > Install from VSIX…**.
3. Open a trusted local project and select **Contextory** in the activity bar. Automatic setup prepares detected supported agents; review MCP/hooks through the native client's own trust controls.
4. Configure a meaningful project check recipe. If settings are invalid, use **Auto-fix safe issues** in the sidebar or **Contextory: Auto-fix Check Settings**; ambiguous command fields stay available for manual review. Then ask your agent to track an authorized change with acceptance criteria, decisions and test evidence.

Maintainers: [prepare and publish a release](docs/PROJECT-RELEASES.md#prepare-apply-publish).

Python **3.10+** is needed for Python source analysis and **3.11+** for on-demand documentation generation. Reading project explanations needs no Python or separately installed plugin. Lexical/source retrieval works without an embedding model download. Remote/virtual workspaces, other operating systems, arbitrary large repositories and authenticated conversations in every native agent remain outside the qualified scope.

## What you can do

| Capability                   | Result                                                                                                         |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Track implementation         | Requests, milestones, specifications, immutable revisions and completion backed by current evidence.           |
| Recover project memory       | Findings, fixes, decisions, alternatives, reports and searchable history.                                      |
| Understand source            | Architecture, task context, impact/path queries, bounded call/branch flow and isolated reference repositories. |
| Coordinate projects          | Independent records and graphs per folder, with linked requests across explicitly selected projects.           |
| Review application knowledge | File responsibilities, rules/features, test links and UI contracts with selective approval and audited history.                          |
| Explain the project          | Source-backed bilingual documentation, stale-section review and bundled Carbon generation without extra plugins. |
| Inspect versions             | Tagged release notes, Git changes, release plans and local packages from Tools > Versions & Releases. |
| Use your preferred client    | Shared portable skills, native adapters, generic MCP and standalone CLI.                                       |

Controls follow the VS Code display language in English or Brazilian Portuguese. Agents receive instructions to write new UI-facing entries in that language. Process/outcome conflicts wait for human review; compatible maintenance and implementation conflicts may be auto-approved with an audit record.

A green agent light means MCP traffic was observed in the current service. Native clients retain conversation history, models, sign-in, editing and permissions. Static diagrams and linked tests describe possible relationships; actual checks provide execution evidence.

## Guides

Open **Tools > Help** and expand a guide topic, or search the skills, agents and commands reference. Ask your agent to use `contextory-plan` for investigation and design, then `contextory-implement` for scoped refactoring and tracked verification.

Start conversations in your native agent’s chat sidebar. Use **Requests > + New request** or `$add-queue <request>` in a trusted Codex or Claude Code chat to queue work for separate drafting. Prefix a message with `$priority` to keep it in the current chat. [Agent setup and request queue](docs/USER-GUIDE.md#queue-a-request)

In **Versions & Releases**, copy a release review prompt for native chat or download an earlier published package from GitHub. [Release guide](docs/PROJECT-RELEASES.md)

- [User guide](docs/USER-GUIDE.md): daily work, multiple projects, connections and recovery.
- [Work console and recovery](docs/WORK-CONSOLE.md): the redesigned interface, review alerts, within-spec progress and automatic reconnection.
- [Code intelligence](docs/CODEBASE-INTELLIGENCE.md): source retrieval, references, freshness and limits.
- [MCP API](docs/MCP-TOOLS.md): tool contracts, revisions, retries and completion.
- [Project documentation](docs/PROJECT-DOCUMENTATION.md): explanations, source/change links and the bundled documentation/Carbon workflow.
- [Knowledge](docs/PROJECT-KNOWLEDGE.md) and [Versions](docs/PROJECT-RELEASES.md): definitions, review, releases and provenance.
- [Architecture](docs/NATIVE-AGENT-ARCHITECTURE.md), [development](docs/DEVELOPMENT.md) and [validation](docs/VALIDATION.md).
- [Release notes and version history](docs/PROJECT-RELEASES.md#prepare-apply-publish) and [changelog](CHANGELOG.md).

The rewritten website uses the documentation skill's **default Carbon layouts** with English and Brazilian Portuguese content, local search, responsive navigation, Markdown and LLM exports. Previous page URLs and heading fragments are preserved. The original English documents remain in the migration archive; current guides in `docs/` are generated from the bilingual corpus.

## Develop and preview documentation

```powershell
npm ci
npm run check
npm run docs:validate
npm run docs:build
npm run docs:preview
```

Documentation tooling requires **Python 3.11+**. Preview opens at `http://127.0.0.1:4173/en/overview.html`. Edit [.documentation/project.json](.documentation/project.json), then review the source fingerprint and rebuild. See the [documentation workflow](.documentation/README.md) for source ownership, archives, consumer guidance and validation limits.

`npm run package:vsix` builds the current source and writes the qualification VSIX and checksum to `.contextory-local/package/`; after verified publication, `npm run release:finish` retains the stable pair in `artifacts/`. Building or packaging does not publish the site, release the repository or install into a live editor. Native project records live in editor-managed storage; standalone mode defaults to `<root>/.contextory-local/service`. Back up the authoritative storage you use.

## Português brasileiro

O Contextory reúne a coleção de projetos mapeados com pedidos, especificações, código, decisões e evidências em uma extensão. Continue no chat nativo do **Codex**, **Claude Code** ou **IBM Bob** e recupere o contexto nas próximas sessões.

Baixe a [versão estável mais recente do VSIX e seu checksum](https://github.com/igormicadei/Contextory/releases/latest) e confira o SHA-256 antes de instalar. Instale **Node.js 24+**, VS Code **1.96+** ou IBM Bob. Abra um projeto local confiável, revise a configuração MCP/hooks pelo cliente nativo e configure uma verificação útil do projeto. Se a configuração for inválida, use **Auto-fix safe issues** na barra lateral ou **Contextory: Corrigir configurações de verificações**. Campos de comando ambíguos continuam disponíveis para revisão manual. Python **3.10+** é necessário para análise Python e **3.11+** para geração de documentação sob demanda. A consulta de explicações dispensa Python e instalação de outro plugin. A prévia é qualificada no Windows. Permissões e autenticação continuam no cliente nativo.

Mantenedores: [preparem e publiquem uma release](docs/PROJECT-RELEASES.md#prepare-apply-publish).

A interface segue o idioma do VS Code em inglês ou português brasileiro, e agentes devem escrever novas entradas no mesmo idioma. Conflitos de processo/resultado aguardam revisão humana; manutenção compatível e conflitos de implementação podem receber autoaprovação auditada.

A documentação foi reescrita em português e inglês com os **layouts Carbon padrão** da skill, busca local e exportações para pessoas e agentes. Edite o corpus bilíngue em `.documentation/project.json`; o gerador requer **Python 3.11+**. `npm run docs:build` gera o site e `npm run docs:preview` oferece a prévia local. URLs antigas e documentos históricos foram preservados. Gerar ou empacotar não publica nem instala a extensão.

## License

Contextory remains **UNLICENSED**. Bundled runtime dependency notices are in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt). The vendored documentation generator retains its original MIT license and attribution in `scripts/documentation/vendor/LICENSE`.

<!-- software-documentation:start -->

## Documentação / Documentation

- [Português (Brasil)](https://igormicadei.github.io/Contextory/pt-BR/overview.html)
- [English](https://igormicadei.github.io/Contextory/en/overview.html)
- [Índice para agentes / Agent index](https://igormicadei.github.io/Contextory/llms.txt)
- [Texto completo / Full text](https://igormicadei.github.io/Contextory/llms-full.txt)
- [API e cobertura / API and coverage](https://igormicadei.github.io/Contextory/api.json)
<!-- software-documentation:end -->
