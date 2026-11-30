# The migration map

Where each path of the code placed in this folder goes: one row per path, one destination each.

A destination is a unit of the skeleton (a brick, a zone, a face of the program, a kind of the shelf, a unit of `specs/`, `scripts/` or `docs/`), or `deleted` for what goes with nothing in its place, and then the row says why. A path inside another row belongs to the longer row. The rules of the skeleton read this table: every path exists, is listed once, names a declared destination, and every folder here has a row or is covered by the rows of its folders. `docs/reference/map.md` is generated from it.

## The table

| Path | Destination | Because |
| --- | --- | --- |
| `@jterrazz/design` | `primitives/design-system` | |
| `@jterrazz/test` | `primitives/spec` | |
| `@jterrazz/typescript` | `primitives/quality` | |
| `@jterrazz/workshop` | `primitives/design-system` | |
| `__legacy__/apps/cli` | `deleted` | the old binary: one program replaces it, and its commands are derived from calls |
| `__legacy__/apps/gate/browser` | `store/plugins` | the browser loaded with the cookies of the host is one service among the others, declared by a plugin under the key `service` |
| `__legacy__/apps/gate/cmd` | `extensions/bridge` | the tool was no program of its own: the crossing is a feature of the one program, an extension |
| `__legacy__/apps/gate/sdk` | `core/plugin` | what the code of a service is written with belongs to the API a plugin is written against |
| `__legacy__/catalog` | `store/plugins` | |
| `__legacy__/docker` | `deleted` | the image the old tests ran in: an agent now works on a machine, not in a container |
| `__legacy__/docs/_assets` | `deleted` | the pictures of the old README |
| `__legacy__/docs/concepts` | `docs/concepts` | |
| `__legacy__/docs/decisions` | `docs/decisions` | |
| `__legacy__/docs/guides` | `docs/guides` | |
| `__legacy__/docs/reference` | `docs/reference` | what is reference is generated from the declarations |
| `__legacy__/docs/start` | `docs/guides` | |
| `__legacy__/machines/apps/desktop` | `app/desktop` | |
| `__legacy__/machines/apps/desktop/src/presentation/ui` | `ui/components` | |
| `__legacy__/machines/apps/menubar` | `app/desktop` | |
| `__legacy__/machines/apps/engine/accounts` | `extensions/accounts` | |
| `__legacy__/machines/apps/engine/activity` | `extensions/activity` | |
| `__legacy__/machines/apps/engine/agents` | `core/agent/agent` | |
| `__legacy__/machines/apps/engine/permissions` | `core/engine/permissions` | |
| `__legacy__/machines/apps/engine/apps` | `core/machine/app` | |
| `__legacy__/machines/apps/engine/apps/adapter/apt` | `store/plugins` | what installs the others is plumbing a plugin requires, shown as a plugin flagged internal |
| `__legacy__/machines/apps/engine/apps/adapter/brew` | `store/plugins` | the same |
| `__legacy__/machines/apps/engine/apps/adapter/bun` | `store/plugins` | the same |
| `__legacy__/machines/apps/engine/apps/adapter/githubrelease` | `store/plugins` | the same |
| `__legacy__/machines/apps/engine/apps/adapter/mas` | `store/plugins` | the same |
| `__legacy__/machines/apps/engine/apps/adapter/mise` | `store/plugins` | the same |
| `__legacy__/machines/apps/engine/apps/adapter/npm` | `store/plugins` | the same |
| `__legacy__/machines/apps/engine/apps/adapter/uv` | `store/plugins` | the same |
| `__legacy__/machines/apps/engine/automations` | `deleted` | automations are rebuilt as flows, on `primitives/flow`; nothing of this code is kept |
| `__legacy__/machines/apps/engine/awake` | `extensions/awake` | |
| `__legacy__/machines/apps/engine/background` | `extensions/automations` | |
| `__legacy__/machines/apps/engine/catalog` | `primitives/library` | how an entry is found and read; the entries themselves are data of `store/` |
| `__legacy__/machines/apps/engine/cmd/generate` | `core/kernel/generator` | |
| `__legacy__/machines/apps/engine/cmd/station` | `app/cli` | |
| `__legacy__/machines/apps/engine/core/adapter` | `core/machine/machine` | how a machine reads its own system and hardware |
| `__legacy__/machines/apps/engine/core/call` | `core/kernel/call` | |
| `__legacy__/machines/apps/engine/core/confirm` | `core/kernel/confirmation` | |
| `__legacy__/machines/apps/engine/core/contract` | `core/machine/machine` | |
| `__legacy__/machines/apps/engine/core/fail` | `core/kernel/failure` | |
| `__legacy__/machines/apps/engine/core/finding` | `core/extension` | a finding is what a `Check` of the API answers |
| `__legacy__/machines/apps/engine/core/goes` | `core/engine/engine` | the process keeps its jobs running, and records what broke |
| `__legacy__/machines/apps/engine/core/guide` | `core/machine/provisioning` | the steps of an act, as a person follows them |
| `__legacy__/machines/apps/engine/core/journal` | `primitives/journal` | |
| `__legacy__/machines/apps/engine/core/machine` | `core/machine/machine` | |
| `__legacy__/machines/apps/engine/core/secret` | `core/kernel/secret` | |
| `__legacy__/machines/apps/engine/core/section` | `deleted` | the closed list of the tabs: a tab is now an open string a unit gives through the API |
| `__legacy__/machines/apps/engine/core/size` | `core/kernel/command` | how a size is written is a matter of text |
| `__legacy__/machines/apps/engine/core/store` | `core/engine/engine` | how a record is kept on the disk; each brick reaches it through a port of its own |
| `__legacy__/machines/apps/engine/core/textblock` | `core/machine/setting` | the marked block a setting writes in a file of the owner |
| `__legacy__/machines/apps/engine/core/verdict` | `core/extension` | the tone of a finding travels with the finding |
| `__legacy__/machines/apps/engine/devices` | `core/engine/device` | |
| `__legacy__/machines/apps/engine/disk` | `extensions/storage` | |
| `__legacy__/machines/apps/engine/engine` | `core/engine/engine` | |
| `__legacy__/machines/apps/engine/grants` | `extensions/accounts` | |
| `__legacy__/machines/apps/engine/images` | `core/machine/image` | |
| `__legacy__/machines/apps/engine/journal` | `primitives/journal` | |
| `__legacy__/machines/apps/engine/machinefile/lock.go` | `core/machine/machinefile` | |
| `__legacy__/machines/apps/engine/machinefile/origin.go` | `core/machine/machinefile` | |
| `__legacy__/machines/apps/engine/machinefile/resolve.go` | `core/machine/machinefile` | |
| `__legacy__/machines/apps/engine/machinefile/shelf.go` | `core/machine/machinefile` | |
| `__legacy__/machines/apps/engine/machinefile/template.go` | `core/machine/machinefile` | |
| `__legacy__/machines/apps/engine/machinefile` | `core/machine/provisioning` | |
| `__legacy__/machines/apps/engine/machines/contract/hypervisor.go` | `core/machine/hypervisor` | |
| `__legacy__/machines/apps/engine/machines/adapter/tart` | `core/machine/hypervisor` | |
| `__legacy__/machines/apps/engine/machines` | `core/machine/machine` | |
| `__legacy__/machines/apps/engine/output` | `core/kernel/command` | |
| `__legacy__/machines/apps/engine/overview` | `core/machine/overview` | |
| `__legacy__/machines/apps/engine/page` | `core/extension` | the document of a drawn page becomes a concept of the API when an extension gives a place of the app |
| `__legacy__/machines/apps/engine/pages/accounts` | `extensions/accounts` | |
| `__legacy__/machines/apps/engine/pages/activity` | `extensions/activity` | |
| `__legacy__/machines/apps/engine/pages/agents` | `core/agent/agent` | |
| `__legacy__/machines/apps/engine/pages/allmachines` | `core/machine/machine` | |
| `__legacy__/machines/apps/engine/pages/permissions` | `core/engine/permissions` | |
| `__legacy__/machines/apps/engine/pages/apps` | `core/machine/app` | |
| `__legacy__/machines/apps/engine/pages/automations` | `deleted` | automations are rebuilt as flows, on `primitives/flow` |
| `__legacy__/machines/apps/engine/pages/awake` | `extensions/awake` | |
| `__legacy__/machines/apps/engine/pages/background` | `extensions/automations` | |
| `__legacy__/machines/apps/engine/pages/devices` | `core/engine/device` | |
| `__legacy__/machines/apps/engine/pages/disk` | `extensions/storage` | |
| `__legacy__/machines/apps/engine/pages/engine` | `core/engine/engine` | |
| `__legacy__/machines/apps/engine/pages/home` | `core/machine/overview` | |
| `__legacy__/machines/apps/engine/pages/images` | `core/machine/image` | |
| `__legacy__/machines/apps/engine/pages/journal` | `primitives/journal` | |
| `__legacy__/machines/apps/engine/pages/keepawake` | `extensions/awake` | |
| `__legacy__/machines/apps/engine/pages/machinefile` | `core/machine/provisioning` | |
| `__legacy__/machines/apps/engine/pages/machines` | `core/machine/machine` | |
| `__legacy__/machines/apps/engine/pages/menubar` | `app/desktop` | |
| `__legacy__/machines/apps/engine/pages/ports` | `extensions/ports` | |
| `__legacy__/machines/apps/engine/pages/project` | `core/os/project` | |
| `__legacy__/machines/apps/engine/pages/settings` | `core/machine/setting` | |
| `__legacy__/machines/apps/engine/pages/setup` | `core/machine/setup` | |
| `__legacy__/machines/apps/engine/pages/skills` | `core/agent/skill` | |
| `__legacy__/machines/apps/engine/pages/teams` | `core/agent/team` | |
| `__legacy__/machines/apps/engine/platform/darwin` | `core/machine/machine` | what a Mac says of itself: its power, its presence, its kernel |
| `__legacy__/machines/apps/engine/platform/local` | `core/engine/engine` | what the process reaches of its host, each behind a port |
| `__legacy__/machines/apps/engine/ports` | `extensions/ports` | |
| `__legacy__/machines/apps/engine/project` | `core/os/project` | |
| `__legacy__/machines/apps/engine/remote` | `core/machine/machine` | a far Mac is a machine: the fleet reaches it as it reaches a near one |
| `__legacy__/machines/apps/engine/remote/serve` | `app/engine` | |
| `__legacy__/machines/apps/engine/settings` | `core/machine/setting` | |
| `__legacy__/machines/apps/engine/settings/adapter/authorizedkeys` | `store/plugins` | the procedure of one setting: the effect of a setting, in the folder of its plugin |
| `__legacy__/machines/apps/engine/settings/adapter/git` | `store/plugins` | the same |
| `__legacy__/machines/apps/engine/settings/adapter/gitaliases` | `store/plugins` | the same |
| `__legacy__/machines/apps/engine/settings/adapter/tailscale` | `store/plugins` | the same |
| `__legacy__/machines/apps/engine/setup` | `core/machine/setup` | |
| `__legacy__/machines/apps/engine/skills` | `core/agent/skill` | |
| `__legacy__/machines/apps/engine/surface/cli/accounts` | `extensions/accounts` | |
| `__legacy__/machines/apps/engine/surface/cli/activity` | `extensions/activity` | |
| `__legacy__/machines/apps/engine/surface/cli/agents` | `core/agent/agent` | |
| `__legacy__/machines/apps/engine/surface/cli/permissions` | `core/engine/permissions` | |
| `__legacy__/machines/apps/engine/surface/cli/apps` | `core/machine/app` | |
| `__legacy__/machines/apps/engine/surface/cli/automations` | `deleted` | automations are rebuilt as flows, on `primitives/flow` |
| `__legacy__/machines/apps/engine/surface/cli/awake` | `extensions/awake` | |
| `__legacy__/machines/apps/engine/surface/cli/background` | `extensions/automations` | |
| `__legacy__/machines/apps/engine/surface/cli/devices` | `core/engine/device` | |
| `__legacy__/machines/apps/engine/surface/cli/disk` | `extensions/storage` | |
| `__legacy__/machines/apps/engine/surface/cli/engine` | `core/engine/engine` | |
| `__legacy__/machines/apps/engine/surface/cli/guest` | `core/machine/machine` | what a virtual machine reports to the Mac that runs it |
| `__legacy__/machines/apps/engine/surface/cli/images` | `core/machine/image` | |
| `__legacy__/machines/apps/engine/surface/cli/init` | `core/machine/setup` | |
| `__legacy__/machines/apps/engine/surface/cli/journal` | `primitives/journal` | |
| `__legacy__/machines/apps/engine/surface/cli/kit` | `core/kernel/command` | |
| `__legacy__/machines/apps/engine/surface/cli/machinefile` | `core/machine/provisioning` | |
| `__legacy__/machines/apps/engine/surface/cli/machines` | `core/machine/machine` | |
| `__legacy__/machines/apps/engine/surface/cli/overview` | `core/machine/overview` | |
| `__legacy__/machines/apps/engine/surface/cli/ports` | `extensions/ports` | |
| `__legacy__/machines/apps/engine/surface/cli/project` | `core/os/project` | |
| `__legacy__/machines/apps/engine/surface/cli/settings` | `core/machine/setting` | |
| `__legacy__/machines/apps/engine/surface/cli/shell` | `core/machine/setup` | the block the first run writes in the shell of the owner |
| `__legacy__/machines/apps/engine/surface/cli/skills` | `core/agent/skill` | |
| `__legacy__/machines/apps/engine/surface/cli/teams` | `core/agent/team` | |
| `__legacy__/machines/apps/engine/surface/cli/use` | `app/cli` | which machine the commands of a terminal run on |
| `__legacy__/machines/apps/engine/surface/cli/words` | `core/kernel/command` | |
| `__legacy__/machines/apps/engine/teams` | `core/agent/team` | |
| `__legacy__/machines/apps/engine/ui` | `core/kernel/command` | how a document is written as text in a terminal |
| `__legacy__/machines/apps/engine/vault` | `extensions/accounts` | |
| `__legacy__/machines/apps/engine/wire` | `core/kernel/generator` | the types of the documents are generated from the declarations, never written |
| `__legacy__/machines/apps/engine/world` | `core/engine/engine` | the state of everything at once, as the process holds it |
| `__legacy__/machines/catalog` | `store` | |
| `__legacy__/machines/catalog/machines` | `store/templates` | |
| `__legacy__/machines/catalog/packages` | `store/plugins` | every family of the catalogue becomes plugins: an app, its settings and its skills are the contents of one; none is an extension |
| `__legacy__/machines/catalog/projects` | `store/teams` | |
| `__legacy__/machines/docs` | `docs/concepts` | one manual: its chapters join the chapters of `docs/`, each under its own heading |
| `__legacy__/machines/packages` | `core/kernel/generator` | the documents for TypeScript are generated |
| `__legacy__/machines/skills` | `store/plugins` | |
| `__legacy__/machines/specs` | `specs/acceptance` | |
| `__legacy__/machines/specs/adapters` | `specs/adapters` | |
| `__legacy__/machines/specs/architecture` | `specs/architecture` | |
| `__legacy__/machines/specs/cli` | `app/cli` | |
| `__legacy__/machines/specs/website` | `app/desktop` | |
| `__legacy__/machines/specs/usecases` | `specs/acceptance` | what crosses several units; a use case of one unit goes to the `specs/` of that unit |
| `__legacy__/machines/specs/usecases/accounts` | `extensions/accounts` | |
| `__legacy__/machines/specs/usecases/activity` | `extensions/activity` | |
| `__legacy__/machines/specs/usecases/agents` | `core/agent/agent` | |
| `__legacy__/machines/specs/usecases/permissions` | `core/engine/permissions` | |
| `__legacy__/machines/specs/usecases/apps` | `core/machine/app` | |
| `__legacy__/machines/specs/usecases/automations` | `deleted` | automations are rebuilt as flows, on `primitives/flow` |
| `__legacy__/machines/specs/usecases/awake` | `extensions/awake` | |
| `__legacy__/machines/specs/usecases/background` | `extensions/automations` | |
| `__legacy__/machines/specs/usecases/devices` | `core/engine/device` | |
| `__legacy__/machines/specs/usecases/disk` | `extensions/storage` | |
| `__legacy__/machines/specs/usecases/engine` | `core/engine/engine` | |
| `__legacy__/machines/specs/usecases/errors` | `core/kernel/failure` | |
| `__legacy__/machines/specs/usecases/grants` | `extensions/accounts` | |
| `__legacy__/machines/specs/usecases/images` | `core/machine/image` | |
| `__legacy__/machines/specs/usecases/journal` | `primitives/journal` | |
| `__legacy__/machines/specs/usecases/machinefile` | `core/machine/provisioning` | |
| `__legacy__/machines/specs/usecases/machines` | `core/machine/machine` | |
| `__legacy__/machines/specs/usecases/output` | `core/kernel/command` | |
| `__legacy__/machines/specs/usecases/overview` | `core/machine/overview` | |
| `__legacy__/machines/specs/usecases/ports` | `extensions/ports` | |
| `__legacy__/machines/specs/usecases/project` | `core/os/project` | |
| `__legacy__/machines/specs/usecases/remote` | `core/machine/machine` | |
| `__legacy__/machines/specs/usecases/settings` | `core/machine/setting` | |
| `__legacy__/machines/specs/usecases/setup` | `core/machine/setup` | |
| `__legacy__/machines/specs/usecases/skills` | `core/agent/skill` | |
| `__legacy__/machines/specs/usecases/teams` | `core/agent/team` | |
| `__legacy__/machines/specs/usecases/vault` | `extensions/accounts` | |
| `__legacy__/packages/activity` | `primitives/journal` | the log of what happened, of every part of the product, is one journal |
| `__legacy__/packages/agent` | `core/agent/agent` | |
| `__legacy__/packages/architect` | `deleted` | it turned a project into containers: an agent now works on a machine |
| `__legacy__/packages/authentication` | `deleted` | it copied the credentials of a provider into a container: a sign-in is now made on the machine, by an extension |
| `__legacy__/packages/automation` | `deleted` | automations are rebuilt as flows, on `primitives/flow` |
| `__legacy__/packages/catalog` | `deleted` | the tests of the old shelf of tools: the entries are data of `store/`, proved by the rule of the shelf |
| `__legacy__/packages/compile` | `deleted` | it built the image of a container: an agent now works on a machine |
| `__legacy__/packages/container` | `deleted` | the container an agent ran in: an agent now works on a machine |
| `__legacy__/packages/dependency` | `primitives/library` | how an entry is named, resolved and locked to a version |
| `__legacy__/packages/gate` | `extensions/bridge` | the relay and the supervision of a service of the host |
| `__legacy__/packages/gate/cookies.go` | `extensions/accounts` | the custody of secrets and cookies has one owner |
| `__legacy__/packages/migration` | `deleted` | it carried the files of the old binary from one version to the next: nothing of them is kept |
| `__legacy__/packages/platform` | `core/kernel/configuration` | where the program keeps its files is a key of its configuration |
| `__legacy__/packages/project` | `core/os/project` | |
| `__legacy__/packages/runtimes` | `core/os/project` | |
| `__legacy__/packages/transpile` | `core/os/project` | |
| `__legacy__/packages/upgrade` | `deleted` | the old binary updated itself: the application is updated as an application is |
| `__legacy__/packages/world` | `deleted` | the closed place an agent ran in, as a container: the machine is now that place |
| `__legacy__/scripts` | `app/desktop` | the signing, the icon and the update of the application |
| `__legacy__/scripts/gates` | `specs/acceptance` | |
| `__legacy__/scripts/install.sh` | `scripts/install` | |
| `__legacy__/specs/architecture` | `deleted` | the one-off trials that settled the open questions of the target before it was drawn, each verdict written in `__legacy__/docs/reference/rework-trials.md`; the target's own rules are `specs/architecture/skeleton` |
| `__legacy__/specs/cli` | `deleted` | the specifications of the old binary |
