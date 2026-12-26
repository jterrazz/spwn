---
name: machinefile
description: The file that declares a machine, read key by key, planned, compared, followed and applied.
---

# machinefile

The file that declares a machine, read key by key, planned, compared, followed and applied.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## machinefile preview

Say everything a Machinefile would do on a new machine, before any machine exists.

```sh
spwn-next machinefile preview @spwn/developer --system ubuntu --release 24.04 --arch arm64
```

Usage: `spwn-next machinefile preview <machinefile> [--system <system>] [--release <release>] [--arch <arch>] [--json]`

- `<machinefile>`: the Machinefile, by its Library name or a path of the project, as `spwn machines create --from` names it
- `--system`: the system of the machine it would make: ubuntu, debian, linux or macos; the one its image runs when left out, or linux when nothing says it
- `--release`: the version of that system, like 24.04; when left out, the one its image says, or not checked
- `--arch`: the architecture, like arm64; when left out, the one its image says, or not checked

When it fails:

- `machinefile.no-file` (not-found, exit 2): the project holds no file of that name. Repair: write the file, or name another.
- `machinefile.bad-file` (refused, exit 2): the file is not a document of keys. Repair: write it as YAML, one top-level key per thing the machine should have.
- `machinefile.unreadable` (refused, exit 2): the folder of the project does not give the file. Repair: name a plain file of the project by its path below the project's folder, like `machines/lab.yaml`.
- `machinefile.unknown-key` (refused, exit 2): nothing in this build owns that key, so the whole file is refused and nothing was planned. Repair: run `spwn machinefile validate <file> --on <machine>` to check the spelling. `spwn extensions list` shows only extension keys and omits core keys such as `settings` and `plugins`.
- `machinefile.key-refused` (refused, exit 2): what the file asks under a key could not be planned. Repair: read the reason it gives, put it right in the file or on the machine, then run `spwn machinefile validate <file> --on <machine>`.
- `machinefile.waits-on-itself` (failed, exit 1): keys of the file wait on each other in a loop, so none of them can be planned first, and nothing was planned. Repair: this build gives keys that wait on each other: report it, and leave one of the keys of the loop out of the file meanwhile.
- `machinefile.bad-extends` (refused, exit 2): the Machinefile inheritance chain has a cycle, exceeds its limits or contains conflicting values. Repair: break any loop and stay within 8 levels and 32 files. For conflicting parents, make the named files agree or remove a conflicting definition or parent.
- `machinefile.no-target` (refused, exit 2): the preview names a system this build plans for no machine. Repair: name a system Spwn makes machines of: `--system ubuntu`, `debian`, `linux` or `macos`.

## machinefile covered

Say whether the plan of a machine just created does only what its preview showed, or name each difference.

```sh
spwn-next machinefile covered 5e1f0c3a --on dev
```

Usage: `spwn-next machinefile covered <preview> [--on <machine>] [--press <press>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<preview>`: the digest of the preview the machine was created with
- `--press`: the word the create was given beside it, which tells this create from any other

When it fails:

- `machinefile.no-file` (not-found, exit 2): the project holds no file of that name. Repair: write the file, or name another.
- `machinefile.bad-file` (refused, exit 2): the file is not a document of keys. Repair: write it as YAML, one top-level key per thing the machine should have.
- `machinefile.unreadable` (refused, exit 2): the folder of the project does not give the file. Repair: name a plain file of the project by its path below the project's folder, like `machines/lab.yaml`.
- `machinefile.unknown-key` (refused, exit 2): nothing in this build owns that key, so the whole file is refused and nothing was planned. Repair: run `spwn machinefile validate <file> --on <machine>` to check the spelling. `spwn extensions list` shows only extension keys and omits core keys such as `settings` and `plugins`.
- `machinefile.key-refused` (refused, exit 2): what the file asks under a key could not be planned. Repair: read the reason it gives, put it right in the file or on the machine, then run `spwn machinefile validate <file> --on <machine>`.
- `machinefile.follows-none` (refused, exit 2): no file was named, and the machine follows none. Repair: make it follow one with `spwn machinefile follow <file>`, or name the file.
- `machinefile.waits-on-itself` (failed, exit 1): keys of the file wait on each other in a loop, so none of them can be planned first, and nothing was planned. Repair: this build gives keys that wait on each other: report it, and leave one of the keys of the loop out of the file meanwhile.
- `machinefile.bad-extends` (refused, exit 2): the Machinefile inheritance chain has a cycle, exceeds its limits or contains conflicting values. Repair: break any loop and stay within 8 levels and 32 files. For conflicting parents, make the named files agree or remove a conflicting definition or parent.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## machinefile plan

