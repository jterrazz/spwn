# setting

The settings of a machine, each one a named value that is set, read and taken back.

What makes a name a setting comes from outside, from a plugin of the store: its document, and for the few that need a procedure, the effect beside it. This brick knows neither by name.

```sh
.artifacts/go/spwn settings set dev timezone utc
.artifacts/go/spwn settings show dev timezone --json
.artifacts/go/spwn settings unset timezone --on dev --yes
```

Taking a setting back asks a yes, `--yes`, as the approved command says (`spwn settings unset <setting>... [--yes]`); a paired Mac, which can give no word, cannot take one back.

An admin setting, the firewall, a Mac that never sleeps, a restart after a power cut, is set and taken back only by a Machinefile's plan: its effect's steps are admin steps, shown beside its line with their exact command, run through the one authorization the owner gives the plan by day (ADR-038). Its undo gives back what the Mac held before Spwn first set it, kept by root in `/var/db/spwn/settings/`, and only while the Mac holds Spwn's value still: a state the owner held before, or set since, stays his.

## Read it in five minutes

1. `contract/settings.ts`, `errors.ts`: the single-machine calls and the ways they fail. None names a machine: the core reads it first.
2. `internal/domain/setting.ts`: the rule: a setting that lists its values takes no other. `block.ts`: a marked block, the only part of a file Spwn writes; `merge.ts`: a JSON fragment merged into the owner's file and taken back, read by `json.ts`, which keeps the owner's keys in their order; `diff.ts`: a diff of two texts, drawn both ways.
3. `internal/application/settings.ts`: `find` is the whole dispatch: the effect of a plugin, found by its name, else the document of one. `run` applies the steps through the handle, in order, each in the home of the machine's user, through its own `/bin/sh` moved there first (`atHome`, `internal/domain/setting.ts`), since no step chooses the folder a machine starts a command in (a guest of `tart exec` starts it in its user's home, the emulated guest of the proofs in `/`; plan amendments 203 (b) and 204), and a step its shell ends 70, as it ends one whose user's HOME it cannot enter, is refused in words that say so; `blocks.ts` writes and takes back the blocks of an effect through the door of the machine's home, all or none.
4. `internal/application/gateway/contract.ts`: the shelf and the values; the adapter `files/` and the store in memory of `specs/setting/__setup__/shelf.adapter.ts` pass the one suite of `specs/setting/gateways/`. The adapter `library/` is the shelf of the composed engine: the plugins of the Library, read as the plugin brick reads them, a setting several declare held by the one `holder` (`core/plugin/held.ts`) picks, the rule the plugin brick picks the plugin that brings a way by. `files/kept.ts` keeps the values of an engine with no project in its data folder, `settings/<creation>.json`, by the creation of each machine its record says, and forgets them once the machine is deleted (plan amendment 202).
5. `composition.ts`: the brick gives its calls, and the key `settings` of a Machinefile, as an `Extension`, the form every part of the program takes. `internal/application/key.ts`: the key, a map of setting names to values, set and taken back through `set` and `unset` alone, one step per setting naming the files it writes; a setting whose kept value is the one the file says plans nothing, and only a setting whose value is kept for the machine is taken back.
6. `specs/setting/settings/settings.test.ts`: every declared outcome, a setting with an effect and one without, and the conformance suite of the API.

## A setting is held by a plugin of the store

| What it is      | Where                                         | What it takes to add one                                     |
| --------------- | --------------------------------------------- | ------------------------------------------------------------ |
| data            | `settings:` in `store/plugins/<plugin>.yaml`  | a few lines of a document: no code, no rebuild               |
| data, an effect | `effect.go` in the folder beside its manifest | its one file, and its line in `__legacy__/go/store/store.go` |

Adding either leaves this brick untouched.

## Levels

Run `spwn settings levels [name]` to see the choices on the answering engine. A followed Machinefile wins. Otherwise a machine’s own choice wins, then its device’s shared choice, then All machines. A device’s own choice stays on the device. Ask each paired engine separately.

