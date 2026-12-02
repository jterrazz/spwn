# Drafts

What the beta leaves out and keeps to migrate later: the Agent and OS spaces, saved as they were when the owner ruled that beta 1.0 is the Machine domain alone (`rework/DECISIONS.md`, "beta 1.0 is the Machine domain alone"; plan amendments 65 and 66).

A draft is reading, not a module: it has no `go.mod`, it does not build, and no gate, no import and no target of the `Makefile` reads it. Each one is migrated later, into its zone, by a lot of its own.

The folder holds three kinds, each with the paths it had in the tree:

- `go/`: the oracle's Go of a dropped unit, moved here from `__legacy__/go/` at GO-DELETE, before the rest of `__legacy__/go/` is deleted;
- `stories/`: the story files of the command line's dropped families, moved here from `app/cli/specs/stories/` at GO-DELETE;
- `outline/`: the declarations of a dropped zone, brick or extension (its `README.md`, its `brick.yaml` or `extension.yaml`, and any code it held).

## The drafts

One row per draft. "Its files now" names, in backticks, every path where its files stand today; a path moves here, and its cell with it, when its lot moves it. `specs/drafts/readme/rows.test.ts` holds each path named to the tree, and each file under `__drafts__/` to a row that names it.

| Draft | What it is | Its files now | What it imports from the kept tree | Last built at | Migrated |
| --- | --- | --- | --- | --- | --- |
| `core/agent` | The Agent space: an agent, its team, its skills and its sandbox (2,896 source and 1,453 test lines of Go, 30 tests). Owed on its return: SANDBOX-HERE and the far refusal of `sandboxes.create` (`__legacy__/go/core/specs/far_test.go`, `TestAPairedMacNeverSharesAFolderOfThisMac`), the agent leg of beside-names (`__legacy__/go/core/agent/agent/specs/names_test.go`), and the `Beside` wrapping of the agent calls (`__legacy__/go/core/core.go`, `Agents`) | `__legacy__/go/core/agent`<br>`__drafts__/outline/core/agent` | `core/kernel` (call, command, confirmation, failure), `core/engine/system`, `core/extension`, `core/machine/machine/contract` | `f193e0e29` | migrated later, into its zone |
| `core/os` | The OS space: a project and its workflows (1,430 source and 601 test lines of Go, 14 tests), and the outlines `studio` and `wiki` | `__legacy__/go/core/os`<br>`__drafts__/outline/core/os` | `core/kernel` (call, command, confirmation, failure), `core/engine/system`, `core/extension` | `f193e0e29` | migrated later, into its zone |
| `primitives/board` | Channels of messages kept in a project folder, posted and read by people and agents (647 source and 269 test lines of Go, 9 tests) | `__legacy__/go/primitives/board`<br>`__drafts__/outline/primitives/board` | `core/kernel` (call, command, failure) | `f193e0e29` | migrated later, into its zone |
| `primitives/spec` | The specification kinds and their runner, the one outline that held code: the module `@spwn/spec` | `__drafts__/outline/primitives/spec` | `@jterrazz/test` | no Go | migrated later, into its zone |
| `primitives/flow` | An outline of the OS space's workflows | `__drafts__/outline/primitives/flow` | nothing | no Go | migrated later, into its zone |
| `primitives/design-system` | An outline of the OS space's design system, the generator of `ui/theme` | `__drafts__/outline/primitives/design-system` | nothing | no Go | migrated later, into its zone |
| `extensions/bridge` | The extension of the Agent space that shows a service of the host inside the place an agent works in | `__legacy__/go/extensions/bridge`<br>`__drafts__/outline/extensions/bridge` | `core/extension` | `f193e0e29` | migrated later, into its zone |
| `extensions/design` | An extension of the OS space, its page Design | `__legacy__/go/extensions/design`<br>`__drafts__/outline/extensions/design` | `core/extension` | `f193e0e29` | migrated later, into its zone |
| `extensions/specbook` | An extension of the OS space that reads the specifications of a project, its page Specs | `__legacy__/go/extensions/specbook`<br>`__drafts__/outline/extensions/specbook` | `core/extension` | `f193e0e29` | migrated later, into its zone |
| `store/agents` | The kinds `agents` and `teams` of the store, an agent and a team to start from, read by `core/agent/agent` and `core/agent/team`; their kinds left `store/zone.yaml`, which holds the two folders by name. The folders stay at the root until GO-DELETE, since the oracle embeds them (`__legacy__/go/store/store.go:24`) and `make oracle-shared` copies them from the root | `store/agents`<br>`store/teams` | nothing | no Go | migrated later, into its zone |
| `core/core.go` | The composition of the core whole; its Agent and OS lines are the draft: the imports at `:13-22` and `:46-51`, `project.Compose` at `:110`, the five `Lists` at `:163-167`, `handed` and `Agents` at `:398-470`. The Machine composition is ported by T2-CORE and never writes them | `__legacy__/go/core/core.go` | every zone of the core | `f193e0e29` | migrated later, into its zone |
| `app/program.go` | The program's composition; its draft is the line at `:197`, `board.Compose(boardFolder)` and `core.Agents(...)` | `__legacy__/go/app/program.go` | every zone | `f193e0e29` | migrated later, into its zone |
| `app/specs` | The program's proofs of the dropped spaces: two dropped tests, the golden trees of the Agent and OS spaces, and the four tests whose agent, sandbox, project and workflow rows are cut | `__legacy__/go/app/specs/sandboxes_test.go`<br>`__legacy__/go/app/specs/board_test.go`<br>`__legacy__/go/app/specs/trees`<br>`__legacy__/go/app/specs/trees_test.go`<br>`__legacy__/go/app/specs/recorded_test.go`<br>`__legacy__/go/app/specs/use_test.go`<br>`__legacy__/go/app/specs/shelf_test.go`<br>`__legacy__/go/core/specs/far_test.go` | `app`, `core` | `f193e0e29` | migrated later, into its zone |
| `app/cli/specs/stories` | The 26 story files of the families `agents`, `projects`, `skills`, `teams`, `workflows` and `sandboxes` | `app/cli/specs/stories/agents`<br>`app/cli/specs/stories/projects`<br>`app/cli/specs/stories/skills`<br>`app/cli/specs/stories/teams`<br>`app/cli/specs/stories/workflows`<br>`app/cli/specs/stories/sandboxes` | the command line | `f193e0e29` | migrated later, into its zone |