Say what would bring a machine to what its file declares, and change nothing.

```sh
spwn-next machinefile plan --on dev
```

Usage: `spwn-next machinefile plan [<machinefile>] [--on <machine>] [--only <only>] [--phase <phase>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<machinefile>`: a file of the project; the one the machine follows when left out
- `--only`: comma-separated step keys from the plan, one per row, in the same list for plan and apply
- `--phase`: the part of the machine's life planned: image, boot or apply; apply when left out

When it fails:

- `machinefile.no-row` (refused, exit 2): the selection names a missing or repeated row. Repair: list each key with steps in the plan at most once in --only.
- `machinefile.no-file` (not-found, exit 2): the project holds no file of that name. Repair: write the file, or name another.
- `machinefile.bad-file` (refused, exit 2): the file is not a document of keys. Repair: write it as YAML, one top-level key per thing the machine should have.
- `machinefile.unreadable` (refused, exit 2): the folder of the project does not give the file. Repair: name a plain file of the project by its path below the project's folder, like `machines/lab.yaml`.
- `machinefile.unknown-key` (refused, exit 2): nothing in this build owns that key, so the whole file is refused and nothing was planned. Repair: run `spwn machinefile validate <file> --on <machine>` to check the spelling. `spwn extensions list` shows only extension keys and omits core keys such as `settings` and `plugins`.
- `machinefile.key-refused` (refused, exit 2): what the file asks under a key could not be planned. Repair: read the reason it gives, put it right in the file or on the machine, then run `spwn machinefile validate <file> --on <machine>`.
- `machinefile.follows-none` (refused, exit 2): no file was named, and the machine follows none. Repair: make it follow one with `spwn machinefile follow <file>`, or name the file.
- `machinefile.bad-phase` (refused, exit 2): the phase named is no part of a machine's life. Repair: name image, boot or apply, or leave --phase out for apply.
- `machinefile.waits-on-itself` (failed, exit 1): keys of the file wait on each other in a loop, so none of them can be planned first, and nothing was planned. Repair: this build gives keys that wait on each other: report it, and leave one of the keys of the loop out of the file meanwhile.
- `machinefile.bad-extends` (refused, exit 2): the Machinefile inheritance chain has a cycle, exceeds its limits or contains conflicting values. Repair: break any loop and stay within 8 levels and 32 files. For conflicting parents, make the named files agree or remove a conflicting definition or parent.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## machinefile apply

Run the plan of a file on a machine, step by step: a step that fails stops the steps of its key, and the other keys go on.

```sh
spwn-next machinefile apply --on dev --seen 6f5fd6b874e3a3ad --yes
```

