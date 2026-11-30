# system

The one door to the programs and the files of a computer.

A program is run, and a file read or written, through the interfaces of this brick, `Runner` and `Files`, and a program installed is read through `Installs`, through no other place of the tree: the rule "one door per real system" refuses `os/exec`, and a read or a write by `os`, anywhere else. So every hazard of a program or a file is proved once, here, by two contract suites, and every brick, plugin, skill and project that reaches the computer through the door inherits the proof.

## Read it in five minutes

1. `contract/system.go`: the interfaces, and `RootPort`, the port a run as root goes through. `Runner.Run` runs one `Command`; `Attended.Attend` runs one at the terminal of this process; `Installs.Installed` reads what a program installed is, never running it; `Files` reads, writes, removes, lists, makes folders, unpacks, exchanges two names of one folder, discards a folder and unlinks its own link below one folder, its root, holding each write to what was `Seen`.
2. `contract/errors.go`: every way the door refuses or fails, each with its code.
3. `internal/domain/`: what is judged before anything is opened: a name by its letters, what was seen against what is there, the mode a write leaves, and an archive read whole and held to its bounds.
4. `internal/infrastructure/local/`: the door of this computer: a program in a session of its own, with no terminal to ask through, a file opened one folder at a time with no link followed. `internal/infrastructure/root/`: the two adapters of `RootPort`, the only place of the tree that spells sudo to run it.
5. `specs/contracttest/`: the suites, `Runner`, `Files` with `Unpack` and `Exchange`, and `Hazards` for what only a real folder holds; the real door passes them on `t.TempDir()`, and the fake of `specs/fake` passes the first two.

## Owns

- How a program is run: found on the path its command is given and never on the engine's, with its environment alone and nothing to read but its input, a `secret.Value` that no print of the command shows, so a secret a program is told never rides its arguments; its answer bounded, and ended with everything it started however it ends.
- How a program is run at the person's terminal: `Attended`, the one run that is handed this process's own streams, for an editor he types in. It is found and handed its environment as any program is, stays in this process's group so a signal from the terminal reaches it as it reaches the command line, and answers with its exit status once he closes it; nothing it says is kept, and an interrupt is his to give, never the context's.
- How a file is read: below its root, by a clean name, through no link, never a file of a second name, never waiting on a pipe, refused past its bound without being read whole.
- What the root is: the folder that was opened, held by its descriptor and never reached by its path again, so a root moved, replaced or swapped for a link since is still that folder, and nothing read or written leaves it.
- How a file is written: replaced whole or left as it was, under a lock on its folder that leaves no file, refused when it changed since it was seen, has a second name, is not the owner's, or sits in a folder others can write; its mode kept, and never more than its nine bits of permission, so no write and no archive makes a file setuid.
- How an archive lands: a zip or a tar, read whole and judged before anything is made, then landed in one rename that never replaces anything, or not at all.
- How a folder is erased and moved. An erase takes the folder whole, a link under it removed as a name and never followed, and never crosses to another disk. A move loses no file: it copies into a folder of its own beside its destination, holds each copy to the sum of its source, lands in one rename that never replaces anything, and only then removes the source, a file changed since kept and named. A move refuses a link, a file of a second name and another disk before anything is copied, and an interruption before it lands leaves the source whole.
- How a program is replaced: two names of one folder trade places in one rename, so either name holds what was there or what came, and trading them again puts each back.
- How a folder is listed and discarded: reached with no link followed and only by the name it has, never by a name of another case, listed by its names alone, and known by its device and number (`Identity`); discarded whole once everything under it is judged the owner's and on its file system, renamed away, then emptied through the descriptor that was judged, a link under it removed and never followed; a file is never discarded.
- How a link is taken away: only when it holds the target said, so a file, a folder or a link another program put at its name is kept.
- The files of a machine that is only read: `ReadOnly`, which refuses every write.
- Whether something answers on a local socket: `Answers`, a connection asked without waiting and closed at once, nothing written to it; no path, a plain file and a socket nobody listens on answer nothing.
- Whose home the process's user has: `Account`, the home the system's list of users holds for it, whatever HOME says, and none when that list names no whole path.
- Which terminal a process runs in: `Sessions`, the id of its session and the device of the terminal its standard input or its stream of errors is, none when neither is one; and whether a session still runs, while the process that leads it does.
- How a run reaches root, through `RootPort` alone, one authorization per plan, for the admin steps it named and no other command: in a guest Spwn made, `sudo -n --` over the machine's own run, asking nothing (`Guest`), and refused on a machine whose record on the host does not say Spwn made it; on a host, in a child started for the plan alone, `internal root-plan` (`RootPlan`), which asks `sudo -A -v` once with a question that names every admin step and its exact command, runs each behind `sudo -n --`, and runs `sudo -k` however it ends, a signal included (`Host`). One plan holds root at a time, and the engine runs `sudo -k` once when it starts (`ForgetRoot`). A program an admin step runs never opens with `-`, and a step that is no admin step never runs one that reaches root by itself (`Escalates`); on a Mac a script runs confined (`Confined`), under `/usr/bin/sandbox-exec` with a profile that refuses starting one of them, or `launchctl` or `open`, by any path, a request to the authorization daemon of macOS, and an Apple event or a Launch Services open, so nothing it starts by itself draws a password dialog; `specs/confined_darwin_test.go` proves it on a real Mac. Nothing is installed, no rule of sudo is edited, and no password is kept. Why is ADR-011.
- How a program installed at an absolute path is read before anything runs it: `Installs`, its links followed to one file, which says its owner, its nine bits of permission, its first four bytes, the device and inode of that file and of its folder, and that folder's owner and nine bits of permission, so the brick that runs it judges what it is; the door itself never runs it.
- How the signature of code is read: `Codesign`, a typed program of the door, which runs `/usr/bin/codesign` alone, with an empty environment and never through a PATH, on an absolute and clean path: `--verify --strict` first, then `--display --verbose=2`, whose one `TeamIdentifier=` line of ten letters or digits is the team; code not signed, whose signature does not hold, or that names no team is `system.unsigned`. `specs/fake` holds its model, `Signed`.

## Never

- A folder made by a write: a missing folder is refused, so nothing is left half made.
- A link followed, an owner changed, a mode widened.
- A program run through a shell it was not asked for.

## What is a seed here

- The door of this computer is the only adapter; a machine is reached by its host, whose commands run through this door.
- Two adapters still reach a real system outside the door, named one by one in the rule that holds it: the one by which the command line starts the desktop app, and the engine face, which makes the folder of the program's state. Each comes behind it as its brick is rewritten.
- Two more still read a file outside it, each named in the same rule with its reason: the engine face, which looks at the folder of the program's state before it makes it, and an extension that sizes a folder of the host. The Machinefile and the applied settings of a project are read through the door, below the project's folder, which the engine opens once as it composes; the board's channels are read and written through it too, below the folder the program opens for each call.
- This door keeps no record of what a write changed. The proof that the files a setting changes are a part of those its effect declares runs on the fake systems of `specs/systems` instead, whose state holds every file, in `core/plugin/specs/effecttest`; no write through this door is held to it yet.
