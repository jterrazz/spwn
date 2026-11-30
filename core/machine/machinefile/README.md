# machinefile

The file that declares a machine, read key by key, planned, compared, followed and applied.

It is the example of a core concept whose every word comes from outside: the file is a document of top-level keys, each key is given by a part of the program through `core/extension`, and this brick knows none by name. A file that uses a key nothing owns is refused whole, by the name of that key. The file is the owner's: no call of this brick writes it, and a machine follows it by its path.

```sh
.artifacts/go/spwn machinefile follow --on dev machines/dev.yaml     # dev reads that file from now on; nothing runs
.artifacts/go/spwn machinefile plan --on dev                         # what would change, and its digest; nothing changes
.artifacts/go/spwn machinefile diff --on dev --files                 # one row per key, and the files a step would write
.artifacts/go/spwn machinefile apply --on dev --yes                  # runs nothing: shows the plan and its digest
.artifacts/go/spwn machinefile apply --on dev --seen <digest> --yes  # runs that plan, or nothing if it changed
.artifacts/go/spwn machinefile unfollow --on dev --yes               # follows nothing; nothing installed is removed
```

## Read it in five minutes

1. `contract/machinefile.go`: nine calls, their documents, the ways they fail. `apply`, `update` and `unfollow` ask first.
2. `internal/domain/machinefile.go`: the rules: planned whole or not at all, in the order of the names; the digest that names one plan.
3. `internal/application/machinefile.go`: `plan` asks each key's owner for its steps, as documents, for one phase; `Apply` runs them through the handle, an admin step through the port of root, a step that fails stopping its own key alone, and records what each key applied; `Diff` reads the same plan key by key; `Follow` and `Unfollow` write the history of the machine alone.
4. `internal/application/gateway/files.go`, `internal/infrastructure/files/`: where a file is read from: through the door of `core/engine/system`, below the project's folder alone.
5. `composition.go`: the brick gives its calls as an `extension.Extension`, and is handed the keys, the files of the project and the port of root of each machine. It also gives what a brick that owns a key of the file is handed: `Resolved`, the keys a file declares, its chain resolved, with no machine in mind; and `Baked`, the image phase of a file carried out on a machine exactly as an apply of it, its plan read and run at once, which an image's build asks of its build guest. Both are handed the Library's read of a Machinefile (`Library`) and read a file where its word says (`internal/infrastructure/files/`, `Sourced`): a Library name, `@<source>/<name>` or a bare name with no dot and no slash, from the Library alone, its kind `machinefile` checked and its kind and summary left out of its keys; any other word, `./dev` included, as a path of the project.
6. `specs/machinefile_test.go`: every declared outcome, a key of the proofs, and the conformance suite of the API; `specs/remove_test.go`: a removal bounded by the record and confirmed by the name, a failed step, a phase; `specs/untouched_test.go`: the owner's file and the released Spwn's tree, the same bytes after every call; `specs/carried_test.go`: a key that carries out its own steps, handed the plan's one authorization and bounded by the record.

## Owns