Usage: `spwn-next machinefile apply [<machinefile>] [--on <machine>] [--only <only>] [--phase <phase>] [--remove] [--seen <seen>] [--plan] [--yes | --remove --confirm <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<machinefile>`: a file of the project; the one the machine follows when left out
- `--only`: comma-separated step keys from the plan, one per row, in the same list for plan and apply
- `--phase`: the part of the machine's life carried out: image, boot or apply; apply when left out
- `--remove`: also take back what Spwn installed for the file that it lists no longer; asks the machine's name
- `--seen`: the digest of the plan you read; only that plan runs, and the apply is refused when the plan is no longer that one
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--yes`: confirm what the call changes. Without it the call lists the change and stops: ask the person first.
- `--confirm`: with `--remove`, type the machine's name again to confirm what it erases there; `--yes` does not. Ask the person first.

When it fails:

- `machinefile.no-row` (refused, exit 2): the selection names a missing or repeated row. Repair: list each key with steps in the plan at most once in --only.
- `machinefile.needs-row` (refused, exit 2): a selected row waits for a step outside the selection. Repair: include the needed row in --only and read the plan again.
- `machinefile.no-file` (not-found, exit 2): the project holds no file of that name. Repair: write the file, or name another.
- `machinefile.bad-file` (refused, exit 2): the file is not a document of keys. Repair: write it as YAML, one top-level key per thing the machine should have.
- `machinefile.unreadable` (refused, exit 2): the folder of the project does not give the file. Repair: name a plain file of the project by its path below the project's folder, like `machines/lab.yaml`.
- `machinefile.unknown-key` (refused, exit 2): nothing in this build owns that key, so the whole file is refused and nothing was planned. Repair: run `spwn machinefile validate <file> --on <machine>` to check the spelling. `spwn extensions list` shows only extension keys and omits core keys such as `settings` and `plugins`.
- `machinefile.key-refused` (refused, exit 2): what the file asks under a key could not be planned. Repair: read the reason it gives, put it right in the file or on the machine, then run `spwn machinefile validate <file> --on <machine>`.
- `machinefile.step-failed` (failed, exit 1): a step did not succeed on the machine; the steps of its key after it, and of every key that waits on it, were not run, and every other key's steps were. Repair: read what the step answered, repair it on the machine, then plan again: the plan holds only what is left.
- `machinefile.follows-another` (refused, exit 2): the machine follows another file, and only the file it follows is applied to it. Repair: use the followed file or review the new file and its schedule before switching with `spwn machinefile follow <file> --on <machine>`.
- `machinefile.follows-none` (refused, exit 2): no file was named, and the machine follows none. Repair: make it follow one with `spwn machinefile follow <file>`, or name the file.
- `machinefile.preview-too-large` (refused, exit 2): the removal preview is too long to show in full, so nothing ran. Repair: narrow the work with --only or reduce the changes, then request a new preview.
- `machinefile.unseen` (needs-confirmation, exit 2): nothing ran: the apply names no plan that was read, and here is the plan it would run, after its digest. Repair: read the plan, then run the same command again with `--seen` and its digest: only that plan runs.
- `machinefile.plan-changed` (refused, exit 2): the plan is no longer the one you read: the file or the machine changed since, so nothing ran. Repair: review a fresh preview on the same machine with the same options. For a normal apply, run `spwn machinefile plan --on <machine>` and use the new digest with --seen if you approve.
- `machinefile.root-refused` (refused, exit 2): the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran. Repair: read the reason, then apply again and give the rights when the plan asks for them, or remove the admin steps from the file.
- `machinefile.root-kept` (failed, exit 1): every step ran, but the rights of an administrator given for the plan could not be given back at its end. Repair: clear every sudo ticket of your account with `sudo -K` in a terminal on the machine, or wait five minutes.
- `machinefile.root-unsupervised` (failed, exit 1): the guard of an admin step was killed before it ended what the step started, so some of it may still run as root; no step of the plan ran after it, and the rights were given back. Repair: look for what the step started with `ps -U 0` in a terminal on the machine, end it with `sudo kill`, then plan again: the plan holds only what is left.
- `machinefile.applying` (refused, exit 2): another apply, an update or the night acts on the machine now, and a machine takes one at a time, so nothing was read or run. Repair: wait for it to end, then run it again: `spwn machinefile list` says what the night left.
- `machinefile.bad-phase` (refused, exit 2): the phase named is no part of a machine's life. Repair: name image, boot or apply, or leave --phase out for apply.
- `machinefile.waits-on-itself` (failed, exit 1): keys of the file wait on each other in a loop, so none of them can be planned first, and nothing was planned. Repair: this build gives keys that wait on each other: report it, and leave one of the keys of the loop out of the file meanwhile.
- `machinefile.bad-extends` (refused, exit 2): the Machinefile inheritance chain has a cycle, exceeds its limits or contains conflicting values. Repair: break any loop and stay within 8 levels and 32 files. For conflicting parents, make the named files agree or remove a conflicting definition or parent.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

Ordinary plans exclude removals. If a removal preview is too long, the engine refuses even with `--seen`. Narrow the work and request a complete preview with a fresh digest.

## machinefile update

Move every item a file lists as far as the file allows, and say what moved; the file itself is never written.

```sh
spwn-next machinefile update --on dev --seen 6f5fd6b874e3a3ad --yes
```

Usage: `spwn-next machinefile update [<machinefile>] [--on <machine>] [--seen <seen>] [--plan] [--yes] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<machinefile>`: a file of the project; the one the machine follows when left out
- `--seen`: the digest of the update you read; only those steps run, and the update is refused when they are no longer those
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `machinefile.no-file` (not-found, exit 2): the project holds no file of that name. Repair: write the file, or name another.
- `machinefile.bad-file` (refused, exit 2): the file is not a document of keys. Repair: write it as YAML, one top-level key per thing the machine should have.
- `machinefile.unreadable` (refused, exit 2): the folder of the project does not give the file. Repair: name a plain file of the project by its path below the project's folder, like `machines/lab.yaml`.
- `machinefile.unknown-key` (refused, exit 2): nothing in this build owns that key, so the whole file is refused and nothing was planned. Repair: run `spwn machinefile validate <file> --on <machine>` to check the spelling. `spwn extensions list` shows only extension keys and omits core keys such as `settings` and `plugins`.
- `machinefile.key-refused` (refused, exit 2): what the file asks under a key could not be planned. Repair: read the reason it gives, put it right in the file or on the machine, then run `spwn machinefile validate <file> --on <machine>`.
- `machinefile.step-failed` (failed, exit 1): a step did not succeed on the machine; the steps of its key after it, and of every key that waits on it, were not run, and every other key's steps were. Repair: read what the step answered, repair it on the machine, then plan again: the plan holds only what is left.
- `machinefile.follows-another` (refused, exit 2): the machine follows another file, and only the file it follows is applied to it. Repair: use the followed file or review the new file and its schedule before switching with `spwn machinefile follow <file> --on <machine>`.
- `machinefile.follows-none` (refused, exit 2): no file was named, and the machine follows none. Repair: make it follow one with `spwn machinefile follow <file>`, or name the file.
- `machinefile.unseen` (needs-confirmation, exit 2): nothing ran: the apply names no plan that was read, and here is the plan it would run, after its digest. Repair: read the plan, then run the same command again with `--seen` and its digest: only that plan runs.
- `machinefile.plan-changed` (refused, exit 2): the plan is no longer the one you read: the file or the machine changed since, so nothing ran. Repair: run `spwn machinefile update` again on the same machine and file without --seen to review the update. If you approve it, repeat with --seen <update digest> and --yes.
- `machinefile.root-refused` (refused, exit 2): the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran. Repair: read the reason, then apply again and give the rights when the plan asks for them, or remove the admin steps from the file.
- `machinefile.root-kept` (failed, exit 1): every step ran, but the rights of an administrator given for the plan could not be given back at its end. Repair: clear every sudo ticket of your account with `sudo -K` in a terminal on the machine, or wait five minutes.
- `machinefile.root-unsupervised` (failed, exit 1): the guard of an admin step was killed before it ended what the step started, so some of it may still run as root; no step of the plan ran after it, and the rights were given back. Repair: look for what the step started with `ps -U 0` in a terminal on the machine, end it with `sudo kill`, then plan again: the plan holds only what is left.
- `machinefile.applying` (refused, exit 2): another apply, an update or the night acts on the machine now, and a machine takes one at a time, so nothing was read or run. Repair: wait for it to end, then run it again: `spwn machinefile list` says what the night left.
- `machinefile.waits-on-itself` (failed, exit 1): keys of the file wait on each other in a loop, so none of them can be planned first, and nothing was planned. Repair: this build gives keys that wait on each other: report it, and leave one of the keys of the loop out of the file meanwhile.
- `machinefile.bad-extends` (refused, exit 2): the Machinefile inheritance chain has a cycle, exceeds its limits or contains conflicting values. Repair: break any loop and stay within 8 levels and 32 files. For conflicting parents, make the named files agree or remove a conflicting definition or parent.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## machinefile diff

Say where a machine differs from its file, one row per key, and never act.

```sh
spwn-next machinefile diff --on dev --files
```

Usage: `spwn-next machinefile diff [<machinefile>] [--on <machine>] [--files] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<machinefile>`: a file of the project; the one the machine follows when left out
- `--files`: show each file an apply would write

When it fails:

- `machinefile.no-file` (not-found, exit 2): the project holds no file of that name. Repair: write the file, or name another.
- `machinefile.bad-file` (refused, exit 2): the file is not a document of keys. Repair: write it as YAML, one top-level key per thing the machine should have.
- `machinefile.unreadable` (refused, exit 2): the folder of the project does not give the file. Repair: name a plain file of the project by its path below the project's folder, like `machines/lab.yaml`.
- `machinefile.unknown-key` (refused, exit 2): nothing in this build owns that key, so the whole file is refused and nothing was planned. Repair: run `spwn machinefile validate <file> --on <machine>` to check the spelling. `spwn extensions list` shows only extension keys and omits core keys such as `settings` and `plugins`.
- `machinefile.key-refused` (refused, exit 2): what the file asks under a key could not be planned. Repair: read the reason it gives, put it right in the file or on the machine, then run `spwn machinefile validate <file> --on <machine>`.
- `machinefile.follows-none` (refused, exit 2): no file was named, and the machine follows none. Repair: make it follow one with `spwn machinefile follow <file>`, or name the file.
- `machinefile.waits-on-itself` (failed, exit 1): keys of the file wait on each other in a loop, so none of them can be planned first, and nothing was planned. Repair: this build gives keys that wait on each other: report it, and leave one of the keys of the loop out of the file meanwhile.
- `machinefile.bad-extends` (refused, exit 2): the Machinefile inheritance chain has a cycle, exceeds its limits or contains conflicting values. Repair: break any loop and stay within 8 levels and 32 files. For conflicting parents, make the named files agree or remove a conflicting definition or parent.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## machinefile follow

Make a machine follow a file from now on, and apply nothing.

```sh
spwn-next machinefile follow --on dev machines/dev.yaml --nightly 03:00
```

Usage: `spwn-next machinefile follow <machinefile> [--on <machine>] [--nightly <nightly>] [--no-nightly] [--plan] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<machinefile>`: a file of the project, remembered by its path and never copied
- `--nightly`: update the machine from its file every night at that time, HH:MM, while the engine runs
- `--no-nightly`: stop the nightly update
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `machinefile.no-file` (not-found, exit 2): the project holds no file of that name. Repair: write the file, or name another.
- `machinefile.bad-file` (refused, exit 2): the file is not a document of keys. Repair: write it as YAML, one top-level key per thing the machine should have.
- `machinefile.unreadable` (refused, exit 2): the folder of the project does not give the file. Repair: name a plain file of the project by its path below the project's folder, like `machines/lab.yaml`.
- `machinefile.unknown-key` (refused, exit 2): nothing in this build owns that key, so the whole file is refused and nothing was planned. Repair: run `spwn machinefile validate <file> --on <machine>` to check the spelling. `spwn extensions list` shows only extension keys and omits core keys such as `settings` and `plugins`.
- `machinefile.bad-nightly` (refused, exit 2): the hour of the nightly update was not taken. Repair: give --nightly an hour as 03:00, or --no-nightly alone to stop it; for a file that declares update-at, change update-at instead.
- `machinefile.bad-extends` (refused, exit 2): the Machinefile inheritance chain has a cycle, exceeds its limits or contains conflicting values. Repair: break any loop and stay within 8 levels and 32 files. For conflicting parents, make the named files agree or remove a conflicting definition or parent.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## machinefile unfollow

Make a machine follow no file, and remove nothing it holds.

```sh
spwn-next machinefile unfollow --on dev --yes
```

Usage: `spwn-next machinefile unfollow [--on <machine>] [--yes] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## machinefile validate

