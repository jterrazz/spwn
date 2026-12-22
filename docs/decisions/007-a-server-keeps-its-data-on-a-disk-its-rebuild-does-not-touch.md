# ADR-007: A server keeps its data on a disk that its rebuild does not touch

**Status:** Proposed
**Date:** 2026-11-30

**Status note (2026-12-22):** not built. No data disk exists in this build, and deleting a server deletes its one disk. See [what server mode does today](../../extensions/servers/README.md).

## Context

The boot disk of a server is made from its image and rebuilt from its Machinefile. What a server holds that nothing can rebuild, the volumes of a cluster and the backups written beside them, must outlive that. The previous program (record ADR-082 of the code now replaced) first put it on a share of a folder of the Mac, which left open whether the share keeps ownership and what a flush costs through it, then gave a server a second disk of its own.

## Decision

A server may declare a data disk, a second raw disk of a size it names. The key is refused on a machine that is not a server.

- The disk image lives outside the folder of the machine, so deleting or rebuilding the machine never deletes it.
- The first start formats it only when it holds no filesystem. A disk that holds one is mounted as it is and never formatted.
- A server created under the name of an existing data disk attaches it, and the create says so and names the file. A larger size grows it, a smaller size is refused: a disk never shrinks.
- Deleting a server keeps its data disk by default, names the file kept, and removes it only on an explicit word, after the typed name of the server.

## Consequences

- The disk is an affair of the extension `servers`, and its image sits on the disk of the Mac, so a backup written beside the data is lost with that disk. An offsite backup is a separate decision.
- A name reused for an unrelated server would mount the old data. The line of the create that names the file is the only guard.
- Whether the hypervisor honours a flush on a second disk is a hypothesis to settle by measuring on a real guest.
