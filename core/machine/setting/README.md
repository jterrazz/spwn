# setting

The settings of a machine, each one a named value that is set, read and taken back.

What makes a name a setting comes from outside, from a plugin of the store: its document, and for the few that need a procedure, the effect beside it. This brick knows neither by name.

```sh
.artifacts/go/spwn settings set dev timezone utc
.artifacts/go/spwn settings show dev timezone --json
.artifacts/go/spwn settings unset dev timezone
```

## Read it in five minutes

1. `contract/settings.go`, `errors.go`: three calls and the ways they fail. None names a machine: the core reads it first.
2. `internal/domain/setting.go`: the rule: a setting that lists its values takes no other.
3. `internal/application/settings.go`: `find` is the whole dispatch: the effect of a plugin, found by its name, else the document of one. `run` applies the steps through the handle, in order.
4. `internal/application/gateway/contract.go`: the shelf and the values; the adapter `files/` and the fake of `specs/fake/` pass the one suite of `specs/gatewaytest/`.
5. `composition.go`: the brick gives its calls as an `extension.Extension`, the form every part of the program takes.
6. `specs/settings_test.go`: every declared outcome, a setting with an effect and one without, and the conformance suite of the API.

## A setting is held by a plugin of the store

| What it is      | Where                                              | What it takes to add one                       |
| --------------- | -------------------------------------------------- | ---------------------------------------------- |
| data            | `settings:` in `store/plugins/<plugin>/entry.yaml` | a few lines of a document: no code, no rebuild |
| data, an effect | `effect.go` in the folder of the plugin            | its one file, and its line in `store/store.go` |

Adding either leaves this brick untouched.

## Owns

- The value a setting has on a machine, and the files `.spwn/settings/<machine>.json`: it is the one writer.
- The calls `settings.set`, `settings.show`, `settings.unset`, and every error code that starts with `setting.`.
- The order of a setting's life: accepted, applied step by step, kept; undone, forgotten.

## Never

- The name of a setting, or what one does: a plugin of the store, and its effect.
- Whether the machine exists or runs: the core opens it before this brick is called, and hands it the machine.
- Running a command by itself: a step runs through the handle, so the core sees every one.
- The plugins of the store: `store/plugins/`, as data.

## What is a seed here

- The entries are read by this brick's own adapter, until `primitives/library` opens.
- A Machinefile cannot declare settings yet: the key opens with `provisioning`.
