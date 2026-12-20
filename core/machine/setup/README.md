# setup

The first run on a machine, which names it and prepares the folders the program keeps its files in.

## Owns

- [First-run inputs](contract/setup.ts) and the [order of work](internal/application/setup.ts).
- Validation of the name of this Mac and preparation of the program's data folders.

## Never

- Creates folders before judging the name.
- Lets the local title take a guest's current name or id.

## How can I inspect the first run?

`spwn init --name macbook --plan` shows the work without carrying it out.
A plan without a name or saved title can show a placeholder.
An actual run without either refuses with `setup.unnamed`.
Supply `--name` explicitly even at a terminal. The
[shipped CLI](../../../app/cli/spwn.bin.ts) supplies no question for the
[optional retry](../../../app/cli/application/command/local.ts).
[Setup specs](specs/init/runs/) cover both the plan and the run.

## What changes on a second run?

A new `--name` renames This Mac in Spwn. Leaving it out keeps the
stored name. The [name rules](../machine/internal/domain/name.ts)
normalize spaces and Unicode and allow 1 to 64 code points. Invalid
names, including control and format characters, give `setup.bad-name`.
Names that produce `this-mac` or `thismac` are reserved
(`setup.this-mac`). A guest's current name or id, ignoring case,
can give `setup.name-taken`.

Setup prepares the channel's [data folder](internal/infrastructure/folders/folders.ts),
then `vms` and `sources` below it. For Spwn Next the default is
`~/.local/share/spwn-next`. The data folder must lie below the home
or setup can give `setup.no-home`. It then writes the
[`setup.name` record](internal/infrastructure/named/named.ts), kept
through a normal reset. A failure can leave folders without a saved
name. Repeating the same name can recreate missing folders and write
the record again.

This handler does not install a CLI link, rewrite shell files, change
preferences or migrate another build's data.