Check each file and its plan for the machine, without running any steps.

```sh
spwn-next machinefile validate machines/laptop.yaml
```

Usage: `spwn-next machinefile validate <machinefile...> [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<machinefile...>`: the files to check, one path per argument

When it fails:

- `machinefile.invalid` (refused, exit 2): a file cannot be read, names a key nothing owns, or declares under a key what its owner refuses, so a plan of it would be refused. Repair: write each key named as its owner reads it, then validate again.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## machinefile explain

Say each value a Machinefile ends up with, and the file it comes from, and change nothing.

```sh
spwn-next machinefile explain greeting --on dev
```

Usage: `spwn-next machinefile explain [<key>] [--on <machine>] [--file <file>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<key>`: one key of the file, or a path below it (plugins.git); every key when left out
- `--file`: a file of the project to explain; the one the machine follows when left out

When it fails:

- `machinefile.no-file` (not-found, exit 2): the project holds no file of that name. Repair: write the file, or name another.
- `machinefile.bad-file` (refused, exit 2): the file is not a document of keys. Repair: write it as YAML, one top-level key per thing the machine should have.
- `machinefile.unreadable` (refused, exit 2): the folder of the project does not give the file. Repair: name a plain file of the project by its path below the project's folder, like `machines/lab.yaml`.
- `machinefile.follows-none` (refused, exit 2): no file was named, and the machine follows none. Repair: make it follow one with `spwn machinefile follow <file>`, or name the file.
- `machinefile.bad-extends` (refused, exit 2): the Machinefile inheritance chain has a cycle, exceeds its limits or contains conflicting values. Repair: break any loop and stay within 8 levels and 32 files. For conflicting parents, make the named files agree or remove a conflicting definition or parent.
- `machinefile.no-key` (not-found, exit 2): the file, and the files it extends, declare nothing under that key. Repair: omit the key from `spwn machinefile explain`, keeping the same --file and --on options, to see all declared keys.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## machinefile list

List the Machinefile a machine follows, by its source, and whether the machine matches it; change nothing.

```sh
spwn-next machinefile list --on dev
```

Usage: `spwn-next machinefile list [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.
