# The migration map

Where each path of the code that runs today goes: one row per path, one destination each.

A destination is the brick or the zone that will own the path, `deleted` for what the removal of the old `spwn` binary takes with it, or `unplaced` for what no decision has placed yet. A path inside another row belongs to the longer row. The rules of the skeleton read this table: every path exists, is listed once, and names a declared destination.

## What the move leaves to rewrite

[`move.sh`](move.sh) places the trees of this table under `__legacy__/` with `git mv`, and rewrites nothing. For the moved tree to build again, these name a moved path and follow it in the same commit:

- `go.work`: every `use` line (`machines/go.work` moves with its tree, and keeps its own).
- The `Makefile`: the targets that enter `packages/`, `apps/cli`, `machines/` or `docker/`.
- `pnpm-workspace.yaml`, the `workspaces` of `package.json`, and `pnpm-lock.yaml`: the members `apps/gate/*` and `specs`.
- `studio.config.ts`: the `roots`, and the paths its `oxfmt` and `knip` entries name.
- `.golangci.yml`: the path globs of its layer rules (`**/packages/compile/**` and the like).
- `.github/workflows/check.yaml` and `publish.yaml`: every step that enters a moved folder.
- `scripts/manual-harness.sh`, `scripts/window-update.sh` and `scripts/gates/`: the paths they enter.
- This table: each path gains the `__legacy__/` prefix.

The list is read from the files with a search for the moved names; nothing was built on a moved tree, so it may be short.

## The table

