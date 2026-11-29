# core/extension

The one API everything that extends the core is written against, the core's own bricks included.

An extension is one value, `extension.Extension{...}`, and each field of it is a concept of the core. An absent field is an absent contribution. Everything that crosses is a document; an extension reaches a machine through the handle and nothing else.

| Concept         | What an extension gives                                                          | Who in the core owns it          |
| --------------- | -------------------------------------------------------------------------------- | -------------------------------- |
| `Call`          | one declared act on a machine; its command, wire and skill are derived           | `engine`, through `host.Calls`   |
| `Tab`           | a place on every machine: the call that answers it, the display that draws it    | `machine`                        |
| `Key`           | a top-level key of a Machinefile, and the plan that brings a machine to it       | `machinefile`                    |
| `Check`         | a read that says what is wrong on a machine, with the repair                     | `overview`                       |
| `Glance`        | one line the menu bar says of a machine, under a title                           | `overview`, by `overview.glance` |
| `Job`           | what the core does again for a machine at every beat of its clock, told the time | `engine`, by `engine.beat`       |
| `History`       | documents the core keeps for it, one history per machine, bounded                | `engine`, through the handle     |
| `Kind`          | a kind of store entry it owns, the entries it ships, what makes a document one   | `host.Entries`                   |
| `Configuration` | its section of how the program runs: keys, kinds, defaults, which are secret     | `engine`, resolved once          |
| `Grant`         | what it reaches beyond documents: `run-on-machine`, `host-files`                 | `host.Scoped`, and the rules     |

## Read it in five minutes

1. `extension.go`: the whole API: the value, the handle, each concept.
2. `bind.go`: the helpers that keep a declaration typed: `Bind`, `KeyOf`, `KindOf`, `EntriesOf`, `Remember`, `HistoryOf`, `Configured` and `ConfigurationOf`.
3. `api.txt`: the exported surface, generated and committed. A diff of it without `API` raised fails the gate. The same surface as a page, with what each comment says, is [the API of extensions](../../docs/reference/extension-api.md), generated.
4. `host/`: how the core holds an extension: what it refuses at composition, the handle scoped by grants, the calls with their machine, the entries, the manifest.
5. `extensiontest/`: one conformance suite, which the specs of every extension run, and a machine held in memory.
6. `package/`: the same API for the other language, `@spwn/extension`: what a display is.

## Owns

- The shape of an extension, and the number `API` every manifest carries.
- Every refusal of an extension the core cannot hold, said once, before any call runs.
- The conformance suite: what passes it can be held, whoever wrote it.

## Never

- A brick of the core: the API is below them, so that they give through it too.
- The name of an extension: a program lists them, in its `extensions.go`.
- A way to load code while the program runs: an extension is compiled in and listed, or it is not there.
- A concept no living extension needs: one is added when an example forces it, with `API` raised, and a test fails on a concept the specimen alone gives. The table of who uses what is generated, in the reference of the manual.
- The time read by an extension, or a file of its own for what it remembers: a job is told the time, and a history is kept by the core.
- A thing a machine can have: an app, a setting, a skill is held by a plugin of the store, and an extension gives at most the kind of one.
