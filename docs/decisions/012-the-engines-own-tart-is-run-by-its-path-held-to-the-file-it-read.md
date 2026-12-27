# ADR-012: The engine's own tart is run by its path, held to the file it read

**Status:** Proposed
**Date:** 2026-11-30

## Context

The hypervisor brick runs one program, the engine's own `tart`, inside its bundle in Spwn's data folder. Before each run it reads that file again and runs it only when it is the file it read: the same device and inode, the same folder, a native program owned by the engine's account and writable by no one else. Between that read and the run the path is looked up again, so a file swapped in that window would be run.

A run by the descriptor the read opened would close the window. macOS offers none: `posix_spawn` and `execve` take a path. Running `/dev/fd/<n>` hands the program a path that is not its bundle's, and `tart` finds its bundle, with its virtualization entitlement, from the path it was started by.

## Decision

The engine runs its own `tart` by its absolute path, never by a name on a PATH, and [before each run](../../packages/core/machine/hypervisor/internal/infrastructure/tart/installed.ts) holds the path to the file it read by device and inode, for the file and its folder. The window between that read and the run stays. It is open only to the engine's own account, since that account alone can write the file and its folder.

The file is also held to its bytes. The engine [sums them when it starts](../../packages/core/machine/hypervisor/internal/infrastructure/tart/sealing.ts) and compares the sum with the one recorded when the program was placed. Before each run it reads that record again, and the length of the file and its two times to the nanosecond: when its bytes were written, and when the system last saw it change. It sums the bytes again when one of the three moved, when a day has gone, when the clock reads earlier than the last sum, and when the file changed less than two seconds before the last sum. An account can set the first time back. It cannot set the second, on a volume that keeps one, as APFS and the usual Linux disks do. A clock set back by less than the time since the last sum makes that day longer by as much.

## Consequences

- A process of the engine's own account that swaps the file in the window gets its program run. That account already holds the engine's memory and its guests, so the window grants nothing it lacks.
- Until 2026-12-25 every byte was summed before each run, 73 MB about fifty times a minute. A change made by writing the file, replacing it, renaming it, or changing its owner, its rights or its times is still found at the next run, on a volume that keeps the time of the last change.
- Two changes are now found later, within a day or at the next start of the engine. One is a disk that damages the bytes and moves no time. The other, on macOS, is a write through a mapping of the file kept open: the time moves only when the mapping is flushed or closed. A process of the engine's own account could already swap the file in the window, or rewrite both the file and its record, so it gains nothing it lacked.
- The check never covered the other files of the bundle, its `Info.plist`, its signature and its resources, nor the owner of the folders above the program's own. It still does not. A link anywhere in the path is refused, as before.
- If a later macOS starts a program from a descriptor while keeping its bundle, the door gains a run by descriptor.
