# plugin

What a plugin brings to a machine: the order plugins are installed in, the method each app is installed by, and the record of what an install added.

A plugin is a file of the Library, read as `core/plugin` describes it. This brick decides, for one machine, in what order the plugins asked and those they require go on it, by which method each app is installed on its system, which plugin a method needs when the machine lacks its way, and what an install may take back: the record of the names it asked its manager for that the machine did not hold, begun from what the machine held before its manager runs.

## Read it in five minutes

1. `contract/errors.go`: every way an install or a removal is refused, each with its code.
2. `internal/domain/order.go`: the order of an install: each plugin after what it requires, each once; a plugin no source holds and a ring of `requires` refuse the whole order before anything is installed.
3. `internal/domain/method.go`: the method chosen for the system of the machine, its way, and the plugin that gives that way when the machine lacks it.
4. `internal/domain/record.go`: the install record: every name the method asks of its manager and those the machine did not hold, kept unless the run failed whole uninterrupted; a removal takes only what was added and no other record holds.
5. `specs/`: the order, the method and the record, the record read on the Ubuntu of `specs/systems` through `dpkg-query`.

No program composes it yet: the calls `plugins.*` are owed, and the record is not yet a book of the engine's memory.

## Owns

- The order plugins are installed in, and the refusals of a plugin no source holds and of a ring of `requires`.
- The method an app is installed by on a system, and what that method requires.
- The install record, and what a removal may take.
- Every error code that starts with `plugin.`.

## Never

- A name the machine held before the install, the owner's or another app's: a removal never takes it.
- A file of the Library rewritten: it reads plugins and names them, and writes none.
- A setting's value or its effect: `core/machine/setting` owns them.
