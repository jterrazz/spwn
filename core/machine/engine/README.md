# engine

The Machine core as one thing, its bricks composed and the extensions it is handed held through the API.

It is where the API is honoured: `Compose` takes a list of `extension.Extension` it has never heard of, refuses what the core cannot hold, hands each concept to the brick that owns it, and gives every handler a machine scoped by its grants. The one call of its own tells a host what this build is made of.

```sh
.artifacts/go/spwn engine extensions --json
```

## Read it in five minutes

1. `composition.go`: `Compose`, top to bottom: the handle, the keys, settings and checks collected, the core's own bricks listed first, the refusal, the tabs handed to `machine`, the calls.
2. `contract/extensions.go`: the document of a build: every name in it is an open string.
3. `internal/application/engine.go`: the listing, and `Handle`, the machine a part of the program is handed.
4. `specs/engine_test.go`: the core composed with nothing, and with the specimen extension alone; what is refused, and what is not granted.

## Owns

- The configuration of the program: its one reading, from `configuration.yaml` and the environment, by `internal/infrastructure/process`, and the section each unit is handed. The call `engine.configuration` is how a host reads it.
- The composition of the Machine core: which bricks it is, and the order its parts are listed in.
- The handle: what a part of the program can do to a machine, and the refusal of what it did not declare.
- The call `engine.extensions`.
- The clock: its one reading, by `internal/infrastructure/process`, and the call `engine.beat`, which tells every `Job` the time on a machine. A part of the program never reads the time itself.
- The histories: where the documents a part asked to remember are kept, by `internal/infrastructure/files`, under `.spwn/histories` of the project, each bounded as its `History` declares.

## Never

- The name of an extension: `apps/spwn/extensions.go` lists them, and this brick is handed the list.
- A rule about a setting, a file or a machine: the brick that owns the noun.
- A way around the API for the core's own bricks: `overview`, `setting` and `machinefile` are held like any extension.
- Loading anything while it runs: what is not compiled in and listed is not there.

## What is a seed here

- The store's entries are read by `core/extension/host` from the project folder, until `primitives/store` opens.
- Nothing beats by itself: the face that holds the engine while the program is open will call `engine.beat` on its timer; until then a person or a proof does.
- The folder of the histories is fixed; it becomes a key of the engine's configuration when a second place is asked for.
- The first run of the program on a Mac, and what removes every trace of it, are not written yet.
