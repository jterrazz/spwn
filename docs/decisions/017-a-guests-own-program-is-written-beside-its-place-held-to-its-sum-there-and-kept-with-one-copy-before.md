# ADR-017: A guest's own program is written beside its place, held to its sum there, and kept with one copy before

**Status:** Proposed
**Date:** 2026-11-30

**Status note (2026-12-15, ORACLE-OUT):** the Go oracle and its `make guests` are deleted (tag `legacy-go`); the programs the build embeds are packed beside their sums by `make guest-programs`.

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

Spwn runs its own program inside each machine it made, and that program must stay at the engine's build. Today's engine pushed its own program into `/usr/local/bin` over its own ssh. The new tree had no way into a guest but the hypervisor's `exec`, which proves no host key, and no rule for what may be pushed where. Replacing a binary in a guest can leave a machine with no program, a half-written one, or one some other engine wrote. And the old program's machines, which the owner works in today, must never be reached by this build before the swap.

## Decision

- A guest is reached by ssh to its own sshd, dialed by `core/engine/link`, the one door that opens the network. The dial takes the print of the ed25519 host key pinned for that machine on this Mac, and the key that answers must have that print, or the dial is refused before this Mac's device key signs anything. With no print pinned, nothing is dialed. The login is the device key alone, with no agent, no password, and nothing asked of a person. The key exchanges, ciphers and MACs are the door's own lists. A command is sent as its words, each quoted whole for the shell sshd hands it to, so no word becomes two, an option, or a second command.
- `core/machine/machine` keeps the program, through `Fleet.Keep`. It writes only into a running machine whose record, in this Mac's engine's memory, says Spwn made it, and only through a dial under its pinned print. A machine of the old program, or one made by hand, has no record, so it is refused before its pin is even read.
- The program lies at `.local/bin/spwn-next` in the home of the user the engine logs in as, so no step needs root. A machine that answers this build's version is left alone. Otherwise the bytes are written beside their place as `spwn-next.new` and summed in the guest (`sha256sum` on Linux, `shasum -a 256` on macOS). A sum other than this build's takes the copy away, and nothing else changes. Then a rename puts the copy in place, and the program that was there is kept first as `spwn-next.prev`, a second name of the same file, but only if it answered a version: a program that answered none, such as the one a failed put back left in place, never becomes the way back, and the `.prev` before it stays. The new program must answer this build's version within twenty seconds. If it does not, `.prev` is renamed back, or the program is taken away when there was none before, and the call says `machine.rolled-back`. The rename back runs even when the caller has given up. A rename back that fails says `machine.rollback-failed`, with the name the program before lies under. Once the new program answers, `.prev` stays as the one way back, as ADR-013 keeps the app before.

## Consequences

- The key that signs is this Mac's device key, through the port of `core/engine/device`, and no other, as [ADR-025](025-a-machine-is-reached-by-this-macs-device-key-under-the-host-key-its-record-pins.md) decides. The engine hands `Pinned` the print of the host key the lockdown pinned in the record, and `Dial` the link's `ReachGuest` at the address the hypervisor says the guest runs at. `Keep` runs at every start of a machine the engine made, with the program the build embeds for the machine's system on arm64, each held to the sum `make guests` recorded beside it.
- The proof runs at two levels. A model of a guest in `core/machine/machine/specs` covers every step and every refusal. Against a real OpenSSH, `make sshd-story` builds a throwaway Ubuntu container whose sshd trusts a P-256 key made for the run, and runs the program `specs/adapters/sshd`, signing as an enclave signs, which proves the pin, the quoting, and the push with `.prev`. It needs docker, so it runs by hand on a Linux bench, never on a Mac and with no ssh agent; it is a program, not a test, and `make test` never runs it.
- A failed update that rolls back leaves no `.prev`: the copy before becomes the program in place again.
