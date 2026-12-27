# Inspect a machine

Find a machine and read what its file would change. It takes a few minutes, and nothing on
the machine moves.

[Install Spwn](../../README.md#install) first. With Spwn Next, type `spwn-next` instead of
`spwn` everywhere.

## Open the app

The app starts the engine that answers your commands, so open it first.

```sh
spwn --version
spwn open
spwn status
```

`--version` works even with the app closed. If `spwn machines list` says Spwn is not open, the
app is closed, or its engine is still starting. Run `spwn open`, then ask `spwn status` again.

## Find a machine

```sh
spwn machines list
```

Your Mac comes first, then the virtual machines Spwn made. The rest of this page uses one
named `dev`: put a name from your list in its place. With only your Mac in the list, put
`"This Mac"`, with its quotes.

```sh
spwn machines show dev
spwn machinefile list --on dev
```

The first command describes the machine. The second says which Machinefile it follows, if any.
`--on` names the machine for one command. Without it, Spwn uses the machine this terminal chose
with `spwn use`, or your Mac.

## Read what its file would change

If `dev` follows a file, ask for its plan:

```sh
spwn machinefile plan --on dev --json
```

If it follows none, give a file you trust, such as a job that ships with Spwn. These are made
for Ubuntu, so read one on an Ubuntu machine:

```sh
spwn machinefile plan --on dev @spwn/developer --json
```

Look at two things in the answer:

- `data.steps` is the work, in order. An empty list means there is nothing to do.
- `data.digest` is a short code for this exact plan. You give it back when you approve.

A plan installs nothing. It can use the network to
[look packages up](../../packages/core/machine/plugin/README.md#how-does-an-install-become-a-plan).
It also leaves any [nightly run](../guides/approve-a-change.md#check-the-schedule) as it was.

## Next

- [Your first machine](first-machine.md) makes a computer you can apply a plan to without fear.
- [Approve a change](../guides/approve-a-change.md) shows how to say yes to the plan you just read.
- [The words of Spwn](../concepts/words.md) explains Machinefile, plugin and image on one example.
