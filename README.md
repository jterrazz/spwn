# Spwn

Spwn lets you manage machines from a Mac and see what a Machinefile would change before you apply it.

| To                        | Start with                                                                    |
| ------------------------- | ----------------------------------------------------------------------------- |
| Try Spwn                  | [Install](#install) and [inspect a machine](docs/start/inspect-a-machine.md)  |
| Approve work on a machine | [Approve a change](docs/guides/approve-a-change.md)                           |
| Find a command            | [Command reference](docs/reference/commands.md)                               |
| Work on Spwn              | [The manual](docs/README.md) and [the map of the code](docs/reference/map.md) |

## Install

On an Apple silicon Mac running macOS 26 or later, run the [installer](scripts/install/install.sh)
from the root of this checkout as yourself. Choose one line per channel.

| Channel   | Run                                  | Application                    | Command                  |
| --------- | ------------------------------------ | ------------------------------ | ------------------------ |
| Spwn      | `sh scripts/install/install.sh`      | `~/Applications/Spwn.app`      | `~/.local/bin/spwn`      |
| Spwn Next | `sh scripts/install/install.sh next` | `~/Applications/Spwn Next.app` | `~/.local/bin/spwn-next` |

Both archives and their checksums come from
[the latest release](https://github.com/jterrazz/spwn/releases/latest).
The installer checks the download and runs the staged command with `--version`.
It stops if the app or its command is already there.
See [the installer](scripts/install/README.md) if either path is occupied.

## See what would change

Start in a directory you trust. Its [configuration](docs/reference/configuration.md)
can choose which program `spwn open` runs. With `~/.local/bin` on your path,
open the app and wait for it to start.
For Spwn Next use `spwn-next` throughout.

```sh
spwn open
spwn machines list
```

If a machine named `dev` follows a Machinefile, read its plan.

```sh
spwn machinefile plan --on dev
```

This command does not apply the steps. [Review the plan](docs/guides/approve-a-change.md)
before a manual apply. [Check the schedule](docs/guides/approve-a-change.md#check-the-schedule)
too. A scheduled run can apply the current file without asking again.

## Known security limits

**Leave automatic deletion off** if anything else creates machines on this Mac.
A reused disk identity can put a replacement disk at risk.
[Check the two switches](docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own)
before turning either on.

**Trust the whole Mac account.** Another program running as you can change local
grants, replace saved values or disrupt pairings. Read [what Spwn trusts](docs/concepts/trust.md)
before saving a value, pairing a device or changing builds.