- The file: where it is read, that it is a document of keys, and the refusal of a key nothing owns.
- The refusal of a file the project's folder does not give, `machinefile.unreadable`: a name that leaves it, a link or a second name, as `core/specs/project_test.go` proves on a real folder.
- The chain of files: `extends:` names one file of the project or a list of them, by their paths, and a key the file does not hold comes from them, a file that extends another giving it over that other; two files neither of which extends the other give it alike, or the chain is refused by both their names, `machinefile.bad-extends`, as is a loop, said around itself, a line deeper than 8 files, and a chain of more than 32. Each file is read once, below the project's folder; `extends` is never a key.
- The calls `machinefile.plan`, `apply`, `update`, `diff`, `follow`, `unfollow`, `validate`, `explain` and `list`, and every error code that starts with `machinefile.`.
- An update, `machinefile update`: each key whose owner moves its items (`Key.Update`) is asked for the steps that move them as far as the document allows, and a key that moves nothing is left out; the steps are shown with their digest and run only given it back (`--seen`), exactly as an apply's, a failure stopping its key and what waits on it, admin steps through the one port of root. It says what moved, writes neither the owner's file nor the record of what was applied, and keeps no record of its own: `provisioning.installed`, the record the outline brick declared, had no reader and was dropped with it. A machine that follows a file is refused another, `machinefile.follows-another`. Why is [ADR-024](../../../docs/decisions/024-an-update-is-asked-of-each-key-and-never-writes-the-file.md).
- A listing, `machinefile list`: the file a machine follows, its source (the project's folder), its nightly hour, and whether the machine matches it, its plan holding no step; a plan refused is said in the row, and nothing runs.
- An explanation, `machinefile explain [<key>] [--file <file>]`: each key the chain resolves to, its document, and the file that gives it; it asks no owner and runs nothing, and a key the chain does not declare is `machinefile.no-key`. A key named with a path below it, `plugins.git`, says what that path reaches and everything under it: in a mapping the value of the name, in a list the entry that is the name or a mapping of that one name; a path the document does not hold is `machinefile.no-key` too.
- The file a machine follows, by its path, in the history `follows`: a call with no file named reads that one, a machine that follows none is refused, `machinefile.follows-none`, and an apply of another file is refused, `machinefile.follows-another`, with `machinefile follow` as the way.
- The order of the keys in a plan, its digest, and the rule that an apply runs exactly the plan a person was shown: with no digest it runs nothing and shows the plan with its digest, `machinefile.unseen`; handed the digest shown, an apply whose plan changed since runs nothing, `machinefile.plan-changed`. Why is [ADR-016](../../../docs/decisions/016-an-apply-runs-the-plan-that-was-read-of-the-file-the-machine-follows.md).
- A validation, `machinefile validate <file>...`: each file read with no machine in mind, every key nothing owns and every document its owner does not read (`Key.Accepts`) said with what to write instead; it plans and runs nothing. Its place is the key, not yet the line.
- The phase a plan reads, `--phase image|boot|apply`, apply when left out: a key says its own, and is left out of the others; any other word is `machinefile.bad-phase`.
- A step that fails, `machinefile.step-failed`: the steps of its key after it are not run, nor the steps of a key that waits on it (`Key.Waits`, given by the key's owner), every other key's are, and the refusal says which waited, on what, and how many ran; an apply run again plans only what is left. A key is planned after the keys it waits on; keys that wait on each other are refused by their loop, `machinefile.waits-on-itself`.
- The record `applied`, per machine and file: the document under each key whose steps all last ran. It starts empty and only an apply writes it, so `apply --remove` takes back what that record lists and the file no longer does, and never what another program installed: the core reads the items of each document through the key's `Items`, hands the key's `Remove` only the items the record lists and the file no longer does, and runs only the removals it answers for those. `--remove` is confirmed by the machine's name typed again, `--confirm <machine>`, on This Mac the name `spwn init` gave it, which the core matches as it opens This Mac; a yes alone, from the command line or any surface, is refused before anything runs.
- The nightly update, `machinefile follow --nightly HH:MM`, stopped by `--no-nightly`, the hour kept beside the path and unchanged when neither is given: the job `nightly`, told the time at each beat of the engine, runs the plan of the followed file once a night, with nothing taken back. Setting the hour runs nothing; the nights missed while the engine did not run are run once, at its first beat after; the night is written before it runs, so a night that fails is not run again; why is [ADR-021](../../../docs/decisions/021-a-missed-night-runs-once-at-the-next-beat.md). A plan with an admin step runs nothing at night, `machinefile.night-refused`.
- A key whose owner carries out its own steps (`Key.Prepare`), as `plugins` and `settings` do, which only a brick of the core gives: its plan is shown, digested and asked the rights for as any key's is, then the act it prepared is handed, once, an `AsRoot` that runs only an admin step of that key the plan named, once for each time the plan named it, through the plan's one authorization, from the core's own copy of the steps shown, so what the key still holds of them changes nothing; a removal it answers of an item the record does not list refuses its whole plan, `machinefile.key-refused`, since the core cannot take one removal out of an act it does not run itself. Why is [ADR-023](../../../docs/decisions/023-a-key-of-the-core-carries-out-its-own-steps-through-the-one-authorization-of-the-plan.md).
- The admin steps of a plan, marked `root` in it: an apply names them all, each with its exact command, to the port of root of `core/engine/system` and asks for the rights once, before its first step; refused, it runs nothing, `machinefile.root-refused`; and it gives them back when it ends, `machinefile.root-kept` when it could not.

## Never

- Writing the file, converting it, or copying it: the owner changes it by hand.
- The name of a key, what its document may hold, or what its steps are: the part of the program that gives the key.
- Running a step by itself: a step runs through the handle, and an admin step through the port of root, so the core sees every one.
- Deciding how root is reached on a machine: the port it is handed does.
- Skipping a key whose owner is absent: a machine built without what its file names is the product lying.
- Deciding how an item is taken back: the owner of each key does, for the items the core hands it.
- Waking for a night: the job runs at a beat of the engine, so only while the engine runs, and no program of its own stays for it.

## Still false

- The record holds a key's whole document once its steps all ran: an item of it already on the machine before the apply, by another program, is in it too.
- `diff --files` names the files each step would write, not their lines against what is there.
- No key moves anything yet: no owner gives `Key.Update`, the `plugins` key included, so `machinefile update` moves nothing on a real machine until that key reads a version range; the shared source it should update first does not exist either, since the chain reads the project's folder alone.
- The night runs the plan of the file, not `machinefile update`.
- The calls of this brick read the project's folder alone, `extends` included: a Library name or a shared source is read only by `Resolved` and `Baked`, so by `images build`, and not by `plan`, `apply` or the others, and `explain` tells no value given by Spwn or by the machine itself apart from the files. Its key input, a key or a path below one with its dots, is held to the grammar `free`, since no grammar of a path exists.
- `extensions list` names the keys of extensions alone, so the refusal of a key nothing owns sends the owner to a list that leaves out `plugins` and `settings`, which bricks of the core give.
- A step of a key that carries out its own steps, once the plan was approved, is the owner's to run as shown: the core holds its admin steps to the plan, and holds the owner's other steps to nothing but the owner's code.
