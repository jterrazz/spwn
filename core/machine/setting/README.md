# setting

The settings of a machine, each one a named value that is set, read and taken back.

What makes a name a setting comes from outside, from a plugin of the store: its document, and for the few that need a procedure, the effect beside it. This brick knows neither by name.

```sh
.artifacts/go/spwn settings set dev timezone utc
.artifacts/go/spwn settings show dev timezone --json
.artifacts/go/spwn settings unset timezone --on dev --yes
```

Taking a setting back asks a yes, `--yes`, as the approved command says (`spwn settings unset <setting>... [--yes]`); a paired Mac, which can give no word, cannot take one back.

## Read it in five minutes

1. `contract/settings.go`, `errors.go`: three calls and the ways they fail. None names a machine: the core reads it first.
2. `internal/domain/setting.go`: the rule: a setting that lists its values takes no other. `block.go`: a marked block, the only part of a file Spwn writes; `merge.go`: a JSON fragment merged into the owner's file and taken back; `diff.go`: a diff of two texts, drawn both ways.
3. `internal/application/settings.go`: `find` is the whole dispatch: the effect of a plugin, found by its name, else the document of one. `run` applies the steps through the handle, in order; `blocks.go` writes and takes back the blocks of an effect through the door of the machine's home, all or none.
4. `internal/application/gateway/contract.go`: the shelf and the values; the adapter `files/` and the fake of `__legacy__/go/core/machine/setting/specs/fake/` pass the one suite of `__legacy__/go/core/machine/setting/specs/gatewaytest/`.
5. `composition.go`: the brick gives its calls, and the key `settings` of a Machinefile, as an `extension.Extension`, the form every part of the program takes. `internal/application/key.go`: the key, a map of setting names to values, set and taken back through `Set` and `Unset` alone, one step per setting naming the files it writes; a setting whose kept value is the one the file says plans nothing, and only a setting whose value is kept for the machine is taken back.
6. `__legacy__/go/core/machine/setting/specs/settings_test.go`: every declared outcome, a setting with an effect and one without, and the conformance suite of the API.

## A setting is held by a plugin of the store

| What it is      | Where                                         | What it takes to add one                                     |
| --------------- | --------------------------------------------- | ------------------------------------------------------------ |
| data            | `settings:` in `store/plugins/<plugin>.yaml`  | a few lines of a document: no code, no rebuild               |
| data, an effect | `effect.go` in the folder beside its manifest | its one file, and its line in `__legacy__/go/store/store.go` |

Adding either leaves this brick untouched.

## Owns

- The value a setting has on a machine, and the files `.spwn/settings/<machine>.json`: it is the one writer.
- The calls `settings.set`, `settings.show`, `settings.unset`, the key `settings` of a Machinefile, and every error code that starts with `setting.`.
- The order of a setting's life: accepted, applied step by step, kept; undone, forgotten.
- The blocks a setting keeps in files of a home: every byte outside its markers stays the owner's, a block he edited or holds with no record of Spwn's is his and left, a block Spwn wrote that he took out since is his choice and never written back (`settings.deleted-block`, by `settings set` and the key alike, until he puts it back or takes the setting back), and markers that do not pair are damage said by their lines. The blocks of one value land all or none, through the door of the files, a file made closed to others.

## Never

- A file of this Mac, by steps or by blocks, before Spwn Next replaces the released Spwn here: those files, its configuration of git and its keys among them, are the released Spwn's (`settings.not-here-yet`).
- A setting set or taken back on a machine the released Spwn still holds, This Mac or one it runs: `set` and `unset` say they act (`Acts`), so the core refuses them there before this brick is called (`extension.released`).

- The name of a setting, or what one does: a plugin of the store, and its effect.
- Whether the machine exists or runs: the core opens it before this brick is called, and hands it the machine.
- Running a command by itself: a step runs through the handle, so the core sees every one.
- The plugins of the store: `store/plugins/`, as data.

## What is a seed here

- The entries are read by this brick's own adapter, until `primitives/library` opens.

## Still false

- No door reaches the home of a machine of the fleet yet, so a setting that keeps blocks, as `authorized-key`, is refused everywhere outside its proofs (`settings.no-home`). A guest's home opens with its own program (S4-04); this Mac's with the swap.
- The merge and the diff of `internal/domain` hold no call yet: neither the key `settings` nor a call merges a fragment (a hook of an agent's configuration), and `settings.diff` is owed.
- A setting the key `settings` plans is judged by its kept value alone: a block the owner edited or deleted since plans nothing while the value stays, and a new value over it is planned as a step and refused only when the apply runs it.
- A key held for another user of the machine, and which users may sign in, wait for `Users` in the state of a machine (S4-09's G3).
- A block taken back leaves its file, empty or not, and the folder it made: no record says Spwn made them.
