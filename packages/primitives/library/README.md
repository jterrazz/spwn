# library

Reads the three sources of the Library as one tree: the owner's files, what ships, and the shared sources this Mac follows.

## Owns

- Reading and listing the owner's files, the built-in store and shared sources.
- [Creating and copying](internal/application/writing.ts) files into the owner's source.
- [Adding, updating and removing](internal/application/sources.ts) shared sources.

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
[Reading the whole entry](internal/application/listing.ts) also walks
the same-named folder, including extra files, as bytes. A link can
fail the whole read. The [local reader](internal/infrastructure/files/doored.ts)
and [clone reader](internal/infrastructure/git/clones.ts) limit each
file to 1 MiB. The clone reader rejects links and submodules in the
selected tree.

`spwn library new` and `spwn library copy` create an owner's file only where
nothing stands. A listed name already used in any kind blocks creation.
Copying takes the [whole entry](internal/application/writing.ts), a plugin
with its `files/`, `scripts/` and `bin/`. It reads every file before it
writes one, so a link or an unreadable file copies nothing. The program
[lays the copy](../../../apps/engine/laying.ts) aside, then moves it to its name.
A failure takes back what it wrote. A run cut short can leave the folder
`.library-copy`, which no source reads and the next copy replaces. `spwn library edit`
returns a path for an owner's entry. `spwn library validate` reports
[layout and reference faults](internal/application/validate.ts).
It neither repairs the files nor proves every kind-specific rule.

| Change                        | Read                                       | Proof                                   |
| ----------------------------- | ------------------------------------------ | --------------------------------------- |
| A source layout or name       | [Layout](internal/application/layout.ts)   | [Rules](specs/library/rules/)           |
| A copied entry and its files  | [Reading](internal/application/reading.ts) | [Entries](specs/library/entry/)         |
| The revision a source follows | [Clones](internal/application/clones.ts)   | [Source records](specs/library/record/) |

## What may a shared source contain?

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

Adding a source checks its layout. A malformed record can block a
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

### How is an owner's clone different?

`spwn sources add --clone` takes the path of a work tree you own, read
from the folder you stand in, outside the data directories of both app
channels. The
[clone adapter](../../core/engine/system/internal/application/clone.ts)
checks both written and resolved paths against those directories.
It rejects links, other owners or group or world write access on the
clone and the Git paths it checks. It requires a `.git` directory.
An alternate object store, a `commondir` file or enabled worktree
configuration can block admission.

The origin must pass the same address rules at registration. A URL
also supplied then must match. The adapter reads the selected commit,
trees and blobs through Git and checks object names, ignoring replacement
objects. It does not read working files for content or run their filters.
It avoids `git status` in that clone. A report of `not counted` for
uncommitted changes says nothing about whether the work tree is clean.

## When do changes reach a machine?

A shared source uses HTTPS or SSH. A [local clone](internal/application/clones.ts)
needs an absolute path and a suitable origin. The Library reads committed
objects. It ignores uncommitted changes. If HEAD moves away from the recorded
commit, review the revision and use `spwn sources update <name>` to accept it.
For a clone the update reads HEAD without fetching or checking out files.

`spwn sources list` shows the recorded revisions. A clone can report
a moved HEAD or a failure code. Compare revisions on different Macs
yourself. An update of a clone takes its current HEAD. If its origin is no longer
the one it was followed from, the update refuses with `library.taken`.
Remove the source and add it again to follow the new one.

`spwn sources update` without a name visits all followed sources. If one fails, the others are updated all the same, and the refusal names the ones updated and each one that was not, with why. `spwn sources remove <name> --yes`
forgets the source and reports references it found in the owner's
entries. It does not delete the checkout or repair those references.

Advancing a source does
not apply a machine's file. It can invalidate an earlier plan and
change what the [next plan of a followed file](../../core/machine/machinefile/README.md#when-is-a-file-followed)
shows. Review any [downloaded scripts](../../core/machine/plugin/README.md#what-does-a-direct-plugin-plan-cover)
before trusting the new revision.
