# machinefile

The file that declares a machine, read key by key, planned and applied.

It is the example of a core concept whose every word comes from outside: the file is a document of top-level keys, each key is given by a part of the program through `core/extension`, and this brick knows none by name. A file that uses a key nothing owns is refused whole, by the name of that key.

```sh
.artifacts/go/spwn machinefile plan dev                 # what would change, and nothing changes
.artifacts/go/spwn machinefile apply dev                # says it changes the machine, and stops
.artifacts/go/spwn machinefile apply dev --yes
.artifacts/go/spwn machinefile plan dev --file lab.yaml
```

## Read it in five minutes

1. `contract/machinefile.go`: two calls, their documents, the ways they fail. `Apply` asks first.
2. `internal/domain/machinefile.go`: the rule: planned whole or not at all, in the order of the names.
3. `internal/application/machinefile.go`: `plan` asks each key's owner for its steps, as documents; `Apply` runs them through the handle, an admin step through the port of root, and stops at the first that fails.
4. `internal/application/gateway/files.go`, `internal/infrastructure/files/`: where a file is read from: through the door of `core/engine/system`, below the project's folder alone.
5. `composition.go`: the brick gives its calls as an `extension.Extension`, and is handed the keys, the files of the project and the port of root of each machine.
6. `specs/machinefile_test.go`: every declared outcome, a key of the proofs, and the conformance suite of the API.

## Owns

- The file: where it is read, that it is a document of keys, and the refusal of a key nothing owns.
- The refusal of a file the project's folder does not give, `machinefile.unreadable`: a name that leaves it, a link or a second name, as `core/specs/project_test.go` proves on a real folder.
- The calls `machinefile.plan` and `machinefile.apply`, and every error code that starts with `machinefile.`.
- The order of the keys in a plan, and the rule that an apply runs exactly what the plan says.
- The admin steps of a plan, marked `root` in it: an apply names them all, each with its exact command, to the port of root of `core/engine/system` and asks for the rights once, before its first step; refused, it runs nothing, `machinefile.root-refused`; and it gives them back when it ends, `machinefile.root-kept` when it could not.

## Never

- The name of a key, what its document may hold, or what its steps are: the part of the program that gives the key.
- Running a step by itself: a step runs through the handle, and an admin step through the port of root, so the core sees every one.
- Deciding how root is reached on a machine: the port it is handed does.
- Skipping a key whose owner is absent: a machine built without what its file names is the product lying.
- Measuring a drift, ordering steps across keys, approving them one by one: `provisioning`.

## What is a seed here

- A plan is asked and applied in one call each; `provisioning` opens when a drift is kept or steps need an order of their own.
- The file holds keys only: it names no machine and inherits from no other file yet.
