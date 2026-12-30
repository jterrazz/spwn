# ADR-025: A machine is reached by this Mac's device key, under the host key its record pins

**Status:** Proposed
**Date:** 2026-11-30

## Context

One key identifies a Mac: the device key of `packages/core/engine/device`, a P-256 key in the Secure Enclave. A second key kept for its guests would be one more thing to steal. A lockdown changes the password of `admin`, which is safe only once a login by a key has answered.

## Decision

- The engine reaches the machines it made with this Mac's device key, through the device brick's port. The machine brick keeps no key of its own, and writes none.
- The link dials a guest with that key, as `admin`, under the print of the host key pinned in the guest's record. No agent is asked and no other key is offered.
- A lockdown puts the device key's public line in `admin`'s `authorized_keys` as the one line it holds: its type and key alone. The line reaches the shell that writes it as a parameter, never as words it reads, and a line that is not one P-256 key is refused before any step is named. Only if a login by the key then answers, under the pinned print, is the password changed, for a random one the guest keeps for root alone.
- Every other machine Spwn made gets the same line at each start, as root over the hypervisor's channel, once its host key is pinned and before anything dials it. A step that fails, or a dial still refused, stops the machine, and the start says why (`machine.unreached`).
- A machine is dialed at the address its hypervisor says it runs at. That address proves nothing: the host key's print does.
- A Mac with no device key (`device.no-key`) puts no key in: its lockdown pins the host key, then refuses as `machine.unlocked`, and the password stays.

## Consequences

- A lockdown finishes only on a build that reaches the Secure Enclave.
- The private half never leaves the enclave, so nothing in your files can log in to a guest.
- Pairing a new Mac does not let it into this Mac's guests: each guest trusts the one line of the Mac that made it.
