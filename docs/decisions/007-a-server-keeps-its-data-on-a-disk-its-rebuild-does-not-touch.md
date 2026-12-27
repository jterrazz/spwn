# ADR-007: A server keeps its data on a disk that its rebuild does not touch

**Status:** Proposed
**Date:** 2026-11-30

This is a design and is not built. Deleting a server deletes its one disk. See [what server mode does](../../packages/extensions/machines/servers/README.md).

## Context

The boot disk of a server is made from its image. What a server holds that nothing can rebuild, the volumes of a cluster and the backups written beside them, should outlive that disk. A shared folder of the Mac leaves open whether it keeps ownership and what a flush costs through it.

## Decision

A server may declare a data disk, a second raw disk of a size it names. The key is refused on a machine that is not a server.

- The disk image lives outside the folder of the machine, so deleting the machine never deletes it.
- The first start formats it only when it holds no filesystem. A disk that holds one is mounted as it is.
- A server created under the name of an existing data disk attaches it, and the create says so and names the file. A larger size grows it. A smaller size is refused.
- Deleting a server keeps its data disk by default, names the file kept, and removes it only on an explicit word, after the typed name of the server.

## Consequences

- The image sits on the disk of the Mac, so a backup written beside the data is lost with that disk. An offsite backup is a separate decision.
- A name reused for an unrelated server would mount the old data. The line of the create that names the file is the only guard.
- Whether the hypervisor honours a flush on a second disk must be measured on a real guest first.
