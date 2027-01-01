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
- `library.no-source` (not-found, exit 2): this Mac follows no shared source of that name. Repair: run `spwn sources list` to read the names, open a folder with `spwn sources open`, or follow a repository with `spwn sources add`.
- `library.folder-foreign` (refused, exit 2): a folder is read only while it stands where you opened it, and it and its files are yours, written by you alone, and no link. Repair: make what the cause names yours alone, with `chmod -R go-w <path>` when others may write it, then run it again.
- `library.folder-refused` (refused, exit 2): the root of the disk, your home itself and the data of Spwn are never opened as a source. Repair: give a folder of your own inside your home, like `~/fleet`.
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
- `library.no-source` (not-found, exit 2): this Mac follows no shared source of that name. Repair: run `spwn sources list` to read the names, open a folder with `spwn sources open`, or follow a repository with `spwn sources add`.
- `library.folder-foreign` (refused, exit 2): a folder is read only while it stands where you opened it, and it and its files are yours, written by you alone, and no link. Repair: make what the cause names yours alone, with `chmod -R go-w <path>` when others may write it, then run it again.
- `library.folder-refused` (refused, exit 2): the root of the disk, your home itself and the data of Spwn are never opened as a source. Repair: give a folder of your own inside your home, like `~/fleet`.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## library new

Create a file of yours, or in a folder you opened, from the kind's starting text or the one you give, and print its path; it never replaces a file.

```sh
spwn-next library new pack web-tools
```

Usage: `spwn-next library new <kind> <name> [--text <text>] [--seen <seen>] [--plan] [--json]`

- `<kind>`: the kind of the file
- `<name>`: a bare name: the file is yours; @<folder>/<name> makes it in a folder you opened
- `--text`: the whole text it takes, in place of the kind's starting text
- `--seen`: the digest of the plan you read: another text, folder or meaning by now is refused
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `library.bad-kind` (refused, exit 2): the kind is none of the Library's: image, plugin, pack, template, machinefile. Repair: give one of the kinds.
- `library.bad-name` (refused, exit 2): the Library needs a file name or a reference like `@spwn/agent-ready`. Repair: use a name like `agent-ready` with lowercase letters, digits, dots and dashes.
- `library.no-source` (not-found, exit 2): this Mac follows no shared source of that name. Repair: run `spwn sources list` to read the names, open a folder with `spwn sources open`, or follow a repository with `spwn sources add`.
- `library.exists` (refused, exit 2): a file already holds that name there, and the Library never writes over a file of yours. Repair: give another name, or change the file you have by hand.
- `library.invalid` (refused, exit 2): the Library found an unexpected file layout or a missing reference. Repair: correct the listed files or references, then run `spwn library validate` again.
- `library.meanwhile` (refused, exit 2): the file was changed by someone else meanwhile, and their text was kept. Repair: read the file again, then run the change again.
- `library.value-refused` (refused, exit 2): the file would no longer be valid, or no longer have a plan, so nothing was written. Repair: read the cause, and ask for a change the file can take.
- `library.folder-foreign` (refused, exit 2): a folder is read only while it stands where you opened it, and it and its files are yours, written by you alone, and no link. Repair: make what the cause names yours alone, with `chmod -R go-w <path>` when others may write it, then run it again.
- `library.folder-refused` (refused, exit 2): the root of the disk, your home itself and the data of Spwn are never opened as a source. Repair: give a folder of your own inside your home, like `~/fleet`.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## library copy

Copy a file of any source to yours, or to a folder you opened, so you can change it.

```sh
spwn-next library copy @spwn/agent-ready my-agent-ready
```

Usage: `spwn-next library copy <name> [<new-name>] [--json]`

- `<name>`: the file to copy: @spwn/<name> or @<source>/<name>
- `<new-name>`: the name of your copy, bare or @<folder>/<name>; the same name in yours when absent

When it fails:

- `library.bad-name` (refused, exit 2): the Library needs a file name or a reference like `@spwn/agent-ready`. Repair: use a name like `agent-ready` with lowercase letters, digits, dots and dashes.
- `library.no-file` (not-found, exit 2): the source the name says holds no file of that name; no other source is looked in. Repair: run `spwn library list` to read the names, each with its source.
- `library.no-source` (not-found, exit 2): this Mac follows no shared source of that name. Repair: run `spwn sources list` to read the names, open a folder with `spwn sources open`, or follow a repository with `spwn sources add`.
- `library.exists` (refused, exit 2): a file already holds that name there, and the Library never writes over a file of yours. Repair: give another name, or change the file you have by hand.
- `library.folder-foreign` (refused, exit 2): a folder is read only while it stands where you opened it, and it and its files are yours, written by you alone, and no link. Repair: make what the cause names yours alone, with `chmod -R go-w <path>` when others may write it, then run it again.
- `library.folder-refused` (refused, exit 2): the root of the disk, your home itself and the data of Spwn are never opened as a source. Repair: give a folder of your own inside your home, like `~/fleet`.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## library edit

Answer the path of a file of yours or of a folder you opened, which your editor opens; any other is refused.

```sh
spwn-next library edit web-tools
```

Usage: `spwn-next library edit <name> [--json]`

- `<name>`: a name of yours, or @<folder>/<name>

When it fails:

