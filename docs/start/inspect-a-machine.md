# Inspect a machine

Use the command line to find a machine and read the work its Machinefile calls for.

1. [Check which app you installed](#which-app-am-i-using).
2. [Find a machine](#which-machines-can-i-see).
3. [Read its plan](#what-would-its-file-change).

## Which app am I using?

Start with [Install](../../README.md#install). The examples use Spwn.
Substitute `spwn-next` at every step for Spwn Next.

```sh
spwn --version
spwn machines show --help
```

Both work with the app closed. The help names the argument that selects a machine.

## Which machines can I see?

Open the app and wait for it to start.

```sh
spwn open
spwn status
spwn machines list
```

Use a name from the list in place of `dev` below. If the list is empty, stop here.
You can still read `spwn machines create --help` without creating anything.

```sh
spwn machines show dev
spwn machinefile list --on dev
```

The first command describes the machine. The second tells you about its Machinefile.
Naming the target with `--on` makes the choice explicit for that command.

## What would its file change?

For a machine that follows a file, ask for a plan. If it follows none, give the path to a
Machinefile you trust as the final argument.

```sh
spwn machinefile plan --on dev --json
```

Read `data.steps` and the `data.digest` that identifies this plan. Planning can
contact the network to [check packages](../../core/machine/plugin/README.md#how-does-an-install-become-a-plan).
It runs no install step and leaves any [scheduled run](../guides/approve-a-change.md#check-the-schedule)
in place. If the file or machine changes, ask for the plan again.
Continue with [Approve a change](../guides/approve-a-change.md) when you are ready.
