# scope

What the owner of this Mac lets each machine ask of Spwn, kept, shown, and read at each call a machine asks.

## Owns

- The keys `spwn` and `protected` of a Machinefile, with the [three scopes](contract/scope.ts).
- The [record of what each machine was given](internal/infrastructure/rows/rows.ts), one for each creation of a machine.

## Never

- Decides what a call needs. Each call declares it, and the [gate](../../engine/engine/internal/application/gate.ts) of the engine judges it. A machine reaches it through its [door](../machine/README.md#how-does-a-machine-ask-spwn). With `machines:use` a door lets a machine run commands, open a shell, copy files and read logs. With `machines:manage` it lets it [make machines](../machine/README.md#how-does-a-machine-make-another), and start, stop or delete those it made.
- Gives a scope by the name of a machine, or for an apply its owner did not make on this computer.

## What can a file say?

```yaml
spwn:
    scopes: [machines:manage]
protected: true
```

| Scope             | What it lets the machine ask                                 |
| ----------------- | ------------------------------------------------------------ |
| `machines:view`   | Look at machines. Every machine has it.                      |
| `machines:use`    | Also run commands in them, and copy files.                   |
| `machines:manage` | Also create some, then start, stop and delete those it made. |

`protected` keeps every machine from changing or deleting this one. Its owner still can.
Another word refuses the whole file and names the three.

**Update every computer first.** Spwn 0.2.0 refuses a whole file that has one of these
keys. Add them to a file you share once Spwn is updated on each computer that uses it.

## When is a scope given or withdrawn?

The plan says it before any other step, in plain words. The apply gives it after
every other step has worked, and withdraws it before any other step starts.
Creating a machine from a file gives it nothing: the first apply after that does.
The window does both with one click, after it names the scopes and the protection.
Removing the line withdraws it at the next apply. `spwn machinefile unfollow`
withdraws both keys at once. From a paired Mac, a rule or a job, both keys stay
as they are and the plan says so.

## How do I read what a machine was given?

`spwn machines show dev --json` says `scope` when the machine may do more than look, and
`protected` when no machine may delete it. `scope` is `unknown` when Spwn cannot tell,
and the machine then only looks. A file says the same of itself with `spwn machinefile show`.

## Which machine holds it?

The [record](internal/application/standing.ts) names one creation of the machine
and the identity of its disk. A rename keeps it. A copy, a clone, or a machine
made again under the same name has none. When Spwn cannot tell that the disk is
the one it made, it gives nothing and says so. A plan read before the machine was
made again under its name is refused.

A disk is told by a mark in its folder, by its numbers in the file system and by the
[instant it was made](../hypervisor/internal/infrastructure/tart/identity.ts), so another
file under the same numbers is not taken for it. A file system that keeps no such
instant gives no scope. Two cases stay open:

- Spwn does not see what somebody writes inside the same disk file.
- A machine made by an earlier version kept no instant. Its disk is told by the numbers alone.
