# ADR-023: A machine is reached by a key of the engine's own, under the host key its record pins

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

ADR-017 dials a guest's own sshd under its pinned host key, with this Mac's device key. This build reaches no Secure Enclave (`core/engine/device/README.md`), so it holds no device key, and no guest could be reached. A lockdown takes the password of `admin` away only after a key of this Mac is put in for `admin` and a login by it answered, so with no key every lockdown refused, and no macOS machine reached the network. The released Spwn reaches its machines with an ssh key in a file of its own.

## Decision

- The engine reaches the machines it made with a key of its own: a P-256 key, made once, in `machines/guest-key.pem` of its folder of data. The file is mode 0600, in a folder of mode 0700, and is written through the door of that folder, never over a file already there. A file there that holds no P-256 key is refused, and nothing is written over it. An engine with no folder of data has no key.
- The key signs as a device key does, the SHA-256 of the message in ASN.1, so the link dials a guest with it through the same `ReachGuest` and the same pin.
- The key is never kept in the engine's memory, which `memory.dump` prints.
- A lockdown puts the key's public line in `/Users/admin/.ssh/authorized_keys` as the one line it holds. The line reaches the shell that writes it as its first parameter, never as words it reads, and a line that is not one P-256 key is refused before any step is named. The lockdown then logs in by the key, at the guest's address and under the print of its pinned host key. Only if that login answers is the password taken away.
- A machine is dialed at the address its hypervisor says it runs at. That address proves nothing: the host key's print does.

## Consequences

- A lockdown can now finish, so a macOS machine reaches the network once it is locked.
- Anyone who reads the owner's files reads the key, as with any ssh key in `~/.ssh`. A build that reaches the Secure Enclave can replace it with the device key, and the guests then trust that key's line instead.
- A machine started behind the Mac alone is never locked down, so no host key is pinned for it, and it is not dialed.
