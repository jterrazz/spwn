# ADR-042: Keep is available and Rebuild waits for identity-bound hypervisor ports

**Status:** Accepted
**Date:** 2026-12-19

## Context

`machines.keep` clears the throwaway mark of a machine. `machines.rebuild` would replace a machine's disk with a new one made from its Machinefile. A name of the hypervisor can pass to another guest between a look and an act, so a rebuild that holds its guests by name can resize, boot or delete the wrong disk.

## Decision

Ship `machines.keep`. It only clears the throwaway mark on the existing record. Repeating it changes nothing. The window asks for a yes on a known local guest.

Keep `machines.rebuild` closed. The command is recognized so a saved command can explain itself: it returns `machine.rebuild-unavailable` (exit 2), says that Rebuild is not available yet and names what works instead, a new machine from the same Machinefile. Its handler reads no record and no file, and has no operation to run. No typed word opens it and a paired Mac cannot route it.

The window disables Rebuild, including in the menu, Find and Machinefile fixes. The native process refuses it before opening a connection. A replacement left pending in a record cannot start, dial or publish a pin. Inspect such disks and preserve their records.

## Conditions for reopening

[ADR-045](045-disk-identity.md) proposes the ports. Reopening is a separate change, with a regression case for each trace below.

### 1. Creation, handoff and cleanup

A guest can take the name of the new disk before its identity is issued. Create must take the expected source and a vacant destination claim, and return the new disk's identity directly. The clone, the MAC setup, the issue of the identity and every cleanup after a partial failure stay bound to the created disk. Check the claim and the disks again before a resize or a rollback. Leave an uncertain disk protected and say where it may be.

### 2. Every power transition and mutation

Check the expected identity at the mutation itself, internal waits included: resize, rename, stop, boot, exec and delete, with their retries, cancellations and fallback stops, on private, bridged and shared boots. The lockdown marker and its result belong to that same disk through the second boot. A lost proof ends permission for every later action, cleanup included.

### 3. Deletion and an unknown outcome

A deletion must tell the removal of the expected disk, a surviving disk and an unknown outcome apart. A vacant old name with an unreadable identity cannot prove removal: keep the spare record, the pin and both protections, and report the uncertainty. Only a confirmed removal may commit with a warning.

### 4. SSH and guest programs

Bind the verification, the login, the dial and the session to the replacement disk and its claim. Guard each command on an open connection. Stop at the first missing proof, before a dial and on an authenticated session.

### 5. Pin publication and the pending claim

Amend a pin only under the exact pending claim, the resolved id and the replacement's identity, through publication and the end of the claim. A claim missing or changed during verification refuses before a first pin or the SSH files are written. A rejected key is never trusted after a reopen.

### 6. What the window says

Publish the resolved machine id and an accurate label, so the guest shows as busy. Carry the subject of a recovery to the result: suffixed names, uncertain moves and removals, a missing image and the exact missing byte count. Exclude private causes.

### 7. What a rebuild preserves

Keep the creation id and date, what the machine follows and its nightly hour, size, mounts, effective network and power state. Ask for the typed word and refuse unattended. Check the space and the image first. Keep both disks protected until the new one answers under a key of its own, and the original pin until its disk is confirmed removed. Prove it on a live hypervisor and a real network.

## Consequences

- A machine is replaced by making a new one, and the old one stays until you delete it.
