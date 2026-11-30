# hypervisor

The contract of what runs a virtual machine, below images and machines.

A guest that is not locked down never runs on the network. Every start onto the network boots the guest behind the Mac first, has its lockdown run and its marker read on that run, stops it, and only then boots it bridged; the boot onto the network takes the proof that read gave, and the proof lives in the engine's memory alone.

## Read it in five minutes

1. `contract/hypervisor.go`: `Hypervisor`, what the bricks above ask: the guests, a start behind the Mac or onto the network, a stop, and what an engine does with the runs it finds as it opens. `Lockdown` is what a caller hands for a start onto the network: the dial that runs the lockdown and reads its marker back.
2. `contract/errors.go`: every way a start or a stop fails, each with its code.
3. `internal/domain/proof.go`: the proof of lockdown, given only by a marker read on one run, with no field and no description, so nothing outside the engine's memory holds one.
4. `internal/application/hypervisor.go`: the sequence, the cut of a guest that was not read locked down, the stop said only once the technology lists the guest stopped, and the read of the runs an engine finds.
5. `internal/application/gateway/technology.go`: what the brick asks of the technology; its boot onto the network takes a proof.
6. `internal/infrastructure/tart/`: `tart`, run through the door of `core/engine/system`. `home.go` is the one file that tells each run where the engine's own guests are: the folder of machines, `vms`, inside the engine's own folder of data, never inherited and never the folder `tart` takes when it is not told; each run is handed that and the PATH of the system's own folders, and nothing else. `installed.go` is the one place `tart` is found: read once through the door's `Installs` where Homebrew installs it, `/opt/homebrew/bin/tart` then `/usr/local/bin/tart`, its links followed, and taken only when it is a program of the system, Mach-O or ELF and never a script, owned by root or the engine's account and writable by no one else; it is run by that absolute path, never by its name on a PATH, so the released Spwn's script at `~/.local/bin/tart`, which forces its own folder of machines, is never run.
7. `composition.go`: `Tart` composes it on the engine's own folder of data and the `tart` Homebrew installed, and refuses any other, `hypervisor.tart-missing` when none is there and `hypervisor.tart-untrusted` for anything else at its place; `Over` takes any technology. `core/core.go` composes it for the engine's quit, which lists the guests that run and stops each one.
8. `specs/`: the stories of the sequence over the fake, the suite every technology passes, the fake, and `tart` held to it on the model of `specs/systems`.

## Owns

- The closed contract a virtual machine is started and stopped through, and its one adapter per technology that runs machines.
- The proof of lockdown a start onto the network takes.
- The folder the engine's own guests are kept in.
- Every error code that starts with `hypervisor.`.

## Never

- A proof kept anywhere but the memory of the engine that read it: a record, a book, a message or another Mac never says a guest is locked down.
- A guest booted onto the network by anything but the sequence, or with no lockdown to run.
- A guest said stopped while its hypervisor still runs it.
- A run of `tart` that is not told the engine's own folder of guests, or a guest the released Spwn runs.
- A `tart` found by its name on a PATH, or a script, or a program another account can change.
- The lockdown itself, or the key that dials it: the caller hands them.

## What is a seed here

- Only the quit asks it yet, through its guests and its stop: the fleet of `core/machine/machine` comes over it with `image`, which says what lockdown a start onto the network hands.
- The real `tart` boots no guest in a proof of this tree: a boot, a bridged boot, an address leased and the Mac's default interface are the cases of `specs/acceptance/hypervisor/`, each a line of its `pending.txt`, run in the test account of the new engine.
- The open window: an engine killed outright between the two boots leaves its guest running behind the Mac until the next engine opens; that engine's first act, `Opened`, reads it again or stops it, and boots nothing onto the network. The window is the time no engine runs.
- A built program run by a proof finds no `tart`: its build names the places with `-X`, at a folder where nothing is installed unless the proof lays its own `tart` there, a program it builds.
- Nothing is stopped at the engine's end yet: a guest it booted behind the Mac and was reading is left to the next engine's `Opened`.
