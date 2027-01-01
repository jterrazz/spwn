# library

Reads the three sources of the Library as one tree: the owner's files, what ships, and the shared sources this Mac follows.

## Owns

- Reading and listing the owner's files, the built-in store and shared sources.
- [Creating and copying](internal/application/writing.ts) files into the owner's source or a folder he opened.
- [Opening, adding, updating and removing](internal/application/sources.ts) shared sources.

## Never

- Tries another source when the name specifies one.
- Overwrites an existing entry to create a new one.
- Defines what a kind means. Its owner does that. The built-in files
  come from the [store](../../../store/README.md).
- Installs a plugin, runs a Machinefile or executes a script from an entry.

## Where did an entry come from?

Use `spwn library show @spwn/agent-ready` to inspect a built-in pack.
A bare name selects the owner's source. `@spwn/<name>` selects a built-in
entry and `@<source>/<name>` a shared one. No source shadows another.
When checking references inside a source, an unqualified reference
resolves within that source. An engine started in a project uses it
as the owner's source. When launched at `/` with a suitable
[data folder](../../../apps/engine/shipped.ts), it uses `library/` under
that folder instead.

Library and image listings share the built-in store's validated entries
and summaries within one Library instance, including while the first
read is in progress. The embedded files change only with the build.
Each listing reads the owner's and shared sources afresh. A shared source
that cannot be read is listed with why, as `unread`, and refuses none of
the others. What names a file of it is refused, and so is asking for that
source alone.

Use [names](internal/domain/name.ts) up to 63 characters long. Begin
with a lowercase letter or digit and use lowercase letters, digits,
dots and dashes. Never include `..`. Source names start with a
lowercase letter and cannot contain dots. The names `spwn` and
`yours` are reserved. Keep `--folder` relative to the repository
and free of `..`.

### Which files go together?

The [kinds](internal/domain/kind.ts) are images, plugins, packs,
templates and Machinefiles. [Layout](internal/domain/layout.ts)
uses `<kind-folder>/<name>.yaml`. A plugin can instead have
`plugins/<name>/plugin.yaml` with `files/`, `scripts/` and `bin/` beside it.
Use one manifest form per plugin. A folder with an internal manifest
allows only those three companion folders. That check skips dot names.
The file declares its `kind`. Leave out `name` and `format`.

`spwn library show` returns text for one file without a `--text` switch.
A plan reads that file, then [one by one](internal/application/entry.ts)
the files beside it that the entry names, as bytes. A link or a file over
1 MiB stops the plan only when the entry names it. What else lies in the
folder is not read. The [reader](internal/infrastructure/files/doored.ts)
sets that limit.

`spwn library new` and `spwn library copy` create a file only where
nothing stands. A listed name already used in any kind blocks creation, and so
does one that differs only by its capitals.

`library new --text` writes [the text you give](internal/application/making.ts)
instead of the starting one. Its plan shows the whole text, what it comes to
and the names nobody holds. A text that is no valid file, or that holds a hidden
character, is refused with its line. `--seen` takes the digest of that plan, and
refuses when the text, the folder or what it builds on has changed.

Copying takes the [whole entry](internal/application/writing.ts), a plugin
with its `files/`, `scripts/` and `bin/`. It reads every file before it
writes one, so a link or an unreadable file copies nothing. The program
[lays the copy](../../../apps/engine/laying.ts) aside, then moves it to its name.
A failure takes back what it wrote. A run cut short can leave the folder
`.library-copy`, which no source reads and the next copy replaces.

`spwn library edit` returns a path for an owner's entry.
`spwn library change` changes
[the lines asked](internal/application/amending.ts) of a Machinefile or a
pack and keeps the rest of the file. Nothing is written before the changed text
[is judged](internal/application/changing.ts), and a text saved by another
program meanwhile is kept: the change is made again over it, three times at
most, then refused with `library.meanwhile`. `--seen` refuses at the first.

The answer names the Machinefiles and machines
[it touches](internal/application/touching.ts), and what could not be read,
with the Machinefiles that build on it.
A change of parent names [what the old one gave](internal/application/parting.ts)
and the new one does not. It is refused when the new parent cannot be read.
When only the old one cannot, the plan says its rights are unknown.
A drop that removes one fault of several [is written](internal/application/weighing.ts),
and the plan names the next fault.
It commits nothing and applies nothing. See
[ADR-053](../../../docs/decisions/053-spwn-writes-a-file-of-yours-only-when-asked.md).

`spwn library validate` reports
[layout and reference faults](internal/application/validate.ts).
It neither repairs the files nor proves every kind-specific rule.

