# system

The one door to the programs and the files of a computer.

A program is run, and a file read or written, through the interfaces of this brick, `Runner` and `Files`, and a program installed is read through `Installs`, through no other place of the tree: the rule "one door per real system" refuses `os/exec`, and a read or a write by `os`, anywhere else. So every hazard of a program or a file is proved once, here, by two contract suites, and every brick, plugin, skill and project that reaches the computer through the door inherits the proof.

## Read it in five minutes

1. `contract/system.go`: the interfaces. `Runner.Run` runs one `Command`; `Installs.Installed` reads what a program installed is, never running it; `Files` reads, writes, removes and unpacks below one folder, its root, holding each write to what was `Seen`.
2. `contract/errors.go`: every way the door refuses or fails, each with its code.
3. `internal/domain/`: what is judged before anything is opened: a name by its letters, what was seen against what is there, the mode a write leaves, and an archive read whole and held to its bounds.
4. `internal/infrastructure/local/`: the door of this computer: a program in a process group of its own, a file opened one folder at a time with no link followed.
5. `specs/contracttest/`: the suites, `Runner`, `Files` with `Unpack`, and `Hazards` for what only a real folder holds; the real door passes them on `t.TempDir()`, and the fake of `specs/fake` passes the first two.

## Owns

- How a program is run: found on the path its command is given and never on the engine's, with its environment alone and nothing to read, its answer bounded, and ended with everything it started however it ends.
- How a file is read: below its root, by a clean name, through no link, never waiting on a pipe, refused past its bound without being read whole.
- How a file is written: replaced whole or left as it was, under a lock on its folder that leaves no file, refused when it changed since it was seen, has a second name, is not the owner's, or sits in a folder others can write; its mode kept, and never more than its nine bits of permission, so no write and no archive makes a file setuid.
- How an archive lands: a zip or a tar, read whole and judged before anything is made, then landed in one rename that never replaces anything, or not at all.
- The files of a machine that is only read: `ReadOnly`, which refuses every write.
- How a program installed at an absolute path is read before anything runs it: `Installs`, its links followed to one file, which says its owner, its nine bits of permission and its first four bytes, so the brick that runs it judges what it is; the door itself never runs it.

## Never

- A folder made by a write: a missing folder is refused, so nothing is left half made.
- A link followed, an owner changed, a mode widened.
- A program run through a shell it was not asked for.

## What is a seed here

- The door of this computer is the only adapter; a machine is reached by its host, whose commands run through this door.
- Three adapters still reach a real system outside the door, named one by one in the rule that holds it: the one that keeps the applied settings, the one that keeps the histories, and the one by which the command line starts the desktop app. Each comes behind it as its brick is rewritten.
- Two more still read a file outside it, each named in the same rule with its reason: the configuration, read before any door is composed, and the Machinefile of a project, named by whoever runs the command.
- No record of what a write changed is kept yet: the proof that the files a setting changes are the ones it declared is owed.
