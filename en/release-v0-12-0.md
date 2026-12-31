# Release v0.12.0

## Ask for approval in the agent chat

When trusted Claude Code hooks can identify the proposal owner and correlate the structured answer, Contextory presents the pending proposal through the agent's built-in question tool. The question includes the exact proposal and approval choices, and always leaves the built-in **Other** free-text field available for review instructions.

## Keep feedback in the review loop

Writing feedback in **Other** does not answer or approve the proposal. The same proposal stays pending while its owner focuses on the user's review, revises that proposal and its explanation under the original spec, then asks for fresh approval. Further feedback repeats that cycle. Implementation remains blocked even when auto-approval is enabled; verified sibling agents can still handle unrelated work.

## Keep fallbacks and approval provenance

Native questions require a trusted provider hook, a verified caller identity and a correlated structured answer. Codex, Bob, Generic MCP and unsupported or unavailable hook sessions continue using Contextory's **Approvals** UI. The optional project-scoped agent auto-approval switch is off by default and controlled in Contextory. When enabled, each agent/policy decision remains in the audit history as a distinct non-human decision; it never erases proposal history or turns feedback into approval.

## Install and verify

1. Download contextory-workspace-0.12.0.vsix and its matching .sha256 from the v0.12.0 GitHub release.
2. Compare the package SHA-256 with the accompanying checksum.
3. Use Extensions > Install from VSIX, install the package, then reload the editor and native agent integrations when prompted.

[Download the 0.12.0 release](https://github.com/igormicadei/Contextory/releases/tag/v0.12.0)

The focused approval run passed 32 integration tests and 9 catalog UI tests; the VS Code host smoke passed 21 checks. The host smoke did not simulate an authenticated live Claude Code response; hook and question behavior is covered by integration tests. Use the Contextory Approvals interface when native questioning is unavailable.

## Sources

- package.json
- src/agents/instructions.ts
- src/contracts/model.ts
- src/contracts/tools.ts
- src/core/conversations.ts
- src/hooks/approval.ts
- src/hooks/launcher.ts
- src/hooks/observation.ts
- src/hooks/review-wait.ts
- src/knowledge/catalog.ts
- src/providers/clients.ts
- src/service/application.ts
- src/webview/catalog.ts
- tests/integration/approval-conversations.test.ts
- tests/integration/approval-policy.test.ts
- tests/ui/catalog.spec.ts

