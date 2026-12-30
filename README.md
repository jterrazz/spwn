# Spwn

Spwn makes machines from a file, and keeps them as the file says, on a Mac you own.
You read every step before it runs.

## Why it exists

You want a clean computer: for a project, for a test, or for an AI agent that should not work on
yours. So you make a virtual machine, then install Git, a compiler, Docker and a browser. You sign
in, fix a path, and it works.

A month later you need a second one, and nobody remembers what the first one has. You could
keep a setup script, but a script runs whole. It cannot say what is already there, or what
it is about to change.

With Spwn you write down what the computer should have. Spwn compares that file with the
real machine and shows you only the steps that are missing.

## How it works

The file is called a **Machinefile**. This one is cut from
[the developer job](store/machines/machinefiles/developer.yaml) that ships with Spwn:

```yaml
image: '@spwn/ubuntu-24.04'
size: { cpus: 4, memory: 8G, disk: 64G }
plugins:
    - '@spwn/gh'
    - '@spwn/docker'
checks:
    docker-daemon: answers
```

```text
Machinefile        the machine
what it should     what it has
have               today
     │                  │
     └────────┬─────────┘
              ▼
   spwn machinefile plan
   the missing steps, and
   a digest that names them
              │
              ▼  you read, you agree
   spwn machinefile apply
   runs that plan, or nothing
```

- **A machine is this Mac, or a virtual machine on it.** Both can follow a file.
- **A plan changes nothing on the machine.** If the steps are no longer the ones you read,
  the digest does not match and `apply` stops before the first one.
- **The app and the terminal are two doors to one engine.** The app starts it, so the
  terminal needs the app open.

[The words of Spwn](docs/concepts/words.md) explains image, plugin, pack and extension on
this same example.

## What works today

| Part                                 | State                                                              |
| ------------------------------------ | ------------------------------------------------------------------ |
| Machines: create, plan, apply, check | Works, from the app and the terminal                               |
| The Mac it runs on                   | Apple silicon, macOS 26 or later. There is no Linux or Windows app |
| Rebuilding a machine in place        | Closed. Make a new one from the same file instead                  |
| Managing another Mac from this one   | Not open. Spwn can only check that both builds are compatible      |

This manual describes `main`, which can be ahead of
[the latest release](https://github.com/jterrazz/spwn/releases/latest). `spwn --version` says
which one you have. When a page and your copy disagree, trust `--help`.

## Install

On an Apple silicon Mac with macOS 26 or later, as yourself and without `sudo`:

```sh
git clone https://github.com/jterrazz/spwn.git
cd spwn
sh scripts/install/install.sh
```

You get the app, and one command linked into your home. Spwn Next is a second app that keeps its own
data, so you can try a change beside the one you rely on.

| Channel   | Run                                  | Application                    | Command                  |
| --------- | ------------------------------------ | ------------------------------ | ------------------------ |
| Spwn      | `sh scripts/install/install.sh`      | `~/Applications/Spwn.app`      | `~/.local/bin/spwn`      |
| Spwn Next | `sh scripts/install/install.sh next` | `~/Applications/Spwn Next.app` | `~/.local/bin/spwn-next` |

The [installer](scripts/install/README.md) takes
[the latest release](https://github.com/jterrazz/spwn/releases/latest), checks its sum, and
stops if the app or the command is already there. If it says `~/.local/bin` is not on your
`PATH`, add it. Spwn does not update itself: [update it by hand](docs/guides/update.md).

Then, from your home folder:

```sh
cd ~
spwn open
spwn machines list
```

Your Mac comes first in the list. [Inspect a machine](docs/start/inspect-a-machine.md) goes on from here,
and changes nothing.

## Before you trust it with real work

- **Leave automatic deletion off** if anything else creates machines on this Mac. Spwn could
  take a new disk for an old one. Both rules start off:
  [check them](docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own).
- **Trust every program that runs as you.** They share your account with Spwn, and can change
  what it keeps. Read [what Spwn trusts](docs/concepts/trust.md) before you save a value in it.

## Find your way

| You want to                           | Read                                                                             |
| ------------------------------------- | -------------------------------------------------------------------------------- |
| Look around without changing anything | [Inspect a machine](docs/start/inspect-a-machine.md)                             |
| Make a computer for a job             | [Your first machine](docs/start/first-machine.md)                                |
| Know what the words mean              | [The words of Spwn](docs/concepts/words.md)                                      |
| Read a plan and say yes               | [Approve a change](docs/guides/approve-a-change.md)                              |
| Look up a command                     | [Commands](docs/reference/commands.md)                                           |
| Know its limits first                 | [What Spwn cannot do yet](docs/concepts/limits.md)                               |
| See what changed                      | [The changelog](CHANGELOG.md)                                                    |
| Understand the code, then change it   | [Architecture](docs/concepts/architecture.md), [Develop](docs/guides/develop.md) |
| See every page                        | [The map](docs/README.md)                                                        |

## License

[MIT](LICENSE). The parts made by other people [keep their own](docs/concepts/licenses.md).
