# library

Reads the three sources of the Library as one tree: the owner's files, what ships, and the shared sources this Mac follows.

## Owns

- Reading and listing the owner's files, the built-in store and shared sources.
- [Creating and copying](internal/application/writing.ts) files into the owner's source.
- [Adding, updating and removing](internal/application/sources.ts) shared sources.

## Never

- Tries another source when the name specifies one.
- Overwrites an existing entry to create a new one.
- Installs a plugin or runs a Machinefile.

## Where did an entry come from?

Use `spwn library show @spwn/agent-ready` to inspect a built-in pack.
A bare name selects the owner's source. `@spwn/<name>` selects a built-in
entry and `@<source>/<name>` a shared one. [Layout](internal/domain/layout.ts)
uses `<kind-folder>/<name>.yaml`. A plugin can instead have
`plugins/<name>/plugin.yaml` with `files/`, `scripts/` and `bin/` beside it.
`library show` gives one file. [Reading the whole entry](internal/application/reading.ts)
can include those additional files.

| Change                        | Read                                       | Proof                                   |
| ----------------------------- | ------------------------------------------ | --------------------------------------- |
| A source layout or name       | [Layout](internal/application/layout.ts)   | [Rules](specs/library/rules/)           |
| A copied entry and its files  | [Reading](internal/application/reading.ts) | [Entries](specs/library/entry/)         |
| The revision a source follows | [Clones](internal/application/clones.ts)   | [Source records](specs/library/record/) |

## When do changes reach a machine?

A shared source uses HTTPS or SSH. A [local clone](internal/application/clones.ts)
needs an absolute path and a suitable origin. The Library reads committed
objects. It ignores uncommitted changes. If HEAD moves away from the recorded
commit, review the revision and use `spwn sources update <name>` to accept it.
For a clone the update reads HEAD without fetching or checking out files.

`spwn sources list` shows the recorded revisions. Advancing a source does
not apply a machine's file. It can invalidate an earlier manual plan and
change what the [next scheduled run](../../core/machine/machinefile/README.md#when-is-a-file-followed)
applies. Review any [downloaded scripts](../../core/machine/plugin/README.md#what-does-a-direct-plugin-plan-cover)
before trusting the new revision.
