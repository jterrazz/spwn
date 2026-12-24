# ADR-012: The engine's own tart is run by its path, held to the file it read

**Status:** Proposed
**Date:** 2026-11-30

## Context

The hypervisor brick runs one program, the engine's own `tart`, inside its bundle in Spwn's data folder. Before each run it reads that file again and runs it only when it is the file it read: the same device and inode, the same folder, a native program owned by the engine's account and writable by no one else. Between that read and the run the path is looked up again, so a file swapped in that window would be run.

A run by the descriptor the read opened would close the window. macOS offers none: `posix_spawn` and `execve` take a path. Running `/dev/fd/<n>` hands the program a path that is not its bundle's, and `tart` finds its bundle, with its virtualization entitlement, from the path it was started by.

## Decision

The engine runs its own `tart` by its absolute path, never by a name on a PATH, and [before each run](../../core/machine/hypervisor/internal/infrastructure/tart/installed.ts) holds the path to the file it read by device and inode, for the file and its folder. The window between that read and the run stays. It is open only to the engine's own account, since that account alone can write the file and its folder.

## Consequences

- A process of the engine's own account that swaps the file in the window gets its program run. That account already holds the engine's memory and its guests, so the window grants nothing it lacks.
- If a later macOS starts a program from a descriptor while keeping its bundle, the door gains a run by descriptor.
