---
name: library
description: Reads the three sources of the Library as one tree: the owner's files, what ships, and the shared sources this Mac follows.
---

# library

Reads the three sources of the Library as one tree: the owner's files, what ships, and the shared sources this Mac follows.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## library list

List the Library as a tree: each source, each kind, each file, with what it is.

```sh
spwn-next library list --source spwn --kind pack
```

Usage: `spwn-next library list [--source <source>] [--kind <kind>] [--json]`

- `--source`: one source only: yours, spwn or a shared source's name
- `--kind`: one kind only: image, plugin, pack, template, machinefile

When it fails:

- `library.bad-kind` (refused, exit 2): the kind is none of the Library's: image, plugin, pack, template, machinefile. Repair: give one of the kinds.
- `library.no-source` (not-found, exit 2): this Mac follows no shared source of that name. Repair: run `spwn sources list` to read the names, or follow it with `spwn sources add`.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## library show

Show one file: what it names, which files name it, where it lives, and its text.

```sh
spwn-next library show @spwn/agent-ready
```

Usage: `spwn-next library show <name> [--json]`

- `<name>`: a Library name: bare for yours, @spwn/<name>, @<source>/<name>

When it fails:

- `library.bad-name` (refused, exit 2): the Library needs a file name or a reference like `@spwn/agent-ready`. Repair: use a name like `agent-ready` with lowercase letters, digits, dots and dashes.
- `library.no-file` (not-found, exit 2): the source the name says holds no file of that name; no other source is looked in. Repair: run `spwn library list` to read the names, each with its source.
- `library.no-source` (not-found, exit 2): this Mac follows no shared source of that name. Repair: run `spwn sources list` to read the names, or follow it with `spwn sources add`.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## library new

Create a file of yours from the kind's starting text, and print its path; it never replaces a file.

```sh
spwn-next library new pack web-tools
```

Usage: `spwn-next library new <kind> <name> [--json]`

- `<kind>`: the kind of the file
- `<name>`: a bare name: the file is yours

When it fails:

- `library.bad-kind` (refused, exit 2): the kind is none of the Library's: image, plugin, pack, template, machinefile. Repair: give one of the kinds.
- `library.bad-name` (refused, exit 2): the Library needs a file name or a reference like `@spwn/agent-ready`. Repair: use a name like `agent-ready` with lowercase letters, digits, dots and dashes.
- `library.exists` (refused, exit 2): a file of yours already holds that name, and the Library never writes over a file of yours. Repair: give another name, or change the file you have by hand.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.

## library copy

Copy a file that ships or that a shared source gives to yours, so you can change it.

```sh
spwn-next library copy @spwn/agent-ready my-agent-ready
```

Usage: `spwn-next library copy <name> [<new-name>] [--json]`

- `<name>`: the file to copy: @spwn/<name> or @<source>/<name>
- `<new-name>`: the bare name of your copy; the same name when absent

When it fails:

- `library.bad-name` (refused, exit 2): the Library needs a file name or a reference like `@spwn/agent-ready`. Repair: use a name like `agent-ready` with lowercase letters, digits, dots and dashes.
- `library.no-file` (not-found, exit 2): the source the name says holds no file of that name; no other source is looked in. Repair: run `spwn library list` to read the names, each with its source.
- `library.no-source` (not-found, exit 2): this Mac follows no shared source of that name. Repair: run `spwn sources list` to read the names, or follow it with `spwn sources add`.
- `library.exists` (refused, exit 2): a file of yours already holds that name, and the Library never writes over a file of yours. Repair: give another name, or change the file you have by hand.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## library edit

Answer the path of a file of yours, which your editor opens; one that is not yours is refused.

```sh
spwn-next library edit web-tools
```

Usage: `spwn-next library edit <name> [--json]`

- `<name>`: a bare name of yours

When it fails:

- `library.bad-name` (refused, exit 2): the Library needs a file name or a reference like `@spwn/agent-ready`. Repair: use a name like `agent-ready` with lowercase letters, digits, dots and dashes.
- `library.not-yours` (refused, exit 2): the file ships with Spwn or comes from a shared source, so it is not yours to change. Repair: copy it to yours with `spwn library copy`, then change the reference to it.
- `library.no-file` (not-found, exit 2): the source the name says holds no file of that name; no other source is looked in. Repair: run `spwn library list` to read the names, each with its source.

## library validate

Check files or a source's folder: the layout, every key the Library reads, every name they give.

```sh
spwn-next library validate ./my-source
```

Usage: `spwn-next library validate [<name>] [--json]`

- `<name>`: a Library name or a source's folder; every file of yours when absent

