# ADR-118: A macOS guest reaches the LAN only from a lockdown read on that start

**Status:** Proposed
**Date:** 2026-11-29

Proposed by an agent, on the plan of the fleet-gaps lot L1 and the rulings of its security read; the owner has not ruled.

Amends [ADR-087](087-a-fetched-macos-guest-takes-its-key-at-its-first-login.md), whose "The open window" declined a first boot behind the Mac for the cost of a second boot and left the trade "the owner's to revisit".

## Context

On the new Mac mini on 2026-11-29, a macOS workspace made `--network bridged` booted straight onto the owner's LAN with the image's `admin`/`admin` login and sshd open. Its lockdown runs only inside the engine's first dial, the dial needs the guest's address, and `tart ip <vm> --wait` reads the leases of the Mac's own NAT, where a bridged guest holds none. So the address was never read, the lockdown never ran, and a guest whose address is not read was left running: it stayed on the LAN with a published password for as long as it ran.

Three ways were weighed:

- **A. The boot is behind the Mac first.** The lockdown runs there, a key dial reads its marker, then the VM is stopped and booted on the LAN. One more boot; the LAN never sees an unlocked guest.
- **B. The image carries no default login**, locked once when it is fetched. The best end state, and ADR-084's deferred macOS recipe: too large to be the fix of a live exposure. Kept in [TODO](../../TODO.md).
- **C. Only read the bridged address.** The guest is still on the LAN with `admin`/`admin` until the dial, and for ever when the read fails again. Needed, inside A.

A first form of A kept, in the VM's record, the disk on which the marker had been read, and booted straight onto the LAN while the record named the disk held. Its security read refused it: the engine tells a disk apart by its folder, so a disk replaced inside the folder kept the lock. A fact stored about a disk the engine cannot identify again is not evidence; only a marker read on this start is.

## Decision

The rules bind the VMs whose image carries a lockdown (today `base-macos`) and that are asked onto the LAN. A Linux VM, and a VM behind its Mac, are run as before.

1. **Every start is behind the Mac first.** Such a VM boots behind its Mac, is dialed by station's key (the lockdown running there when it is owed), has its marker (`/var/db/station/locked`) read, is stopped by the engine, then boots on the LAN. Every start, not the first alone.
2. **One thing permits the boot on the LAN**: a permit held in the memory of the engine process, given when that engine read the marker on the run behind the Mac and its hypervisor says that run is over, and taken by the next boot, whatever it is. It does not outlive the move that gave it: a second boot refused before it began (a shared folder no longer on this Mac) leaves no permit, and the start after it is behind the Mac again. Nothing kept on disk grants it: a record holds no lock.
3. **A run on the LAN is read again, or stopped.** The engine dials the bridged run by the key and reads the marker again. With no such read within 60 s of the session's start (no address, no answer, a refusal), it stops the run and keeps its wanted state stopped. The same wait holds the run behind the Mac.
4. **No lockdown runs on the LAN.** A dial of a bridged run never uses the image's login and never runs the lockdown. A guest met there refusing station's key, without its marker, or under another host key is stopped at once, hard.
5. **A stop is said only once the hypervisor says it.** Those stops ask the hypervisor, then read its state; a stop that fails is asked again, three times. A VM still running stays `Running`, says it could not be stopped and why it was to be, and is stopped again at each tick of the engine, which first reads the hypervisor's state: one found stopped since, by hand or late, is recorded stopped and asked no more (what `tart stop` answers for a stopped VM is not read from this code, so no rule leans on it). It is never recorded stopped on a stop that failed.
6. **At its end, the engine stops what it has not read.** A run on the LAN whose marker is not read yet is stopped when the engine ends, on a context its end does not cancel, bounded at 30 s; no boot onto the LAN begins after.
7. **At its start, the engine trusts no run it finds.** A run found running, asked onto the LAN, is read at once by the key, as a bridged run is: met unlocked it is stopped, read locked down it is kept, and one the read does not reach owes its marker within the 60 s. One its hypervisor says is running while it hands the engine no run cannot be dialed, and is stopped at once.
8. **A bridged run with no interface is refused.** `Hypervisor.Boot` asked onto the LAN on a Mac with no default interface answers `this Mac has no default network interface to bridge` and runs nothing; before, tart ran it behind the Mac while the record said bridged.
9. **`Address` takes the network.** A bridged run's address is asked `tart ip <vm> --resolver arp`, a run behind the Mac's as before.
10. **An image that cannot be read.** The start of a VM asked onto the LAN whose image cannot be read is refused: a record names no system, so the engine cannot tell it carries no lockdown. Such a VM found running is left as found.

## Consequences

- Every start of a bridged macOS VM boots twice. A way to skip the boot behind the Mac is not part of this decision.
- ADR-087's window stays for the run behind the Mac: this Mac and its other VMs on the vmnet NAT reach the guest until its lockdown's first change. The LAN's share of that window is closed.
- The residual: an engine killed outright (no end run) leaves the bridged run it was reading up until the next engine starts and reads it; that run was read locked down behind the Mac, by that engine, a moment before it booted there. None other is known.
- A bridged VM whose engine cannot dial it within 60 s (a Mac that has not approved Local Network, an address that is not read) is stopped rather than left running unreachable, at every start.
- A run found at the engine's start is taken to be on the LAN. One that was behind its Mac when its engine was killed has no address there, is not read, and is stopped after 60 s; its cause says so: `it may have been running behind this Mac when its engine ended`.
- HYPOTHESIS (2026-11-29): `tart ip --resolver arp` reads a bridged guest's address. What settles it: the command against a locked, bridged throwaway guest on a real Mac. Until then rule 3 holds the floor, and a bridged macOS VM whose address is not read cannot be kept running at all.
- What is proved over the fake world (`specs/usecases/machines/`) and in the engine's module tests (`apps/engine/engine/process/lock_test.go`): each rule above. The argv of each network is `specs/adapters/tart/bridged-*.spec.yaml`. Rule 6 and the second half of rule 7 are proved in the module tests alone: the world's `engine stop` stops every workspace, and its hypervisor never says running without a run. Not proved: any of it on a real Mac.