| Change                       | Read                                        | Proof                                   |
| ---------------------------- | ------------------------------------------- | --------------------------------------- |
| A source layout or name      | [Layout](internal/application/layout.ts)    | [Rules](specs/library/rules/)           |
| A copied entry and its files | [Reading](internal/application/reading.ts)  | [Entries](specs/library/entry/)         |
| What a source records        | [Records](internal/application/recorded.ts) | [Source records](specs/library/record/) |

## Which address can be followed?

The [address check](internal/domain/address.ts) accepts lowercase
`https://`, `ssh://` or the short SSH form with user `git`.
Keep credentials out of the entire address. HTTPS user information,
an SSH password or user other than `git`, a query, a fragment,
`file://` and local paths are refused. The
[Git adapter](../../core/engine/system/internal/application/git.ts)
disables hooks and Git prompts and asks SSH to run in batch mode.
On a Mac it runs the Git of Apple's developer tools, or Homebrew's in a
folder you own. It never runs Apple's `/usr/bin/git` with no tools behind
it, which opens an install window. With neither, a source is
refused before anything of it is read.

Adding a source checks its layout first. A malformed record can block a
later read or update before Git runs, of every source.

### What changes in a managed copy?

The program stores its own [copy](internal/infrastructure/git/copies.ts)
under `sources/` in its data directory. It fetches the remote HEAD.
There is no branch or version selector. It can force checkout, reset
and clean the copy, including untracked and ignored files.
**Keep personal work out of that directory.**

Before handing over a tree, it checks HEAD against the full recorded
commit and refuses changes reported by Git status, including new
and ignored files. This is a point-in-time check. An interrupted or
failed update can leave the copy and record out of sync.

## How is a folder of yours read?

`spwn sources open <path>` opens a [folder](internal/application/sources.ts)
as a source. Spwn reads its files as they are on disk, so a file you save
shows at the next read. Nothing is copied. Git is never run there and
`.git` is never read. A plain folder does as well as a repository, and an
empty one opens too.

The name is the one your files already use. If they mostly say `@fleet/x`
for files of this folder, it opens as `fleet`. Otherwise it takes the
folder's own name in lowercase. `--name` decides otherwise, and the answer
then says which name the files expect.

A name already used, reserved or not writable is refused, and `--name` gives
another. `--free` takes the nearest free name instead, such as `work-2`, and
never refuses for a name. The window opens folders this way, because nobody
can type a name in the macOS panel. An accent loses its mark and keeps its
letter, so `Été de Jean` becomes `ete-de-jean`.

Only `machinefiles/`, `packs/`, `plugins/`, `images/` and `templates/` are
read. Anything else at the root is left aside, except a singular such as
`plugin/`, which is reported as a likely mistake. A file with a fault is
listed with it and hides no other. The [records](internal/application/recorded.ts)
keep the name and the real path. Spwn holds the folder only while it reads,
so its disk can be ejected.

A folder is refused with `library.folder-foreign` when it, a kind folder or a
file read belongs to someone else, can be written by others, is a link or has
a second name, or when its path leads elsewhere than when you opened it. Each
refusal names the path and the way to set it right. A folder that is gone says so. One
that stands and cannot be read says whether your rights or macOS keep it closed. The root of the disk, your home itself and the data of Spwn
are never opened. Your own source is read without the check on who may write.

`spwn library new plugin @fleet/x` and `spwn library copy <entry> @fleet/x`
write in an open folder, and `spwn library change @fleet/x` changes a file there.
`spwn library edit @fleet/x` gives the file's path.
A source followed at an address, and `@spwn`, are never written.

## When do changes reach a machine?

A file saved in an open folder is in the next plan. The plan's digest names
the bytes it read, so an apply of an older plan is refused with
`machinefile.plan-changed`. While a page of the window shows the Library, the
program looks at the folders [every two seconds](../../../apps/engine/looked.ts)
and reads the Library again only when something changed. With nobody watching, it never looks.

A source followed at an address changes only with `spwn sources update <name>`.
Without a name it visits every address and leaves folders alone. If one fails,
the others are updated all the same, and the refusal names the ones updated
and each one that was not, with why. A named folder answers `library.read-live`:
there is nothing to update.

`spwn sources list` shows the path of a folder, or the address and commit of a
copy, with the reason when it cannot be read. `spwn sources remove <name> --yes`
closes a folder or forgets an address. It deletes nothing, and says the
entries of yours and the machines that still name it.

A changed source does
not apply a machine's file. It can invalidate an earlier plan and
change what the [next plan of a followed file](../../core/machine/machinefile/README.md#when-is-a-file-followed)
shows. Review any [downloaded scripts](../../core/machine/plugin/README.md#what-does-a-direct-plugin-plan-cover)
before trusting the new revision.
