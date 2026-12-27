# ADR-017: A guest's own program is written beside its place, held to its sum there, and kept with one copy before

**Status:** Proposed
**Date:** 2026-11-30

## Context

Spwn runs its own program inside each machine it made, and that program must stay at the engine's build. Replacing a program in a guest can leave the machine with none, with a half-written one, or with one some other engine wrote.

## Decision

- A guest is reached by ssh to its own sshd, dialed by `packages/core/engine/link`. The key that answers must have the print pinned for that machine on this Mac, or the dial is refused before this Mac's device key signs anything. With no print pinned, nothing is dialed. The login is the device key alone. A command is sent as its words, each quoted whole for the shell sshd hands it to.
- `packages/core/machine/machine` keeps the program. It writes only into a running machine whose record says Spwn made it.
- The program lies in `.local/bin` of the user the engine logs in as, so no step needs root. A machine that answers this build's version is left alone.
- Otherwise the bytes are written beside their place under `.new` and summed in the guest. Another sum takes the copy away, and nothing else changes. The program that was there is kept as `.prev`, only if it answered a version, and a rename puts the copy in place.
- The new program must answer this build's version within twenty seconds. If it does not, `.prev` is renamed back, or the program is taken away when there was none, and the call says `machine.rolled-back`. That runs even when the caller has given up. A rename back that fails says `machine.rollback-failed`, with the name the program before lies under.

## Consequences

- The key that signs is this Mac's device key, as [ADR-025](025-a-machine-is-reached-by-this-macs-device-key-under-the-host-key-its-record-pins.md) decides.
- The program is kept at every start of a machine the engine made, with the one the build embeds for the machine's system on arm64, held to the sum `make guest-programs` recorded beside it.
- One copy before is kept, never more. A failed update that rolls back leaves no `.prev`: it became the program in place again.
