# ADR-011: The engine's own tart is run by its path, held to the file it read

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The hypervisor brick runs one program, the engine's own `tart`, at `{data}/spwn-next/tart/tart.app/Contents/MacOS/tart`. Before each run it reads that file again through the door's `Installs` and runs it only when it is the file it read: the same device and inode, the same folder, a native program owned by the engine's account and writable by no one else (`core/machine/hypervisor/internal/infrastructure/tart/installed.go`). Between that read and the run the path is looked up again, so a file swapped in that window would be run.

The ruling of 2026-11-30 asked for a run by the descriptor the read opened, where macOS allows it. It does not, for three reasons:

1. macOS has no `fexecve`, and `posix_spawn` and `execve` take a path. Go's `os/exec` and `syscall` take a path on every system.
2. Running `/dev/fd/<n>` hands the program a path that is not its bundle's. `tart` is a program of the app bundle `tart.app`, signed with the virtualization entitlement, and it finds its bundle from the path it was started by. HYPOTHESIS 2026-11-30: started by `/dev/fd/<n>`, `tart` either fails to start or runs without its bundle. The read that settles it: in the test account, `tart --version` run by `/dev/fd/<n>` from a shell that opened the file, compared with the same run by its path.
3. On Linux `fexecve` exists, but `tart` runs only on a Mac, so a run by descriptor there would prove nothing about the Mac.

## Decision

The engine runs its own `tart` by its absolute path, never by a name on a PATH, and before each run holds the path to the file it read by device and inode, for the file and its folder. The window between that read and the run stays. It is open only to the engine's own account, since the file and its folder are writable by that account alone, and an account that can write there can already change the engine's own data.

## Consequences

- No new code: the read before each run is S4-02's, and this record says why it stops there.
- A process of the engine's own account that swaps the file in the window gets its program run. That account already holds the engine's memory and its guests, so the window grants nothing that account lacks.
- If a later macOS lets a program be started from a descriptor while keeping its bundle, the door gains a run by descriptor, and this record is superseded.
