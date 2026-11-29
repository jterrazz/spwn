# ADR-118: An unlocked macOS guest never runs on the LAN

**Status:** Proposed
**Date:** 2026-11-29

Proposed by an agent, on the plan of the fleet-gaps lot L1; the owner has not ruled.

Amends [ADR-087](087-a-fetched-macos-guest-takes-its-key-at-its-first-login.md), whose "The open window" declined a first boot behind the Mac for the cost of a second boot and left the trade "the owner's to revisit".

## Context

On the new Mac mini on 2026-11-29, a macOS workspace made `--network bridged` booted straight onto the owner's LAN with the image's `admin`/`admin` login and sshd open. Its lockdown runs only inside the engine's first dial, the dial needs the guest's address, and `tart ip <vm> --wait` reads the leases of the Mac's own NAT, where a bridged guest holds none. So the address was never read, the lockdown never ran, and a guest whose address is not read was left running: it stayed on the LAN with a published password for as long as it ran.

Three ways were weighed:

- **A. The first boot is behind the Mac.** The lockdown runs there, a key dial reads its marker, then the VM is stopped and booted on the LAN. One more boot at the first start of a bridged macOS VM; the LAN never sees an unlocked guest.
- **B. The image carries no default login**, locked once when it is fetched. The best end state, and ADR-084's deferred macOS recipe: too large to be the fix of a live exposure. Kept in [TODO](../../TODO.md).
- **C. Only read the bridged address.** The guest is still on the LAN with `admin`/`admin` until the dial, and for ever when the read fails again. Needed, inside A.

## Decision

1. **A VM runs on its Mac's network only on a lock a key dial read.** A VM's record keeps `locked`: the disk on which a dial by station's key read the lockdown's marker (`/var/db/station/locked`), as the hypervisor tells that disk apart (`Hypervisor.Identity`: for tart, the identity of the VM's folder). The engine boots a VM asked `bridged` on the LAN only when its image carries no lockdown or its record's `locked` is the disk it holds now (`machines.Lock.Holds`); otherwise it boots it behind its Mac. When a dial of that run reads the marker, the engine writes the lock, stops the run and boots the VM again, on the LAN. A lock is written by that read alone: `Machinist.Lock` is its one writer, a record saved by anything else keeps the one stored, and a lockdown run again over the key is followed by a second read of the marker, never taken as one.
2. **A run that owes its marker is not left up unread.** A run on the LAN, or one whose lock does not hold yet, owes a dial that reads its marker. With none within 60 s of its session's start (no address, no answer, a refusal), the engine stops it at once, keeps its wanted state stopped and says why; a dial in progress, a lockdown included, is let finish.
3. **No lockdown runs on the LAN.** A dial of a run on the LAN never uses the image's login and never runs the lockdown. A guest met there refusing station's key, without its marker, or under another host key is stopped at once, hard, and its lock is taken off the record, so its next start is behind its Mac.
4. **A run the engine did not boot is not trusted.** At its start the engine cannot read which network a run it adopts was given. One whose record asks the LAN while its lock does not hold is stopped at once, never dialed: it may be a run an engine before this rule put on the LAN, or the first run of a create whose engine ended before the lock was read. Any other is taken to be on the network its lock gives, and owes its marker like a run booted here.
5. **A bridged run with no interface is refused.** `Hypervisor.Boot` asked onto the LAN on a Mac with no default interface answers `this Mac has no default network interface to bridge` and runs nothing; before, tart ran it behind the Mac while the record said bridged.
6. **`Address` takes the network.** A bridged run's address is asked `tart ip <vm> --resolver arp`, a run behind the Mac's as before.

## Consequences

- The first start of a bridged macOS VM boots twice, and so does the first start after this build of one locked down before it, whose record holds no lock.
- What is unlocked, always: a record with no lock; one whose lock names another disk (the VM deleted and made again, cloned or renamed onto the name); a disk the hypervisor cannot tell apart; a guest whose marker is absent. An image the engine cannot read, on a VM asked onto the LAN, refuses the start.
- ADR-087's window stays for the run behind the Mac: this Mac and its other VMs on the vmnet NAT reach the guest until its lockdown's first change. The LAN's share of that window is closed.
- A disk put back to an unlocked state under the same folder keeps its identity, so its record's lock still holds and it boots on the LAN once: the first dial meets it unlocked and stops it (§3), or no dial reads it within 60 s and it is stopped (§2). Until then it is on the LAN as the image made it. Only an image with no default login (B) closes that.
- A bridged VM with a lock whose engine cannot dial it within 60 s (a Mac that has not approved Local Network, an address that is not read) is stopped rather than left running unreachable.
- HYPOTHESIS (2026-11-29): `tart ip --resolver arp` reads a bridged guest's address. What settles it: the command against a locked, bridged throwaway guest on a real Mac. Until then §2 holds the floor: a bridged VM whose address is not read is stopped with that cause after 60 s, never left on the LAN unread.
- What is proved over the fake world (`specs/usecases/machines/`): a bridged create runs behind its Mac, is locked down, then runs on the LAN; a lockdown cut before its lock, or after its key, never reaches the LAN, and the start after the second reads the marker first; a guest with no address is stopped and says why; a record with no lock, a record edited onto the LAN, and a disk swapped under the name each start behind the Mac; a locked record starts on the LAN at once; a locked guest met with its image's login, or without its marker, is stopped with no lockdown run and loses its lock; an unlocked bridged run found at the engine's start is stopped; no interface refuses the start. The argv of each network is `specs/adapters/tart/bridged-*.spec.yaml`. Not proved: any of it on a real Mac.