Use `spwn settings set timezone utc --all` for the whole local fleet or `--with-machines` on its device. Both keep the choice before trying the machines. A stopped machine stays pending. Read it with `spwn settings refresh timezone --on dev` while watching to apply that choice. Inspection with `settings levels` or `settings show` changes nothing. A level cannot grant admin rights or run unattended. A paired `settings set` always requires a watched run because even setting the same value can replace an inherited choice. Setting or removing a shared choice affects only machines whose resolved value changes. A failed inspection shows `unknown` and `pending`. Removal names those machines as possibly affected. Confirmation checks the machines again and skips any it still cannot inspect. For a shared removal or a local return to inheritance, read the question, then repeat the command with `--seen <digest> --yes`. A bare yes shows the plan. A changed plan asks again. Releasing an override equal to its fallback changes ownership without running the setting again. Use a watched refresh for unrelated pending work.

Use `spwn settings unset timezone --with-machines --seen <digest> --yes` to remove that choice. Each affected machine returns to the nearest remaining choice, or loses the setting. The memory keeps public choices and records of inherited values in `setting.levels`. A reset preserves them. A guest’s record belongs to its creation.

## Owns

- The value a setting has on a machine, and the files `.spwn/settings/<machine>.json` of a project, or `settings/<creation>.json` of the data folder of an engine with no project: it is the one writer, and their one forgetter.
- The calls `settings.levels`, `settings.refresh`, `settings.set`, `settings.show`, `settings.unset`, the key `settings` of a Machinefile, and their `setting.` and `settings.` refusal codes.
- The order of a setting's life: accepted, applied step by step, kept; undone, forgotten.
- How an admin setting runs: its steps only through the rights a Machinefile's plan was given for them (`AsRoot`), on the day's word, never through the handle; `settings set` and `settings unset`, which hold no rights, refuse it (`settings.admin-step`).
- The blocks a setting keeps in files of a home: every byte outside its markers stays the owner's, a block he edited or holds with no record of Spwn's is his and left, a block Spwn wrote that he took out since is his choice and never written back (`settings.deleted-block`, by `settings set` and the key alike, until he puts it back or takes the setting back), and markers that do not pair are damage said by their lines. The blocks of one value land all or none, through the door of the files, a file made closed to others.

## Never

- A file of This Mac, by steps or by blocks, but by an effect that says it may (`thisMac`: the Dock's, the admin settings'): its configuration of git and its keys among them stay as they are (`settings.not-here-yet`).
- Code from the store: a setting declared in `store/plugins/<plugin>.yaml` is a name and the values it takes, read as data and kept as a value; only an effect given to the brick by the program runs a step or writes a block.

- The name of a setting, or what one does: a plugin of the store, and its effect.
- Whether the machine exists or runs: the core opens it before this brick is called, and hands it the machine.
- Running a command by itself: a step runs through the handle, so the core sees every one.
- The plugins of the store: `store/plugins/`, as data.

## What is a seed here

- A composition handed no Library reads the entries of its project's `store/plugins/` through this brick's own adapter, as the oracle does; the shipped engine hands it the Library.

## Still false

- No door reaches the home of a machine of the fleet yet, so a setting that keeps blocks, as `authorized-key`, is refused everywhere outside its proofs (`settings.no-home`). A guest's home opens with its own program (S4-04); this Mac's with the swap.
- The merge and the diff of `internal/domain` hold no call yet: a plugin's JSON file is merged by the plugin brick (ADR-037), and `settings.diff` is owed.
- The key `settings` takes a list or a map for a setting given by code alone (the Dock's `apps:` and `autohide:`), handed to it as its JSON with keys sorted; a restart or an admin step among a value's steps is shown beside its setting and refused at night (`settings.not-applied`).
- A setting the key `settings` plans is judged by its kept value alone: a block the owner edited or deleted since plans nothing while the value stays, and a new value over it is planned as a step and refused only when the apply runs it.
- A key held for another user of the machine, and which users may sign in, wait for `Users` in the state of a machine (S4-09's G3).
- A block taken back leaves its file, empty or not, and the folder it made: no record says Spwn made them.
