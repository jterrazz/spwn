# ADR-025: A machine is reached by this Mac's device key, under the host key its record pins

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

ADR-017 dials a guest's own sshd under its pinned host key. A lockdown takes the password of `admin` away only after a key of this Mac is put in for `admin` and a login by it answered. One key per Mac is the rule: the device key of `core/engine/device` is the one key that identifies this Mac, so no second key may identify it to its guests. That key is a Secure Enclave key, P-256, so ssh can use it as `ecdsa-sha2-nistp256`: its port answers the public line and a signature of the SHA-256 of a message in ASN.1, which is what an ssh client turns into its signature of that type.

## Decision

- The engine reaches the machines it made with this Mac's device key, through the device brick's port (`Own`, `Sign`), handed to the spaces in `engine.Reach`. The machine brick keeps no key of its own, and writes none.
- The link dials a guest with that key through `ReachGuest`, as `admin`, under the print of the host key pinned in the guest's record. No agent is asked and no other key is offered.
- A lockdown puts the device key's public line in `/Users/admin/.ssh/authorized_keys` as the one line it holds: its type and key alone, the comment dropped. The line reaches the shell that writes it as its first parameter, never as words it reads, and a line that is not one P-256 key is refused before any step is named. The lockdown then logs in by the key, at the guest's address and under the print of its pinned host key. Only if that login answers is the password taken away.
- Every machine Spwn made and never locked down, Linux and macOS alike, gets the same line for its `admin` (`/home/admin` on Linux, `/Users/admin` on macOS) at each start, as root over the hypervisor's channel, once its host key is pinned and before anything dials it. So the start that keeps the guest's own program dials a guest that trusts the key it signs with. A step that fails, or a dial still refused, stops the machine, and the start says why (`machine.unreached`): a machine is never left running half kept.
- A machine is dialed at the address its hypervisor says it runs at. That address proves nothing: the host key's print does.
- A Mac with no device key (a build that reaches no Secure Enclave, `device.no-key`) puts no key in: its lockdown pins the host key, then refuses as `machine.unlocked`, and the password stays.

## Consequences

- A lockdown finishes only on a build that reaches the Secure Enclave; until its adapter is accepted (`specs/acceptance/device/`), every lockdown refuses and no macOS machine reaches the network.
- The private half never leaves the enclave, so nothing in the owner's files can log in to a guest.
- Pairing a new Mac does not let it into this Mac's guests: each guest trusts the one line of the Mac that made it.