- `library.bad-name` (refused, exit 2): the Library needs a file name or a reference like `@spwn/agent-ready`. Repair: use a name like `agent-ready` with lowercase letters, digits, dots and dashes.
- `library.not-yours` (refused, exit 2): the file ships with Spwn or comes from an address, so it is not yours to change. Repair: copy it to yours with `spwn library copy`, then change the reference to it.
- `library.no-file` (not-found, exit 2): the source the name says holds no file of that name; no other source is looked in. Repair: run `spwn library list` to read the names, each with its source.
- `library.no-source` (not-found, exit 2): this Mac follows no shared source of that name. Repair: run `spwn sources list` to read the names, open a folder with `spwn sources open`, or follow a repository with `spwn sources add`.
- `library.folder-foreign` (refused, exit 2): a folder is read only while it stands where you opened it, and it and its files are yours, written by you alone, and no link. Repair: make what the cause names yours alone, with `chmod -R go-w <path>` when others may write it, then run it again.
- `library.folder-refused` (refused, exit 2): the root of the disk, your home itself and the data of Spwn are never opened as a source. Repair: give a folder of your own inside your home, like `~/fleet`.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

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
- `library.no-source` (not-found, exit 2): this Mac follows no shared source of that name. Repair: run `spwn sources list` to read the names, open a folder with `spwn sources open`, or follow a repository with `spwn sources add`.
- `library.invalid` (refused, exit 2): the Library found an unexpected file layout or a missing reference. Repair: correct the listed files or references, then run `spwn library validate` again.
- `library.folder-foreign` (refused, exit 2): a folder is read only while it stands where you opened it, and it and its files are yours, written by you alone, and no link. Repair: make what the cause names yours alone, with `chmod -R go-w <path>` when others may write it, then run it again.
- `library.folder-refused` (refused, exit 2): the root of the disk, your home itself and the data of Spwn are never opened as a source. Repair: give a folder of your own inside your home, like `~/fleet`.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## sources list

List the sources of this Mac: each folder by its path, each repository by its address and the commit its copy stands at, and why one cannot be read.

```sh
spwn-next sources list
```

Usage: `spwn-next sources list [--json]`

When it fails:

- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

A folder shows its path, an address its commit. A source that cannot be read is listed with its fault, beside the others.

## sources open

Open a folder of this Mac as a source, read as it is; its files are then @<name>/... and nothing is written in it.

```sh
spwn-next sources open ~/fleet
```

Usage: `spwn-next sources open <path> [--name <name>] [--free] [--json]`

- `<path>`: the folder to read as it is, on this Mac
- `--name`: the name its files are then given, @<name>/...; the one its files use when absent
- `--free`: with no name given, take the next free one, never refused for its name

When it fails:

- `library.bad-name` (refused, exit 2): the Library needs a file name or a reference like `@spwn/agent-ready`. Repair: use a name like `agent-ready` with lowercase letters, digits, dots and dashes.
- `library.reserved` (refused, exit 2): `spwn` and `yours` are the names of the two sources the program has, and no shared source takes one. Repair: give the shared source another name.
- `library.folder-foreign` (refused, exit 2): a folder is read only while it stands where you opened it, and it and its files are yours, written by you alone, and no link. Repair: make what the cause names yours alone, with `chmod -R go-w <path>` when others may write it, then run it again.
- `library.folder-refused` (refused, exit 2): the root of the disk, your home itself and the data of Spwn are never opened as a source. Repair: give a folder of your own inside your home, like `~/fleet`.
- `library.taken` (refused, exit 2): that name, or that folder, already belongs to a source of this Mac, and a source is never written over. Repair: give another name, or remove the source you have first with `spwn sources remove`.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

The folder's files are read as they are on disk, committed or not: save one, and the next plan has it. Nothing is copied and no git runs there. To write in it, use `library new <kind> @<name>/<file>`, or edit its files.

## sources add

Follow a shared repository under a name; its files are then @<name>/... The address is checked first.

```sh
spwn-next sources add studio git@github.com:harbour--example/harbour-fleet.git
```

Usage: `spwn-next sources add <name> <url> [--folder <folder>] [--json]`

- `<name>`: the name its files are then given, @<name>/...
- `<url>`: its git address, over https or ssh
- `--folder`: the folder of the repository the Library is under; its root when absent

When it fails:

- `library.bad-name` (refused, exit 2): the Library needs a file name or a reference like `@spwn/agent-ready`. Repair: use a name like `agent-ready` with lowercase letters, digits, dots and dashes.
- `library.reserved` (refused, exit 2): `spwn` and `yours` are the names of the two sources the program has, and no shared source takes one. Repair: give the shared source another name.
- `library.bad-address` (refused, exit 2): the source address must be an HTTPS or SSH Git URL. Repair: copy the HTTPS or SSH clone URL from the repository.
- `library.signed-address` (refused, exit 2): the repository URL includes sign-in details that Spwn would have to save. Repair: remove the sign-in details from the URL and let Git handle authentication.
- `library.taken` (refused, exit 2): that name, or that folder, already belongs to a source of this Mac, and a source is never written over. Repair: give another name, or remove the source you have first with `spwn sources remove`.
- `library.unreachable` (failed, exit 1): Git could not download the source, so Spwn kept any previous copy. Repair: check the local destination and verify repository access with `git ls-remote <address>` before retrying.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.invalid` (refused, exit 2): the Library found an unexpected file layout or a missing reference. Repair: correct the listed files or references, then run `spwn library validate` again.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## sources remove

Close a folder or stop following a repository; nothing is deleted, and every file and machine that names it is said.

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

Take what changed at the address of a source since your copy, and say it file by file; no machine is touched.

```sh
spwn-next sources update studio
```

Usage: `spwn-next sources update [<name>] [--plan] [--json]`

- `<name>`: one source followed at an address; every one when absent
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `library.not-followed` (not-found, exit 2): this Mac follows no shared source of that name. Repair: run `spwn sources list` to read the names.
- `library.read-live` (refused, exit 2): a folder is read as it is, so there is nothing to update. Repair: edit its files: the next read shows them.
- `library.unreachable` (failed, exit 1): Git could not download the source, so Spwn kept any previous copy. Repair: check the local destination and verify repository access with `git ls-remote <address>` before retrying.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
