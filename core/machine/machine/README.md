# machine

A computer Spwn knows, a Mac or one of its virtual machines: its name, its state, its life.

It is the example of a core brick with everything: a rule of its own, a gateway of its application with three adapters, a call that destroys and a call that keeps answering. It is also where a host learns what to draw: `machines.show` answers the pages of a machine as open strings.

```sh
.artifacts/go/spwn machines list
.artifacts/go/spwn machines show dev --json    # its state, and pages: [{id, title, display, call}]
.artifacts/go/spwn machines start dev          # refused: the released Spwn runs it
.artifacts/go/spwn machines delete dev               # lists what is lost, and stops
.artifacts/go/spwn machines delete dev --confirm dev # refused: the released Spwn runs it
.artifacts/go/spwn machines watch --json       # the fleet, then again at each change
.artifacts/go/spwn machines logs dev --lines 50  # refused: the released Spwn runs it
```

## Read it in five minutes

1. `contract/machines.go`, `errors.go`: eleven calls. `Logs` reads a machine's console and changes nothing, each line screened so a secret of a shape the program knows reads as its marker. `Delete`, `Stop`, `Restart` and `Cleanup` state what they lose under `Confirm`, and `Delete` is confirmed by the machine's name alone (`--confirm <name>`), never by `--yes`; `Tab` is four strings.
2. `internal/domain/machine.go`: the rules, each in one function: a running machine cannot be started, nor deleted, nor resized; only a running machine runs a command; a third macOS machine is not started while two run; a disk only grows, and a macOS machine's is 256G at least; a cleanup touches throwaways alone; a folder shared is one of the home by its path from it, never the home whole, a path that climbs, a folder of keys, of the Mac's own data, or of `.config` and `.local`, which hold the tree of each Spwn (`Unshared`), nor one above them; and a stop is the guest's own shutdown, its poweroff line sent through its dial, the hard stop coming only when it never answered, refused while not going down, or outlived its grace.
3. `internal/application/machines.go`: one use case per call. `Read` answers the pages it was handed, as they came.
4. `internal/application/gateway/host.go`: the one thing the brick needs from outside.
5. `internal/infrastructure/replaced/`: the machines the released Spwn runs on this Mac, read only: listed by its own command line, read inside by `ssh` over the block it keeps, never started, stopped or deleted (`machine.released`). It runs both programs through the door of `core/engine/system`, each within its deadline and handed PATH, HOME and SSH_AUTH_SOCK alone. The command line is never found by its name on a PATH, which an app opened from the Finder gets from launchd without `~/.local/bin`: it is the file the released Spwn installs in `.local/bin` of the home the engine opened, its link followed, read through the door's `Installs` before every list and run by the absolute path of the file it leads to, only when that file and its folder are the engine's account's and no one else can change them, and while they are the file and folder the first list read, by device and inode; nothing there lists no machine, and anything else is refused in a sentence and nothing runs. It runs one list at a time, answering a list again for two seconds, so one read of a page runs one list whatever its parts ask.
6. `internal/infrastructure/own/`: the machines the engine made, run by `core/machine/hypervisor`, the only brick that runs `tart`. Each is known by its record in the kept store `machine.machines`, written before its guest is made and never on its disk: a guest with no record was made by hand and is never listed, started or deleted. The record names the folders of the home it shares (`--mount`); each is reached by the door of the owner's home, `Home`, with no link followed, at the create and again at every start, then told from what no machine shares by the device and number of each folder, never its name: no folder of `Unshared` nor above one, in the home or in the account's own home the system's list of users names when HOME lies above it, and neither home nor a folder above it. It is then handed to the hypervisor by its absolute path under its last name, so a folder swapped for a link since is refused and nothing boots. A machine whose image declares a lockdown (`Locks`, which `core/machine/image` answers, for an image built here too, and whose refusal refuses the start) is started onto the network with `lockdown.go`: behind the Mac first, its steps run as root through the port of root in a guest, handed the record that Spwn made it; the host key its first lockdown prints is pinned in its record, and one that prints another, drops before its marker, or leaves none is stopped and never put on the network (`machine.unlocked`).
7. `composition.go`: the section `machines` says which host: `released` (the default) picks `replaced`; `tart` picks `own`, through `Own`. `Over` takes any host; `Fleet` is the calls, and what the engine alone asks: find a machine, run a command on it, `Made`, whether Spwn made it, and `Keep`, the guest's own program brought to this build's.
8. `internal/domain/program.go`, `internal/application/program.go`, `internal/application/gateway/guest.go`: the guest's own program, as [ADR-017](../../../docs/decisions/017-a-guests-own-program-is-written-beside-its-place-held-to-its-sum-there-and-kept-with-one-copy-before.md) decides. It is written only into a running machine Spwn made, by its record, through a dial under the host key pinned for it (`machine.not-made`, `machine.unpinned`, `machine.unreached`). It is written beside its place as `spwn-next.new`, summed in the guest and held to this build's sum (`machine.unverified`), put in place in one rename with the program before kept as `spwn-next.prev` when it answered a version, and must answer this build's version there, or the one before is put back (`machine.rolled-back`, `machine.rollback-failed`).
9. `specs/machines_test.go`: every declared outcome, the refusals without the word and the watch included, as text and as a document; `specs/own_test.go` and `specs/ending_test.go`, the engine's own machines over a fake hypervisor: made by Spwn or by hand, their disk, and how a stop ends; `specs/program_test.go`, the program kept over a model of a guest, `specs/fake/guest.go`, and never in a machine of the released Spwn's tree. The same story against a real sshd is `make sshd-story` (`specs/adapters/sshd/`). `specs/console_test.go`, a console read through the hypervisor, and S4-13's property of the boundary held by it: no secret of a shape the screen knows crosses `machines.logs`.
10. `specs/gatewaytest/`, `specs/fake/`, `specs/replaced/`: the suite every adapter passes (its half that only reads, `Reads`, for `replaced`), the adapter of proofs, and the Mac the released Spwn leaves, seen through its two programs: as fakes of the door for the proofs of the brick, and as real programs, `Programs`, for a proof that runs the built binary.

