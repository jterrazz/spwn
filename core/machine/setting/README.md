# setting

The settings of a machine, each one a named value that is set, read and taken back.

It is the example of a core concept that is extended: what makes a name a setting comes from outside, as data (an entry of the store) or as code (a `Setting` an extension gives through `core/extension`), and this brick knows neither by name.

```sh
.artifacts/go/spwn-next setting set dev timezone utc
.artifacts/go/spwn-next setting get dev timezone --json
.artifacts/go/spwn-next setting unset dev timezone
```

## Read it in five minutes

1. `contract/settings.go`, `errors.go`: three calls and the ways they fail. None names a machine: the core reads it first.
2. `internal/domain/setting.go`: the rule: a setting that lists its values takes no other.
3. `internal/application/settings.go`: `find` is the whole dispatch: a setting given by code, found by its name, else an entry of the store. `run` applies the steps through the handle, in order.
4. `internal/application/ports/ports.go`: the shelf and the values; `files/` and `fake/` pass the one suite of `portstest/`.
5. `composition.go`: the brick gives its calls as an `extension.Extension`, the form every part of the program takes.
6. `specs/settings_test.go`: every declared outcome, a setting declared both ways, and the conformance suite of the API.

## A setting, declared twice

| Declared by | Where                                           | What it takes to add one                             |
| ----------- | ----------------------------------------------- | ---------------------------------------------------- |
| data        | `store/setting/<name>/entry.yaml`               | a folder and a file: no code, no rebuild             |
| code        | the `Settings` of an extension, in `extensions` | its rule in that extension, its line in the program  |

Adding either leaves this brick untouched.

## Owns

- The value a setting has on a machine, and the files `.spwn/settings/<machine>.json`: it is the one writer.
- The calls `setting.set`, `setting.get`, `setting.unset`, and every error code that starts with `setting.`.
- The order of a setting's life: accepted, applied step by step, kept; undone, forgotten.

## Never

- The name of a setting, or what one does: an entry of the store, or the extension that gives it.
- Whether the machine exists or runs: the core opens it before this brick is called, and hands it the machine.
- Running a command by itself: a step runs through the handle, so the core sees every one.
- The entries of the store: `store/setting/`, as data.

## What is a seed here

- The entries are read by this brick's own adapter, until `primitives/store` opens.
- A Machinefile cannot declare settings yet: the key opens with `provisioning`.
