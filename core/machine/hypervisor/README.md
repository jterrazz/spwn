# hypervisor

The contract of what runs a virtual machine, below images and machines.

A guest that is not locked down never runs on the network. Every start onto the network boots the guest behind the Mac first, has its lockdown run and its marker read on that run, stops it, and only then boots it bridged; the boot onto the network takes the proof that read gave, and the proof lives in the engine's memory alone.

## Read it in five minutes

1. `contract/hypervisor.go`: `Hypervisor`, what the bricks above ask: the guests, a guest made from another, its image, and the system it runs, a stopped guest renamed under a name no guest holds, an image fetched from a registry by its digest alone, a start behind the Mac or onto the network with the folders of the Mac it shares, a stop, a guest's console, and what an engine does with the runs it finds as it opens. `Lockdown` is what a caller hands for a start onto the network: the dial that runs the lockdown and reads its marker back. A `Share` is a folder of the Mac handed to one run under its tag; the run behind the Mac that reads the lockdown is handed none.
2. `contract/errors.go`: every way a start or a stop fails, each with its code.
3. `internal/domain/proof.go`: the proof of lockdown, given only by a marker read on one run, with no field and no description, so nothing outside the engine's memory holds one. `source.go`: a source pinned by its digest, and a share `tart` cannot misread (an absolute clean folder with no colon nor comma). `console.go`: a console read as words.
4. `internal/application/hypervisor.go`: the sequence, the cut of a guest that was not read locked down, the stop said only once the technology lists the guest stopped, and the read of the runs an engine finds.
5. `internal/application/gateway/technology.go`: what the brick asks of the technology; its boot onto the network takes a proof.
6. `internal/infrastructure/tart/`: `tart`, run through the door of `core/engine/system`. `home.go` is the one file that tells each run where the engine's own guests are: the folder of machines, `vms`, inside the engine's own folder of data, never inherited and never the folder `tart` takes when it is not told; each run is handed that and the PATH of the system's own folders, and nothing else. `installed.go` is the one place `tart` is found: the engine's own copy, `tart/tart.app/Contents/MacOS/tart` inside its own folder of data, as the released Spwn keeps its own inside its own, read through the door's `Installs` and taken only when that path is the file itself, no link, a program of the system, Mach-O or ELF and never a script, owned by the engine's account and writable by no one else, in a folder that is the account's too and that no one else can write. The device and inode of the file and of its folder are kept as it is read, and each run reads it again and is made only when it is still that file and its bytes still have the sum `place.go` recorded beside it, `tart/tart.sum`, when it placed them; a copy with no sum recorded is refused, never run; it is run by that absolute path, never by its name on a PATH nor where Homebrew installs it, so the released Spwn's script at `~/.local/bin/tart`, which forces its own folder of machines, and a `tart` in Homebrew's folders, which the admin group can write, are never run. `place.go` places that copy where nothing stands: the release 2.42.0, the one the model of `specs/systems` answers as, fetched by `/usr/bin/curl` over https alone, held to the sha256 its release publishes, and unpacked whole through the door of the folder of data, or nothing lands. A guest made is read for its system in the configuration `tart` wrote for it, `vms/vms/<guest>/config.json` of the folder of data, since `tart` keeps its guests in `vms/` of the folder of machines it is told, through that same door. An image of a registry is fetched by `tart clone` of its source held to its digest. Each run writes its guest's serial console to `consoles/<guest>` in the folder of data, emptied before the run, and each share is one `--dir=<folder>:[ro,]tag=<tag>`; what `tart run` said as it ended is held in the engine's memory, and a guest deleted takes its console with it. A guest is renamed by one `tart rename`, its console carried to its new name.
7. `composition.go`: `Tart` composes it on the engine's own folder of data and its own `tart`, placing that copy first when nothing stands at its place, and refuses any other, `hypervisor.tart-unplaced` when the release could not be placed and `hypervisor.tart-untrusted` for anything else at its place; `Over` takes any technology. A program composes it only where its configuration says so, through `core/machine/machine`'s `Own`; everywhere else the machines are the released Spwn's, through `replaced`.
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
- A `tart` found by its name on a PATH or where Homebrew installs it, or a script, or a program another account can change, or a file other than the one the engine read.
- The lockdown itself, or the key that dials it: the caller hands them.

## What is a seed here

- The fleet of `core/machine/machine` asks it only where the section `machines` says `tart`, the new engine's test account, and starts onto the network only a machine whose image `core/machine/image` says is locked down, handing the lockdown it runs through the port of root in the guest; every other machine starts behind the Mac alone. `Opened` is asked by no brick yet, so a bridged run an engine finds as it opens is not read again.
- The real `tart` boots no guest in a proof of this tree: a boot, a bridged boot, an address leased and the Mac's default interface are the cases of `specs/acceptance/hypervisor/`, each a line of its `pending.txt`, run in the test account of the new engine.
- The model of `tart` in `specs/systems` claims no run with `--serial-path` or `--dir`, and no clone from a registry: their argv is proved on a recorded door, and that `tart` 2.42 takes them as written is a HYPOTHESIS of 2026-11-30, settled by one boot with a console and a share, and one fetch by digest, on the real `tart` of the test account.
- The open window: an engine killed outright between the two boots leaves its guest running behind the Mac until the next engine opens; that engine's first act, `Opened`, reads it again or stops it, and boots nothing onto the network. The window is the time no engine runs.
- Nothing is stopped at the engine's end yet: a guest it booted behind the Mac and was reading is left to the next engine's `Opened`.
- A run is of the path, read again just before it: the door runs a program by its path and has no run by the descriptor it read, so a file swapped between that read and the run is the window left, open only to the engine's own account. Why no run by the descriptor is taken on a Mac is `docs/decisions/` "The engine's own tart is run by its path, held to the file it read" (Proposed).
- The placement is proved on fakes of the door; the real fetch, the archive unpacked on a Mac and its program read as the engine's own are a case of `specs/acceptance/hypervisor/`. A copy placed is never updated: a newer release pinned by a later build finds the older copy and runs it.