| Path                                                   | Destination                   |
| ------------------------------------------------------ | ----------------------------- |
| `@jterrazz/design`                                     | `primitives/design-system`    |
| `@jterrazz/test`                                       | `primitives/spec`             |
| `@jterrazz/typescript`                                 | `primitives/quality`          |
| `@jterrazz/workshop`                                   | `primitives/design-system`    |
| `apps/cli`                                             | `deleted`                     |
| `apps/gate`                                            | `unplaced`                    |
| `catalog`                                              | `store`                       |
| `docker`                                               | `deleted`                     |
| `machines/apps/desktop/src/presentation/ui`            | `ui/components`               |
| `machines/apps/engine/accounts`                        | `spaces/machine/accounts`     |
| `machines/apps/engine/activity`                        | `spaces/machine/activity`     |
| `machines/apps/engine/agents`                          | `spaces/agent/agents`         |
| `machines/apps/engine/approvals`                       | `spaces/machine/permissions`  |
| `machines/apps/engine/apps`                            | `spaces/machine/apps`         |
| `machines/apps/engine/automations`                     | `deleted`                     |
| `machines/apps/engine/awake`                           | `spaces/machine/awake`        |
| `machines/apps/engine/background`                      | `spaces/machine/background`   |
| `machines/apps/engine/catalog/catalog.go`              | `primitives/store`            |
| `machines/apps/engine/catalog/categories.go`           | `primitives/store`            |
| `machines/apps/engine/catalog/choose.go`               | `primitives/store`            |
| `machines/apps/engine/catalog/names.go`                | `primitives/store`            |
| `machines/apps/engine/cmd/generate`                    | `core/generator`              |
| `machines/apps/engine/core/call`                       | `core/call`                   |
| `machines/apps/engine/core/fail`                       | `core/failure`                |
| `machines/apps/engine/devices`                         | `spaces/machine/devices`      |
| `machines/apps/engine/disk`                            | `spaces/machine/disk`         |
| `machines/apps/engine/grants`                          | `spaces/machine/accounts`     |
| `machines/apps/engine/images`                          | `spaces/machine/images`       |
| `machines/apps/engine/journal`                         | `primitives/journal`          |
| `machines/apps/engine/machinefile/lock.go`             | `spaces/machine/machinefile`  |
| `machines/apps/engine/machinefile/origin.go`           | `spaces/machine/machinefile`  |
| `machines/apps/engine/machinefile/resolve.go`          | `spaces/machine/machinefile`  |
| `machines/apps/engine/machinefile/shelf.go`            | `spaces/machine/machinefile`  |
| `machines/apps/engine/machinefile/template.go`         | `spaces/machine/machinefile`  |
| `machines/apps/engine/machinefile`                     | `spaces/machine/provisioning` |
| `machines/apps/engine/machines/contract/hypervisor.go` | `spaces/machine/hypervisor`   |
| `machines/apps/engine/machines`                        | `spaces/machine/machines`     |
| `machines/apps/engine/output`                          | `core/command`                |
| `machines/apps/engine/overview`                        | `spaces/machine/overview`     |
| `machines/apps/engine/pages/accounts`                  | `spaces/machine/accounts`     |
| `machines/apps/engine/pages/activity`                  | `spaces/machine/activity`     |
| `machines/apps/engine/pages/agents`                    | `spaces/agent/agents`         |
| `machines/apps/engine/pages/approvals`                 | `spaces/machine/permissions`  |
| `machines/apps/engine/pages/apps`                      | `spaces/machine/apps`         |
| `machines/apps/engine/pages/awake`                     | `spaces/machine/awake`        |
| `machines/apps/engine/pages/background`                | `spaces/machine/background`   |
| `machines/apps/engine/pages/devices`                   | `spaces/machine/devices`      |
| `machines/apps/engine/pages/disk`                      | `spaces/machine/disk`         |
| `machines/apps/engine/pages/images`                    | `spaces/machine/images`       |
| `machines/apps/engine/pages/journal`                   | `primitives/journal`          |
| `machines/apps/engine/pages/keepawake`                 | `spaces/machine/awake`        |
| `machines/apps/engine/pages/machinefile`               | `spaces/machine/provisioning` |
| `machines/apps/engine/pages/machines`                  | `spaces/machine/machines`     |
| `machines/apps/engine/pages/ports`                     | `spaces/machine/ports`        |
| `machines/apps/engine/pages/project`                   | `spaces/agent/project`        |
| `machines/apps/engine/pages/settings`                  | `spaces/machine/settings`     |
| `machines/apps/engine/pages/setup`                     | `spaces/machine/setup`        |
| `machines/apps/engine/pages/skills`                    | `spaces/agent/skills`         |
| `machines/apps/engine/pages/teams`                     | `spaces/agent/teams`          |
| `machines/apps/engine/ports`                           | `spaces/machine/ports`        |
| `machines/apps/engine/project`                         | `spaces/agent/project`        |
| `machines/apps/engine/settings`                        | `spaces/machine/settings`     |
| `machines/apps/engine/setup`                           | `spaces/machine/setup`        |
| `machines/apps/engine/skills`                          | `spaces/agent/skills`         |
| `machines/apps/engine/surface/cli/accounts`            | `spaces/machine/accounts`     |
| `machines/apps/engine/surface/cli/activity`            | `spaces/machine/activity`     |
| `machines/apps/engine/surface/cli/agents`              | `spaces/agent/agents`         |
| `machines/apps/engine/surface/cli/approvals`           | `spaces/machine/permissions`  |
| `machines/apps/engine/surface/cli/apps`                | `spaces/machine/apps`         |
| `machines/apps/engine/surface/cli/awake`               | `spaces/machine/awake`        |
| `machines/apps/engine/surface/cli/background`          | `spaces/machine/background`   |
| `machines/apps/engine/surface/cli/devices`             | `spaces/machine/devices`      |
| `machines/apps/engine/surface/cli/disk`                | `spaces/machine/disk`         |
| `machines/apps/engine/surface/cli/images`              | `spaces/machine/images`       |
| `machines/apps/engine/surface/cli/journal`             | `primitives/journal`          |
| `machines/apps/engine/surface/cli/kit`                 | `core/command`                |
| `machines/apps/engine/surface/cli/machinefile`         | `spaces/machine/provisioning` |
| `machines/apps/engine/surface/cli/machines`            | `spaces/machine/machines`     |
| `machines/apps/engine/surface/cli/ports`               | `spaces/machine/ports`        |
| `machines/apps/engine/surface/cli/project`             | `spaces/agent/project`        |
| `machines/apps/engine/surface/cli/settings`            | `spaces/machine/settings`     |
| `machines/apps/engine/surface/cli/skills`              | `spaces/agent/skills`         |
| `machines/apps/engine/surface/cli/teams`               | `spaces/agent/teams`          |
| `machines/apps/engine/teams`                           | `spaces/agent/teams`          |
| `machines/apps/engine/vault`                           | `spaces/machine/accounts`     |
| `machines/catalog/machines`                            | `store`                       |
| `machines/catalog/packages`                            | `store`                       |
| `machines/catalog/projects`                            | `store`                       |
| `machines/specs/usecases/accounts`                     | `spaces/machine/accounts`     |
| `machines/specs/usecases/activity`                     | `spaces/machine/activity`     |
| `machines/specs/usecases/agents`                       | `spaces/agent/agents`         |
| `machines/specs/usecases/approvals`                    | `spaces/machine/permissions`  |
| `machines/specs/usecases/apps`                         | `spaces/machine/apps`         |
| `machines/specs/usecases/awake`                        | `spaces/machine/awake`        |
| `machines/specs/usecases/background`                   | `spaces/machine/background`   |
| `machines/specs/usecases/devices`                      | `spaces/machine/devices`      |
| `machines/specs/usecases/disk`                         | `spaces/machine/disk`         |
| `machines/specs/usecases/grants`                       | `spaces/machine/accounts`     |
| `machines/specs/usecases/images`                       | `spaces/machine/images`       |
| `machines/specs/usecases/journal`                      | `primitives/journal`          |
| `machines/specs/usecases/machinefile`                  | `spaces/machine/provisioning` |
| `machines/specs/usecases/machines`                     | `spaces/machine/machines`     |
| `machines/specs/usecases/overview`                     | `spaces/machine/overview`     |
| `machines/specs/usecases/ports`                        | `spaces/machine/ports`        |
| `machines/specs/usecases/project`                      | `spaces/agent/project`        |
| `machines/specs/usecases/settings`                     | `spaces/machine/settings`     |
| `machines/specs/usecases/setup`                        | `spaces/machine/setup`        |
| `machines/specs/usecases/skills`                       | `spaces/agent/skills`         |
| `machines/specs/usecases/teams`                        | `spaces/agent/teams`          |
| `machines/specs/usecases/vault`                        | `spaces/machine/accounts`     |
| `packages/activity`                                    | `unplaced`                    |
| `packages/agent`                                       | `spaces/agent/agents`         |
| `packages/architect`                                   | `deleted`                     |
| `packages/authentication`                              | `deleted`                     |
| `packages/automation`                                  | `deleted`                     |
| `packages/catalog`                                     | `deleted`                     |
| `packages/compile`                                     | `deleted`                     |
| `packages/container`                                   | `deleted`                     |
| `packages/dependency`                                  | `unplaced`                    |
| `packages/gate`                                        | `deleted`                     |
| `packages/migration`                                   | `deleted`                     |
| `packages/platform`                                    | `unplaced`                    |
| `packages/project`                                     | `spaces/agent/project`        |
| `packages/runtimes`                                    | `spaces/agent/project`        |
| `packages/transpile`                                   | `spaces/agent/project`        |
| `packages/upgrade`                                     | `deleted`                     |
| `packages/world`                                       | `deleted`                     |
| `specs/cli`                                            | `deleted`                     |
