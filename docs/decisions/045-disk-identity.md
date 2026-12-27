# ADR-045: Carry disk identity from creation to each hypervisor action

**Status:** Proposed
**Date:** 2026-12-19

This is a proposal. The full contract below is not built. Spwn checks a disk identity in some places, such as [image cleanup](../../packages/core/machine/hypervisor/README.md#when-does-an-image-receipt-permit-cleanup) and automatic deletion. Machine rebuild stays closed ([ADR-042](042-a-rebuild-keeps-the-original-disk-through-the-first-boot.md)).

## Context

A guest can take a name between a clone and a later identity read, between two boots, during a stop retry or before cleanup. Two guests cloned from one image can also share an SSH host key. Neither a name nor a successful pinned dial proves which disk a caller holds.

[Tart 2.42.0 clone](https://github.com/cirruslabs/tart/blob/2.42.0/Sources/tart/Commands/Clone.swift) can fail during pruning after placing a guest. Its success supplies no disk handle or nonce. A [standalone copy](https://github.com/cirruslabs/tart/blob/2.42.0/Sources/tart/VMDirectory.swift) carries configuration, disk, NVRAM and possibly saved state. MAC and Linux machine identifier regeneration are conditional. The [configuration](https://github.com/cirruslabs/tart/blob/2.42.0/Sources/tart/VMConfig.swift) supplies no creation receipt that later commands enforce.

## Decision

Have create and fetch return the system and an opaque identity. Clone under a random, single-use name. Require a successful exit, one new directory for the operation and a disk and directory distinct from those previously listed. Account separately for concurrent private stages and for other arrivals whose receipts this adapter can still verify. Create a fresh private marker exclusively there. Read it back between two samples of the directory and disk. Its digest and both device and inode pairs identify the disk across rename. Require that identity for MAC setup, publication and any cleanup. Recheck the published disk before returning the original receipt. Completion may confirm only the receipt the same hypervisor obtained at creation.

Let the caller require an identity on create (the source), start, stop, exec, resize, rename and delete. Verify a unique exact guest and the required state. Carry the expectation through every dispatch, including private and shared boots, bridge, timeout probes, stop retries and cancellation cleanup. Check again after executable verification. A lockdown proof belongs to one guest, disk and run. The caller retains responsibility for authenticating the lockdown connection.

Offer `verifiedShell` for one pinned SSH connection. Require the caller's live operation claim and running disk. After dialing, ask the disk's agent to generate a fresh private random file. Require that connection to read its contents knowing only the path. Remove the file through the guarded agent. Recheck claim and disk around each command, including rollback. Close on lost authority.

## Consequences

- A failure without a receipt can leave a guest for inspection. An unexplained new directory or an unreadable prior disk can prevent creation. Only standalone disks with `disk.img` qualify.
- Tart resolves names inside its commands. Its [storage locks](https://github.com/cirruslabs/tart/blob/2.42.0/Sources/tart/VMStorageLocal.swift) cannot carry an expected identity across the check and the action. An external swap inside that window can redirect a command. An unseen, unmarked replacement at the private name before the first sample can be indistinguishable if the original disappears from inventory. In-place writes preserve file identity.
- Verification assumes a trusted guest agent, an SSH user able to read its private file and a transport that never reconnects. A compromised guest, relay or live copy can defeat this evidence. An interrupted proof may leave a temporary file.
- Existing calls without an expectation retain their name-based behavior. Callers must store the receipt and hold their claim through every action. This proposal leaves machine rebuild closed.