## Owns

- The machine and its state, and the rule of what may be done in which state.
- The calls `machines.list`, `machines.show`, `machines.create`, `machines.start`, `machines.stop`, `machines.restart`, `machines.edit`, `machines.cleanup`, `machines.delete`, `machines.watch`, `machines.logs`, and every error code that starts with `machine.`.
- The record that says Spwn made a machine, the store `machine.machines`, read by `Fleet.Made` and before any write of `Fleet.Keep`. Another brick that makes a guest, `core/machine/image` for its build guest, writes it through `Fleet.Mark`, before its guest is made and under a name no guest and no record holds, and takes it back through `Fleet.Unmark` once its guest is gone: such a guest is a machine Spwn made while it lives, its admin steps reaching root as any guest's do. Before an image is made from it, `Fleet.Seal` locks the login its base gave its user `admin`: on Linux its password, as root through that port, so a guest with no record runs nothing; on macOS nothing, since the lockdown of each machine made from the image takes the password before the network.
- The guest's own program in each machine Spwn made: its place, its staged copy, its copy before, and the steps that replace it.
- The contract `Host` and its adapters: nothing else speaks to what runs the machines.
- The shape of a page on the wire: four open strings.

## Never

- Which pages exist: every part of the program gives its own through `core/extension`, and the engine hands the list in.
- A value of a machine (a setting, what it keeps): the core brick or the extension that owns the noun.
- Asking for the confirmation, or reading `--yes` or `--confirm`: `core/kernel/command` does, from the `Confirm` and `Names` of the declaration.
- An agent placed on a machine: `core/agent/agent`, which needs this brick and is never needed by it.

## What is a seed here

- Two states. A machine is made from a guest the hypervisor holds, named by `--image`; a create takes its sizes and `--ephemeral`, but not yet its template, its network, its purpose or `--no-start` (each is `owed`), and an edit does not rename.
- A machine is addressed by its name on this Mac alone: the address `<mac>/<name>` waits for the link.
- The lockdown is run through `tart exec`. It takes the password of `admin` away only after this Mac's key is put in for `admin` (`Keys`) and a login by it over the channel pinned to the host key answered. No key exists until `machines ssh` gives this Mac one (S4-04b), so until then every lockdown pins the host key, then refuses as `machine.unlocked`, saying the password is kept, and the machine stays off the network.
- The way back into a locked guest is a password set again: from its console, or as root through the port of root in the guest (`RootPort`), by `dscl . -passwd /Users/admin`.
- A folder shared is read by the door of the home, then handed to `tart` by its path, which `tart` opens itself; once the run started, each folder is read again, and one that is no longer the folder read, by its device and its number, stops the machine hard (`machine.bad-mount`). A folder swapped for a link and swapped back between those two reads is the window left, open to a process that can write the shared folder's parent, a guest that shares that parent among them: `tart` takes a path, never a descriptor, so no read closes it.
- `machines.logs` reads the console as it is: `--follow` is owed, and the console of a machine the released Spwn runs is refused, `machine.released`.
- The guest's own program is kept by `Fleet.Keep`, which nothing calls yet: a lockdown pins a host key in the record, but nothing hands that pin to `Keep`'s `Pinned`, so every machine is `machine.unpinned`. Each part still false names the lot that owns it:
    - The engine's wiring of the pin and the dial into `Keep`, and the keep at a machine's start: S4-04b.
    - `machines ssh`, `machines exec`, `internal guest`, `internal pipe` and the block Spwn keeps in the owner's ssh configuration for it: S4-04b, since each dials a guest under its pin, and the key of this Mac is put in a guest by `machines ssh`.
    - `machines unlock` and `machines wake`, which reach a paired Mac and not a guest: S4-04b; the moment `wake --tell` tells is NOTIFY's.
    - `machines cp`: PROPOSED-A.
- The adapters are proved against stand-ins for their programs, never against a real machine; the guest's program alone is also proved against a real sshd in a throwaway container, by hand on a bench.
- A watch looks at the fleet every second, every thirty on `replaced`; nothing is pushed by the host.
- Unless its configuration says `tart`, which only the test account of the new engine will, the program composes `Replaced`: a create, a start, a stop and a delete are refused, since every machine is still the released Spwn's, and no `tart` runs.