When it fails:

- `library.bad-name` (refused, exit 2): the Library needs a file name or a reference like `@spwn/agent-ready`. Repair: use a name like `agent-ready` with lowercase letters, digits, dots and dashes.
- `library.no-file` (not-found, exit 2): the source the name says holds no file of that name; no other source is looked in. Repair: run `spwn library list` to read the names, each with its source.
- `library.no-source` (not-found, exit 2): this Mac follows no shared source of that name. Repair: run `spwn sources list` to read the names, or follow it with `spwn sources add`.
- `library.invalid` (refused, exit 2): the Library found an unexpected file layout or a missing reference. Repair: correct the listed files or references, then run `spwn library validate` again.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## sources list

List the shared sources this Mac follows: name, address, folder, and the commit its copy stands at; a clone also its path and whether it moved, or the failure it cannot be read with.

```sh
spwn-next sources list
```

Usage: `spwn-next sources list [--json]`

When it fails:

- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

The files you edit in a clone are never read and never counted: its line says `dirty: not counted`. A clone that cannot be read is listed with the code of its failure, `library.clone-foreign` or `library.unreadable`, beside the others.

## sources add

Follow a shared repository under a name; its files are then @<name>/... The address is checked first.

```sh
spwn-next sources add studio git@github.com:harbour--example/harbour-fleet.git
```

Usage: `spwn-next sources add <name> [<url>] [--folder <folder>] [--clone <clone>] [--json]`

- `<name>`: the name its files are then given, @<name>/...
- `<url>`: its git address, over https or ssh; with --clone, the address its origin must have
- `--folder`: the folder of the repository the Library is under; its root when absent
- `--clone`: the absolute path of a clone of yours, read at its commit and never fetched nor written

When it fails:

- `library.bad-name` (refused, exit 2): the Library needs a file name or a reference like `@spwn/agent-ready`. Repair: use a name like `agent-ready` with lowercase letters, digits, dots and dashes.
- `library.reserved` (refused, exit 2): `spwn` and `yours` are the names of the two sources the program has, and no shared source takes one. Repair: give the shared source another name.
- `library.bad-address` (refused, exit 2): the source address must be an HTTPS or SSH Git URL. Repair: copy the HTTPS or SSH clone URL from the repository.
- `library.signed-address` (refused, exit 2): the repository URL includes sign-in details that Spwn would have to save. Repair: remove the sign-in details from the URL and let Git handle authentication.
- `library.taken` (refused, exit 2): a source of that name is already followed at another address, and a source is never written over. Repair: give another name, or remove the one you follow first.
- `library.unreachable` (failed, exit 1): Git could not download the source, so Spwn kept any previous copy. Repair: check the local destination and verify repository access with `git ls-remote <address>` before retrying.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.invalid` (refused, exit 2): the Library found an unexpected file layout or a missing reference. Repair: correct the listed files or references, then run `spwn library validate` again.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

A clone of yours is read through git's objects alone, at the commit its HEAD named when it was added: the files you are editing in it are never read, and nothing is fetched, checked out or written in it. After a `git pull` in it, run `sources update <name>`: until then every read of it is `library.clone-moved`.

## sources remove

Stop following a shared source; nothing is deleted, and every file of yours that names it is said.

```sh
spwn-next sources remove studio --yes
```

Usage: `spwn-next sources remove <name> [--yes] [--json]`

- `<name>`: the shared source's name
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `library.not-followed` (not-found, exit 2): this Mac follows no shared source of that name. Repair: run `spwn sources list` to read the names.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## sources update

Take what changed in a shared source since your copy, and say it file by file; no machine is touched.

```sh
spwn-next sources update studio
```

Usage: `spwn-next sources update [<name>] [--plan] [--json]`

- `<name>`: one shared source; every one when absent
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `library.not-followed` (not-found, exit 2): this Mac follows no shared source of that name. Repair: run `spwn sources list` to read the names.
- `library.taken` (refused, exit 2): a source of that name is already followed at another address, and a source is never written over. Repair: give another name, or remove the one you follow first.
- `library.bad-address` (refused, exit 2): the source address must be an HTTPS or SSH Git URL. Repair: copy the HTTPS or SSH clone URL from the repository.
- `library.signed-address` (refused, exit 2): the repository URL includes sign-in details that Spwn would have to save. Repair: remove the sign-in details from the URL and let Git handle authentication.
- `library.unreachable` (failed, exit 1): Git could not download the source, so Spwn kept any previous copy. Repair: check the local destination and verify repository access with `git ls-remote <address>` before retrying.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
