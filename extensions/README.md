# extensions

Every feature of the program that is not the core, each one a folder that gives the core one value through the API.

An extension adds a capability to spwn itself: it extends the engine and the window, and structures one big domain. The list is short, and none is named after a technology: what a machine can have (an app, a setting, a skill) is held by a plugin of [the store](../store/README.md), never an extension.

| Extension     | Status  | The domain it structures                                             |
| ------------- | ------- | -------------------------------------------------------------------- |
| `accounts`    | living  | the accounts a machine is signed in to                               |
| `storage`     | living  | the disk of a machine: what fills it, what can be reclaimed          |
| `activity`    | living  | what a machine is doing: its load now, and over time                 |
| `ports`       | outline | the ports a machine listens on, and how each is shared               |
| `awake`       | outline | whether the host is kept awake while machines work                   |
| `automations` | outline | the jobs a machine keeps running                                     |
| `servers`     | outline | which machines are servers; the first one on for some machines only  |
| `bridge`      | outline | experimental: a service of the host, shown to an agent as a command  |
| `design`      | outline | the design of a project: its marks, its values, the pages they show  |
| `example`     | living  | the specimen: one of everything, for the proofs; no program lists it |

An extension adds a command by declaring a call, and in no other way: its noun is its own name, its verbs are its calls, and `spwn --help` lists it in the group of the space it says. How the command line offers each call is said beside it, under `Commands` in the value: what the call acts on, whether a bare noun is it, whether a paired Mac may ask it, whether it changes something, asks before it runs or needs a terminal, and whether it is owed, declared and not written. The options and the refusals of the command follow from those marks, and nothing else is written. [The commands](../docs/reference/commands.md), generated, show each one.

`design` is the first of the OS space, and declares no call yet: it gets its commands the day it declares one. The second, `specs`, reads the specifications of a project and has no folder: its name is the one this tree marks its test-only code with. The rules here allow it, since the mark is a place, the folder inside a unit, and the folder of a unit named so is the unit. The lint of the toolchain does not: it reads every folder of that name as a root of specifications, and refuses the README and the value of a unit in it.

An extension says which of the three spaces it adds a capability to, by `Space` in its value: `bridge` says `agent`, to confirm, `design` says `os`, and every other one here says `machine`. [The map](../docs/reference/map.md) shows it as a column.

An outline is its README and an `extension.go` whose value carries an `Outline`: the names of what it will give and what it waits for from the API. A program lists it like the others, the core keeps its names from every other extension, and nothing of it runs.

The three living ones were chosen to differ: `accounts` gives a kind and rows, `storage` reaches the host and destroys, `activity` works on the clock, has the core remember, and speaks in the menu bar. Between them they use every concept of the API, which [the coverage](../docs/reference/api-coverage.md) lists and a test holds.

To write one: copy `accounts/`, change the value in `extension.go`, add its line to `app/extensions.go`, run `make skeleton-generate`. To bring an outline to life: write its layers, replace its `Outline` by what it gives. To delete one: its folder and its line.

## Owns

- Every feature that is not the core: what it is called, what it adds, what it reaches.

## Never

- A technology for a name: a thing a machine can have is a plugin of the store.
- An import but `core/extension`, the standard library and its own folder.
- Another extension: two that must meet are joined by a concept of the core.
- A second exported name: an extension is the `Extension` its `extension.go` answers.
- A variable of the environment, a command run by itself, a socket: the handle, and its section of the configuration.
- The clock, a timer or a file of what it remembers: a job is told the time, and a history is kept by the core.
