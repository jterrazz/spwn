# plugin

What a plugin brings to a machine: the order plugins are installed in, the method each app is installed by, and the record of what an install added.

A plugin is a file of the Library, read as `core/plugin` describes it. This brick decides, for one machine, in what order the plugins asked and those they require go on it, by which method each app is installed on its system, which plugin a method needs when the machine lacks its way, and what an install may take back: the record of the names it asked its manager for that the machine did not hold, begun from what the machine held before its manager runs.

## Read it in five minutes

1. `contract/errors.go`: every way an install or a removal is refused, each with its code.
2. `internal/domain/order.go`: the order of an install: each plugin after what it requires, each once; a plugin no source holds and a ring of `requires` refuse the whole order before anything is installed.
3. `internal/domain/method.go`: the method chosen for the system of the machine, its way, and the plugin that gives that way when the machine lacks it.
4. `internal/domain/record.go`: the install record: every name the method asks of its manager and those the machine did not hold, kept unless the run failed whole uninterrupted; a removal takes only what was added and no other record holds.
5. `internal/domain/steps.go`: the steps of an install, an update and a removal, each saying what it may change; a script says it cannot, and the plan that holds it asks the owner.
6. `internal/application/plugins.go`: the calls `plugins.*`. An install runs only once the owner types the plugins it names again after `--confirm`, never on `--yes` alone, since a script among them runs what it alone says. Every record of the machine is read first, and one empty or cut short refuses the act before anything runs as root; the record is written before the manager runs and the machine is read again after it ran; a removal reads its simulation first and takes only what was recorded.
7. `specs/`: the order, the method and the record, the record read on the Ubuntu of `specs/systems` through `dpkg-query`, and every act through its command, over a shelf and a port of root held in memory.

The records are a store of the engine's memory, `plugins.installs`, declared here and kept by the engine: a record is written whole in one step over the one it replaces, which is what [ADR-005](../../../docs/decisions/005-a-removal-by-a-system-manager-takes-back-only-what-it-recorded-adding.md)'s file renamed over the old one gives. Extending ADR-005, by the orchestrator's ruling of 2026-11-30, a record also keeps the sha256 digest of the app its install ran, and a plugin whose app changed since is refused by a later install or update until the owner names it again with `--confirm`. Every admin step runs through the one port of root of `core/engine/system`, and every other step is judged by the guard that judges the engine's own: one whose words call a program that reaches root by itself refuses its whole plan before anything runs. On this Mac that port refuses every plan with one, for now.

## Owns

- The order plugins are installed in, and the refusals of a plugin no source holds and of a ring of `requires`.
- The method an app is installed by on a system, and what that method requires.
- The install record, and what a removal may take.
- The calls `plugins.*`, and the store `plugins.installs`.
- Every error code that starts with `plugins.`.

## Never

- A name the machine held before the install, the owner's or another app's: a removal never takes it.
- A file of the Library rewritten: it reads plugins and names them, and writes none.
- A setting's value or its effect: `core/machine/setting` owns them.
